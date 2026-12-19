import type { Db, Queryable } from '../db/pool.js';
import type { IsoDate } from '../domain/dates.js';
import type { Mailer } from '../mail/mailer.js';

/** Was jeder Anwendungsfall von außen bekommt. Tests setzen hier eine Test-Datenbank und ein festes Datum ein. */
export interface Deps {
  db: Db;
  /** Heutiger Tag im Betrieb (Europe/Berlin). */
  today: () => IsoDate;
  /** Versand der E-Mails zu Benachrichtigungen; ohne Mailer entstehen nur die Hinweise im Portal. */
  mailer?: Mailer;
}

export function todayInBerlin(): IsoDate {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
}

/** Jeder schreibende Anwendungsfall hinterlässt genau einen Eintrag im Protokoll. */
export async function audit(tx: Queryable, actorId: string, action: string, recordId: string): Promise<void> {
  await tx.query('insert into public.bp_audit(actor, action, record_id) values ($1, $2, $3)', [actorId, action, recordId]);
}
