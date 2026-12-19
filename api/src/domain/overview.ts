import { isoWeekday, parseDate, toIso, yearOf, type IsoDate } from './dates.js';

const shift = (day: IsoDate, days: number): IsoDate => {
  const date = parseDate(day);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
};

/** Montag bis Sonntag der Woche, in der der Tag liegt. */
export function weekRange(day: IsoDate): { start: IsoDate; end: IsoDate } {
  const start = shift(day, 1 - isoWeekday(day));
  return { start, end: shift(start, 6) };
}

/** Der nächste Tag nach `day`. */
export const nextDay = (day: IsoDate): IsoDate => shift(day, 1);

/**
 * Welches Kalenderjahr ein Admin bestätigen sollte: das laufende, solange es offen ist; ab Oktober das kommende,
 * damit Urlaub fürs neue Jahr beantragt werden kann.
 */
export function yearToConfirm(today: IsoDate, confirmed: number[]): number | null {
  const year = yearOf(today);
  if (!confirmed.includes(year)) return year;
  if (Number(today.slice(5, 7)) >= 10 && !confirmed.includes(year + 1)) return year + 1;
  return null;
}
