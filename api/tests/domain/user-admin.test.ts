import { describe, expect, it } from 'vitest';
import { blockedReason, statusOf } from '../../src/domain/user-admin.js';

const admin = { id: 'a', role: 'admin', active: true } as const;
const employee = { id: 'm', role: 'mitarbeiter', active: true } as const;

describe('Schutzregeln der Nutzerverwaltung', () => {
  it('schützt den eigenen Zugang', () => {
    expect(blockedReason('lock', admin, 'a', 3)).toMatch(/eigenen/);
    expect(blockedReason('delete', admin, 'a', 3)).toMatch(/eigenen/);
    expect(blockedReason('demote', admin, 'a', 3)).toMatch(/eigene/);
  });

  it('schützt den letzten aktiven Admin', () => {
    for (const action of ['lock', 'delete', 'demote'] as const) {
      expect(blockedReason(action, admin, 'x', 1)).toMatch(/letzte/);
      expect(blockedReason(action, admin, 'x', 2)).toBeNull();
    }
  });

  it('erlaubt alles bei Mitarbeitenden und gesperrten Admins', () => {
    expect(blockedReason('delete', employee, 'a', 1)).toBeNull();
    expect(blockedReason('delete', { ...admin, active: false }, 'x', 1)).toBeNull();
  });
});

describe('Status', () => {
  it('unterscheidet aktiv, eingeladen und gesperrt', () => {
    expect(statusOf({ active: true, claimed: true })).toBe('aktiv');
    expect(statusOf({ active: true, claimed: false })).toBe('eingeladen');
    expect(statusOf({ active: false, claimed: false })).toBe('gesperrt');
  });
});
