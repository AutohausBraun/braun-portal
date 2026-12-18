import { describe, expect, it } from 'vitest';
import { deleteBlockedReason, leadBlockedReason } from '../../src/domain/teams.js';

describe('Team löschen', () => {
  it('geht nur, solange niemand im Team ist', () => {
    expect(deleteBlockedReason(0)).toBeNull();
    expect(deleteBlockedReason(1)).toBe('Im Team ist noch 1 Person. Ordne sie erst einem anderen Team zu.');
    expect(deleteBlockedReason(3)).toBe('Im Team sind noch 3 Personen. Ordne sie erst einem anderen Team zu.');
  });
});

describe('Leitung setzen', () => {
  const team = 'team-1';

  it('nimmt eine aktive Person aus dem Team', () => {
    expect(leadBlockedReason(team, { teamId: team, active: true })).toBeNull();
  });

  it('lehnt Personen aus anderen Teams ab', () => {
    expect(leadBlockedReason(team, { teamId: 'team-2', active: true })).toBe(
      'Die Leitung muss zum Team gehören. Ordne die Person erst diesem Team zu.',
    );
  });

  it('lehnt gesperrte und unbekannte Personen ab', () => {
    expect(leadBlockedReason(team, { teamId: team, active: false })).toBe('Gesperrte Personen können kein Team leiten.');
    expect(leadBlockedReason(team, undefined)).toBe('Diese Person gibt es nicht (mehr).');
  });
});
