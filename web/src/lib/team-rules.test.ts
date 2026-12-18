import { describe, expect, it } from 'vitest'
import type { TeamOverview } from './api'
import { deleteBlockedReason, leadName, leadOptions, validateTeamName } from './team-rules'

const team = (over: Partial<TeamOverview>): TeamOverview => ({ id: 't1', name: 'Werkstatt', leadId: null, members: [], ...over })

const lars = { id: 'p1', firstname: 'Lars', lastname: 'Leiter', active: true }
const gerd = { id: 'p2', firstname: 'Gerd', lastname: 'Gesperrt', active: false }
const werkstatt = team({ leadId: 'p1', members: [gerd, lars] })
const lager = team({ id: 't2', name: 'Lager' })

describe('leadName', () => {
  it('nennt die Leitung oder nichts', () => {
    expect(leadName(werkstatt)).toBe('Lars Leiter')
    expect(leadName(lager)).toBe('')
  })
})

describe('leadOptions', () => {
  it('bietet nur aktive Personen des Teams an', () => {
    expect(leadOptions(werkstatt).map((member) => member.id)).toEqual(['p1'])
  })
})

describe('deleteBlockedReason', () => {
  it('erlaubt das Löschen nur leerer Teams', () => {
    expect(deleteBlockedReason(lager)).toBeNull()
    expect(deleteBlockedReason(werkstatt)).toBe('Im Team sind noch 2 Personen. Ordne sie erst einem anderen Team zu.')
    expect(deleteBlockedReason(team({ members: [lars] }))).toBe('Im Team ist noch 1 Person. Ordne sie erst einem anderen Team zu.')
  })
})

describe('validateTeamName', () => {
  const teams = [werkstatt, lager]

  it('verlangt einen Namen mit höchstens 80 Zeichen', () => {
    expect(validateTeamName('  ', teams)).toBe('Name fehlt.')
    expect(validateTeamName('x'.repeat(81), teams)).toBe('Höchstens 80 Zeichen.')
    expect(validateTeamName('Service', teams)).toBe('')
  })

  it('erkennt doppelte Namen ohne Rücksicht auf Groß- und Kleinschreibung', () => {
    expect(validateTeamName(' lager ', teams)).toBe('Ein Team mit diesem Namen gibt es schon.')
  })

  it('lässt beim Bearbeiten den eigenen Namen zu', () => {
    expect(validateTeamName('Lager', teams, 't2')).toBe('')
  })
})
