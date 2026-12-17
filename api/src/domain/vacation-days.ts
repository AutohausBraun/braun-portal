import { eachDay, isoWeekday, type IsoDate } from './dates.js';
import { DomainError } from './errors.js';

export interface VacationPeriod {
  start: IsoDate;
  end: IsoDate;
  halfStart: boolean;
  halfEnd: boolean;
}

/** Ein Tag, der vom Urlaubskonto abgeht: 1 für einen ganzen, 0.5 für einen halben Tag. */
export interface Booking {
  day: IsoDate;
  weight: number;
}

/**
 * Welche Tage eines Zeitraums Urlaub kosten: nur regelmäßige Arbeitstage der Person,
 * ohne Feiertage und arbeitsfreie Betriebstage.
 */
export function bookedDates(start: IsoDate, end: IsoDate, workdays: number[], holidays: Iterable<IsoDate>): IsoDate[] {
  const free = new Set(holidays);
  return eachDay(start, end).filter((day) => workdays.includes(isoWeekday(day)) && !free.has(day));
}

/**
 * Prüft die Angaben zu halben Tagen und gibt die Buchungen mit Gewicht zurück.
 * "Halb" bezieht sich auf den ersten bzw. letzten Tag des Zeitraums; dieser Tag
 * muss selbst ein Urlaubstag sein.
 */
export function bookings(period: VacationPeriod, booked: IsoDate[]): Booking[] {
  if (booked.length === 0) throw new DomainError('validation', 'Der Zeitraum enthält keinen regulären Arbeitstag.');
  if (period.halfStart && booked[0] !== period.start) {
    throw new DomainError('validation', 'Ein halber erster Tag ist nur möglich, wenn der erste Tag ein Arbeitstag ist.');
  }
  if (period.halfEnd && booked.at(-1) !== period.end) {
    throw new DomainError('validation', 'Ein halber letzter Tag ist nur möglich, wenn der letzte Tag ein Arbeitstag ist.');
  }
  if (period.halfStart && period.halfEnd && period.start === period.end) {
    throw new DomainError('validation', 'Für einen einzelnen Tag bitte nur eine der beiden Angaben wählen.');
  }
  return weigh(booked, period.halfStart, period.halfEnd);
}

/** Gewichtet bereits geprüfte Urlaubstage: erster bzw. letzter Tag zählt bei Bedarf halb. */
export function weigh(booked: IsoDate[], halfStart: boolean, halfEnd: boolean): Booking[] {
  return booked.map((day, index) => {
    const half = (index === 0 && halfStart) || (index === booked.length - 1 && halfEnd);
    return { day, weight: half ? 0.5 : 1 };
  });
}

export function sumDays(items: Booking[]): number {
  return items.reduce((sum, item) => sum + item.weight, 0);
}
