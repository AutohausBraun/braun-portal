import { describe, expect, it } from 'vitest'
import { findPeople, reportChip, validateReport, type ReportForm } from './absence-rules'

const form = (overrides: Partial<ReportForm> = {}): ReportForm => ({
  employeeId: 'p', kind: 'sick', start: '2027-03-08', end: '2027-03-09', certificate: false, ...overrides,
})

describe('validateReport', () => {
  it('verlangt Person und Zeitraum in der richtigen Reihenfolge', () => {
    expect(validateReport(form())).toEqual({})
    expect(validateReport(form({ employeeId: '', start: '', end: '' }))).toEqual({
      employeeId: 'Bitte eine Person wählen.', start: 'Bitte den ersten Tag wählen.', end: 'Bitte den letzten Tag wählen.',
    })
    expect(validateReport(form({ end: '2027-03-07' })).end).toBe('Der letzte Tag liegt vor dem ersten.')
  })
})

describe('reportChip', () => {
  it('zeigt Art und Stornierung', () => {
    expect(reportChip('sick', 'Gemeldet')).toEqual({ label: 'Krank', tone: 'sick' })
    expect(reportChip('training', 'Gemeldet')).toEqual({ label: 'Schulung', tone: 'ok' })
    expect(reportChip('sick', 'Storniert')).toEqual({ label: 'Storniert', tone: 'off' })
  })
})

describe('findPeople', () => {
  const people = [
    { id: '1', name: 'Jörg Müller', team: 'Werkstatt' },
    { id: '2', name: 'Petra Vogt', team: 'Lager' },
    { id: '3', name: 'Ina Fischer', team: 'Lager' },
  ]

  it('findet nach Name und Team, ohne Groß- und Kleinschreibung und Umlaute', () => {
    expect(findPeople(people, '').map((p) => p.id)).toEqual(['1', '2', '3'])
    expect(findPeople(people, 'joerg').map((p) => p.id)).toEqual(['1'])
    expect(findPeople(people, 'MÜLL').map((p) => p.id)).toEqual(['1'])
    expect(findPeople(people, 'lager').map((p) => p.id)).toEqual(['2', '3'])
    expect(findPeople(people, 'lager ina').map((p) => p.id)).toEqual(['3'])
    expect(findPeople(people, 'xyz')).toEqual([])
  })
})
