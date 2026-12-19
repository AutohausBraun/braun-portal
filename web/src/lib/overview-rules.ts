import type { CalendarEntry, Overview } from './api'
import { cellFor, type CalendarDay } from './calendar-rules'

const SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

/** Wer heute fehlt, obwohl heute ein Arbeitstag der Person ist; in der Reihenfolge der Personen (Team, Name). */
export function absentToday(overview: Overview): { person: Overview['people'][number]; entry: CalendarEntry }[] {
  if (overview.holidays.some((holiday) => holiday.day === overview.today)) return []
  const weekday = new Date(`${overview.today}T00:00:00Z`).getUTCDay() || 7
  return overview.people.flatMap((person) => {
    if (!person.workdays.includes(weekday)) return []
    const cell = cellFor(overview.entries, person.id, overview.today)
    return cell ? [{ person, entry: cell.entry }] : []
  })
}

/** Montag bis Freitag ab dem Montag der Woche. */
export function weekDays(monday: string): CalendarDay[] {
  const cursor = new Date(`${monday}T00:00:00Z`)
  return Array.from({ length: 5 }, (_, index) => {
    const day = { day: cursor.toISOString().slice(0, 10), date: cursor.getUTCDate(), weekday: index + 1, short: SHORT[index]! }
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    return day
  })
}

export interface TodoItem {
  text: string
  to: string
  /** Wartet auf eine Handlung, nicht nur zur Info. */
  urgent: boolean
}

/** „Zu erledigen“: Entscheidungen, Kalenderjahr bestätigen (Admins), eigene offene Anträge. */
export function todoItems(overview: Overview): TodoItem[] {
  const items: TodoItem[] = []
  const decide = overview.toDecide ?? 0
  if (decide > 0) {
    items.push({
      text: decide === 1 ? '1 Urlaubsantrag wartet auf deine Entscheidung' : `${decide} Urlaubsanträge warten auf deine Entscheidung`,
      to: '/antraege',
      urgent: true,
    })
  }
  if (overview.yearToConfirm !== null) {
    items.push({ text: `Feiertage für ${overview.yearToConfirm} prüfen und das Jahr bestätigen`, to: '/verwaltung/einstellungen', urgent: true })
  }
  if (overview.myOpen > 0) {
    items.push({
      text: overview.myOpen === 1 ? '1 eigener Antrag ist noch offen' : `${overview.myOpen} eigene Anträge sind noch offen`,
      to: '/urlaub',
      urgent: false,
    })
  }
  return items
}

const dayMonth = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const at = (day: string) => new Date(`${day}T00:00:00Z`)

/** Montag einer Woche um `by` Wochen verschieben. */
export function shiftWeek(monday: string, by: number): string {
  const date = at(monday)
  date.setUTCDate(date.getUTCDate() + 7 * by)
  return date.toISOString().slice(0, 10)
}

/** Montag bis Freitag wie in Outlook: '14. Dez. – 18. Dez. 2026'; über den Jahreswechsel mit beiden Jahren. */
export function weekLabel(monday: string): string {
  const date = at(monday)
  date.setUTCDate(date.getUTCDate() + 4)
  const friday = date.toISOString().slice(0, 10)
  const start = dayMonth.format(at(monday))
  const end = `${dayMonth.format(at(friday))} ${friday.slice(0, 4)}`
  return monday.slice(0, 4) === friday.slice(0, 4) ? `${start} – ${end}` : `${start} ${monday.slice(0, 4)} – ${end}`
}

/** Personen mit einer Abwesenheit an einem der Tage Montag bis Freitag (die Wochenansicht zeigt kein Wochenende). */
export function peopleThisWeek<T extends { week: { start: string }; people: Overview['people']; entries: CalendarEntry[] }>(
  data: T,
): Overview['people'] {
  const days = weekDays(data.week.start)
  return data.people.filter((person) => days.some((day) => cellFor(data.entries, person.id, day.day)))
}
