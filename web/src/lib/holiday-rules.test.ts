import { describe, expect, it } from 'vitest'
import { formatHoliday, validateHoliday } from './holiday-rules'

describe('validateHoliday', () => {
  const holidays = [{ day: '2027-01-01', name: 'Neujahr' }]

  it('nimmt einen neuen Tag im gewählten Jahr an', () => {
    expect(validateHoliday(2027, { day: '2027-12-24', name: 'Heiligabend' }, holidays)).toEqual({})
  })

  it('verlangt Datum und Namen', () => {
    expect(validateHoliday(2027, { day: '', name: '' }, holidays)).toEqual({ day: 'Bitte ein Datum wählen.', name: 'Bitte einen Namen eintragen.' })
    expect(validateHoliday(2027, { day: '2027-12-24', name: 'x'.repeat(121) }, holidays).name).toBe('Höchstens 120 Zeichen.')
  })

  it('bleibt im gewählten Jahr und verbietet doppelte Tage', () => {
    expect(validateHoliday(2027, { day: '2028-01-01', name: 'X' }, holidays).day).toBe('Das Datum muss in 2027 liegen.')
    expect(validateHoliday(2027, { day: '2027-01-01', name: 'X' }, holidays).day).toBe('An diesem Tag steht schon Neujahr.')
  })
})

describe('formatHoliday', () => {
  it('nennt Wochentag und Datum', () => {
    expect(formatHoliday('2027-01-01')).toBe('Fr., 01.01.2027')
    expect(formatHoliday('2027-12-25')).toBe('Sa., 25.12.2027')
  })
})
