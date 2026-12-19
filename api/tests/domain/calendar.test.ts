import { describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import { calendarEntry, monthRange, yearTotals, type CalendarAbsence, type CalendarEntry } from '../../src/domain/calendar.js';
import { DomainError } from '../../src/domain/errors.js';

const actor = (id: string, overrides: Partial<Actor> = {}): Actor => ({
  id, firstname: id, lastname: 'Test', role: 'mitarbeiter', teamId: 'werkstatt', leadsTeamIds: [], ...overrides,
});

const lukas = actor('lukas');
const kollegin = actor('petra', { teamId: 'lager' });
const teamkollege = actor('mehmet');
const leitung = actor('thomas', { leadsTeamIds: ['werkstatt'] });
const fremdeLeitung = actor('julia', { teamId: 'verkauf', leadsTeamIds: ['verkauf'] });
const admin = actor('hannes', { role: 'admin', teamId: 'verwaltung' });

const absence = (overrides: Partial<CalendarAbsence> = {}): CalendarAbsence => ({
  id: 'a1', employeeId: 'lukas', teamId: 'werkstatt', kind: 'vacation', status: 'Genehmigt',
  start: '2027-03-08', end: '2027-03-12', halfStart: false, halfEnd: true, ...overrides,
});

describe('calendarEntry', () => {
  it('zeigt genehmigten Urlaub allen als Urlaub, mit halben Tagen', () => {
    for (const viewer of [lukas, kollegin, teamkollege, leitung, admin]) {
      expect(calendarEntry(viewer, absence())).toEqual({
        id: 'a1', employeeId: 'lukas', start: '2027-03-08', end: '2027-03-12', type: 'vacation', pending: false,
        halfStart: false, halfEnd: true,
      });
    }
  });

  it('zeigt Krankheit nur der Person, ihrer Leitung und Admins als krank, allen anderen als abwesend', () => {
    const sick = absence({ kind: 'sick', status: 'Gemeldet', halfEnd: false });
    expect(calendarEntry(lukas, sick)?.type).toBe('sick');
    expect(calendarEntry(leitung, sick)?.type).toBe('sick');
    expect(calendarEntry(admin, sick)?.type).toBe('sick');
    expect(calendarEntry(teamkollege, sick)?.type).toBe('absent');
    expect(calendarEntry(kollegin, sick)?.type).toBe('absent');
    expect(calendarEntry(fremdeLeitung, sick)?.type).toBe('absent');
  });

  it('zeigt Schulungen allen als Schulung, weil daran nichts vertraulich ist', () => {
    const training = absence({ kind: 'training', status: 'Gemeldet', halfEnd: false });
    for (const viewer of [lukas, kollegin, teamkollege, leitung, fremdeLeitung, admin]) {
      expect(calendarEntry(viewer, training)).toMatchObject({ type: 'training', pending: false });
    }
    expect(calendarEntry(admin, absence({ kind: 'training', status: 'Storniert' }))).toBeNull();
  });

  it('zeigt offene Anträge nur der Person, ihrer Leitung und Admins, als beantragt', () => {
    const open = absence({ status: 'Offen' });
    expect(calendarEntry(lukas, open)).toMatchObject({ type: 'vacation', pending: true });
    expect(calendarEntry(leitung, open)).toMatchObject({ type: 'vacation', pending: true });
    expect(calendarEntry(admin, open)).toMatchObject({ type: 'vacation', pending: true });
    expect(calendarEntry(teamkollege, open)).toBeNull();
    expect(calendarEntry(fremdeLeitung, open)).toBeNull();
  });

  it('lässt abgelehnte und stornierte Einträge weg', () => {
    expect(calendarEntry(admin, absence({ status: 'Abgelehnt' }))).toBeNull();
    expect(calendarEntry(admin, absence({ status: 'Storniert' }))).toBeNull();
    expect(calendarEntry(admin, absence({ kind: 'sick', status: 'Storniert' }))).toBeNull();
  });
});

describe('monthRange', () => {
  it('liefert ersten und letzten Tag des Monats', () => {
    expect(monthRange('2027-02')).toEqual({ start: '2027-02-01', end: '2027-02-28' });
    expect(monthRange('2028-02')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(monthRange('2027-12')).toEqual({ start: '2027-12-01', end: '2027-12-31' });
  });

  it('lehnt ungültige Monate ab', () => {
    for (const bad of ['2027-13', '2027-00', '27-03', '2027-3', '', 'abc']) {
      expect(() => monthRange(bad)).toThrow(DomainError);
    }
  });
});

describe('yearTotals', () => {
  const entry = (overrides: Partial<CalendarEntry>): CalendarEntry => ({
    id: 'e', employeeId: 'p', start: '2027-03-08', end: '2027-03-12', type: 'vacation', pending: false, halfStart: false, halfEnd: false, ...overrides,
  });
  const workdays = [1, 2, 3, 4, 5];

  it('zählt Arbeitstage je Art im Jahr, halbe Tage halb, ohne Feiertage', () => {
    const totals = yearTotals(2027, [
      entry({ halfEnd: true }),
      entry({ id: 'o', start: '2027-05-03', end: '2027-05-04', pending: true }),
      entry({ id: 's', type: 'sick', start: '2027-03-24', end: '2027-03-29' }),
      entry({ id: 't', type: 'training', start: '2027-06-07', end: '2027-06-07' }),
    ], workdays, ['2027-03-26']);
    expect(totals).toEqual({ vacation: 4.5, requested: 2, sick: 3, training: 1 });
  });

  it('zählt nur den Teil im Jahr; ein halber Tag außerhalb des Jahres zählt nicht', () => {
    const totals = yearTotals(2027, [entry({ start: '2026-12-30', end: '2027-01-05', halfStart: true, halfEnd: true })], workdays, []);
    // 1.–5.1.2027: Fr, Mo, Di = 3 Tage, der 5.1. halb.
    expect(totals.vacation).toBe(2.5);
  });
});
