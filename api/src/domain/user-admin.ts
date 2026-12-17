/** Was die Schutzregeln über die betroffene Person wissen müssen. */
export interface AdminTarget {
  id: string;
  role: 'admin' | 'mitarbeiter';
  active: boolean;
}

export type GuardedAction = 'lock' | 'delete' | 'demote';

const VERB: Record<GuardedAction, string> = {
  lock: 'gesperrt werden',
  delete: 'gelöscht werden',
  demote: 'die Admin-Rolle verlieren',
};

/**
 * Warum eine Aktion nicht erlaubt ist, oder null. Niemand sperrt, löscht oder
 * entmachtet sich selbst, und es bleibt immer mindestens ein aktiver Admin.
 * `activeAdmins` zählt die aktiven Admins einschließlich der betroffenen Person.
 */
export function blockedReason(action: GuardedAction, target: AdminTarget, actorId: string, activeAdmins: number): string | null {
  if (target.id === actorId) {
    return action === 'demote'
      ? 'Die eigene Admin-Rolle kannst du nicht abgeben.'
      : `Den eigenen Zugang kannst du nicht ${action === 'lock' ? 'sperren' : 'löschen'}.`;
  }
  if (target.role === 'admin' && target.active && activeAdmins <= 1) {
    return `Der letzte Admin kann nicht ${VERB[action]}.`;
  }
  return null;
}

export type UserStatus = 'aktiv' | 'eingeladen' | 'gesperrt';

/** Eingeladen ist, wer sich noch nie angemeldet hat; gesperrt geht vor. */
export function statusOf(user: { active: boolean; claimed: boolean }): UserStatus {
  if (!user.active) return 'gesperrt';
  return user.claimed ? 'aktiv' : 'eingeladen';
}
