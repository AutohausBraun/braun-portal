import { describe, expect, it } from 'vitest'
import type { PortalUser } from './api'
import { blockedReason, emptyInput, filterUsers, fullName, roleLabel, statusCounts, toInput, validateUser } from './user-rules'

const user = (over: Partial<PortalUser>): PortalUser => ({
  id: 'u1', firstname: 'Erika', lastname: 'Muster', email: 'erika@example.org', role: 'mitarbeiter',
  teamId: 't1', teamName: 'Werkstatt', leadsTeam: false, status: 'aktiv', vacationDays: 30, remainingDays: 12,
  startDate: '2021-03-01', ...over,
})

const admin = user({ id: 'a1', firstname: 'Anna', lastname: 'Admin', email: 'anna@example.org', role: 'admin' })
const second = user({ id: 'a2', firstname: 'Bernd', lastname: 'Admin', email: 'bernd@example.org', role: 'admin' })
const lead = user({ id: 'l1', firstname: 'Lars', lastname: 'Leiter', email: 'lars@example.org', leadsTeam: true })
const invited = user({ id: 'i1', firstname: 'Ina', lastname: 'Neu', email: 'ina@example.org', status: 'eingeladen' })
const locked = user({ id: 'g1', firstname: 'Gerd', lastname: 'Alt', email: 'gerd@example.org', status: 'gesperrt' })
const all = [admin, lead, invited, locked]

describe('roleLabel', () => {
  it('nennt Admin, Teamleitung und Mitarbeitende', () => {
    expect(roleLabel(admin)).toBe('Admin')
    expect(roleLabel(lead)).toBe('Teamleitung')
    expect(roleLabel(invited)).toBe('Mitarbeitende')
  })

  it('zeigt Admin auch dann, wenn die Person ein Team leitet', () => {
    expect(roleLabel({ ...admin, leadsTeam: true })).toBe('Admin')
  })
})

describe('statusCounts', () => {
  it('zählt je Status und insgesamt', () => {
    expect(statusCounts(all)).toEqual({ alle: 4, aktiv: 2, eingeladen: 1, gesperrt: 1 })
  })
})

describe('filterUsers', () => {
  it('filtert nach Status', () => {
    expect(filterUsers(all, 'gesperrt', '').map((u) => u.id)).toEqual(['g1'])
    expect(filterUsers(all, 'alle', '')).toHaveLength(4)
  })

  it('sucht in Name und E-Mail ohne Rücksicht auf Groß- und Kleinschreibung', () => {
    expect(filterUsers(all, 'alle', 'LEITER').map((u) => u.id)).toEqual(['l1'])
    expect(filterUsers(all, 'alle', ' ina@ ').map((u) => u.id)).toEqual(['i1'])
  })

  it('verbindet Status und Suche', () => {
    expect(filterUsers(all, 'aktiv', 'ina')).toEqual([])
  })
})

describe('blockedReason', () => {
  it('schützt den eigenen Zugang vor Sperren, Löschen und Rollenverlust', () => {
    const users = [admin, second]
    expect(blockedReason('lock', admin, users, 'a1')).toMatch(/eigenen/)
    expect(blockedReason('delete', admin, users, 'a1')).toMatch(/eigenen/)
    expect(blockedReason('demote', admin, users, 'a1')).toMatch(/eigene/)
  })

  it('schützt den letzten aktiven Admin', () => {
    const users = [admin, { ...second, status: 'gesperrt' as const }, lead]
    expect(blockedReason('lock', admin, users, 'x')).toMatch(/letzte/)
    expect(blockedReason('delete', admin, users, 'x')).toMatch(/letzte/)
    expect(blockedReason('demote', admin, users, 'x')).toMatch(/letzte/)
  })

  it('erlaubt es bei mehreren Admins und bei Mitarbeitenden', () => {
    expect(blockedReason('delete', second, [admin, second], 'a1')).toBeNull()
    expect(blockedReason('demote', second, [admin, second], 'a1')).toBeNull()
    expect(blockedReason('lock', lead, all, 'a1')).toBeNull()
  })

  it('lässt einen gesperrten Admin löschen, auch wenn nur ein aktiver bleibt', () => {
    const lockedAdmin = { ...second, status: 'gesperrt' as const }
    expect(blockedReason('delete', lockedAdmin, [admin, lockedAdmin], 'a1')).toBeNull()
  })
})

describe('validateUser', () => {
  const valid = { ...emptyInput(), firstname: 'Erika', lastname: 'Muster', email: 'erika@example.org', teamId: 't1' }

  it('nimmt vollständige Angaben an', () => {
    expect(validateUser(valid)).toEqual({})
  })

  it('verlangt Name, gültige E-Mail und Team', () => {
    const errors = validateUser({ ...emptyInput(), email: 'kein-at' })
    expect(Object.keys(errors).sort()).toEqual(['email', 'firstname', 'lastname', 'teamId'])
  })

  it('begrenzt die Urlaubstage auf ganze Tage von 0 bis 60', () => {
    expect(validateUser({ ...valid, vacationDays: -1 }).vacationDays).toBeDefined()
    expect(validateUser({ ...valid, vacationDays: 61 }).vacationDays).toBeDefined()
    expect(validateUser({ ...valid, vacationDays: 24.5 }).vacationDays).toBeDefined()
    expect(validateUser({ ...valid, vacationDays: 24 }).vacationDays).toBeUndefined()
  })
})

describe('toInput und fullName', () => {
  it('übernimmt die bearbeitbaren Felder', () => {
    expect(toInput(lead)).toEqual({
      firstname: 'Lars', lastname: 'Leiter', email: 'lars@example.org', role: 'mitarbeiter', teamId: 't1',
      leadsTeam: true, vacationDays: 30, startDate: '2021-03-01',
    })
  })

  it('setzt den Namen zusammen und fällt auf die E-Mail zurück', () => {
    expect(fullName(lead)).toBe('Lars Leiter')
    expect(fullName({ ...lead, firstname: '', lastname: '' })).toBe('lars@example.org')
  })
})
