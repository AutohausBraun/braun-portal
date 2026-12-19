import {
  activeAdminIds, activeRecipients, insertNotifications, vacationContext, type NewNotification,
} from '../db/notifications.js';
import type { Queryable } from '../db/pool.js';
import type { Actor } from '../domain/actor.js';
import { approverIds, cancelRecipientIds, notificationText, type NotificationKind } from '../domain/notifications.js';
import { sumDays, weigh } from '../domain/vacation-days.js';
import type { Mail } from '../mail/mailer.js';
import type { Deps } from './deps.js';

/**
 * Legt die Benachrichtigungen zu einem Urlaubsantrag in derselben Transaktion an und gibt die E-Mails zurück.
 * Die Mails gehen erst nach dem Commit raus (`sendMails`), damit keine Mail zu einer zurückgerollten Änderung entsteht.
 */
export async function notifyVacation(
  deps: Deps,
  tx: Queryable,
  kind: NotificationKind,
  absenceId: string,
  actor: Actor,
  note: string,
): Promise<Mail[]> {
  const context = await vacationContext(tx, absenceId, deps.today());

  let ids: string[];
  if (kind === 'vacation.request' || kind === 'vacation.withdraw') ids = approverIds(context.owner, context.lead, await activeAdminIds(tx));
  else if (kind === 'vacation.cancel') ids = cancelRecipientIds(context.owner, context.lead, actor.id);
  else ids = [context.owner.id];

  const recipients = await activeRecipients(tx, ids.filter((id) => id !== actor.id));
  const event = {
    kind,
    actorName: `${actor.firstname} ${actor.lastname}`,
    ownerName: context.owner.name,
    start: context.start,
    end: context.end,
    days: sumDays(weigh(context.bookedDates, context.halfStart, context.halfEnd)),
    note,
  };

  const items: NewNotification[] = recipients.map((recipient) => ({
    recipientId: recipient.id,
    actorId: actor.id,
    absenceId,
    kind,
    ...notificationText(event, recipient.id === context.owner.id),
  }));
  await insertNotifications(tx, items);

  return recipients.flatMap((recipient, index) => {
    const item = items[index]!;
    return recipient.email ? [{ to: recipient.email, name: recipient.firstname, subject: item.title, text: item.body, link: item.link }] : [];
  });
}

/** Schickt die Mails; ein Fehler beim Versand hält die schon gespeicherte Änderung nicht auf. */
export async function sendMails(deps: Deps, mails: Mail[]): Promise<void> {
  if (!deps.mailer) return;
  await Promise.all(
    mails.map((mail) =>
      deps.mailer!.send(mail).catch((error: unknown) => {
        console.error(`Mail "${mail.subject}" konnte nicht gesendet werden:`, error);
      }),
    ),
  );
}
