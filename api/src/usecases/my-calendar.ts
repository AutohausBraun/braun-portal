import type { Actor } from '../domain/actor.js';
import { calendarEntry, checkYear, yearTotals, type CalendarEntry, type YearTotals } from '../domain/calendar.js';
import type { IsoDate } from '../domain/dates.js';
import type { Holiday } from '../domain/holidays.js';
import { listHolidaysBetween, listOwnAbsences, workdaysOf } from '../db/calendar.js';
import { isConfirmed } from '../db/holidays.js';
import type { Balance } from '../domain/balance.js';
import type { Deps } from './deps.js';
import { getMyVacation } from './get-my-vacation.js';

export interface MyCalendar {
  year: number;
  today: IsoDate;
  /** Feiertage sind erst verlässlich, wenn ein Admin das Jahr bestätigt hat. */
  confirmed: boolean;
  workdays: number[];
  holidays: Holiday[];
  entries: CalendarEntry[];
  totals: YearTotals;
  /** Urlaubskonto des Jahres (nur laufendes und folgendes Jahr, soweit ein Anspruch hinterlegt ist). */
  balance: Balance | null;
}

/** Jahresansicht der eigenen Abwesenheiten: Urlaub (auch beantragt), Krankheit, Schulung. */
export async function getMyCalendar(deps: Deps, actor: Actor, year: number): Promise<MyCalendar> {
  checkYear(year);
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;
  const [holidays, absences, workdays, confirmed, vacation] = await Promise.all([
    listHolidaysBetween(deps.db, start, end),
    listOwnAbsences(deps.db, actor.id, start, end),
    workdaysOf(deps.db, actor.id),
    isConfirmed(deps.db, year),
    getMyVacation(deps, actor),
  ]);
  const entries = absences.map((absence) => calendarEntry(actor, absence)).filter((entry) => entry !== null);
  return {
    year,
    today: deps.today(),
    confirmed,
    workdays,
    holidays,
    entries,
    totals: yearTotals(year, entries, workdays, holidays.map((holiday) => holiday.day)),
    balance: vacation.balances.find((balance) => balance.year === year) ?? null,
  };
}
