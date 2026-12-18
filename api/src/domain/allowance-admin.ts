import { chargedToEntitlement, exceedsAllowance, type Allowance } from './balance.js';
import type { Booking } from './vacation-days.js';

const sum = (items: Booking[]) => items.reduce((total, item) => total + item.weight, 0);
const days = (value: number) => `${String(value).replace('.', ',')} ${value === 1 ? 'Tag' : 'Tage'}`;

/** Prüft die Angaben eines Kontingents; null heißt in Ordnung. */
export function allowanceProblem(allowance: Allowance): string | null {
  if (!Number.isInteger(allowance.year) || allowance.year < 2020 || allowance.year > 2100) {
    return 'Das Jahr muss zwischen 2020 und 2100 liegen.';
  }
  if (!Number.isInteger(allowance.days) || allowance.days < 0 || allowance.days > 366) {
    return 'Der Anspruch muss eine ganze Zahl zwischen 0 und 366 sein.';
  }
  if (!Number.isInteger(allowance.carry * 2) || allowance.carry < 0 || allowance.carry > 366) {
    return 'Der Übertrag geht in halben Tagen und liegt zwischen 0 und 366.';
  }
  if (!allowance.carryUntil.startsWith(`${allowance.year}-`)) return `Der Übertrag muss im Jahr ${allowance.year} verfallen.`;
  return null;
}

/**
 * Vorschlag für den Übertrag ins Folgejahr: was vom Jahresanspruch übrig bleibt.
 * Nicht genutzter Übertrag verfällt und zählt nicht mit. `items` sind die offenen und
 * genehmigten Urlaubstage des Jahres.
 */
export function suggestedCarry(previous: Allowance, items: Booking[]): number {
  return Math.max(0, previous.days - chargedToEntitlement(previous, items));
}

/** Ein Kontingent darf die schon verplanten Tage nicht unterschreiten. */
export function reduceBlockedReason(allowance: Allowance, items: Booking[]): string | null {
  if (!exceedsAllowance(allowance, items)) return null;
  return `Für ${allowance.year} sind schon ${days(sum(items))} beantragt oder genehmigt. Anspruch und Übertrag müssen sie decken.`;
}
