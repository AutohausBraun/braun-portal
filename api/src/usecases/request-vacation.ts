import { transaction } from '../db/pool.js';
import { listAllowances, listVacations } from '../db/vacations.js';
import { canRequestVacationFor, type Actor } from '../domain/actor.js';
import { exceedsAllowance } from '../domain/balance.js';
import { yearOf, type IsoDate } from '../domain/dates.js';
import { DomainError } from '../domain/errors.js';
import { bookedDates, bookings, sumDays, weigh } from '../domain/vacation-days.js';
import { audit, type Deps } from './deps.js';
import { notifyVacation, sendMails } from './notify.js';

export interface VacationRequest {
  employeeId: string;
  start: IsoDate;
  end: IsoDate;
  halfStart: boolean;
  halfEnd: boolean;
  note: string;
  /** Vom Absender erzeugt: Wird dieselbe Anfrage zweimal gesendet, entsteht nur ein Antrag. */
  requestKey: string;
}

export async function requestVacation(deps: Deps, actor: Actor, input: VacationRequest): Promise<{ id: string; days: number }> {
  if (!canRequestVacationFor(actor, input.employeeId)) {
    throw new DomainError('forbidden', 'Urlaub kann nur für die eigene Person beantragt werden.');
  }
  if (input.note.length > 500) throw new DomainError('validation', 'Die Notiz darf höchstens 500 Zeichen lang sein.');

  const result = await transaction(deps.db, async (tx) => {
    // Die Sperre auf der Person verhindert, dass zwei gleichzeitige Anträge das Konto überziehen.
    const employee = (
      await tx.query<{ active: boolean; workdays: number[] }>(
        'select active, workdays from public.bp_employees where id = $1 for update',
        [input.employeeId],
      )
    ).rows[0];
    if (!employee) throw new DomainError('not_found', 'Die Person wurde nicht gefunden.');
    if (!employee.active) throw new DomainError('conflict', 'Für deaktivierte Personen kann kein Urlaub beantragt werden.');

    const repeated = (
      await tx.query<{ id: string; employeeId: string; booked: IsoDate[]; halfStart: boolean; halfEnd: boolean }>(
        `select id, employee_id as "employeeId", booked_dates::text[] as booked, half_start as "halfStart", half_end as "halfEnd"
           from public.bp_absences where request_key = $1`,
        [input.requestKey],
      )
    ).rows[0];
    if (repeated) {
      if (repeated.employeeId !== input.employeeId) throw new DomainError('conflict', 'Diese Anfrage wurde bereits verwendet.');
      return { id: repeated.id, days: sumDays(weigh(repeated.booked, repeated.halfStart, repeated.halfEnd)), mails: [] };
    }

    const years = [...new Set([yearOf(input.start), yearOf(input.end)])];
    if (years.length === 2 && years[1]! - years[0]! > 1) years.splice(1, 0, years[0]! + 1);
    const confirmed = (await tx.query<{ year: number }>('select year from public.bp_calendar_years where year = any($1::int[]) for share', [years])).rows;
    const missingYear = years.find((year) => !confirmed.some((row) => row.year === year));
    if (missingYear) throw new DomainError('conflict', `Der Feiertagskalender für ${missingYear} ist noch nicht bestätigt.`);

    const holidays = (
      await tx.query<{ day: IsoDate }>('select day from public.bp_holidays where day between $1 and $2', [input.start, input.end])
    ).rows.map((row) => row.day);
    const booked = bookedDates(input.start, input.end, employee.workdays, holidays);
    const requested = bookings(input, booked);

    const others = await listVacations(tx, input.employeeId, true);
    if (others.some((other) => other.start <= input.end && other.end >= input.start)) {
      throw new DomainError('conflict', 'In diesem Zeitraum gibt es bereits einen Urlaubsantrag.');
    }

    const allowances = await listAllowances(tx, input.employeeId, years);
    const existing = others.flatMap((other) => weigh(other.bookedDates, other.halfStart, other.halfEnd));
    for (const year of years) {
      const inYear = [...existing, ...requested].filter((item) => yearOf(item.day) === year);
      if (inYear.length === 0) continue;
      const allowance = allowances.find((row) => row.year === year);
      if (!allowance) throw new DomainError('conflict', `Für ${year} ist noch kein Urlaubsanspruch hinterlegt.`);
      if (exceedsAllowance(allowance, inYear)) throw new DomainError('conflict', `Der Resturlaub für ${year} reicht nicht aus.`);
    }

    const { rows } = await tx.query<{ id: string }>(
      `insert into public.bp_absences
         (employee_id, kind, start_date, end_date, status, note, booked_dates, half_start, half_end, request_key, created_by)
       values ($1, 'vacation', $2, $3, 'Offen', $4, $5::date[], $6, $7, $8, $9) returning id`,
      [input.employeeId, input.start, input.end, input.note.trim(), booked, input.halfStart, input.halfEnd, input.requestKey, actor.id],
    );
    const id = rows[0]!.id;
    await audit(tx, actor.id, 'vacation.request', id);
    const mails = await notifyVacation(deps, tx, 'vacation.request', id, actor, input.note);
    return { id, days: sumDays(requested), mails };
  });
  await sendMails(deps, result.mails);
  return { id: result.id, days: result.days };
}
