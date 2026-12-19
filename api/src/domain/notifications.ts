import type { IsoDate } from './dates.js';

export type NotificationKind = 'vacation.request' | 'vacation.approve' | 'vacation.reject' | 'vacation.withdraw' | 'vacation.cancel';

/**
 * Wer über Anträge benachrichtigt wird: die aktive Teamleitung, wenn sie heute nicht abwesend ist.
 * Sonst, und bei Anträgen von Admins oder der Leitung selbst, alle aktiven Admins außer der Person.
 */
export function approverIds(
  owner: { id: string; role: 'admin' | 'mitarbeiter' },
  lead: { id: string; absentToday: boolean } | null,
  adminIds: string[],
): string[] {
  if (owner.role !== 'admin' && lead && lead.id !== owner.id && !lead.absentToday) return [lead.id];
  return adminIds.filter((id) => id !== owner.id);
}

/** Wer über eine Stornierung erfährt: die Person und, wenn jemand anderes storniert hat, die Teamleitung. */
export function cancelRecipientIds(
  owner: { id: string; role: 'admin' | 'mitarbeiter' },
  lead: { id: string } | null,
  actorId: string,
): string[] {
  const ids = [owner.id];
  if (owner.role !== 'admin' && lead && lead.id !== owner.id) ids.push(lead.id);
  return ids.filter((id) => id !== actorId);
}

export interface VacationEvent {
  kind: NotificationKind;
  actorName: string;
  ownerName: string;
  start: IsoDate;
  end: IsoDate;
  days: number;
  /** Notiz zum Antrag, Kommentar oder Grund der Entscheidung. */
  note: string;
}

export interface NotificationText {
  title: string;
  body: string;
  /** Seite im Portal, auf der es weitergeht. */
  link: string;
}

const day = (value: IsoDate) => `${value.slice(8, 10)}.${value.slice(5, 7)}.${value.slice(0, 4)}`;
const range = (start: IsoDate, end: IsoDate) => (start === end ? day(start) : `${day(start)} – ${day(end)}`);
const days = (count: number) => `${String(count).replace('.', ',')} ${count === 1 ? 'Tag' : 'Tage'}`;
const quoted = (note: string) => (note.trim() ? ` „${note.trim()}“` : '');

/** Text der Benachrichtigung, aus Sicht der Person, die sie bekommt. */
export function notificationText(event: VacationEvent, forOwner: boolean): NotificationText {
  const when = `${range(event.start, event.end)} (${days(event.days)})`;
  switch (event.kind) {
    case 'vacation.request':
      return { title: `${event.ownerName} beantragt Urlaub`, body: `${when}${quoted(event.note)}`, link: '/antraege' };
    case 'vacation.withdraw':
      return { title: `${event.ownerName} hat einen Urlaubsantrag zurückgezogen`, body: when, link: '/antraege' };
    case 'vacation.approve':
      return { title: 'Dein Urlaub ist genehmigt', body: `${when}, genehmigt von ${event.actorName}.${quoted(event.note)}`, link: '/urlaub' };
    case 'vacation.reject':
      return { title: 'Dein Urlaubsantrag ist abgelehnt', body: `${when}, abgelehnt von ${event.actorName}:${quoted(event.note)}`, link: '/urlaub' };
    case 'vacation.cancel':
      return forOwner
        ? { title: 'Dein genehmigter Urlaub ist storniert', body: `${when}, storniert von ${event.actorName}:${quoted(event.note)}`, link: '/urlaub' }
        : { title: `Urlaub von ${event.ownerName} storniert`, body: `${when}, storniert von ${event.actorName}:${quoted(event.note)}`, link: '/antraege' };
  }
}
