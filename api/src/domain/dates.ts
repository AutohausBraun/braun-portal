import { DomainError } from './errors.js';

/** Ein Kalendertag als 'YYYY-MM-DD'. Gerechnet wird immer in UTC, damit keine Zeitzone verschiebt. */
export type IsoDate = string;

const MAX_RANGE_DAYS = 730;

export function parseDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) throw new DomainError('validation', 'Bitte ein gültiges Datum eingeben.');
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || toIso(date) !== value) throw new DomainError('validation', 'Ungültiges Datum.');
  return date;
}

export function toIso(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

/** Wochentag nach ISO: 1 = Montag … 7 = Sonntag. */
export function isoWeekday(day: IsoDate): number {
  return parseDate(day).getUTCDay() || 7;
}

export function yearOf(day: IsoDate): number {
  return Number(day.slice(0, 4));
}

/** Alle Tage von start bis end, beide eingeschlossen. */
export function eachDay(start: IsoDate, end: IsoDate): IsoDate[] {
  const cursor = parseDate(start);
  const stop = parseDate(end);
  if (cursor > stop) throw new DomainError('validation', 'Das Enddatum darf nicht vor dem Startdatum liegen.');
  if ((stop.getTime() - cursor.getTime()) / 86_400_000 > MAX_RANGE_DAYS) {
    throw new DomainError('validation', 'Bitte höchstens zwei Jahre auf einmal erfassen.');
  }
  const days: IsoDate[] = [];
  while (cursor <= stop) {
    days.push(toIso(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}
