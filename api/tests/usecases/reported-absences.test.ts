import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import { DomainError } from '../../src/domain/errors.js';
import type { Deps } from '../../src/usecases/deps.js';
import {
  cancelReportedAbsence, listReportedAbsences, reportAbsence, updateReportedAbsence,
} from '../../src/usecases/reported-absences.js';
import { listAuditLog } from '../../src/usecases/notifications.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { confirmYear, createEmployee, createTeam, resetData, testPool } from '../helpers/db.js';

const db = testPool();
const deps: Deps = { db, today: () => '2027-03-10' };
afterAll(() => db.end());

let werkstatt: string;
let lager: string;
let thomas: Actor;
let lukas: Actor;
let petra: Actor;
let admin: Actor;

async function person(teamId: string, firstname: string, extra: { role?: 'admin'; workdays?: number[] } = {}) {
  const created = await createEmployee(db, { teamId, firstname, lastname: 'Test', ...extra });
  return resolveActor(deps, created.authUserId!);
}

const sick = (employeeId: string, start: string, end: string, extra: { certificate?: boolean } = {}) =>
  ({ employeeId, kind: 'sick' as const, start, end, certificate: extra.certificate ?? false, requestKey: randomUUID() });

const auditActions = async () => (await db.query<{ action: string }>('select action from bp_audit order by id')).rows.map((row) => row.action);

beforeEach(async () => {
  await resetData(db);
  await confirmYear(db, 2027, ['2027-03-26']);
  werkstatt = await createTeam(db, 'Werkstatt');
  lager = await createTeam(db, 'Lager');
  const verwaltung = await createTeam(db, 'Verwaltung');
  thomas = await person(werkstatt, 'Thomas');
  await db.query('update bp_teams set lead_id = $1 where id = $2', [thomas.id, werkstatt]);
  thomas = { ...thomas, leadsTeamIds: [werkstatt] };
  lukas = await person(werkstatt, 'Lukas', { workdays: [1, 2, 3, 4] });
  petra = await person(lager, 'Petra');
  admin = await person(verwaltung, 'Hannes', { role: 'admin' });
});

describe('Krankmeldung eintragen', () => {
  it('trägt Krankheit mit Vermerk ein, zählt die Arbeitstage und schreibt ins Protokoll', async () => {
    const result = await reportAbsence(deps, thomas, sick(lukas.id, '2027-03-08', '2027-03-14', { certificate: true }));

    expect(result.days).toBe(4);
    const { rows } = await db.query(
      `select kind, status, certificate, created_by as "createdBy", booked_dates::text[] as booked from bp_absences where id = $1`,
      [result.id],
    );
    expect(rows[0]).toEqual({
      kind: 'sick', status: 'Gemeldet', certificate: true, createdBy: thomas.id,
      booked: ['2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11'],
    });
    expect(await auditActions()).toEqual(['sick.report']);
    expect((await listAuditLog(deps, admin)).entries[0]).toMatchObject({
      label: 'Krankmeldung eingetragen', subject: 'Lukas Test · 08.03.2027 – 14.03.2027',
    });
  });

  it('legt bei derselben Anfrage nur einen Eintrag an', async () => {
    const input = sick(lukas.id, '2027-03-08', '2027-03-09');
    const first = await reportAbsence(deps, thomas, input);
    const second = await reportAbsence(deps, thomas, input);
    expect(second.id).toBe(first.id);
    expect((await db.query('select id from bp_absences')).rowCount).toBe(1);
  });

  it('lässt nur Leitung fürs eigene Team und Admins eintragen, niemanden für sich selbst', async () => {
    await expect(reportAbsence(deps, lukas, sick(lukas.id, '2027-03-08', '2027-03-09'))).rejects.toMatchObject({ kind: 'forbidden' });
    await expect(reportAbsence(deps, petra, sick(lukas.id, '2027-03-08', '2027-03-09'))).rejects.toMatchObject({ kind: 'forbidden' });
    await expect(reportAbsence(deps, thomas, sick(petra.id, '2027-03-08', '2027-03-09'))).rejects.toMatchObject({ kind: 'forbidden' });
    await expect(reportAbsence(deps, thomas, sick(thomas.id, '2027-03-08', '2027-03-09'))).rejects.toThrow('Die eigene Krankmeldung');
    await expect(reportAbsence(deps, admin, sick(petra.id, '2027-03-08', '2027-03-09'))).resolves.toBeTruthy();
  });

  it('lässt Schulungen nur Admins eintragen und vermerkt dort keine Bescheinigung', async () => {
    const training = { ...sick(lukas.id, '2027-03-15', '2027-03-16', { certificate: true }), kind: 'training' as const };
    await expect(reportAbsence(deps, thomas, training)).rejects.toThrow('Schulungen tragen Admins ein.');
    const { id } = await reportAbsence(deps, admin, training);
    expect((await db.query('select kind, certificate from bp_absences where id = $1', [id])).rows[0]).toEqual({ kind: 'training', certificate: false });
    expect(await auditActions()).toEqual(['training.report']);
  });

  it('weist Überschneidungen mit Urlaub, Krankheit oder Schulung derselben Person ab', async () => {
    await db.query(
      `insert into bp_absences(employee_id, kind, status, start_date, end_date, request_key)
       values ($1, 'vacation', 'Genehmigt', '2027-03-22', '2027-03-24', gen_random_uuid())`,
      [lukas.id],
    );
    await reportAbsence(deps, thomas, sick(lukas.id, '2027-03-08', '2027-03-09'));

    await expect(reportAbsence(deps, thomas, sick(lukas.id, '2027-03-09', '2027-03-10'))).rejects.toThrow('schon eine Krankmeldung');
    await expect(reportAbsence(deps, thomas, sick(lukas.id, '2027-03-24', '2027-03-25'))).rejects.toThrow('schon Urlaub');
    await expect(reportAbsence(deps, thomas, sick(lukas.id, '2027-03-10', '2027-03-08'))).rejects.toBeInstanceOf(DomainError);
  });

  it('nimmt keine gesperrten oder gelöschten Personen', async () => {
    await db.query('update bp_employees set active = false where id = $1', [lukas.id]);
    await expect(reportAbsence(deps, thomas, sick(lukas.id, '2027-03-08', '2027-03-09'))).rejects.toMatchObject({ kind: 'conflict' });
  });
});

describe('Krankmeldung bearbeiten und stornieren', () => {
  it('ändert das Enddatum und den Vermerk und zählt neu', async () => {
    const { id } = await reportAbsence(deps, thomas, sick(lukas.id, '2027-03-08', '2027-03-09'));

    const result = await updateReportedAbsence(deps, thomas, id, { end: '2027-03-15', certificate: true });

    expect(result.days).toBe(5);
    const { rows } = await db.query(`select to_char(end_date, 'YYYY-MM-DD') as "end", certificate from bp_absences where id = $1`, [id]);
    expect(rows[0]).toEqual({ end: '2027-03-15', certificate: true });
    expect(await auditActions()).toEqual(['sick.report', 'sick.update']);
  });

  it('prüft beim Ändern Rechte, Zeitraum und Überschneidungen', async () => {
    const { id } = await reportAbsence(deps, thomas, sick(lukas.id, '2027-03-08', '2027-03-09'));
    await reportAbsence(deps, thomas, sick(lukas.id, '2027-03-15', '2027-03-16'));

    await expect(updateReportedAbsence(deps, petra, id, { end: '2027-03-10' })).rejects.toMatchObject({ kind: 'forbidden' });
    await expect(updateReportedAbsence(deps, thomas, id, { end: '2027-03-05' })).rejects.toMatchObject({ kind: 'validation' });
    await expect(updateReportedAbsence(deps, thomas, id, { end: '2027-03-15' })).rejects.toThrow('schon eine Krankmeldung');
    await expect(updateReportedAbsence(deps, thomas, randomUUID(), { end: '2027-03-10' })).rejects.toMatchObject({ kind: 'not_found' });
  });

  it('storniert einen Eintrag; danach lässt er sich nicht mehr ändern', async () => {
    const { id } = await reportAbsence(deps, thomas, sick(lukas.id, '2027-03-08', '2027-03-09'));

    await cancelReportedAbsence(deps, admin, id);

    const { rows } = await db.query('select status, decided_by as "decidedBy" from bp_absences where id = $1', [id]);
    expect(rows[0]).toEqual({ status: 'Storniert', decidedBy: admin.id });
    await expect(cancelReportedAbsence(deps, admin, id)).rejects.toMatchObject({ kind: 'conflict' });
    await expect(updateReportedAbsence(deps, admin, id, { end: '2027-03-10' })).rejects.toMatchObject({ kind: 'conflict' });
    expect(await auditActions()).toEqual(['sick.report', 'sick.cancel']);
    // Danach ist der Zeitraum wieder frei.
    await expect(reportAbsence(deps, thomas, sick(lukas.id, '2027-03-08', '2027-03-09'))).resolves.toBeTruthy();
  });

  it('lässt Urlaub hier weder ändern noch stornieren', async () => {
    const { rows } = await db.query<{ id: string }>(
      `insert into bp_absences(employee_id, kind, status, start_date, end_date, request_key)
       values ($1, 'vacation', 'Genehmigt', '2027-03-22', '2027-03-24', gen_random_uuid()) returning id`,
      [lukas.id],
    );
    await expect(cancelReportedAbsence(deps, admin, rows[0]!.id)).rejects.toMatchObject({ kind: 'not_found' });
  });
});

describe('Liste der Krankmeldungen und Schulungen', () => {
  it('zeigt der Leitung ihr Team, Admins alle; laufende und kommende getrennt von vergangenen', async () => {
    const current = await reportAbsence(deps, thomas, sick(lukas.id, '2027-03-09', '2027-03-11', { certificate: true }));
    const past = await reportAbsence(deps, thomas, sick(lukas.id, '2027-02-01', '2027-02-02'));
    await reportAbsence(deps, admin, sick(petra.id, '2027-03-10', '2027-03-10'));
    const old = await reportAbsence(deps, thomas, sick(lukas.id, '2026-11-02', '2026-11-03'));
    await db.query('update bp_absences set end_date = start_date where id = $1', [old.id]);

    const forLead = await listReportedAbsences(deps, thomas);
    expect(forLead.current).toEqual([
      {
        id: current.id, kind: 'sick', employee: { id: lukas.id, name: 'Lukas Test' }, team: 'Werkstatt',
        start: '2027-03-09', end: '2027-03-11', days: 3, certificate: true, status: 'Gemeldet', reportedBy: 'Thomas Test',
      },
    ]);
    expect(forLead.past.map((item) => item.id)).toEqual([past.id]);
    expect(forLead.people.map((p) => [p.name, p.sick, p.training])).toEqual([['Lukas Test', true, false]]);

    const forAdmin = await listReportedAbsences(deps, admin);
    expect(forAdmin.current.map((item) => item.employee.name)).toEqual(['Lukas Test', 'Petra Test']);
    expect(forAdmin.people.map((p) => [p.name, p.sick, p.training])).toEqual([
      ['Hannes Test', false, true], ['Lukas Test', true, true], ['Petra Test', true, true], ['Thomas Test', true, true],
    ]);
  });

  it('zählt die Arbeitstage auch bei alten Einträgen ohne gespeicherte Tage', async () => {
    await db.query(
      `insert into bp_absences(employee_id, kind, status, start_date, end_date, request_key)
       values ($1, 'sick', 'Gemeldet', '2027-03-24', '2027-03-29', gen_random_uuid())`,
      [lukas.id],
    );
    // Mo–Do arbeitet Lukas; der 26.03. ist Feiertag (Freitag, ohnehin frei).
    expect((await listReportedAbsences(deps, thomas)).current[0]!.days).toBe(3);
  });

  it('gibt Mitarbeitenden ohne Team nichts', async () => {
    expect(await listReportedAbsences(deps, petra)).toEqual({ current: [], past: [], people: [] });
  });
});
