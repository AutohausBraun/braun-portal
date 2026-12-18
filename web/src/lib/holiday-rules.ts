import type { Holiday } from './api'

export type HolidayErrors = Partial<Record<keyof Holiday, string>>

/** Dieselben Regeln wie im Backend (`api/src/domain/holidays.ts`), dazu: nur im angezeigten Jahr, kein Tag doppelt. */
export function validateHoliday(year: number, input: Holiday, holidays: Holiday[]): HolidayErrors {
  const errors: HolidayErrors = {}
  const taken = holidays.find((holiday) => holiday.day === input.day)
  if (!input.day) errors.day = 'Bitte ein Datum wählen.'
  else if (!input.day.startsWith(`${year}-`)) errors.day = `Das Datum muss in ${year} liegen.`
  else if (taken) errors.day = `An diesem Tag steht schon ${taken.name}.`

  const name = input.name.trim()
  if (!name) errors.name = 'Bitte einen Namen eintragen.'
  else if (name.length > 120) errors.name = 'Höchstens 120 Zeichen.'
  return errors
}

const holidayFormat = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC',
})

/** '2027-01-01' -> 'Fr., 01.01.2027' */
export const formatHoliday = (iso: string) => holidayFormat.format(new Date(`${iso}T00:00:00Z`))
