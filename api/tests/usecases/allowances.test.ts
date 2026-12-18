import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import { deleteAllowance, listUserAllowances, saveAllowance } from '../../src/usecases/allowances.js';
import type { Deps } from '../../src/usecases/deps.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { createEmployee, createTeam, resetData, setAllowance, testPool } from '../helpers/db.js';

const db = testPool();
afterAll(() => db.end());

let deps: Deps;
let admin: Actor;
let person: string;
let teamId: string;

beforeEach(async () => {
  await resetData(db);
  deps = { db, today: () => '2027-02-01' };
  teamId = await createTeam(db, 'Werkstatt');
  const created = await createEmployee(db, { teamId, role: 'admin' });
  admin = await resolveActor(deps, created.authUserId!);
  person = (await createEmployee(db, { teamId, firstname: 'Erika' })).id;
});

/** Legt einen Urlaub mit den angegebenen gebuchten Tagen direkt an. */
async function vacation(days: string[], status = 'Genehmigt', halfEnd = false) {
  await db.query(
    `insert into bp_absences(employee_id, kind, start_date, end_date, status, booked_dates, half_end, request_key)
     values ($1, 'vacation', $2, $3, $4, $5::date[], $6, gen_random_uuid())`,
    [person, days[0], days.at(-1), status, days, halfEnd],
  );
}

const input = (over = {}) => ({ days: 30, carry: 0, carryUntil: '2027-03-31', ...over });
const actions = async () => (await db.query<{ action: string }>('select action from bp_audit order by id')).rows.map((r) => r.action);

describe('Kontingente auflisten', () => {
  it('ist Admins vorbehalten', async () => {
    const other = await createEmployee(db, { teamId });
    const actor = await resolveActor(deps, other.authUserId!);
    await expect(listUserAllowances(deps, actor, person)).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('zeigt jedes Jahr mit Konto, das neueste zuerst', async () => {
    await setAllowance(db, person, 2026, 28, 0);
    await setAllowance(db, person, 2027, 30, 4);
    await vacation(['2026-08-03', '2026-08-04', '2026-08-05']);
    await vacation(['2027-01-11', '2027-01-12']);
    await vacation(['2027-05-03'], 'Offen');

    const { years } = await listUserAllowances(deps, admin, person);
    expect(years.map((y) => y.year)).toEqual([2027, 2026]);
    expect(years[0]).toMatchObject({
      entitlement: 30, carry: 4, carryUntil: '2027-03-31', approved: 2, pending: 1, remaining: 31, carryRemaining: 2,
      bookedDays: 3, suggestedCarry: 25,
    });
    expect(years[1]).toMatchObject({ entitlement: 28, approved: 3, suggestedCarry: null });
  });

  it('schlägt das nächste Jahr mit Anspruch und Übertrag vor', async () => {
    await setAllowance(db, person, 2027, 30, 0);
    await vacation(['2027-01-11', '2027-01-12'], 'Genehmigt', true);

    const { next } = await listUserAllowances(deps, admin, person);
    expect(next).toEqual({ year: 2028, days: 30, carry: 28.5, carryUntil: '2028-03-31' });
  });

  it('schlägt ohne Konto das laufende Jahr vor', async () => {
    const { years, next } = await listUserAllowances(deps, admin, person);
    expect(years).toEqual([]);
    expect(next).toEqual({ year: 2027, days: 0, carry: 0, carryUntil: '2027-03-31' });
  });

  it('meldet unbekannte und gelöschte Personen', async () => {
    await db.query('update bp_employees set deleted_at = now() where id = $1', [person]);
    await expect(listUserAllowances(deps, admin, person)).rejects.toMatchObject({ kind: 'not_found' });
  });
});

describe('Kontingent speichern', () => {
  it('legt ein Jahr an und ändert es, mit halbem Übertrag', async () => {
    await saveAllowance(deps, admin, person, 2028, input({ days: 28, carry: 3.5, carryUntil: '2028-04-30' }));
    const { years } = await listUserAllowances(deps, admin, person);
    expect(years[0]).toMatchObject({ year: 2028, entitlement: 28, carry: 3.5, carryUntil: '2028-04-30' });

    await saveAllowance(deps, admin, person, 2028, input({ days: 31, carry: 0, carryUntil: '2028-03-31' }));
    expect((await listUserAllowances(deps, admin, person)).years[0]).toMatchObject({ entitlement: 31, carry: 0 });
    expect(await actions()).toEqual(['allowance.save', 'allowance.save']);
  });

  it('prüft die Angaben', async () => {
    await expect(saveAllowance(deps, admin, person, 2027, input({ carryUntil: '2028-03-31' }))).rejects.toMatchObject({ kind: 'validation' });
    await expect(saveAllowance(deps, admin, person, 2027, input({ carry: 0.3 }))).rejects.toMatchObject({ kind: 'validation' });
    await expect(saveAllowance(deps, admin, person, 2019, input({ carryUntil: '2019-03-31' }))).rejects.toMatchObject({ kind: 'validation' });
  });

  it('lässt den Anspruch nicht unter die schon verplanten Tage fallen', async () => {
    await setAllowance(db, person, 2027, 30, 0);
    await vacation(['2027-06-07', '2027-06-08', '2027-06-09']);
    await expect(saveAllowance(deps, admin, person, 2027, input({ days: 2 }))).rejects.toMatchObject({ kind: 'conflict' });
    await saveAllowance(deps, admin, person, 2027, input({ days: 3 }));
    expect(await actions()).toEqual(['allowance.save']);
  });

  it('ist Admins vorbehalten', async () => {
    const other = await createEmployee(db, { teamId });
    const actor = await resolveActor(deps, other.authUserId!);
    await expect(saveAllowance(deps, actor, person, 2027, input())).rejects.toMatchObject({ kind: 'forbidden' });
  });
});

describe('Kontingent löschen', () => {
  it('löscht ein Jahr ohne Urlaub', async () => {
    await setAllowance(db, person, 2030, 30, 0);
    await deleteAllowance(deps, admin, person, 2030);
    expect((await listUserAllowances(deps, admin, person)).years).toEqual([]);
    expect(await actions()).toEqual(['allowance.delete']);
  });

  it('lässt ein Jahr mit offenem oder genehmigtem Urlaub stehen', async () => {
    await setAllowance(db, person, 2027, 30, 0);
    await vacation(['2027-06-07'], 'Offen');
    await expect(deleteAllowance(deps, admin, person, 2027)).rejects.toMatchObject({ kind: 'conflict' });
  });

  it('meldet ein Jahr ohne Kontingent', async () => {
    await expect(deleteAllowance(deps, admin, person, 2027)).rejects.toMatchObject({ kind: 'not_found' });
  });
});
