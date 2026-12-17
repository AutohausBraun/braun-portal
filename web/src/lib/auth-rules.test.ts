import { describe, expect, it } from 'vitest'
import { accessFor, displayName, signInErrorMessage } from './auth-rules'

const user = (extra: object = {}) => ({ email: 'sabine.keller@braun.local', app_metadata: {}, user_metadata: {}, ...extra })

describe('displayName', () => {
  it('nimmt den hinterlegten Namen', () => {
    expect(displayName(user({ user_metadata: { firstname: 'Sabine', lastname: 'Keller' } }))).toBe('Sabine Keller')
    expect(displayName(user({ user_metadata: { full_name: 'Sabine Keller' } }))).toBe('Sabine Keller')
  })

  it('fällt auf die E-Mail-Adresse zurück', () => {
    expect(displayName(user())).toBe('sabine.keller@braun.local')
  })
})

describe('accessFor', () => {
  it('schickt Unangemeldete zur Anmeldung', () => {
    expect(accessFor(null, false)).toBe('login')
    expect(accessFor(null, true)).toBe('login')
  })

  it('lässt Angemeldete auf normale Seiten', () => {
    expect(accessFor('mitarbeiter', false)).toBe('allow')
  })

  it('lässt nur Admins in die Verwaltung', () => {
    expect(accessFor('mitarbeiter', true)).toBe('start')
    expect(accessFor('admin', true)).toBe('allow')
  })
})

describe('signInErrorMessage', () => {
  it('nennt falsche Zugangsdaten, ohne zu verraten, was falsch war', () => {
    expect(signInErrorMessage({ code: 'invalid_credentials' })).toBe('E-Mail-Adresse oder Passwort stimmen nicht.')
  })

  it('erklärt zu viele Versuche', () => {
    expect(signInErrorMessage({ code: 'over_request_rate_limit' })).toMatch(/Zu viele Versuche/)
    expect(signInErrorMessage({ status: 429 })).toMatch(/Zu viele Versuche/)
  })

  it('erklärt einen nicht erreichbaren Server', () => {
    expect(signInErrorMessage({ name: 'AuthRetryableFetchError', status: 0 })).toMatch(/nicht erreichbar/)
  })

  it('hat eine allgemeine Meldung für alles andere', () => {
    expect(signInErrorMessage({ code: 'unexpected_failure' })).toBe('Die Anmeldung hat nicht geklappt. Bitte später erneut versuchen.')
  })
})
