import { activeLeadName } from '../db/decisions.js';
import { listAllowances, listVacations, type VacationRow } from '../db/vacations.js';
import { isAdmin, type Actor } from '../domain/actor.js';
import { calcBalance, type Balance, type YearBooking } from '../domain/balance.js';
import { yearOf } from '../domain/dates.js';
import { sumDays, weigh } from '../domain/vacation-days.js';
import type { Deps } from './deps.js';

export interface MyVacation {
  /** Urlaubskonto für das laufende und das folgende Jahr, soweit ein Anspruch hinterlegt ist. */
  balances: Balance[];
  requests: (Omit<VacationRow, 'bookedDates'> & { days: number })[];
  /** Wer über die Anträge entscheidet: Name der Teamleitung, sonst „ein Admin“; bei Admins „ein anderer Admin“. */
  approver: string;
}

export async function getMyVacation(deps: Deps, actor: Actor): Promise<MyVacation> {
  const today = deps.today();
  const thisYear = yearOf(today);
  const [vacations, allowances, lead] = await Promise.all([
    listVacations(deps.db, actor.id),
    listAllowances(deps.db, actor.id, [thisYear, thisYear + 1]),
    isAdmin(actor) ? Promise.resolve(null) : activeLeadName(deps.db, actor.teamId, actor.id),
  ]);

  const counted: YearBooking[] = vacations.flatMap((vacation) =>
    vacation.status === 'Offen' || vacation.status === 'Genehmigt'
      ? weigh(vacation.bookedDates, vacation.halfStart, vacation.halfEnd).map((item) => ({ ...item, status: vacation.status as YearBooking['status'] }))
      : [],
  );

  return {
    balances: allowances.map((allowance) =>
      calcBalance(allowance, counted.filter((item) => yearOf(item.day) === allowance.year), today),
    ),
    requests: vacations.map(({ bookedDates, ...vacation }) => ({
      ...vacation,
      days: sumDays(weigh(bookedDates, vacation.halfStart, vacation.halfEnd)),
    })),
    approver: lead ?? (isAdmin(actor) ? 'ein anderer Admin' : 'ein Admin'),
  };
}
