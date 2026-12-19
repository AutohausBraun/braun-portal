import { describe, expect, it } from 'vitest'
import type { Overview } from './api'
import { absentToday, peopleThisWeek, shiftWeek, todoItems, weekDays, weekLabel } from './overview-rules'

const base: Overview = {
  today: '2027-03-10',
  week: { start: '2027-03-08', end: '2027-03-14' },
  holidays: [],
  people: [
    { id: 'p', name: 'Petra Vogt', team: 'Lager', workdays: [1, 2, 3, 4, 5] },
    { id: 'l', name: 'Lukas Brenner', team: 'Werkstatt', workdays: [1, 2, 3, 4, 5] },
  ],
  entries: [
    { id: 'a', employeeId: 'l', start: '2027-03-09', end: '2027-03-11', type: 'absent', pending: false, halfStart: false, halfEnd: false },
    { id: 'b', employeeId: 'p', start: '2027-03-12', end: '2027-03-19', type: 'vacation', pending: false, halfStart: false, halfEnd: false },
  ],
  toDecide: null,
  myOpen: 0,
  yearToConfirm: null,
  balance: null,
  next: null,
}

describe('absentToday', () => {
  it('nennt, wer heute fehlt, mit Eintrag', () => {
    expect(absentToday(base).map(({ person, entry }) => [person.name, entry.type])).toEqual([['Lukas Brenner', 'absent']])
  })

  it('zählt nur, wer heute arbeiten würde: kein freier Tag, kein Feiertag', () => {
    const saturday = { ...base, today: '2027-03-13' }
    expect(absentToday(saturday)).toEqual([])
    const worksSaturday = { ...saturday, people: [{ ...base.people[0]!, workdays: [1, 2, 3, 4, 5, 6] }, base.people[1]!] }
    expect(absentToday(worksSaturday).map(({ person }) => person.name)).toEqual(['Petra Vogt'])
    expect(absentToday({ ...worksSaturday, holidays: [{ day: '2027-03-13', name: 'Feiertag' }] })).toEqual([])
  })
})

describe('weekDays', () => {
  it('liefert Montag bis Freitag, auch über den Monatswechsel', () => {
    expect(weekDays('2027-03-08').map((day) => day.day)).toEqual(['2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12'])
    expect(weekDays('2027-03-29').map((day) => `${day.short} ${day.date}`)).toEqual(['Mo 29', 'Di 30', 'Mi 31', 'Do 1', 'Fr 2'])
  })
})

describe('todoItems', () => {
  it('ist leer, wenn nichts ansteht', () => {
    expect(todoItems(base)).toEqual([])
  })

  it('nennt Entscheidungen, das Kalenderjahr und eigene offene Anträge, mit Ziel', () => {
    expect(todoItems({ ...base, toDecide: 1, yearToConfirm: 2028, myOpen: 2 })).toEqual([
      { text: '1 Urlaubsantrag wartet auf deine Entscheidung', to: '/antraege', urgent: true },
      { text: 'Feiertage für 2028 prüfen und das Jahr bestätigen', to: '/verwaltung/einstellungen', urgent: true },
      { text: '2 eigene Anträge sind noch offen', to: '/urlaub', urgent: false },
    ])
    expect(todoItems({ ...base, toDecide: 3, myOpen: 1 }).map((item) => item.text)).toEqual([
      '3 Urlaubsanträge warten auf deine Entscheidung', '1 eigener Antrag ist noch offen',
    ])
    expect(todoItems({ ...base, toDecide: 0 })).toEqual([])
  })
})

describe('Wochen blättern', () => {
  it('springt eine Woche vor und zurück, auch über den Jahreswechsel', () => {
    expect(shiftWeek('2026-12-14', 1)).toBe('2026-12-21')
    expect(shiftWeek('2026-12-28', 1)).toBe('2027-01-04')
    expect(shiftWeek('2027-01-04', -1)).toBe('2026-12-28')
  })

  it('beschriftet Montag bis Freitag wie Outlook', () => {
    expect(weekLabel('2026-12-14')).toBe('14. Dez. – 18. Dez. 2026')
    expect(weekLabel('2026-12-28')).toBe('28. Dez. 2026 – 1. Jan. 2027')
    expect(weekLabel('2027-03-01')).toBe('1. März – 5. März 2027')
  })
})

describe('peopleThisWeek', () => {
  it('zeigt nur Personen, die Montag bis Freitag fehlen', () => {
    const weekendOnly = { ...base, entries: [...base.entries.slice(0, 1), { ...base.entries[1]!, start: '2027-03-13', end: '2027-03-14' }] }
    expect(peopleThisWeek(weekendOnly).map((person) => person.name)).toEqual(['Lukas Brenner'])
  })
})
