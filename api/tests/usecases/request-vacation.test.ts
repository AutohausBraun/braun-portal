import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import type { Deps } from '../../src/usecases/deps.js';
import { getMyVacation } from '../../src/usecases/get-my-vacation.js';
import { requestVacation, type VacationRequest } from '../../src/usecases/request-vacation.js';
import { confirmYear, createEmployee, createTeam, resetData, setAllowance, testPool } from '../helpers/db.js';

const db = testPool();
const deps: Deps = { db, today: () => '2026-12-16' };
afterAll(() => db.end());

let lukas: Actor;
let admin: Actor;

const actor = (id: string, teamId: string, role: Actor['role'] = 'mitarbeiter'): Actor => ({
  id, teamId, role, firstname: 'Test', lastname: 'Person', leadsTeamIds: [],
});

// Mo 11.01. bis Fr 15.01.2027
const week = (employeeId: string, extra: Partial<VacationRequest> = {}): VacationRequest => ({
  employeeId, start: '2027-01-11', end: '2027-01-15', halfStart: false, halfEnd: false, note: '', requestKey: randomUUID(), ...extra,
});

beforeEach(async () => {
  await resetData(db);
  const teamId = await createTeam(db);
  lukas = actor((await createEmployee(db, { teamId })).id, teamId);
  admin = actor((await createEmployee(db, { teamId, role: 'admin' })).id, teamId, 'admin');
  await confirmYear(db, 2027, ['2027-01-06']);
  await setAllowance(db, lukas.id, 2027, 30);
});

describe('Urlaub beantragen', () => {
  it('legt einen offenen Antrag an und schreibt das Protokoll', async () => {
    const result = await requestVacation(deps, lukas, week(lukas.id, { note: ' Skiurlaub ' }));
    expect(result.days).toBe(5);

    const { rows } = await db.query('select status, note, created_by, booked_dates::text[] as booked from bp_absences where id = $1', [result.id]);
    expect(rows[0]).toMatchObject({ status: 'Offen', note: 'Skiurlaub', created_by: lukas.id });
    expect(rows[0].booked).toHaveLength(5);

    const audit = await db.query('select actor, action, record_id from bp_audit');
    expect(audit.rows).toEqual([{ actor: lukas.id, action: 'vacation.request', record_id: result.id }]);
  });

  it('zählt Feiertage und Wochenenden nicht mit', async () => {
    // Mo 04.01. bis So 10.01.2027, Mi 06.01. ist Feiertag
    const result = await requestVacation(deps, lukas, week(lukas.id, { start: '2027-01-04', end: '2027-01-10' }));
    expect(result.days).toBe(4);
  });

  it('rechnet einen halben ersten und letzten Tag', async () => {
    const result = await requestVacation(deps, lukas, week(lukas.id, { halfStart: true, halfEnd: true }));
    expect(result.days).toBe(4);
    const mine = await getMyVacation({ ...deps, today: () => '2027-01-02' }, lukas);
    expect(mine.balances[0]).toMatchObject({ year: 2027, pending: 4, approved: 0, remaining: 26 });
    expect(mine.requests[0]).toMatchObject({ days: 4, status: 'Offen', halfStart: true });
  });

  it('erlaubt keinen Antrag für andere, außer durch einen Admin', async () => {
    const other = await createEmployee(db, { teamId: lukas.teamId });
    await expect(requestVacation(deps, lukas, week(other.id))).rejects.toMatchObject({ kind: 'forbidden' });

    const result = await requestVacation(deps, admin, week(lukas.id));
    const { rows } = await db.query('select employee_id, created_by from bp_absences where id = $1', [result.id]);
    expect(rows[0]).toEqual({ employee_id: lukas.id, created_by: admin.id });
  });

  it('lehnt einen Zeitraum ab, der sich mit einem bestehenden Antrag überschneidet', async () => {
    await requestVacation(deps, lukas, week(lukas.id));
    await expect(requestVacation(deps, lukas, week(lukas.id, { start: '2027-01-15', end: '2027-01-18' })))
      .rejects.toMatchObject({ kind: 'conflict', message: expect.stringContaining('bereits') });
  });

  it('lehnt ab, wenn der Resturlaub nicht reicht', async () => {
    await db.query('update bp_allowances set days = 4 where employee_id = $1', [lukas.id]);
    await expect(requestVacation(deps, lukas, week(lukas.id))).rejects.toMatchObject({ kind: 'conflict', message: 'Der Resturlaub für 2027 reicht nicht aus.' });
    await expect(requestVacation(deps, lukas, week(lukas.id, { halfStart: true, halfEnd: true }))).resolves.toMatchObject({ days: 4 });
  });

  it('überzieht das Konto auch bei gleichzeitigen Anträgen nicht', async () => {
    await db.query('update bp_allowances set days = 5 where employee_id = $1', [lukas.id]);
    const results = await Promise.allSettled([
      requestVacation(deps, lukas, week(lukas.id)),
      requestVacation(deps, lukas, week(lukas.id, { start: '2027-02-01', end: '2027-02-05' })),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  });

  it('verlangt einen bestätigten Feiertagskalender und einen Anspruch für das Jahr', async () => {
    await expect(requestVacation(deps, lukas, week(lukas.id, { start: '2028-01-10', end: '2028-01-11' })))
      .rejects.toMatchObject({ message: 'Der Feiertagskalender für 2028 ist noch nicht bestätigt.' });
    await confirmYear(db, 2028);
    await expect(requestVacation(deps, lukas, week(lukas.id, { start: '2028-01-10', end: '2028-01-11' })))
      .rejects.toMatchObject({ message: 'Für 2028 ist noch kein Urlaubsanspruch hinterlegt.' });
  });

  it('legt bei wiederholter Anfrage mit demselben Schlüssel nur einen Antrag an', async () => {
    const request = week(lukas.id);
    const first = await requestVacation(deps, lukas, request);
    const second = await requestVacation(deps, lukas, request);
    expect(second).toEqual(first);
    expect((await db.query('select count(*)::int as n from bp_absences')).rows[0].n).toBe(1);
  });

  it('lehnt deaktivierte Personen und Zeiträume ohne Arbeitstag ab', async () => {
    // Sa/So
    await expect(requestVacation(deps, lukas, week(lukas.id, { start: '2027-01-16', end: '2027-01-17' }))).rejects.toMatchObject({ kind: 'validation' });
    await db.query('update bp_employees set active = false where id = $1', [lukas.id]);
    await expect(requestVacation(deps, admin, week(lukas.id))).rejects.toMatchObject({ kind: 'conflict' });
  });
});
