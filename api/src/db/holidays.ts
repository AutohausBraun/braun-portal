import type { Holiday } from '../domain/holidays.js';
import type { Queryable } from './pool.js';

export async function listHolidays(db: Queryable, year: number): Promise<Holiday[]> {
  const { rows } = await db.query<Holiday>(
    `select day, name from public.bp_holidays where extract(year from day) = $1 order by day`,
    [year],
  );
  return rows;
}

/** Sperrt das Jahr gegen gleichzeitiges Bestätigen; liefert, ob es bestätigt ist. */
export async function lockCalendarYear(tx: Queryable, year: number): Promise<boolean> {
  // Ein Sperrschlüssel je Jahr, auch wenn es die Zeile (noch) nicht gibt.
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`bp_calendar_year_${year}`]);
  const { rowCount } = await tx.query('select year from public.bp_calendar_years where year = $1', [year]);
  return (rowCount ?? 0) > 0;
}

export async function isConfirmed(db: Queryable, year: number): Promise<boolean> {
  const { rowCount } = await db.query('select year from public.bp_calendar_years where year = $1', [year]);
  return (rowCount ?? 0) > 0;
}

/** Legt fehlende Feiertage an; vorhandene Tage behalten ihren Namen. Gibt die Zahl der neuen zurück. */
export async function insertMissingHolidays(tx: Queryable, holidays: Holiday[]): Promise<number> {
  let added = 0;
  for (const holiday of holidays) {
    const { rowCount } = await tx.query(
      'insert into public.bp_holidays(day, name) values ($1, $2) on conflict (day) do nothing',
      [holiday.day, holiday.name],
    );
    added += rowCount ?? 0;
  }
  return added;
}

export async function insertHoliday(tx: Queryable, holiday: Holiday): Promise<void> {
  await tx.query('insert into public.bp_holidays(day, name) values ($1, $2)', [holiday.day, holiday.name]);
}

export async function deleteHolidayRow(tx: Queryable, day: string): Promise<boolean> {
  const { rowCount } = await tx.query('delete from public.bp_holidays where day = $1', [day]);
  return (rowCount ?? 0) > 0;
}

export async function insertCalendarYear(tx: Queryable, year: number, region: string): Promise<void> {
  await tx.query('insert into public.bp_calendar_years(year, region) values ($1, $2)', [year, region]);
}

export async function deleteCalendarYear(tx: Queryable, year: number): Promise<void> {
  await tx.query('delete from public.bp_calendar_years where year = $1', [year]);
}

/** Offene und genehmigte Urlaubsanträge mit mindestens einem Tag im Jahr. */
export async function countVacationsInYear(db: Queryable, year: number): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    `select count(*)::int as count from public.bp_absences
      where kind = 'vacation' and status in ('Offen', 'Genehmigt')
        and exists (select 1 from unnest(booked_dates) as d where extract(year from d) = $1)`,
    [year],
  );
  return rows[0]?.count ?? 0;
}

/** Bestätigte Jahre unter den genannten. */
export async function confirmedYears(db: Queryable, years: number[]): Promise<number[]> {
  const { rows } = await db.query<{ year: number }>('select year from public.bp_calendar_years where year = any($1)', [years]);
  return rows.map((row) => row.year);
}
