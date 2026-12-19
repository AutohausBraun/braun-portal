import { describe, expect, it } from 'vitest'
import { decisionError, halfDayText, statusChip, validateVacation } from './vacation-rules'

const form = { start: '2027-03-08', end: '2027-03-12', halfStart: false, halfEnd: false, note: '' }

describe('validateVacation', () => {
  it('nimmt einen Zeitraum an', () => {
    expect(validateVacation(form)).toEqual({})
  })

  it('verlangt beide Tage in der richtigen Reihenfolge', () => {
    expect(validateVacation({ ...form, start: '', end: '' })).toEqual({ start: 'Bitte den ersten Tag wählen.', end: 'Bitte den letzten Tag wählen.' })
    expect(validateVacation({ ...form, end: '2027-03-01' }).end).toBe('Der letzte Tag liegt vor dem ersten.')
  })

  it('begrenzt die Notiz und halbe Tage bei nur einem Tag', () => {
    expect(validateVacation({ ...form, note: 'x'.repeat(501) }).note).toBe('Höchstens 500 Zeichen.')
    expect(validateVacation({ ...form, end: form.start, halfStart: true, halfEnd: true }).end)
      .toBe('Bei einem einzelnen Tag geht nur ein halber Tag.')
  })
})

describe('decisionError', () => {
  it('verlangt beim Ablehnen einen Grund', () => {
    expect(decisionError('Abgelehnt', ' ')).toBe('Bitte einen Grund für die Ablehnung angeben.')
    expect(decisionError('Genehmigt', '')).toBe('')
    expect(decisionError('Storniert', '')).toBe('Bitte einen Grund für die Stornierung angeben.')
    expect(decisionError('Storniert', 'x'.repeat(501))).toBe('Der Grund darf höchstens 500 Zeichen lang sein.')
  })
})

describe('statusChip', () => {
  it('übersetzt den Status in Text und Farbe', () => {
    expect(statusChip('Offen')).toEqual({ label: 'Offen', tone: 'pend' })
    expect(statusChip('Genehmigt')).toEqual({ label: 'Genehmigt', tone: 'ok' })
    expect(statusChip('Abgelehnt')).toEqual({ label: 'Abgelehnt', tone: 'sick' })
    expect(statusChip('Storniert')).toEqual({ label: 'Zurückgezogen', tone: 'off' })
    expect(statusChip('Storniert', true)).toEqual({ label: 'Storniert', tone: 'sick' })
  })
})

describe('halfDayText', () => {
  it('nennt halbe Tage', () => {
    expect(halfDayText({ start: 'a', end: 'b', halfStart: true, halfEnd: true })).toBe('erster und letzter Tag halb')
    expect(halfDayText({ start: 'a', end: 'b', halfStart: false, halfEnd: true })).toBe('letzter Tag halb')
    expect(halfDayText({ start: 'a', end: 'a', halfStart: true, halfEnd: false })).toBe('halber Tag')
    expect(halfDayText({ start: 'a', end: 'b', halfStart: false, halfEnd: false })).toBe('')
  })
})
