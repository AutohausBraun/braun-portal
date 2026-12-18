import { listDecisionRows, listTeamAbsences, lockVacation, setVacationStatus, type DecisionRow } from '../db/decisions.js';
import { transaction } from '../db/pool.js';
import { isAdmin, type Actor } from '../domain/actor.js';
import { canDecide, decisionProblem, overlappingNames, type Decision } from '../domain/approval.js';
import { DomainError } from '../domain/errors.js';
import { sumDays, weigh } from '../domain/vacation-days.js';
import { audit, type Deps } from './deps.js';

export interface DecisionItem extends Omit<DecisionRow, 'bookedDates' | 'employeeId' | 'employeeName' | 'teamId'> {
  employee: { id: string; name: string };
  days: number;
  /** Wer aus dem Team im selben Zeitraum schon fehlt; nur bei offenen Anträgen. */
  overlaps: string[];
}

/** Offene Anträge, über die die Person entscheiden darf, und was in den letzten 60 Tagen entschieden wurde. */
export async function listRequestsToDecide(deps: Deps, actor: Actor): Promise<{ open: DecisionItem[]; decided: DecisionItem[] }> {
  if (!isAdmin(actor) && actor.leadsTeamIds.length === 0) return { open: [], decided: [] };
  const rows = await listDecisionRows(deps.db, actor.id, isAdmin(actor) ? null : actor.leadsTeamIds);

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

  return {
    open: open.map(toItem),
    decided: rows
      .filter((row) => row.status !== 'Offen')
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

  await transaction(deps.db, async (tx) => {
    const vacation = await lockVacation(tx, id);
    if (!vacation) throw new DomainError('not_found', 'Diesen Antrag gibt es nicht.');
    if (vacation.employeeId === actor.id) throw new DomainError('forbidden', 'Über den eigenen Antrag entscheidet jemand anderes.');
    if (!canDecide(actor, { id: vacation.employeeId, teamId: vacation.teamId, role: vacation.role })) {
      throw new DomainError('forbidden', vacation.role === 'admin' ? 'Über Anträge von Admins entscheidet ein anderer Admin.' : 'Über diesen Antrag entscheiden die Teamleitung oder ein Admin.');
    }
    if (vacation.status !== 'Offen') throw new DomainError('conflict', 'Dieser Antrag ist schon entschieden oder zurückgezogen.');

    await setVacationStatus(tx, id, input.decision, actor.id, input.note.trim());
    await audit(tx, actor.id, input.decision === 'Genehmigt' ? 'vacation.approve' : 'vacation.reject', id);
  });
}

/** Die Person zieht ihren eigenen, noch offenen Antrag zurück. */
export async function withdrawVacation(deps: Deps, actor: Actor, id: string): Promise<void> {
  await transaction(deps.db, async (tx) => {
    const vacation = await lockVacation(tx, id);
    if (!vacation) throw new DomainError('not_found', 'Diesen Antrag gibt es nicht.');
    if (vacation.employeeId !== actor.id) throw new DomainError('forbidden', 'Zurückziehen kann nur, wer den Urlaub beantragt hat.');
    if (vacation.status !== 'Offen') {
      throw new DomainError('conflict', 'Nur offene Anträge lassen sich zurückziehen. Für genehmigten Urlaub bitte die Teamleitung ansprechen.');
    }
    await setVacationStatus(tx, id, 'Storniert', actor.id, '');
    await audit(tx, actor.id, 'vacation.withdraw', id);
  });
}
