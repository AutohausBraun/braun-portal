import { isAdmin, type Actor } from '../domain/actor.js';
import { calendarEntry, type CalendarEntry } from '../domain/calendar.js';
import { yearOf, type IsoDate } from '../domain/dates.js';
import type { Balance } from '../domain/balance.js';
import type { Holiday } from '../domain/holidays.js';
import { nextDay, weekRange, yearToConfirm } from '../domain/overview.js';
import { listCalendarAbsences, listCalendarPeople, listCalendarTeams, listHolidaysBetween, listOwnAbsences } from '../db/calendar.js';
import { confirmedYears } from '../db/holidays.js';
import { listRequestsToDecide } from './decide-vacation.js';
import type { Deps } from './deps.js';
import { getMyVacation } from './get-my-vacation.js';

/** Abwesenheiten einer Woche (Mo–So), wie der Betrachter sie sehen darf; ohne offene Anträge. */
export interface WeekAbsences {
  week: { start: IsoDate; end: IsoDate };
  holidays: Holiday[];
  /** Personen mit einer Abwesenheit in der Woche, nach Team und Name. */
  people: { id: string; name: string; team: string; workdays: number[] }[];
  entries: CalendarEntry[];
}

/** Die Woche, in der `day` liegt; dieselbe Sichtbarkeit wie im Teamkalender. */
export async function getWeekAbsences(deps: Deps, actor: Actor, day: IsoDate): Promise<WeekAbsences> {
  const week = weekRange(day);
  const [holidays, teams, people, absences] = await Promise.all([
    listHolidaysBetween(deps.db, week.start, week.end),
    listCalendarTeams(deps.db),
    listCalendarPeople(deps.db),
    listCalendarAbsences(deps.db, week.start, week.end),
  ]);
  const entries = absences
    .map((absence) => calendarEntry(actor, absence))
    .filter((entry): entry is CalendarEntry => entry !== null && !entry.pending);
  const teamName = new Map(teams.map((team) => [team.id, team.name]));
  const absent = new Set(entries.map((entry) => entry.employeeId));
  return {
    week,
    holidays,
    people: people
      .filter((person) => absent.has(person.id))
      .map((person) => ({ id: person.id, name: person.name, team: teamName.get(person.teamId) ?? '', workdays: person.workdays })),
    entries,
  };
}

export interface Overview extends WeekAbsences {
  today: IsoDate;
  /** Offene Anträge zum Entscheiden; `null`, wer nicht entscheidet. */
  toDecide: number | null;
  /** Eigene offene Urlaubsanträge. */
  myOpen: number;
  /** Nur für Admins: Kalenderjahr, das noch bestätigt werden sollte. */
  yearToConfirm: number | null;
  /** Urlaubskonto des laufenden Jahres, falls hinterlegt. */
  balance: Balance | null;
  /** Die nächste eigene Abwesenheit, die nach heute beginnt (auch beantragt). */
  next: CalendarEntry | null;
}

/** Startseite: wer heute und diese Woche fehlt, was zu erledigen ist, eigener Resturlaub und nächste Abwesenheit. */
export async function getOverview(deps: Deps, actor: Actor): Promise<Overview> {
  const today = deps.today();
  const year = yearOf(today);
  const tomorrow = nextDay(today);
  const [thisWeek, vacation, decide, confirmed, upcoming] = await Promise.all([
    getWeekAbsences(deps, actor, today),
    getMyVacation(deps, actor),
    listRequestsToDecide(deps, actor),
    isAdmin(actor) ? confirmedYears(deps.db, [year, year + 1]) : Promise.resolve(null),
    listOwnAbsences(deps.db, actor.id, tomorrow, `${year + 1}-12-31`),
  ]);

  return {
    ...thisWeek,
    today,
    toDecide: isAdmin(actor) || actor.leadsTeamIds.length > 0 ? decide.open.length : null,
    myOpen: vacation.requests.filter((request) => request.status === 'Offen').length,
    yearToConfirm: confirmed ? yearToConfirm(today, confirmed) : null,
    balance: vacation.balances.find((balance) => balance.year === year) ?? null,
    next: upcoming
      .filter((absence) => absence.start > today)
      .map((absence) => calendarEntry(actor, absence))
      .find((entry) => entry !== null) ?? null,
  };
}
