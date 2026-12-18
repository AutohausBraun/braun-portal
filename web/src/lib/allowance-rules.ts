import type { AllowanceInput, AllowanceYear } from './api'
import { formatDays } from './format'

export type AllowanceErrors = Partial<Record<keyof AllowanceInput, string>>

/** Dieselben Regeln wie im Backend (`api/src/domain/allowance-admin.ts`), als Meldungen je Feld. */
export function validateAllowance(year: number, input: AllowanceInput): AllowanceErrors {
  const errors: AllowanceErrors = {}
  if (!Number.isFinite(input.days)) errors.days = 'Bitte die Tage eintragen.'
  else if (!Number.isInteger(input.days) || input.days < 0 || input.days > 366) errors.days = 'Ganze Tage zwischen 0 und 366.'

  if (!Number.isFinite(input.carry)) errors.carry = 'Bitte die Tage eintragen, sonst 0.'
  else if (!Number.isInteger(input.carry * 2) || input.carry < 0 || input.carry > 366) errors.carry = 'In halben Tagen zwischen 0 und 366.'

  if (!input.carryUntil) errors.carryUntil = 'Bitte ein Datum wählen.'
  else if (!input.carryUntil.startsWith(`${year}-`)) errors.carryUntil = `Das Datum muss in ${year} liegen.`
  return errors
}

export function deleteBlockedReason(year: AllowanceYear): string | null {
  if (year.bookedDays === 0) return null
  return `Für ${year.year} sind ${formatDays(year.bookedDays)} beantragt oder genehmigt. Das Kontingent bleibt deshalb stehen.`
}
