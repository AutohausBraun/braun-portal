import { describe, expect, it } from 'vitest'
import { formatAgo, formatDateTime } from './format'

describe('formatDateTime', () => {
  it('zeigt Zeitpunkte aus der Datenbank in Ortszeit', () => {
    expect(formatDateTime('2026-12-19 14:05:00.123+00')).toBe('19.12.2026, 15:05')
    expect(formatDateTime('2026-07-01 10:00:00+00')).toBe('01.07.2026, 12:00')
  })
})

describe('formatAgo', () => {
  const now = new Date('2026-12-19T15:00:00Z')
  it('nennt kurze Abstände, danach das Datum', () => {
    expect(formatAgo('2026-12-19 14:59:40+00', now)).toBe('gerade eben')
    expect(formatAgo('2026-12-19 14:55:00+00', now)).toBe('vor 5 Min.')
    expect(formatAgo('2026-12-19 12:00:00+00', now)).toBe('vor 3 Std.')
    expect(formatAgo('2026-12-17 12:00:00+00', now)).toBe('17.12.2026, 13:00')
  })
})
