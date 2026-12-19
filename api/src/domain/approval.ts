import { isAdmin, type Actor } from './actor.js';
import type { IsoDate } from './dates.js';

export type Decision = 'Genehmigt' | 'Abgelehnt';

/**
 * Freigaberegel: die Leitung für ihr Team, Admins für alle, niemand für sich selbst.
 * Über Anträge von Admins entscheidet nur ein anderer Admin.
 * Ist die Leitung nicht da oder hat das Team keine, entscheiden die Admins.
 */
export function canDecide(actor: Actor, owner: { id: string; teamId: string; role: Actor['role'] }): boolean {
  if (actor.id === owner.id) return false;
  if (isAdmin(actor)) return true;
  return owner.role !== 'admin' && actor.leadsTeamIds.includes(owner.teamId);
}

/** Prüft Entscheidung und Kommentar; null heißt in Ordnung. */
export function decisionProblem(decision: Decision, note: string): string | null {
  if (note.length > 500) return 'Der Kommentar darf höchstens 500 Zeichen lang sein.';
  if (decision === 'Abgelehnt' && !note.trim()) return 'Bitte einen Grund für die Ablehnung angeben.';
  return null;
}

/** Prüft den Grund einer Stornierung; null heißt in Ordnung. */
export function cancelProblem(note: string): string | null {
  if (note.length > 500) return 'Der Grund darf höchstens 500 Zeichen lang sein.';
  if (!note.trim()) return 'Bitte einen Grund für die Stornierung angeben.';
  return null;
}

export interface TeamAbsence {
  employeeId: string;
  name: string;
  teamId: string;
  start: IsoDate;
  end: IsoDate;
}

/** Wer aus demselben Team im Zeitraum des Antrags schon fehlt (ohne Art der Abwesenheit). */
export function overlappingNames(
  request: { employeeId: string; teamId: string; start: IsoDate; end: IsoDate },
  absences: TeamAbsence[],
): string[] {
  const names = absences
    .filter((absence) => absence.teamId === request.teamId && absence.employeeId !== request.employeeId)
    .filter((absence) => absence.start <= request.end && absence.end >= request.start)
    .map((absence) => absence.name);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'de'));
}
