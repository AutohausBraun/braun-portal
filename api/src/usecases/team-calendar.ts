import type { Actor } from '../domain/actor.js';
import { calendarEntry, monthRange, type CalendarEntry } from '../domain/calendar.js';
import type { IsoDate } from '../domain/dates.js';
import type { Holiday } from '../domain/holidays.js';
import {
  listCalendarAbsences,
  listCalendarPeople,
  listCalendarTeams,
  listHolidaysBetween,
  type CalendarPerson,
} from '../db/calendar.js';
import type { Deps } from './deps.js';

export interface TeamCalendar {
  month: string;
  start: IsoDate;
  end: IsoDate;
  today: IsoDate;
  holidays: Holiday[];
  teams: { id: string; name: string }[];
  people: CalendarPerson[];
  entries: CalendarEntry[];
}

/** Monatsansicht für alle Angemeldeten; was jemand von einer Abwesenheit sieht, regelt `calendarEntry`. */
export async function getTeamCalendar(deps: Deps, actor: Actor, month: string): Promise<TeamCalendar> {
  const { start, end } = monthRange(month);
  const [holidays, teams, people, absences] = await Promise.all([
    listHolidaysBetween(deps.db, start, end),
    listCalendarTeams(deps.db),
    listCalendarPeople(deps.db),
    listCalendarAbsences(deps.db, start, end),
  ]);
  const entries = absences.map((absence) => calendarEntry(actor, absence)).filter((entry) => entry !== null);
  return { month, start, end, today: deps.today(), holidays, teams, people, entries };
}
