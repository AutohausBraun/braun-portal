import type { Holiday } from '../domain/holidays.js';

// Gesetzliche Feiertage von https://get.api-feiertage.de, nur Baden-Württemberg.

export function feiertageUrl(year: number): string {
  return `https://get.api-feiertage.de?years=${year}&states=bw`;
}

interface Entry {
  date?: unknown;
  fname?: unknown;
  bw?: unknown;
}

/** Liest die Antwort; wirft bei allem, was nicht dem bekannten Format entspricht. */
export function parseFeiertage(body: unknown, year: number): Holiday[] {
  const data = body as { status?: unknown; feiertage?: unknown };
  // Für Jahre, die der Dienst noch nicht kennt, kommt `feiertage: null`.
  if (data?.status === 'success' && data.feiertage === null) return [];
  if (data?.status !== 'success' || !Array.isArray(data.feiertage)) throw new Error('Unerwartete Antwort der Feiertags-API.');
  const holidays = (data.feiertage as Entry[]).map((entry) => {
    if (typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || typeof entry.fname !== 'string') {
      throw new Error('Unerwartete Antwort der Feiertags-API.');
    }
    return { day: entry.date, name: entry.fname.trim(), inBw: entry.bw === '1' };
  });
  return holidays
    .filter((holiday) => holiday.inBw && holiday.day.startsWith(`${year}-`))
    .map(({ day, name }) => ({ day, name }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

/** Fragt die API ab; nach 10 Sekunden ohne Antwort ist Schluss. */
export async function fetchFeiertage(year: number): Promise<Holiday[]> {
  const response = await fetch(feiertageUrl(year), { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Feiertags-API antwortet mit ${response.status}.`);
  return parseFeiertage(await response.json(), year);
}
