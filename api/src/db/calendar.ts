import type { CalendarAbsence } from '../domain/calendar.js';
import type { IsoDate } from '../domain/dates.js';
import type { Holiday } from '../domain/holidays.js';
import type { Queryable } from './pool.js';

export interface CalendarPerson {
  id: string;
  name: string;
  teamId: string;
  /** Regelmäßige Arbeitstage, 1 = Montag … 7 = Sonntag. */
  workdays: number[];
}

/** Teams, die mindestens eine aktive Person haben, nach Name. */
export async function listCalendarTeams(db: Queryable): Promise<{ id: string; name: string }[]> {
  const { rows } = await db.query<{ id: string; name: string }>(
    `select t.id, t.name from public.bp_teams t
      where exists (select 1 from public.bp_employees e where e.team_id = t.id and e.active and e.deleted_at is null)
      order by t.name`,
  );
  return rows;
}

/** Aktive, nicht gelöschte Personen, nach Team und Name sortiert. */
export async function listCalendarPeople(db: Queryable): Promise<CalendarPerson[]> {
  const { rows } = await db.query<CalendarPerson>(
    `select e.id, e.firstname || ' ' || e.lastname as name, e.team_id as "teamId", e.workdays
       from public.bp_employees e join public.bp_teams t on t.id = e.team_id
      where e.active and e.deleted_at is null
      order by t.name, e.lastname, e.firstname, e.id`,
  );
  return rows;
}

/** Abwesenheiten aktiver Personen, die den Zeitraum berühren; die Sichtbarkeit prüft die Domäne. */
export async function listCalendarAbsences(db: Queryable, start: IsoDate, end: IsoDate): Promise<CalendarAbsence[]> {
  const { rows } = await db.query<CalendarAbsence>(
    `select a.id, a.employee_id as "employeeId", e.team_id as "teamId", a.kind, a.status,
            to_char(a.start_date, 'YYYY-MM-DD') as "start", to_char(a.end_date, 'YYYY-MM-DD') as "end",
            a.half_start as "halfStart", a.half_end as "halfEnd"
       from public.bp_absences a join public.bp_employees e on e.id = a.employee_id
      where e.active and e.deleted_at is null
        and a.start_date <= $2 and a.end_date >= $1
        and a.status in ('Offen', 'Genehmigt', 'Gemeldet')
      order by a.start_date, a.id`,
    [start, end],
  );
  return rows;
}

export async function listHolidaysBetween(db: Queryable, start: IsoDate, end: IsoDate): Promise<Holiday[]> {
  const { rows } = await db.query<Holiday>(
    `select to_char(day, 'YYYY-MM-DD') as day, name from public.bp_holidays where day between $1 and $2 order by day`,
    [start, end],
  );
  return rows;
}

/** Eigene Abwesenheiten einer Person, die den Zeitraum berühren (offen, genehmigt, gemeldet). */
export async function listOwnAbsences(db: Queryable, employeeId: string, start: IsoDate, end: IsoDate): Promise<CalendarAbsence[]> {
  const { rows } = await db.query<CalendarAbsence>(
    `select a.id, a.employee_id as "employeeId", e.team_id as "teamId", a.kind, a.status,
            to_char(a.start_date, 'YYYY-MM-DD') as "start", to_char(a.end_date, 'YYYY-MM-DD') as "end",
            a.half_start as "halfStart", a.half_end as "halfEnd"
       from public.bp_absences a join public.bp_employees e on e.id = a.employee_id
      where a.employee_id = $1 and a.start_date <= $3 and a.end_date >= $2
        and a.status in ('Offen', 'Genehmigt', 'Gemeldet')
      order by a.start_date, a.id`,
    [employeeId, start, end],
  );
  return rows;
}

export async function workdaysOf(db: Queryable, employeeId: string): Promise<number[]> {
  const { rows } = await db.query<{ workdays: number[] }>('select workdays from public.bp_employees where id = $1', [employeeId]);
  return rows[0]?.workdays ?? [1, 2, 3, 4, 5];
}
