import { describe, expect, it } from 'vitest';
import { auditLabel, auditSubject } from '../../src/domain/audit-log.js';
import { approverIds, cancelRecipientIds, notificationText } from '../../src/domain/notifications.js';

const lukas = { id: 'lukas', role: 'mitarbeiter' as const };
const thomas = { id: 'thomas', absentToday: false };

describe('approverIds', () => {
  it('benachrichtigt die Teamleitung', () => {
    expect(approverIds(lukas, thomas, ['hannes', 'peter'])).toEqual(['thomas']);
  });

  it('nimmt die Admins, wenn die Leitung fehlt, heute abwesend ist oder selbst beantragt', () => {
    expect(approverIds(lukas, null, ['hannes', 'peter'])).toEqual(['hannes', 'peter']);
    expect(approverIds(lukas, { ...thomas, absentToday: true }, ['hannes'])).toEqual(['hannes']);
    expect(approverIds({ id: 'thomas', role: 'mitarbeiter' }, thomas, ['hannes'])).toEqual(['hannes']);
  });

  it('schickt Anträge von Admins an die anderen Admins', () => {
    expect(approverIds({ id: 'hannes', role: 'admin' }, thomas, ['hannes', 'peter'])).toEqual(['peter']);
  });
});

describe('cancelRecipientIds', () => {
  it('benachrichtigt die Person und die Leitung, aber nie wer storniert', () => {
    expect(cancelRecipientIds(lukas, thomas, 'hannes')).toEqual(['lukas', 'thomas']);
    expect(cancelRecipientIds(lukas, thomas, 'thomas')).toEqual(['lukas']);
    expect(cancelRecipientIds({ id: 'peter', role: 'admin' }, thomas, 'hannes')).toEqual(['peter']);
  });
});

describe('notificationText', () => {
  const event = { actorName: 'Thomas Wagner', ownerName: 'Lukas Brenner', start: '2027-03-08', end: '2027-03-12', days: 4.5, note: '' };

  it('beschreibt einen neuen Antrag für die Entscheider', () => {
    expect(notificationText({ ...event, kind: 'vacation.request', note: 'Hochzeit' }, false)).toEqual({
      title: 'Lukas Brenner beantragt Urlaub',
      body: '08.03.2027 – 12.03.2027 (4,5 Tage) „Hochzeit“',
      link: '/antraege',
    });
  });

  it('nennt bei Ablehnung und Stornierung den Grund', () => {
    expect(notificationText({ ...event, kind: 'vacation.reject', note: 'Inventur' }, true).body)
      .toBe('08.03.2027 – 12.03.2027 (4,5 Tage), abgelehnt von Thomas Wagner: „Inventur“');
    expect(notificationText({ ...event, kind: 'vacation.cancel', note: 'Messe' }, true).title).toBe('Dein genehmigter Urlaub ist storniert');
    expect(notificationText({ ...event, kind: 'vacation.cancel', note: 'Messe' }, false)).toMatchObject({
      title: 'Urlaub von Lukas Brenner storniert',
      link: '/antraege',
    });
  });

  it('schreibt einen einzelnen Tag ohne Spanne', () => {
    expect(notificationText({ ...event, kind: 'vacation.approve', end: event.start, days: 1 }, true).body)
      .toBe('08.03.2027 (1 Tag), genehmigt von Thomas Wagner.');
  });
});

describe('Protokoll', () => {
  it('übersetzt Aktionen und nennt Gelöschtes', () => {
    expect(auditLabel('vacation.cancel')).toBe('Urlaub storniert');
    expect(auditLabel('etwas.neues')).toBe('etwas.neues');
    expect(auditLabel('sick.report')).toBe('Krankmeldung eingetragen');
    expect(auditSubject('training.cancel', 'x', null)).toBe('gelöschter Eintrag');
    expect(auditSubject('user.update', 'x', 'Lukas Brenner')).toBe('Lukas Brenner');
    expect(auditSubject('team.delete', 'x', null)).toBe('gelöschtes Team');
    expect(auditSubject('holiday.create', '2027-12-24', null)).toBe('24.12.2027');
    expect(auditSubject('calendar.confirm', '2027', null)).toBe('2027');
  });
});
