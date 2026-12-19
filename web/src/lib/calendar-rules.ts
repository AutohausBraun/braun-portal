import type { CalendarEntry } from './api'
import { formatRange } from './format'

export type { CalendarEntry } from './api'

const SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const monthFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' })

const firstOf = (month: string) => new Date(`${month}-01T00:00:00Z`)

/** '2027-03-10' -> '2027-03' */
export const monthOf = (day: string) => day.slice(0, 7)

/** '2027-12', +1 -> '2028-01' */
export function shiftMonth(month: string, by: number): string {
  const date = firstOf(month)
  date.setUTCMonth(date.getUTCMonth() + by)
  return date.toISOString().slice(0, 7)
}

/** '2027-03' -> 'März 2027' */
export const monthTitle = (month: string) => monthFormat.format(firstOf(month))

export interface CalendarDay {
  day: string
  date: number
  /** 1 = Montag … 7 = Sonntag, wie die Arbeitstage im Backend. */
  weekday: number
  short: string
}

export function monthDays(month: string): CalendarDay[] {
  const cursor = firstOf(month)
  const days: CalendarDay[] = []
  while (cursor.toISOString().slice(0, 7) === month) {
    const weekday = cursor.getUTCDay() || 7
    days.push({ day: cursor.toISOString().slice(0, 10), date: cursor.getUTCDate(), weekday, short: SHORT[weekday - 1]! })
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return days
}

/** Die Abwesenheit einer Person an einem Tag; `half`, wenn genau dieser Tag nur halb zählt. */
export function cellFor(entries: CalendarEntry[], employeeId: string, day: string): { entry: CalendarEntry; half: boolean } | null {
  const entry = entries.find((item) => item.employeeId === employeeId && item.start <= day && day <= item.end)
  if (!entry) return null
  return { entry, half: (entry.halfStart && day === entry.start) || (entry.halfEnd && day === entry.end) }
}

/**
 * Wie viele Personen an einem Tag fehlen: nur an ihren Arbeitstagen, ohne beantragte (noch offene) Tage.
 * Wochenenden und Feiertage zählen nicht.
 */
export function absentCount(
  entries: CalendarEntry[],
  people: { id: string; workdays: number[] }[],
  day: CalendarDay,
  holiday: boolean,
): number {
  if (holiday || day.weekday >= 6) return 0
  return people.filter((person) => {
    if (!person.workdays.includes(day.weekday)) return false
    const cell = cellFor(entries, person.id, day.day)
    return cell !== null && !cell.entry.pending
  }).length
}

export const ENTRY_LABEL: Record<CalendarEntry['type'], string> = {
  vacation: 'Urlaub', sick: 'Krank', training: 'Schulung', absent: 'Abwesend',
}

/** Was beim Antippen eines Eintrags steht: Art, Zeitraum und Hinweise. */
export function entryDetails(entry: CalendarEntry): { label: string; range: string; notes: string[] } {
  const notes: string[] = []
  if (entry.pending) notes.push('Beantragt, noch nicht entschieden')
  if (entry.halfStart) notes.push('Erster Tag halb')
  if (entry.halfEnd) notes.push('Letzter Tag halb')
  return { label: ENTRY_LABEL[entry.type], range: formatRange(entry.start, entry.end), notes }
}
