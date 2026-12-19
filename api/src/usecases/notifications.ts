import { listAuditRows } from '../db/audit-log.js';
import { countUnread, listNotifications, markRead, type NotificationRow } from '../db/notifications.js';
import { isAdmin, type Actor } from '../domain/actor.js';
import { auditLabel, auditSubject } from '../domain/audit-log.js';
import { DomainError } from '../domain/errors.js';
import type { Deps } from './deps.js';

/** Die letzten 30 Hinweise für die Glocke und wie viele davon ungelesen sind. */
export async function listMyNotifications(deps: Deps, actor: Actor): Promise<{ items: NotificationRow[]; unread: number }> {
  const [items, unread] = await Promise.all([listNotifications(deps.db, actor.id, 30), countUnread(deps.db, actor.id)]);
  return { items, unread };
}

/**
 * Markiert eigene Hinweise als gelesen (ohne `ids` alle). Kein Protokolleintrag: Lesen ändert keine Fachdaten
 * und würde das Protokoll nur füllen.
 */
export async function markNotificationsRead(deps: Deps, actor: Actor, ids?: number[]): Promise<void> {
  await markRead(deps.db, actor.id, ids ?? null);
}

export interface AuditEntry {
  id: number;
  at: string;
  actor: string;
  action: string;
  label: string;
  subject: string;
}

const PAGE = 50;

/** Änderungsprotokoll für Admins, neueste zuerst, 50 je Seite. */
export async function listAuditLog(deps: Deps, actor: Actor, before?: number): Promise<{ entries: AuditEntry[]; next: number | null }> {
  if (!isAdmin(actor)) throw new DomainError('forbidden', 'Das Protokoll sehen nur Admins.');
  const rows = await listAuditRows(deps.db, before ?? null, PAGE + 1);
  const page = rows.slice(0, PAGE);
  return {
    entries: page.map((row) => ({
      id: row.id,
      at: row.at,
      actor: row.actor ?? 'gelöschte Person',
      action: row.action,
      label: auditLabel(row.action),
      subject: auditSubject(row.action, row.recordId, row.subject),
    })),
    next: rows.length > PAGE ? page[page.length - 1]!.id : null,
  };
}
