import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import type { Deps } from '../../src/usecases/deps.js';
import { getOverview, getWeekAbsences } from '../../src/usecases/overview.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { confirmYear, createEmployee, createTeam, resetData, setAllowance, testPool } from '../helpers/db.js';

const db = testPool();
// Mittwoch; die Woche geht vom 8. bis 14.03.2027.
const deps: Deps = { db, today: () => '2027-03-10' };
afterAll(() => db.end());

let lukas: Actor;
let petra: Actor;
let lead: Actor;
let admin: Actor;
let ids: Record<string, string>;

async function absence(employeeId: string, kind: string, status: string, start: string, end: string, booked: string[] = []) {
  await db.query(
    `insert into bp_absences(employee_id, kind, status, start_date, end_date, booked_dates, request_key)
     values ($1, $2, $3, $4, $5, $6, gen_random_uuid())`,
    [employeeId, kind, status, start, end, booked],
  );
}

beforeEach(async () => {
  await resetData(db);
  await confirmYear(db, 2027);
  const werkstatt = await createTeam(db, 'Werkstatt');
  const lager = await createTeam(db, 'Lager');
  const verwaltung = await createTeam(db, 'Verwaltung');
  const l = await createEmployee(db, { teamId: werkstatt, firstname: 'Lukas', lastname: 'Brenner' });
  const p = await createEmployee(db, { teamId: lager, firstname: 'Petra', lastname: 'Vogt' });
  const t = await createEmployee(db, { teamId: werkstatt, firstname: 'Thomas', lastname: 'Wagner' });
  const a = await createEmployee(db, { teamId: verwaltung, firstname: 'Andrea', lastname: 'Braun', role: 'admin' });
  await db.query('update bp_teams set lead_id = $1 where id = $2', [t.id, werkstatt]);
  ids = { lukas: l.id, petra: p.id, thomas: t.id, andrea: a.id };
  lukas = await resolveActor(deps, l.authUserId!);
  petra = await resolveActor(deps, p.authUserId!);
  lead = await resolveActor(deps, t.authUserId!);
  admin = await resolveActor(deps, a.authUserId!);
  await setAllowance(db, l.id, 2027, 30);

  await absence(l.id, 'sick', 'Gemeldet', '2027-03-09', '2027-03-11');
  await absence(p.id, 'vacation', 'Genehmigt', '2027-03-12', '2027-03-19');
  await absence(l.id, 'vacation', 'Offen', '2027-05-03', '2027-05-04', ['2027-05-03', '2027-05-04']);
  await absence(t.id, 'vacation', 'Genehmigt', '2027-04-05', '2027-04-06');
  await absence(p.id, 'vacation', 'Offen', '2027-03-11', '2027-03-11');
});

describe('Übersicht', () => {
  it('zeigt Abwesenheiten dieser Woche ohne offene Anträge, Krankheit für Kollegen nur als abwesend', async () => {
    const overview = await getOverview(deps, petra);
    expect(overview.today).toBe('2027-03-10');
    expect(overview.week).toEqual({ start: '2027-03-08', end: '2027-03-14' });
    expect(overview.entries.map((entry) => [entry.employeeId, entry.type])).toEqual([
      [ids.lukas, 'absent'], [ids.petra, 'vacation'],
    ]);
    expect(overview.people.map((person) => [person.name, person.team])).toEqual([
      ['Petra Vogt', 'Lager'], ['Lukas Brenner', 'Werkstatt'],
    ]);
  });

  it('die Leitung sieht die Art und was sie entscheiden muss; Mitarbeitende nichts zu entscheiden', async () => {
    const forLead = await getOverview(deps, lead);
    expect(forLead.entries.find((entry) => entry.employeeId === ids.lukas)?.type).toBe('sick');
    expect(forLead.toDecide).toBe(1);
    expect((await getOverview(deps, petra)).toDecide).toBeNull();
    expect((await getOverview(deps, admin)).toDecide).toBe(2);
  });

  it('zeigt eigene offene Anträge, Resturlaub und die nächste eigene Abwesenheit', async () => {
    const overview = await getOverview(deps, lukas);
    expect(overview.myOpen).toBe(1);
    expect(overview.balance?.year).toBe(2027);
    expect(overview.balance?.remaining).toBe(28);
    expect(overview.next).toMatchObject({ start: '2027-05-03', type: 'vacation', pending: true });
    expect((await getOverview(deps, lead)).next).toMatchObject({ start: '2027-04-05' });
    expect((await getOverview(deps, petra)).balance).toBeNull();
  });

  it('erinnert nur Admins an ein nicht bestätigtes Kalenderjahr', async () => {
    const autumn: Deps = { db, today: () => '2027-10-04' };
    expect((await getOverview(autumn, admin)).yearToConfirm).toBe(2028);
    expect((await getOverview(autumn, lukas)).yearToConfirm).toBeNull();
    expect((await getOverview(deps, admin)).yearToConfirm).toBeNull();
  });
});

describe('Andere Wochen', () => {
  it('liefert die Woche zu einem beliebigen Tag, mit derselben Sichtbarkeit', async () => {
    const next = await getWeekAbsences(deps, petra, '2027-03-17');
    expect(next.week).toEqual({ start: '2027-03-15', end: '2027-03-21' });
    expect(next.entries.map((entry) => [entry.employeeId, entry.type])).toEqual([[ids.petra, 'vacation']]);
    expect(next.people.map((person) => person.name)).toEqual(['Petra Vogt']);

    const april = await getWeekAbsences(deps, lukas, '2027-04-05');
    expect(april.entries.map((entry) => entry.employeeId)).toEqual([ids.thomas]);
  });

  it('lehnt ungültige Tage ab', async () => {
    await expect(getWeekAbsences(deps, petra, '2027-13-01')).rejects.toMatchObject({ kind: 'validation' });
  });
});
