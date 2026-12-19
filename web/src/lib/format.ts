const dayFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const numberFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

/** '2027-01-11' -> '11.01.2027' */
export const formatDay = (iso: string) => dayFormat.format(new Date(`${iso}T00:00:00Z`))

export const formatRange = (start: string, end: string) =>
  start === end ? formatDay(start) : `${formatDay(start)} – ${formatDay(end)}`

/** 4.5 -> '4,5 Tage', 1 -> '1 Tag' */
export const formatDays = (days: number) => `${numberFormat.format(days)} ${days === 1 ? 'Tag' : 'Tage'}`

/** Postgres schreibt '2026-12-19 14:05:00.1+00'; Date versteht erst '2026-12-19T14:05:00.1+00:00'. */
const parseTimestamp = (timestamp: string) => new Date(timestamp.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'))

const timeFormat = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin',
})

/** Zeitpunkt aus der Datenbank ('2026-12-19 14:05:00+00') -> '19.12.2026, 15:05' (Ortszeit Betrieb) */
export const formatDateTime = (timestamp: string) => timeFormat.format(parseTimestamp(timestamp))

/** Kurz für Hinweise: 'gerade eben', 'vor 5 Min.', 'vor 3 Std.', sonst Datum und Uhrzeit. */
export function formatAgo(timestamp: string, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - parseTimestamp(timestamp).getTime()) / 60000)
  if (minutes < 1) return 'gerade eben'
  if (minutes < 60) return `vor ${minutes} Min.`
  if (minutes < 24 * 60) return `vor ${Math.floor(minutes / 60)} Std.`
  return formatDateTime(timestamp)
}
