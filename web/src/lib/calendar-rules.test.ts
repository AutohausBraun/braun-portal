import { describe, expect, it } from 'vitest'
import { absentCount, cellFor, entryDetails, monthDays, monthOf, monthTitle, shiftMonth, type CalendarEntry } from './calendar-rules'

describe('Monate', () => {
  it('blättert über Jahresgrenzen', () => {
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftMonth('2027-12', 1)).toBe('2028-01')
    expect(shiftMonth('2027-03', 1)).toBe('2027-04')
  })

  it('nennt den Monat auf Deutsch und leitet ihn aus einem Tag ab', () => {
    expect(monthTitle('2027-03')).toBe('März 2027')
    expect(monthOf('2027-03-10')).toBe('2027-03')
  })

  it('listet die Tage mit Wochentag', () => {
    const days = monthDays('2027-02')
    expect(days).toHaveLength(28)
    expect(days[0]).toEqual({ day: '2027-02-01', date: 1, weekday: 1, short: 'Mo' })
    expect(days[6]).toEqual({ day: '2027-02-07', date: 7, weekday: 7, short: 'So' })
  })
})

describe('cellFor', () => {
  const entries: CalendarEntry[] = [
    { id: 'a', employeeId: 'lukas', start: '2027-03-08', end: '2027-03-12', type: 'vacation', pending: false, halfStart: true, halfEnd: false },
    { id: 'b', employeeId: 'petra', start: '2027-03-10', end: '2027-03-10', type: 'absent', pending: false, halfStart: false, halfEnd: false },
  ]

  it('findet die Abwesenheit der Person an dem Tag und markiert halbe Tage', () => {
    expect(cellFor(entries, 'lukas', '2027-03-08')).toEqual({ entry: entries[0], half: true })
    expect(cellFor(entries, 'lukas', '2027-03-09')).toEqual({ entry: entries[0], half: false })
    expect(cellFor(entries, 'lukas', '2027-03-13')).toBeNull()
    expect(cellFor(entries, 'petra', '2027-03-10')).toEqual({ entry: entries[1], half: false })
    expect(cellFor(entries, 'petra', '2027-03-09')).toBeNull()
  })
})

describe('absentCount', () => {
  const people = [
    { id: 'lukas', workdays: [1, 2, 3, 4, 5] },
    { id: 'sabine', workdays: [1, 2, 3, 4] },
    { id: 'petra', workdays: [1, 2, 3, 4, 5] },
  ]
  const entries: CalendarEntry[] = [
    { id: 'a', employeeId: 'lukas', start: '2027-03-08', end: '2027-03-14', type: 'vacation', pending: false, halfStart: false, halfEnd: false },
    { id: 'b', employeeId: 'sabine', start: '2027-03-11', end: '2027-03-12', type: 'absent', pending: false, halfStart: false, halfEnd: false },
    { id: 'c', employeeId: 'petra', start: '2027-03-11', end: '2027-03-11', type: 'vacation', pending: true, halfStart: false, halfEnd: false },
  ]
  const day = (iso: string, weekday: number) => ({ day: iso, date: Number(iso.slice(8)), weekday, short: '' })

  it('zählt, wer an einem Arbeitstag fehlt, ohne beantragte Tage', () => {
    expect(absentCount(entries, people, day('2027-03-11', 4), false)).toBe(2)
    expect(absentCount(entries, people, day('2027-03-08', 1), false)).toBe(1)
  })

  it('zählt freie Tage der Person nicht mit, Wochenenden und Feiertage gar nicht', () => {
    expect(absentCount(entries, people, day('2027-03-12', 5), false)).toBe(1)
    expect(absentCount(entries, people, day('2027-03-13', 6), false)).toBe(0)
    expect(absentCount(entries, people, day('2027-03-09', 2), true)).toBe(0)
  })
})

describe('entryDetails', () => {
  const base: CalendarEntry = {
    id: 'a', employeeId: 'p', start: '2027-03-08', end: '2027-03-12', type: 'vacation', pending: false, halfStart: false, halfEnd: false,
  }

  it('nennt Art, Zeitraum und ob noch entschieden wird', () => {
    expect(entryDetails(base)).toEqual({ label: 'Urlaub', range: '08.03.2027 – 12.03.2027', notes: [] })
    expect(entryDetails({ ...base, pending: true }).notes).toEqual(['Beantragt, noch nicht entschieden'])
    expect(entryDetails({ ...base, type: 'training' }).label).toBe('Schulung')
    expect(entryDetails({ ...base, type: 'absent' }).label).toBe('Abwesend')
    expect(entryDetails({ ...base, type: 'sick', start: '2027-03-09', end: '2027-03-09' })).toMatchObject({ label: 'Krank', range: '09.03.2027' })
  })

  it('nennt halbe Tage am Anfang und Ende', () => {
    expect(entryDetails({ ...base, halfStart: true, halfEnd: true }).notes).toEqual(['Erster Tag halb', 'Letzter Tag halb'])
  })
})
