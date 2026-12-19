import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import { DomainError } from '../../src/domain/errors.js';
import type { Deps } from '../../src/usecases/deps.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { getTeamCalendar } from '../../src/usecases/team-calendar.js';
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

async function person(teamId: string, firstname: string, lastname: string, extra: { role?: 'admin'; workdays?: number[]; active?: boolean } = {}) {
  const created = await createEmployee(db, { teamId, firstname, lastname, ...extra });
  return resolveActor(deps, created.authUserId!).catch(() => ({ id: created.id }) as Actor);
}

async function absence(employeeId: string, kind: 'vacation' | 'sick' | 'training', status: string, start: string, end: string, halfEnd = false) {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.bp_absences(employee_id, kind, status, start_date, end_date, half_end, request_key)
     values ($1, $2, $3, $4, $5, $6, gen_random_uuid()) returning id`,
    [employeeId, kind, status, start, end, halfEnd],
  );
  return rows[0]!.id;
}

beforeEach(async () => {
  await resetData(db);
  await confirmYear(db, 2027, ['2027-03-26', '2027-04-02']);
  werkstatt = await createTeam(db, 'Werkstatt');
  lager = await createTeam(db, 'Lager');
  const verwaltung = await createTeam(db, 'Verwaltung');
  thomas = await person(werkstatt, 'Thomas', 'Wagner');
  await db.query('update bp_teams set lead_id = $1 where id = $2', [thomas.id, werkstatt]);
  thomas = await resolveActor(deps, (await db.query<{ auth_user_id: string }>('select auth_user_id from bp_employees where id = $1', [thomas.id])).rows[0]!.auth_user_id);
  lukas = await person(werkstatt, 'Lukas', 'Brenner', { workdays: [1, 2, 3, 4] });
  petra = await person(lager, 'Petra', 'Vogt');
  admin = await person(verwaltung, 'Hannes', 'Braun', { role: 'admin' });
});

describe('Teamkalender', () => {
  it('zeigt alle aktiven Personen nach Team mit Arbeitstagen, die Feiertage des Monats und das heutige Datum', async () => {
    await person(lager, 'Karl', 'Gesperrt', { active: false });
    const deleted = await person(lager, 'Gerd', 'Gelöscht');
    await db.query('update bp_employees set deleted_at = now() where id = $1', [deleted.id]);

    const calendar = await getTeamCalendar(deps, petra, '2027-03');

    expect(calendar).toMatchObject({ month: '2027-03', start: '2027-03-01', end: '2027-03-31', today: '2027-03-10' });
    expect(calendar.holidays).toEqual([{ day: '2027-03-26', name: 'Feiertag' }]);
    expect(calendar.teams.map((team) => team.name)).toEqual(['Lager', 'Verwaltung', 'Werkstatt']);
    expect(calendar.people.map((p) => p.name)).toEqual(['Petra Vogt', 'Hannes Braun', 'Lukas Brenner', 'Thomas Wagner']);
    expect(calendar.people.find((p) => p.id === lukas.id)).toEqual({ id: lukas.id, name: 'Lukas Brenner', teamId: werkstatt, workdays: [1, 2, 3, 4] });
  });

  it('nimmt Abwesenheiten, die in den Monat hineinreichen, und lässt andere weg', async () => {
    const across = await absence(lukas.id, 'vacation', 'Genehmigt', '2027-02-24', '2027-03-03');
    await absence(lukas.id, 'vacation', 'Genehmigt', '2027-04-05', '2027-04-09');
    await absence(lukas.id, 'vacation', 'Genehmigt', '2027-02-01', '2027-02-05');

    const calendar = await getTeamCalendar(deps, petra, '2027-03');

    expect(calendar.entries).toEqual([
      { id: across, employeeId: lukas.id, start: '2027-02-24', end: '2027-03-03', type: 'vacation', pending: false, halfStart: false, halfEnd: false },
    ]);
  });

  it('zeigt Krankheit Kollegen nur als abwesend, der Leitung und Admins als krank', async () => {
    await absence(lukas.id, 'sick', 'Gemeldet', '2027-03-08', '2027-03-09');
    const type = async (viewer: Actor) => (await getTeamCalendar(deps, viewer, '2027-03')).entries.map((entry) => entry.type);

    expect(await type(petra)).toEqual(['absent']);
    expect(await type(thomas)).toEqual(['sick']);
    expect(await type(admin)).toEqual(['sick']);
    expect(await type(lukas)).toEqual(['sick']);
  });

  it('zeigt Schulungen allen als Schulung und zieht keinen Urlaub ab', async () => {
    await absence(lukas.id, 'training', 'Gemeldet', '2027-03-16', '2027-03-17');

    expect((await getTeamCalendar(deps, petra, '2027-03')).entries.map((entry) => entry.type)).toEqual(['training']);
    const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from bp_absences where kind = 'vacation'`);
    expect(rows[0]!.n).toBe(0);
  });

  it('zeigt offene Anträge nur der Person, ihrer Leitung und Admins', async () => {
    await absence(lukas.id, 'vacation', 'Offen', '2027-03-15', '2027-03-19', true);
    await absence(lukas.id, 'vacation', 'Abgelehnt', '2027-03-22', '2027-03-23');
    const visible = async (viewer: Actor) => (await getTeamCalendar(deps, viewer, '2027-03')).entries;

    expect(await visible(petra)).toEqual([]);
    expect(await visible(thomas)).toMatchObject([{ type: 'vacation', pending: true, halfEnd: true }]);
    expect(await visible(admin)).toHaveLength(1);
    expect(await visible(lukas)).toHaveLength(1);
  });

  it('lehnt einen ungültigen Monat ab', async () => {
    await expect(getTeamCalendar(deps, petra, '2027-13')).rejects.toThrow(DomainError);
  });
});
