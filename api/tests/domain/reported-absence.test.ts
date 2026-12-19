import { describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import { DomainError } from '../../src/domain/errors.js';
import { canReport, checkPeriod, overlapMessage, reportForbidden } from '../../src/domain/reported-absence.js';

const actor = (id: string, overrides: Partial<Actor> = {}): Actor => ({
  id, firstname: id, lastname: 'Test', role: 'mitarbeiter', teamId: 'werkstatt', leadsTeamIds: [], ...overrides,
});

const lukas = { id: 'lukas', teamId: 'werkstatt', role: 'mitarbeiter' as const };
const hannes = { id: 'hannes', teamId: 'verwaltung', role: 'admin' as const };
const leitung = actor('thomas', { leadsTeamIds: ['werkstatt'] });
const kollege = actor('mehmet');
const fremdeLeitung = actor('julia', { teamId: 'verkauf', leadsTeamIds: ['verkauf'] });
const admin = actor('hannes', { role: 'admin', teamId: 'verwaltung' });
const zweiterAdmin = actor('georg', { role: 'admin', teamId: 'verwaltung' });

describe('canReport', () => {
  it('lässt Krankmeldungen von der Leitung fürs eigene Team und von Admins eintragen, nie für sich selbst', () => {
    expect(canReport(leitung, lukas, 'sick')).toBe(true);
    expect(canReport(admin, lukas, 'sick')).toBe(true);
    expect(canReport(kollege, lukas, 'sick')).toBe(false);
    expect(canReport(fremdeLeitung, lukas, 'sick')).toBe(false);
    expect(canReport(actor('lukas'), lukas, 'sick')).toBe(false);
    expect(canReport(admin, hannes, 'sick')).toBe(false);
    expect(canReport(zweiterAdmin, hannes, 'sick')).toBe(true);
  });

  it('lässt Schulungen nur von Admins eintragen, auch für sich selbst', () => {
    expect(canReport(admin, lukas, 'training')).toBe(true);
    expect(canReport(admin, hannes, 'training')).toBe(true);
    expect(canReport(leitung, lukas, 'training')).toBe(false);
  });

  it('erklärt, wer stattdessen einträgt', () => {
    expect(reportForbidden(actor('lukas'), lukas, 'sick')).toBe('Die eigene Krankmeldung trägt die Teamleitung oder ein Admin ein.');
    expect(reportForbidden(actor('lea', { teamId: 'verwaltung', leadsTeamIds: ['verwaltung'] }), hannes, 'sick')).toBe('Krankmeldungen von Admins trägt ein anderer Admin ein.');
    expect(reportForbidden(kollege, lukas, 'sick')).toBe('Krankmeldungen tragen die Teamleitung oder ein Admin ein.');
    expect(reportForbidden(leitung, lukas, 'training')).toBe('Schulungen tragen Admins ein.');
  });
});

describe('checkPeriod', () => {
  it('nimmt gültige Zeiträume und weist verdrehte oder zu lange ab', () => {
    expect(() => checkPeriod('2027-03-08', '2027-03-08')).not.toThrow();
    expect(() => checkPeriod('2027-03-09', '2027-03-08')).toThrow(DomainError);
    expect(() => checkPeriod('2027-01-01', '2030-01-01')).toThrow('Bitte höchstens zwei Jahre auf einmal erfassen.');
  });
});

describe('overlapMessage', () => {
  it('nennt, was im Zeitraum schon steht', () => {
    expect(overlapMessage('vacation')).toBe('In diesem Zeitraum ist schon Urlaub eingetragen oder beantragt.');
    expect(overlapMessage('sick')).toBe('In diesem Zeitraum gibt es schon eine Krankmeldung.');
    expect(overlapMessage('training')).toBe('In diesem Zeitraum gibt es schon eine Schulung.');
  });
});
