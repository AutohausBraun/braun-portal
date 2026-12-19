import { isAdmin, type Actor } from './actor.js';
import { canDecide } from './approval.js';
import { eachDay, type IsoDate } from './dates.js';

/**
 * Eingetragene Abwesenheiten: Krankheit und Schulung. Sie werden nicht beantragt, sondern von
 * jemand anderem gemeldet (Status `Gemeldet`) und ziehen keinen Urlaub ab.
 */
export type ReportedKind = 'sick' | 'training';

type Owner = { id: string; teamId: string; role: Actor['role'] };

/**
 * Krankheit: die Leitung für ihr Team, Admins für alle, niemand für sich selbst; die eines Admins trägt ein anderer
 * Admin ein (dieselbe Regel wie beim Entscheiden über Urlaub). Schulung: nur Admins, auch für sich selbst.
 */
export function canReport(actor: Actor, owner: Owner, kind: ReportedKind): boolean {
  if (kind === 'training') return isAdmin(actor);
  return canDecide(actor, owner);
}

/** Warum jemand nicht eintragen darf, als Hinweis, wer es stattdessen tut. */
export function reportForbidden(actor: Actor, owner: Owner, kind: ReportedKind): string {
  if (kind === 'training') return 'Schulungen tragen Admins ein.';
  if (actor.id === owner.id) return 'Die eigene Krankmeldung trägt die Teamleitung oder ein Admin ein.';
  if (owner.role === 'admin') return 'Krankmeldungen von Admins trägt ein anderer Admin ein.';
  return 'Krankmeldungen tragen die Teamleitung oder ein Admin ein.';
}

/** Wirft, wenn der Zeitraum verdreht oder länger als zwei Jahre ist. */
export function checkPeriod(start: IsoDate, end: IsoDate): void {
  eachDay(start, end);
}

/** Eine Person kann nicht gleichzeitig zweierlei fehlen; das sagt, was schon im Zeitraum steht. */
export function overlapMessage(existing: 'vacation' | ReportedKind): string {
  if (existing === 'vacation') return 'In diesem Zeitraum ist schon Urlaub eingetragen oder beantragt.';
  return existing === 'sick' ? 'In diesem Zeitraum gibt es schon eine Krankmeldung.' : 'In diesem Zeitraum gibt es schon eine Schulung.';
}
