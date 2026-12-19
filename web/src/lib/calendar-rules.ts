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

/** Ein Monat als Wochen von Montag bis Sonntag; Tage außerhalb des Monats sind `null`. */
export function monthWeeks(month: string): (CalendarDay | null)[][] {
  const days = monthDays(month)
  const cells: (CalendarDay | null)[] = [...Array<null>(days[0]!.weekday - 1).fill(null), ...days]
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (CalendarDay | null)[][] = []
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7))
  return weeks
}

/** Ausgewählter Zeitraum in „Mein Kalender“; `open`, solange der zweite Tag noch fehlt. */
export interface DaySelection {
  start: string
  end: string
  open: boolean
}

/** Erster Klick setzt den Anfang, zweiter das Ende (Reihenfolge egal), der nächste beginnt neu. */
export function pickDay(selection: DaySelection | null, day: string): DaySelection {
  if (!selection || !selection.open) return { start: day, end: day, open: true }
  return day < selection.start
    ? { start: day, end: selection.start, open: false }
    : { start: selection.start, end: day, open: false }
}

const isoWeekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7

/** Arbeitstage der Auswahl, ohne Feiertage: so viele Tage würde der Antrag kosten (ohne halbe Tage). */
export function selectionWorkdays(selection: DaySelection, workdays: number[], holidays: Set<string>): number {
  let count = 0
  const cursor = new Date(`${selection.start}T00:00:00Z`)
  for (let day = selection.start; day <= selection.end; day = cursor.toISOString().slice(0, 10)) {
    if (workdays.includes(isoWeekday(day)) && !holidays.has(day)) count++
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return count
}

/** Ein eingetragener Eintrag, der in die Auswahl fällt; dann lässt sich dort kein Urlaub beantragen. */
export function selectionClash(selection: DaySelection, entries: CalendarEntry[]): CalendarEntry | null {
  return entries.find((entry) => entry.start <= selection.end && entry.end >= selection.start) ?? null
}

/** Nur Personen, die im geladenen Zeitraum einen sichtbaren Eintrag haben (Umschalter „Nur Abwesende“). */
export function onlyAbsent<T extends { id: string }>(people: T[], entries: CalendarEntry[]): T[] {
  const absent = new Set(entries.map((entry) => entry.employeeId))
  return people.filter((person) => absent.has(person.id))
}

/** Arbeitstage kurz: [1,2,3,4] → 'Mo–Do'; Lücken trennen ('Mo, Mi, Fr'), zwei Nachbarn bleiben einzeln. */
export function workdayText(workdays: number[]): string {
  const days = [...new Set(workdays)].sort((a, b) => a - b)
  if (days.length === 0) return 'keine'
  const parts: string[] = []
  for (let index = 0; index < days.length; ) {
    let end = index
    while (days[end + 1] === days[end]! + 1) end += 1
    const names = days.slice(index, end + 1).map((day) => SHORT[day - 1]!)
    parts.push(names.length >= 3 ? `${names[0]}–${names.at(-1)}` : names.join(', '))
    index = end + 1
  }
  return parts.join(', ')
}
