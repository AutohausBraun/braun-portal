import type { Allowance } from '../domain/balance.js';
import type { IsoDate } from '../domain/dates.js';
import type { Queryable } from './pool.js';

export interface VacationRow {
  id: string;
  start: IsoDate;
  end: IsoDate;
  status: 'Offen' | 'Genehmigt' | 'Abgelehnt' | 'Storniert';
  halfStart: boolean;
  halfEnd: boolean;
  bookedDates: IsoDate[];
  note: string;
  decisionNote: string;
  /** Wer entschieden oder zurückgezogen hat. */
  decidedBy: string | null;
  /** Storniert von jemand anderem (Leitung oder Admin), nicht von der Person selbst zurückgezogen. */
  cancelled: boolean;
}

const COLUMNS = `id, start_date as "start", end_date as "end", status, half_start as "halfStart",
  half_end as "halfEnd", booked_dates::text[] as "bookedDates", note, decision_note as "decisionNote",
  (select d.firstname || ' ' || d.lastname from public.bp_employees d where d.id = decided_by) as "decidedBy",
  (status = 'Storniert' and decided_by is distinct from employee_id) as cancelled`;

export async function listVacations(db: Queryable, employeeId: string, onlyActive = false): Promise<VacationRow[]> {
  const { rows } = await db.query<VacationRow>(
    `select ${COLUMNS} from public.bp_absences
      where employee_id = $1 and kind = 'vacation' ${onlyActive ? `and status in ('Offen', 'Genehmigt')` : ''}
      order by start_date desc`,
    [employeeId],
  );
  return rows;
}

export async function listAllowances(db: Queryable, employeeId: string, years: number[]): Promise<Allowance[]> {
  const { rows } = await db.query<Allowance>(
    `select year, days, carry::float8 as carry, carry_until::text as "carryUntil" from public.bp_allowances
      where employee_id = $1 and year = any($2::int[]) order by year`,
    [employeeId, years],
  );
  return rows;
}
