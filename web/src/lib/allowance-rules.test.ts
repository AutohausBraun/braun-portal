import { describe, expect, it } from 'vitest'
import type { AllowanceYear } from './api'
import { deleteBlockedReason, validateAllowance } from './allowance-rules'

const valid = { days: 30, carry: 2.5, carryUntil: '2027-03-31' }

describe('validateAllowance', () => {
  it('nimmt gültige Angaben an', () => {
    expect(validateAllowance(2027, valid)).toEqual({})
  })

  it('verlangt ganze Tage beim Anspruch', () => {
    expect(validateAllowance(2027, { ...valid, days: Number.NaN }).days).toBe('Bitte die Tage eintragen.')
    expect(validateAllowance(2027, { ...valid, days: 24.5 }).days).toBe('Ganze Tage zwischen 0 und 366.')
    expect(validateAllowance(2027, { ...valid, days: 400 }).days).toBe('Ganze Tage zwischen 0 und 366.')
  })

  it('erlaubt beim Übertrag halbe Tage', () => {
    expect(validateAllowance(2027, { ...valid, carry: Number.NaN }).carry).toBe('Bitte die Tage eintragen, sonst 0.')
    expect(validateAllowance(2027, { ...valid, carry: 1.3 }).carry).toBe('In halben Tagen zwischen 0 und 366.')
    expect(validateAllowance(2027, { ...valid, carry: -1 }).carry).toBe('In halben Tagen zwischen 0 und 366.')
  })

  it('lässt den Übertrag im selben Jahr verfallen', () => {
    expect(validateAllowance(2027, { ...valid, carryUntil: '' }).carryUntil).toBe('Bitte ein Datum wählen.')
    expect(validateAllowance(2027, { ...valid, carryUntil: '2028-03-31' }).carryUntil).toBe('Das Datum muss in 2027 liegen.')
  })
})

describe('deleteBlockedReason', () => {
  const year = { year: 2027, bookedDays: 0 } as AllowanceYear

  it('erlaubt das Löschen ohne verplanten Urlaub', () => {
    expect(deleteBlockedReason(year)).toBeNull()
  })

  it('verbietet es, solange Urlaub verplant ist', () => {
    expect(deleteBlockedReason({ ...year, bookedDays: 2.5 })).toBe(
      'Für 2027 sind 2,5 Tage beantragt oder genehmigt. Das Kontingent bleibt deshalb stehen.',
    )
  })
})
