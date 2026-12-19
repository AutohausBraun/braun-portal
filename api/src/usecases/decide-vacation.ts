import { listDecisionRows, listTeamAbsences, lockVacation, setVacationStatus, type DecisionRow } from '../db/decisions.js';
import { transaction } from '../db/pool.js';
import { isAdmin, type Actor } from '../domain/actor.js';
import { canDecide, cancelProblem, decisionProblem, overlappingNames, type Decision } from '../domain/approval.js';
import { DomainError } from '../domain/errors.js';
import { sumDays, weigh } from '../domain/vacation-days.js';
import { audit, type Deps } from './deps.js';
import { notifyVacation, sendMails } from './notify.js';

export interface DecisionItem extends Omit<DecisionRow, 'bookedDates' | 'employeeId' | 'employeeName' | 'teamId'> {
  employee: { id: string; name: string };
  days: number;
  /** Wer aus dem Team im selben Zeitraum schon fehlt; nur bei offenen Anträgen. */
  overlaps: string[];
}

export interface RequestsToDecide {
  open: DecisionItem[];
  /** Genehmigt und noch nicht begonnen: lässt sich stornieren. */
  upcoming: DecisionItem[];
  /** In den letzten 60 Tagen entschieden oder storniert. */
  decided: DecisionItem[];
}

/** Offene Anträge, über die die Person entscheiden darf, kommender genehmigter Urlaub und die letzten Entscheidungen. */
export async function listRequestsToDecide(deps: Deps, actor: Actor): Promise<RequestsToDecide> {
  if (!isAdmin(actor) && actor.leadsTeamIds.length === 0) return { open: [], upcoming: [], decided: [] };
  const today = deps.today();
  const rows = await listDecisionRows(deps.db, actor.id, isAdmin(actor) ? null : actor.leadsTeamIds, today);

  const open = rows.filter((row) => row.status === 'Offen');
  const absences = open.length === 0 ? [] : await listTeamAbsences(
    deps.db,
    [...new Set(open.map((row) => row.teamId))],
    open.reduce((min, row) => (row.start < min ? row.start : min), open[0]!.start),
    open.reduce((max, row) => (row.end > max ? row.end : max), open[0]!.end),
  );

  const toItem = ({ bookedDates, employeeId, employeeName, teamId, ...row }: DecisionRow): DecisionItem => ({
    ...row,
    employee: { id: employeeId, name: employeeName },
    days: sumDays(weigh(bookedDates, row.halfStart, row.halfEnd)),
    overlaps: row.status === 'Offen' ? overlappingNames({ employeeId, teamId, start: row.start, end: row.end }, absences) : [],
  });

  const isUpcoming = (row: DecisionRow) => row.status === 'Genehmigt' && row.start > today;
  return {
    open: open.map(toItem),
    upcoming: rows.filter(isUpcoming).map(toItem),
    decided: rows
      .filter((row) => row.status !== 'Offen' && !isUpcoming(row))
      .sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''))
      .map(toItem),
  };
}

export async function decideVacation(
  deps: Deps,
  actor: Actor,
  id: string,
  input: { decision: Decision; note: string },
): Promise<void> {
  const problem = decisionProblem(input.decision, input.note);
  if (problem) throw new DomainError('validation', problem);

  const mails = await transaction(deps.db, async (tx) => {
    const vacation = await lockVacation(tx, id);
    if (!vacation) throw new DomainError('not_found', 'Diesen Antrag gibt es nicht.');
    if (vacation.employeeId === actor.id) throw new DomainError('forbidden', 'Über den eigenen Antrag entscheidet jemand anderes.');
    if (!canDecide(actor, { id: vacation.employeeId, teamId: vacation.teamId, role: vacation.role })) {
      throw new DomainError('forbidden', vacation.role === 'admin' ? 'Über Anträge von Admins entscheidet ein anderer Admin.' : 'Über diesen Antrag entscheiden die Teamleitung oder ein Admin.');
    }
    if (vacation.status !== 'Offen') throw new DomainError('conflict', 'Dieser Antrag ist schon entschieden oder zurückgezogen.');

    await setVacationStatus(tx, id, input.decision, actor.id, input.note.trim());
    const action = input.decision === 'Genehmigt' ? 'vacation.approve' : 'vacation.reject';
    await audit(tx, actor.id, action, id);
    return notifyVacation(deps, tx, action, id, actor, input.note.trim());
  });
  await sendMails(deps, mails);
}

/** Die Person zieht ihren eigenen, noch offenen Antrag zurück. */
export async function withdrawVacation(deps: Deps, actor: Actor, id: string): Promise<void> {
  const mails = await transaction(deps.db, async (tx) => {
    const vacation = await lockVacation(tx, id);
    if (!vacation) throw new DomainError('not_found', 'Diesen Antrag gibt es nicht.');
    if (vacation.employeeId !== actor.id) throw new DomainError('forbidden', 'Zurückziehen kann nur, wer den Urlaub beantragt hat.');
    if (vacation.status !== 'Offen') {
      throw new DomainError('conflict', 'Nur offene Anträge lassen sich zurückziehen. Für genehmigten Urlaub bitte die Teamleitung ansprechen.');
    }
    await setVacationStatus(tx, id, 'Storniert', actor.id, '');
    await audit(tx, actor.id, 'vacation.withdraw', id);
    return notifyVacation(deps, tx, 'vacation.withdraw', id, actor, '');
  });
  await sendMails(deps, mails);
}

/**
 * Teamleitung oder Admin storniert genehmigten Urlaub, solange er nicht begonnen hat (sonst stimmte das Konto nicht).
 * Es gilt dieselbe Freigaberegel wie beim Entscheiden; ein Grund ist Pflicht.
 */
export async function cancelVacation(deps: Deps, actor: Actor, id: string, input: { note: string }): Promise<void> {
  const problem = cancelProblem(input.note);
  if (problem) throw new DomainError('validation', problem);

  const mails = await transaction(deps.db, async (tx) => {
    const vacation = await lockVacation(tx, id);
    if (!vacation) throw new DomainError('not_found', 'Diesen Antrag gibt es nicht.');
    if (vacation.employeeId === actor.id) {
      throw new DomainError('forbidden', 'Den eigenen genehmigten Urlaub storniert die Teamleitung oder ein Admin.');
    }
    if (!canDecide(actor, { id: vacation.employeeId, teamId: vacation.teamId, role: vacation.role })) {
      throw new DomainError('forbidden', vacation.role === 'admin' ? 'Urlaub von Admins storniert ein anderer Admin.' : 'Stornieren können die Teamleitung oder ein Admin.');
    }
    if (vacation.status !== 'Genehmigt') throw new DomainError('conflict', 'Nur genehmigter Urlaub lässt sich stornieren.');
    if (vacation.start <= deps.today()) {
      throw new DomainError('conflict', 'Dieser Urlaub hat schon begonnen und lässt sich nicht mehr stornieren.');
    }

    await setVacationStatus(tx, id, 'Storniert', actor.id, input.note.trim());
    await audit(tx, actor.id, 'vacation.cancel', id);
    return notifyVacation(deps, tx, 'vacation.cancel', id, actor, input.note.trim());
  });
  await sendMails(deps, mails);
}
