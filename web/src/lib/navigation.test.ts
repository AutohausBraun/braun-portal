import { describe, expect, it } from 'vitest'
import { adminOnlyPath, breadcrumbFor, mobileNavFor, navFor } from './navigation'

const labels = (role: 'admin' | 'mitarbeiter') => navFor(role).flatMap((group) => group.items.map((item) => item.label))

describe('navFor', () => {
  it('zeigt Mitarbeitenden nur den eigenen Bereich', () => {
    expect(labels('mitarbeiter')).toEqual(['Übersicht', 'Teamkalender', 'Mein Urlaub'])
  })

  it('zeigt Admins Abwesenheiten, Team und Verwaltung', () => {
    expect(navFor('admin').map((group) => group.title)).toEqual([undefined, 'Abwesenheiten', 'Team', 'Verwaltung'])
    expect(labels('admin')).toContain('Nutzer')
    expect(labels('admin')).toContain('Protokoll')
  })

  it('hat keine doppelten Adressen', () => {
    const paths = navFor('admin').flatMap((group) => group.items.map((item) => item.to))
    expect(new Set(paths).size).toBe(paths.length)
  })
})

describe('mobileNavFor', () => {
  it('hat höchstens vier Einträge für die Leiste am Handy', () => {
    expect(mobileNavFor('admin').length).toBeLessThanOrEqual(4)
    expect(mobileNavFor('mitarbeiter').map((item) => item.label)).toEqual(['Übersicht', 'Teamkalender', 'Mein Urlaub'])
  })
})

describe('adminOnlyPath', () => {
  it('sperrt alles, was nur im Admin-Menü steht', () => {
    expect(adminOnlyPath('/verwaltung/nutzer')).toBe(true)
    expect(adminOnlyPath('/antraege')).toBe(true)
    expect(adminOnlyPath('/mitarbeitende')).toBe(true)
  })

  it('lässt gemeinsame Seiten offen', () => {
    expect(adminOnlyPath('/')).toBe(false)
    expect(adminOnlyPath('/kalender')).toBe(false)
    expect(adminOnlyPath('/urlaub')).toBe(false)
  })
})

describe('breadcrumbFor', () => {
  it('nennt Gruppe und Seite', () => {
    expect(breadcrumbFor('admin', '/verwaltung/nutzer')).toEqual({ group: 'Verwaltung', page: 'Nutzer' })
    expect(breadcrumbFor('mitarbeiter', '/')).toEqual({ group: 'Mein Bereich', page: 'Übersicht' })
  })

  it('fällt bei unbekannter Adresse auf die Übersicht zurück', () => {
    expect(breadcrumbFor('admin', '/gibt-es-nicht').page).toBe('Übersicht')
  })
})
