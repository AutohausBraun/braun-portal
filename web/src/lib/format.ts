const dayFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const numberFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

/** '2027-01-11' -> '11.01.2027' */
export const formatDay = (iso: string) => dayFormat.format(new Date(`${iso}T00:00:00Z`))

export const formatRange = (start: string, end: string) =>
  start === end ? formatDay(start) : `${formatDay(start)} – ${formatDay(end)}`

/** 4.5 -> '4,5 Tage', 1 -> '1 Tag' */
export const formatDays = (days: number) => `${numberFormat.format(days)} ${days === 1 ? 'Tag' : 'Tage'}`
