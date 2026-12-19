// Wie ein Eintrag aus `bp_audit` im Protokoll erscheint.

const LABELS: Record<string, string> = {
  'vacation.request': 'Urlaub beantragt',
  'vacation.approve': 'Urlaub genehmigt',
  'vacation.reject': 'Urlaub abgelehnt',
  'vacation.withdraw': 'Antrag zurückgezogen',
  'vacation.cancel': 'Urlaub storniert',
  'sick.report': 'Krankmeldung eingetragen',
  'sick.update': 'Krankmeldung geändert',
  'sick.cancel': 'Krankmeldung storniert',
  'training.report': 'Schulung eingetragen',
  'training.update': 'Schulung geändert',
  'training.cancel': 'Schulung storniert',
  'user.create': 'Nutzer angelegt',
  'user.update': 'Nutzer geändert',
  'user.lock': 'Nutzer gesperrt',
  'user.unlock': 'Nutzer entsperrt',
  'user.delete': 'Nutzer gelöscht',
  'user.password_link': 'Passwort-Link gesendet',
  'allowance.save': 'Urlaubskontingent gespeichert',
  'allowance.delete': 'Urlaubskontingent gelöscht',
  'team.create': 'Team angelegt',
  'team.update': 'Team geändert',
  'team.delete': 'Team gelöscht',
  'holiday.import': 'Feiertage übernommen',
  'holiday.create': 'Feiertag eingetragen',
  'holiday.delete': 'Feiertag gelöscht',
  'calendar.confirm': 'Kalenderjahr bestätigt',
  'calendar.unconfirm': 'Kalenderjahr aufgehoben',
  'profile.claim': 'Erste Anmeldung',
  'profile.bootstrap_admin': 'Erster Admin eingerichtet',
};

export const auditLabel = (action: string) => LABELS[action] ?? action;

/**
 * Was betroffen ist. `subject` kommt aus der Datenbank (Name, Team, Antrag); fehlt er,
 * ist der Datensatz gelöscht. Feiertage und Jahre stehen direkt in `recordId`.
 */
export function auditSubject(action: string, recordId: string | null, subject: string | null): string {
  if (subject) return subject;
  const area = action.split('.')[0];
  if (area === 'holiday' && recordId && /^\d{4}-\d{2}-\d{2}$/.test(recordId)) {
    return `${recordId.slice(8, 10)}.${recordId.slice(5, 7)}.${recordId.slice(0, 4)}`;
  }
  if ((area === 'holiday' || area === 'calendar') && recordId) return recordId;
  if (area === 'team') return 'gelöschtes Team';
  if (area === 'vacation') return 'gelöschter Antrag';
  if (area === 'sick' || area === 'training') return 'gelöschter Eintrag';
  return 'gelöschte Person';
}
