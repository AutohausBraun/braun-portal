import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import type { Deps } from '../../src/usecases/deps.js';
import { getMyCalendar } from '../../src/usecases/my-calendar.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { confirmYear, createEmployee, createTeam, resetData, setAllowance, testPool } from '../helpers/db.js';

const db = testPool();
const deps: Deps = { db, today: () => '2027-03-10' };
afterAll(() => db.end());

let lukas: Actor;
let petra: Actor;

async function absence(employeeId: string, kind: string, status: string, start: string, end: string) {
  await db.query(
    `insert into bp_absences(employee_id, kind, status, start_date, end_date, request_key) values ($1, $2, $3, $4, $5, gen_random_uuid())`,
    [employeeId, kind, status, start, end],
  );
}

beforeEach(async () => {
  await resetData(db);
  await confirmYear(db, 2027, ['2027-01-01', '2027-03-26']);
  const team = await createTeam(db, 'Werkstatt');
  lukas = await resolveActor(deps, (await createEmployee(db, { teamId: team, firstname: 'Lukas', workdays: [1, 2, 3, 4] })).authUserId!);
  petra = await resolveActor(deps, (await createEmployee(db, { teamId: team, firstname: 'Petra' })).authUserId!);
});

describe('Mein Kalender', () => {
  it('zeigt die eigenen Abwesenheiten des Jahres mit Art, offene Anträge und Summen', async () => {
    await absence(lukas.id, 'vacation', 'Genehmigt', '2027-03-08', '2027-03-11');
    await absence(lukas.id, 'vacation', 'Offen', '2027-05-03', '2027-05-04');
    await absence(lukas.id, 'sick', 'Gemeldet', '2027-02-01', '2027-02-02');
    await absence(lukas.id, 'vacation', 'Abgelehnt', '2027-06-01', '2027-06-02');
    await absence(lukas.id, 'vacation', 'Genehmigt', '2026-12-21', '2026-12-23');
    await absence(petra.id, 'vacation', 'Genehmigt', '2027-03-08', '2027-03-11');

    const calendar = await getMyCalendar(deps, lukas, 2027);

    expect(calendar).toMatchObject({ year: 2027, today: '2027-03-10', workdays: [1, 2, 3, 4], confirmed: true });
    expect(calendar.holidays.map((holiday) => holiday.day)).toEqual(['2027-01-01', '2027-03-26']);
    expect(calendar.entries.map((entry) => [entry.type, entry.start, entry.pending])).toEqual([
      ['sick', '2027-02-01', false], ['vacation', '2027-03-08', false], ['vacation', '2027-05-03', true],
    ]);
    expect(calendar.totals).toEqual({ vacation: 4, requested: 2, sick: 2, training: 0 });
  });

  it('liefert den noch verfügbaren Urlaub des Jahres, sonst null', async () => {
    await setAllowance(db, lukas.id, 2027, 30);
    await db.query(
      `insert into bp_absences(employee_id, kind, status, start_date, end_date, booked_dates, request_key)
       values ($1, 'vacation', 'Genehmigt', '2027-03-08', '2027-03-09', array['2027-03-08','2027-03-09']::date[], gen_random_uuid()),
              ($1, 'vacation', 'Offen', '2027-05-03', '2027-05-03', array['2027-05-03']::date[], gen_random_uuid())`,
      [lukas.id],
    );
    expect((await getMyCalendar(deps, lukas, 2027)).balance).toMatchObject({ year: 2027, entitlement: 30, approved: 2, pending: 1, remaining: 27 });
    expect((await getMyCalendar(deps, lukas, 2028)).balance).toBeNull();
  });

  it('meldet, wenn das Jahr noch nicht bestätigt ist', async () => {
    expect((await getMyCalendar(deps, lukas, 2028)).confirmed).toBe(false);
  });

  it('lehnt unsinnige Jahre ab', async () => {
    await expect(getMyCalendar(deps, lukas, 1999)).rejects.toMatchObject({ kind: 'validation' });
  });
});
