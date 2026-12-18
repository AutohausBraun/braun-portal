import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import {
  addHoliday, confirmCalendarYear, deleteHoliday, getCalendarYear, importHolidays, unconfirmCalendarYear,
  type HolidayDeps, type HolidaySource,
} from '../../src/usecases/holidays.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { createEmployee, createTeam, resetData, testPool } from '../helpers/db.js';

const db = testPool();
afterAll(() => db.end());

const OFFICIAL = [
  { day: '2027-01-01', name: 'Neujahr' },
  { day: '2027-12-25', name: '1. Weihnachtstag' },
];

let source: HolidaySource;
let deps: HolidayDeps;
let admin: Actor;
let employee: Actor;
let employeeId: string;

beforeEach(async () => {
  await resetData(db);
  source = async () => OFFICIAL;
  deps = { db, today: () => '2026-12-18', holidaySource: (year) => source(year) };
  const teamId = await createTeam(db);
  admin = await resolveActor(deps, (await createEmployee(db, { teamId, role: 'admin' })).authUserId!);
  const person = await createEmployee(db, { teamId });
  employeeId = person.id;
  employee = await resolveActor(deps, person.authUserId!);
});

const actions = async () => (await db.query<{ action: string }>('select action from bp_audit order by id')).rows.map((r) => r.action);

describe('Kalenderjahr ansehen', () => {
  it('zeigt Feiertage und ob das Jahr bestätigt ist', async () => {
    await db.query(`insert into bp_holidays(day, name) values ('2027-12-24', 'Heiligabend'), ('2026-12-25', 'Alt')`);
    expect(await getCalendarYear(deps, admin, 2027)).toEqual({
      year: 2027,
      confirmed: false,
      holidays: [{ day: '2027-12-24', name: 'Heiligabend' }],
    });
  });

  it('ist Admins vorbehalten', async () => {
    await expect(getCalendarYear(deps, employee, 2027)).rejects.toMatchObject({ kind: 'forbidden' });
  });
});

describe('Feiertage laden', () => {
  it('übernimmt die gesetzlichen Feiertage und lässt eigene stehen', async () => {
    await addHoliday(deps, admin, { day: '2027-12-24', name: 'Heiligabend' });
    await db.query(`insert into bp_holidays(day, name) values ('2027-01-01', 'Neujahr (eigener Name)')`);

    expect(await importHolidays(deps, admin, 2027)).toEqual({ added: 1 });
    const { holidays } = await getCalendarYear(deps, admin, 2027);
    expect(holidays.map((h) => h.name)).toEqual(['Neujahr (eigener Name)', 'Heiligabend', '1. Weihnachtstag']);
    expect(await actions()).toEqual(['holiday.create', 'holiday.import']);
  });

  it('meldet, wenn der Feiertagsdienst nicht antwortet', async () => {
    source = async () => {
      throw new Error('Zeitüberschreitung');
    };
    await expect(importHolidays(deps, admin, 2027)).rejects.toMatchObject({ kind: 'unavailable' });
  });

  it('sagt, wenn der Dienst für das Jahr noch keine Feiertage kennt', async () => {
    source = async () => [];
    await expect(importHolidays(deps, admin, 2031)).rejects.toMatchObject({
      kind: 'not_found',
      message: 'Für 2031 kennt der Feiertagsdienst noch keine Feiertage. Bitte von Hand eintragen.',
    });
  });

  it('nimmt nur Tage aus dem angefragten Jahr', async () => {
    source = async () => [...OFFICIAL, { day: '2028-01-01', name: 'Neujahr' }];
    expect(await importHolidays(deps, admin, 2027)).toEqual({ added: 2 });
  });
});

describe('Feiertage pflegen', () => {
  it('trägt einen Tag ein und löscht ihn wieder', async () => {
    await addHoliday(deps, admin, { day: '2027-12-31', name: '  Silvester ' });
    expect((await getCalendarYear(deps, admin, 2027)).holidays).toEqual([{ day: '2027-12-31', name: 'Silvester' }]);
    await deleteHoliday(deps, admin, '2027-12-31');
    expect((await getCalendarYear(deps, admin, 2027)).holidays).toEqual([]);
    expect(await actions()).toEqual(['holiday.create', 'holiday.delete']);
  });

  it('prüft Eingaben und doppelte Tage', async () => {
    await expect(addHoliday(deps, admin, { day: '2027-12-31', name: '' })).rejects.toMatchObject({ kind: 'validation' });
    await addHoliday(deps, admin, { day: '2027-12-31', name: 'Silvester' });
    await expect(addHoliday(deps, admin, { day: '2027-12-31', name: 'Nochmal' })).rejects.toMatchObject({ kind: 'conflict' });
    await expect(deleteHoliday(deps, admin, '2027-11-11')).rejects.toMatchObject({ kind: 'not_found' });
  });

  it('sperrt Änderungen in einem bestätigten Jahr', async () => {
    await importHolidays(deps, admin, 2027);
    await confirmCalendarYear(deps, admin, 2027);
    await expect(addHoliday(deps, admin, { day: '2027-12-31', name: 'Silvester' })).rejects.toMatchObject({ kind: 'conflict' });
    await expect(deleteHoliday(deps, admin, '2027-01-01')).rejects.toMatchObject({ kind: 'conflict' });
    await expect(importHolidays(deps, admin, 2027)).rejects.toMatchObject({ kind: 'conflict' });
  });

  it('ist Admins vorbehalten', async () => {
    await expect(addHoliday(deps, employee, { day: '2027-12-31', name: 'X' })).rejects.toMatchObject({ kind: 'forbidden' });
    await expect(importHolidays(deps, employee, 2027)).rejects.toMatchObject({ kind: 'forbidden' });
  });
});

describe('Kalenderjahr bestätigen', () => {
  it('bestätigt ein Jahr mit Feiertagen und hebt es wieder auf', async () => {
    await importHolidays(deps, admin, 2027);
    await confirmCalendarYear(deps, admin, 2027);
    expect((await getCalendarYear(deps, admin, 2027)).confirmed).toBe(true);
    await expect(confirmCalendarYear(deps, admin, 2027)).rejects.toMatchObject({ kind: 'conflict' });

    await unconfirmCalendarYear(deps, admin, 2027);
    expect((await getCalendarYear(deps, admin, 2027)).confirmed).toBe(false);
    expect(await actions()).toEqual(['holiday.import', 'calendar.confirm', 'calendar.unconfirm']);
  });

  it('bestätigt kein leeres Jahr', async () => {
    await expect(confirmCalendarYear(deps, admin, 2027)).rejects.toMatchObject({ kind: 'validation' });
  });

  it('hebt die Bestätigung nicht auf, solange Urlaub im Jahr verplant ist', async () => {
    await importHolidays(deps, admin, 2027);
    await confirmCalendarYear(deps, admin, 2027);
    await db.query(
      `insert into bp_absences(employee_id, kind, start_date, end_date, status, booked_dates, request_key)
       values ($1, 'vacation', '2027-03-01', '2027-03-01', 'Offen', '{2027-03-01}', gen_random_uuid())`,
      [employeeId],
    );
    await expect(unconfirmCalendarYear(deps, admin, 2027)).rejects.toMatchObject({ kind: 'conflict' });
  });

  it('meldet ein nicht bestätigtes Jahr beim Aufheben', async () => {
    await expect(unconfirmCalendarYear(deps, admin, 2027)).rejects.toMatchObject({ kind: 'not_found' });
  });
});
