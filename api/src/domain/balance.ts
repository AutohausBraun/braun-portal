import type { IsoDate } from './dates.js';
import type { Booking } from './vacation-days.js';

export interface Allowance {
  year: number;
  /** Jahresanspruch in Tagen. */
  days: number;
  /** Übertrag aus dem Vorjahr. */
  carry: number;
  /** Bis einschließlich diesem Tag darf der Übertrag verbraucht werden. */
  carryUntil: IsoDate;
}

export interface YearBooking extends Booking {
  status: 'Offen' | 'Genehmigt';
}

export interface Balance {
  year: number;
  entitlement: number;
  carry: number;
  carryUntil: IsoDate;
  approved: number;
  /** Offene Anträge reservieren Urlaub bereits. */
  pending: number;
  /** Was noch verplant werden kann, einschließlich noch nutzbarem Übertrag. */
  remaining: number;
  carryRemaining: number;
}

const sum = (items: Booking[]) => items.reduce((total, item) => total + item.weight, 0);

/**
 * Der Übertrag wird zuerst verbraucht, aber nur von Tagen bis zum Stichtag.
 * Alles darüber hinaus geht vom Jahresanspruch ab.
 */
function carryUsed(allowance: Allowance, items: Booking[]): number {
  return Math.min(allowance.carry, sum(items.filter((item) => item.day <= allowance.carryUntil)));
}

/** Tage, die der Jahresanspruch tragen muss. Mehr als `allowance.days` ist nicht erlaubt. */
export function chargedToEntitlement(allowance: Allowance, items: Booking[]): number {
  return sum(items) - carryUsed(allowance, items);
}

export function exceedsAllowance(allowance: Allowance, items: Booking[]): boolean {
  return chargedToEntitlement(allowance, items) > allowance.days;
}

/** `items` sind alle offenen und genehmigten Urlaubstage der Person in diesem Jahr. */
export function calcBalance(allowance: Allowance, items: YearBooking[], today: IsoDate): Balance {
  const approved = sum(items.filter((item) => item.status === 'Genehmigt'));
  const used = carryUsed(allowance, items);
  const carryRemaining = today <= allowance.carryUntil ? allowance.carry - used : 0;
  return {
    year: allowance.year,
    entitlement: allowance.days,
    carry: allowance.carry,
    carryUntil: allowance.carryUntil,
    approved,
    pending: sum(items) - approved,
    remaining: allowance.days - (sum(items) - used) + carryRemaining,
    carryRemaining,
  };
}
