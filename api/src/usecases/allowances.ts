import { deleteAllowanceRow, employeeExists, listAllAllowances, lockActiveEmployee, upsertAllowance } from '../db/allowances.js';
import { transaction, type Queryable } from '../db/pool.js';
import { listVacations } from '../db/vacations.js';
import { isAdmin, type Actor } from '../domain/actor.js';
import { allowanceProblem, reduceBlockedReason, suggestedCarry } from '../domain/allowance-admin.js';
import { calcBalance, type Allowance, type Balance, type YearBooking } from '../domain/balance.js';
import { yearOf, type IsoDate } from '../domain/dates.js';
import { DomainError } from '../domain/errors.js';
import { sumDays, weigh } from '../domain/vacation-days.js';
import { audit, type Deps } from './deps.js';

export interface AllowanceYear extends Balance {
  /** Offene und genehmigte Urlaubstage des Jahres; darunter darf das Kontingent nicht fallen. */
  bookedDays: number;
  /** Rest des Vorjahres als Vorschlag für den Übertrag; null ohne Vorjahr. */
  suggestedCarry: number | null;
}

export interface UserAllowances {
  years: AllowanceYear[];
  /** Vorschlag für das nächste anzulegende Jahr. */
  next: Allowance;
}

export interface AllowanceInput {
  days: number;
  carry: number;
  carryUntil: IsoDate;
}

function requireAdmin(actor: Actor): void {
  if (!isAdmin(actor)) throw new DomainError('forbidden', 'Urlaubskontingente pflegen nur Admins.');
}

const personNotFound = () => new DomainError('not_found', 'Diese Person gibt es nicht (mehr).');

/** Offene und genehmigte Urlaubstage der Person, nach Tag gewichtet. */
async function countedDays(db: Queryable, employeeId: string): Promise<YearBooking[]> {
  const vacations = await listVacations(db, employeeId, true);
  return vacations.flatMap((vacation) =>
    weigh(vacation.bookedDates, vacation.halfStart, vacation.halfEnd).map((item) => ({
      ...item,
      status: vacation.status as YearBooking['status'],
    })),
  );
}

const inYear = (items: YearBooking[], year: number) => items.filter((item) => yearOf(item.day) === year);

export async function listUserAllowances(deps: Deps, actor: Actor, employeeId: string): Promise<UserAllowances> {
  requireAdmin(actor);
  if (!(await employeeExists(deps.db, employeeId))) throw personNotFound();
  const [allowances, items] = await Promise.all([listAllAllowances(deps.db, employeeId), countedDays(deps.db, employeeId)]);
  const today = deps.today();
  const carryFrom = (year: number) => {
    const previous = allowances.find((allowance) => allowance.year === year - 1);
    return previous ? suggestedCarry(previous, inYear(items, previous.year)) : null;
  };

  const years = allowances.map((allowance) => ({
    ...calcBalance(allowance, inYear(items, allowance.year), today),
    bookedDays: sumDays(inYear(items, allowance.year)),
    suggestedCarry: carryFrom(allowance.year),
  }));

  const latest = allowances[0];
  const nextYear = latest ? latest.year + 1 : yearOf(today);
  return {
    years,
    next: { year: nextYear, days: latest?.days ?? 0, carry: carryFrom(nextYear) ?? 0, carryUntil: `${nextYear}-03-31` },
  };
}

export async function saveAllowance(deps: Deps, actor: Actor, employeeId: string, year: number, input: AllowanceInput): Promise<void> {
  requireAdmin(actor);
  const allowance: Allowance = { year, ...input };
  const problem = allowanceProblem(allowance);
  if (problem) throw new DomainError('validation', problem);

  await transaction(deps.db, async (tx) => {
    if (!(await lockActiveEmployee(tx, employeeId))) throw personNotFound();
    const blocked = reduceBlockedReason(allowance, inYear(await countedDays(tx, employeeId), year));
    if (blocked) throw new DomainError('conflict', blocked);
    await upsertAllowance(tx, employeeId, allowance);
    await audit(tx, actor.id, 'allowance.save', employeeId);
  });
}

export async function deleteAllowance(deps: Deps, actor: Actor, employeeId: string, year: number): Promise<void> {
  requireAdmin(actor);
  await transaction(deps.db, async (tx) => {
    if (!(await lockActiveEmployee(tx, employeeId))) throw personNotFound();
    if (inYear(await countedDays(tx, employeeId), year).length > 0) {
      throw new DomainError('conflict', `Für ${year} gibt es offenen oder genehmigten Urlaub. Das Kontingent bleibt deshalb stehen.`);
    }
    if (!(await deleteAllowanceRow(tx, employeeId, year))) {
      throw new DomainError('not_found', `Für ${year} ist kein Kontingent hinterlegt.`);
    }
    await audit(tx, actor.id, 'allowance.delete', employeeId);
  });
}
