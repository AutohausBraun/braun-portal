import { toIso, yearOf, type IsoDate } from './dates.js';

export interface Holiday {
  day: IsoDate;
  name: string;
}

function isRealDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && toIso(date) === value;
}

/** Prüft einen Feiertag; null heißt in Ordnung. */
export function holidayProblem(holiday: Holiday): string | null {
  if (!isRealDay(holiday.day)) return 'Bitte ein gültiges Datum wählen.';
  const year = yearOf(holiday.day);
  if (year < 2020 || year > 2100) return 'Feiertage gehen nur für 2020 bis 2100.';
  const name = holiday.name.trim();
  if (!name) return 'Bitte einen Namen eintragen.';
  if (name.length > 120) return 'Der Name darf höchstens 120 Zeichen lang sein.';
  return null;
}

/**
 * Urlaubsanträge speichern ihre gebuchten Tage beim Stellen. Ändern sich danach die Feiertage,
 * passen sie nicht mehr zusammen; deshalb bleibt ein Jahr mit Anträgen bestätigt.
 */
export function unconfirmBlockedReason(year: number, requests: number): string | null {
  if (requests === 0) return null;
  const counted = requests === 1 ? '1 Urlaubsantrag' : `${requests} Urlaubsanträge`;
  return `Für ${year} gibt es schon ${counted}. Die Feiertage bleiben deshalb so, wie sie bestätigt sind.`;
}
