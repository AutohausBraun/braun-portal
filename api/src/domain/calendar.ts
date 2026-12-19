import { isAdmin, type Actor } from './actor.js';
import type { IsoDate } from './dates.js';
import { DomainError } from './errors.js';

/** Eine Abwesenheit, wie sie in der Datenbank steht, mit dem Team der Person. */
export interface CalendarAbsence {
  id: string;
  employeeId: string;
  teamId: string;
  kind: 'vacation' | 'sick' | 'training';
  status: 'Offen' | 'Genehmigt' | 'Abgelehnt' | 'Gemeldet' | 'Storniert';
  start: IsoDate;
  end: IsoDate;
  halfStart: boolean;
  halfEnd: boolean;
}

/** Was der Betrachter im Teamkalender sieht. `absent` heißt: fehlt, Grund geht ihn nichts an. */
export interface CalendarEntry {
  id: string;
  employeeId: string;
  start: IsoDate;
  end: IsoDate;
  type: 'vacation' | 'sick' | 'training' | 'absent';
  /** Beantragt, noch nicht entschieden. */
  pending: boolean;
  halfStart: boolean;
  halfEnd: boolean;
}

/** Person selbst, Leitung ihres Teams oder Admin: sieht Gründe und offene Anträge. */
function seesDetails(viewer: Actor, absence: CalendarAbsence): boolean {
  return viewer.id === absence.employeeId || isAdmin(viewer) || viewer.leadsTeamIds.includes(absence.teamId);
}

/**
 * Sichtbarkeit im Teamkalender: Alle sehen genehmigten Urlaub und Krankheit des ganzen Betriebs.
 * Krankheit erscheint Kollegen nur als „abwesend“; die Art sehen die Person, die Leitung ihres Teams und Admins.
 * Schulungen sehen alle als Schulung. Offene Anträge sehen nur diese drei. Abgelehntes und Storniertes erscheint nicht.
 */
export function calendarEntry(viewer: Actor, absence: CalendarAbsence): CalendarEntry | null {
  const active = absence.kind === 'vacation' ? absence.status === 'Genehmigt' || absence.status === 'Offen' : absence.status === 'Gemeldet';
  if (!active) return null;
  const details = seesDetails(viewer, absence);
  const pending = absence.status === 'Offen';
  if (pending && !details) return null;
  return {
    id: absence.id,
    employeeId: absence.employeeId,
    start: absence.start,
    end: absence.end,
    type: absence.kind === 'sick' && !details ? 'absent' : absence.kind,
    pending,
    halfStart: absence.halfStart,
    halfEnd: absence.halfEnd,
  };
}

/** '2027-03' -> erster und letzter Tag des Monats. */
export function monthRange(month: string): { start: IsoDate; end: IsoDate } {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month ?? '');
  if (!match) throw new DomainError('validation', 'Bitte einen Monat als JJJJ-MM angeben.');
  const year = Number(match[1]);
  const monthIndex = Number(match[2]);
  const lastDay = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(lastDay).padStart(2, '0')}` };
}
