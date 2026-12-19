import { describe, expect, it } from 'vitest'
import { adminOnlyPath, breadcrumbFor, mobileNavFor, navFor } from './navigation'

const labels = (role: 'admin' | 'mitarbeiter', lead = false) =>
  navFor(role, lead).flatMap((group) => group.items.map((item) => item.label))

describe('navFor', () => {
  it('zeigt Mitarbeitenden nur den eigenen Bereich', () => {
    expect(labels('mitarbeiter')).toEqual(['Übersicht', 'Teamkalender', 'Mein Urlaub', 'Mein Kalender'])
  })

  it('zeigt der Teamleitung zusätzlich Anträge und Krankmeldungen', () => {
    expect(labels('mitarbeiter', true)).toEqual(['Übersicht', 'Teamkalender', 'Mein Urlaub', 'Mein Kalender', 'Anträge', 'Krankmeldungen'])
    expect(adminOnlyPath('/krankmeldungen')).toBe(false)
    expect(mobileNavFor('mitarbeiter', true).map((item) => item.label)).toEqual(['Übersicht', 'Teamkalender', 'Mein Urlaub', 'Anträge'])
  })

  it('gibt Admins auch den eigenen Urlaub', () => {
    expect(labels('admin')).toContain('Mein Urlaub')
    expect(breadcrumbFor('admin', '/urlaub').page).toBe('Mein Urlaub')
  })

  it('zeigt Admins Abwesenheiten, Team und Verwaltung', () => {
    expect(navFor('admin').map((group) => group.title)).toEqual([undefined, 'Abwesenheiten', 'Team', 'Verwaltung'])
    expect(labels('admin')).toContain('Nutzer')
    expect(labels('admin')).toContain('Protokoll')
  })

  it('führt Schulungen getrennt von Krankmeldungen, nur für Admins', () => {
    expect(labels('admin')).toEqual(expect.arrayContaining(['Krankmeldungen', 'Schulungen']))
    expect(labels('mitarbeiter', true)).not.toContain('Schulungen')
    expect(adminOnlyPath('/schulungen')).toBe(true)
  })

  it('hat keine doppelten Adressen', () => {
    const paths = navFor('admin').flatMap((group) => group.items.map((item) => item.to))
    expect(new Set(paths).size).toBe(paths.length)
  })
})

describe('Mein Kalender', () => {
  it('haben alle im Menü, neben Mein Urlaub', () => {
    for (const [role, lead] of [['admin', false], ['mitarbeiter', false], ['mitarbeiter', true]] as const) {
      const all = labels(role, lead)
      expect(all.indexOf('Mein Kalender')).toBe(all.indexOf('Mein Urlaub') + 1)
    }
    expect(adminOnlyPath('/mein-kalender')).toBe(false)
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
    expect(adminOnlyPath('/mitarbeitende')).toBe(true)
  })

  it('lässt gemeinsame Seiten offen', () => {
    expect(adminOnlyPath('/')).toBe(false)
    expect(adminOnlyPath('/kalender')).toBe(false)
    expect(adminOnlyPath('/urlaub')).toBe(false)
    expect(adminOnlyPath('/antraege')).toBe(false)
  })
})

describe('breadcrumbFor', () => {
  it('endet auf der ersten Seite einer Gruppe bei der Gruppe, ohne den Seitennamen zu wiederholen', () => {
    expect(breadcrumbFor('admin', '/kalender')).toEqual({ page: 'Abwesenheiten', title: 'Kalender', trail: [{ label: 'Übersicht', to: '/' }] })
    expect(breadcrumbFor('mitarbeiter', '/kalender')).toEqual({ page: 'Teamkalender', title: 'Teamkalender', trail: [{ label: 'Übersicht', to: '/' }] })
  })

  it('führt von der Seite über die Gruppe zur Übersicht zurück', () => {
    expect(breadcrumbFor('admin', '/verwaltung/protokoll')).toEqual({
      page: 'Protokoll',
      title: 'Protokoll',
      trail: [{ label: 'Übersicht', to: '/' }, { label: 'Verwaltung', to: '/verwaltung/nutzer' }],
    })
  })

  it('braucht für Seiten ohne Gruppe nur den Weg zur Übersicht', () => {
    expect(breadcrumbFor('mitarbeiter', '/urlaub')).toEqual({ page: 'Mein Urlaub', title: 'Mein Urlaub', trail: [{ label: 'Übersicht', to: '/' }] })
    expect(breadcrumbFor('mitarbeiter', '/')).toEqual({ page: 'Übersicht', title: 'Übersicht', trail: [] })
  })

  it('fällt bei unbekannter Adresse auf die Übersicht zurück', () => {
    expect(breadcrumbFor('admin', '/gibt-es-nicht')).toEqual({ page: 'Übersicht', title: 'Übersicht', trail: [] })
  })
})
