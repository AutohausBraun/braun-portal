import { describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import { canDecide, decisionProblem, overlappingNames } from '../../src/domain/approval.js';

const person = (id: string, extra: Partial<Actor> = {}): Actor => ({
  id, firstname: 'T', lastname: 'P', role: 'mitarbeiter', teamId: 'werkstatt', leadsTeamIds: [], ...extra,
});

describe('canDecide', () => {
  const owner = { id: 'lukas', teamId: 'werkstatt', role: 'mitarbeiter' as const };

  it('lässt die Leitung des Teams und Admins entscheiden', () => {
    expect(canDecide(person('lead', { leadsTeamIds: ['werkstatt'] }), owner)).toBe(true);
    expect(canDecide(person('chef', { role: 'admin', teamId: 'verwaltung' }), owner)).toBe(true);
  });

  it('lässt Kollegen und Leitungen anderer Teams nicht entscheiden', () => {
    expect(canDecide(person('kollege'), owner)).toBe(false);
    expect(canDecide(person('lead2', { leadsTeamIds: ['verkauf'] }), owner)).toBe(false);
  });

  it('lässt über Anträge von Admins nur andere Admins entscheiden, auch nicht die Teamleitung', () => {
    const chef = { id: 'hannes', teamId: 'werkstatt', role: 'admin' as const };
    expect(canDecide(person('lead', { leadsTeamIds: ['werkstatt'] }), chef)).toBe(false);
    expect(canDecide(person('peter', { role: 'admin' }), chef)).toBe(true);
  });

  it('lässt niemanden über den eigenen Antrag entscheiden', () => {
    expect(canDecide(person('lukas', { role: 'admin', leadsTeamIds: ['werkstatt'] }), owner)).toBe(false);
  });
});

describe('decisionProblem', () => {
  it('genehmigt auch ohne Kommentar', () => {
    expect(decisionProblem('Genehmigt', '')).toBeNull();
  });

  it('verlangt beim Ablehnen einen Grund', () => {
    expect(decisionProblem('Abgelehnt', '  ')).toBe('Bitte einen Grund für die Ablehnung angeben.');
    expect(decisionProblem('Abgelehnt', 'Inventur')).toBeNull();
  });

  it('begrenzt den Kommentar auf 500 Zeichen', () => {
    expect(decisionProblem('Genehmigt', 'x'.repeat(501))).toBe('Der Kommentar darf höchstens 500 Zeichen lang sein.');
  });
});

describe('overlappingNames', () => {
  const request = { employeeId: 'lukas', teamId: 'werkstatt', start: '2027-03-08', end: '2027-03-12' };
  const absence = (employeeId: string, name: string, start: string, end: string, teamId = 'werkstatt') => ({
    employeeId, name, teamId, start, end,
  });

  it('nennt Kollegen aus dem Team, die im Zeitraum fehlen, je einmal und sortiert', () => {
    expect(
      overlappingNames(request, [
        absence('mia', 'Mia Wolf', '2027-03-12', '2027-03-20'),
        absence('ben', 'Ben Kraus', '2027-03-01', '2027-03-08'),
        absence('ben', 'Ben Kraus', '2027-03-10', '2027-03-10'),
      ]),
    ).toEqual(['Ben Kraus', 'Mia Wolf']);
  });

  it('übergeht die Person selbst, andere Teams und Zeiten daneben', () => {
    expect(
      overlappingNames(request, [
        absence('lukas', 'Lukas Bauer', '2027-03-08', '2027-03-12'),
        absence('ina', 'Ina Roth', '2027-03-08', '2027-03-12', 'verkauf'),
        absence('mia', 'Mia Wolf', '2027-03-13', '2027-03-20'),
      ]),
    ).toEqual([]);
  });
});
