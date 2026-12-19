import type { IsoDate } from '../domain/dates.js';
import type { NotificationKind } from '../domain/notifications.js';
import type { Queryable } from './pool.js';

export interface VacationContext {
  owner: { id: string; name: string; role: 'admin' | 'mitarbeiter' };
  /** Aktive Leitung des Teams der Person, mit der Angabe, ob sie heute abwesend ist. */
  lead: { id: string; absentToday: boolean } | null;
  start: IsoDate;
  end: IsoDate;
  bookedDates: IsoDate[];
  halfStart: boolean;
  halfEnd: boolean;
  note: string;
}

/** Was eine Benachrichtigung über den Urlaubsantrag braucht. */
export async function vacationContext(tx: Queryable, absenceId: string, today: IsoDate): Promise<VacationContext> {
  const { rows } = await tx.query<VacationContext & { ownerId: string; ownerName: string; ownerRole: 'admin' | 'mitarbeiter'; leadId: string | null; leadAbsent: boolean }>(
    `select e.id as "ownerId", e.firstname || ' ' || e.lastname as "ownerName", e.role as "ownerRole",
            l.id as "leadId",
            exists (select 1 from public.bp_absences x
                     where x.employee_id = l.id and x.status in ('Genehmigt', 'Gemeldet')
                       and $2::date between x.start_date and x.end_date) as "leadAbsent",
            a.start_date as "start", a.end_date as "end", a.booked_dates::text[] as "bookedDates",
            a.half_start as "halfStart", a.half_end as "halfEnd", a.note
       from public.bp_absences a
       join public.bp_employees e on e.id = a.employee_id
       left join public.bp_teams t on t.id = e.team_id
       left join public.bp_employees l on l.id = t.lead_id and l.active and l.deleted_at is null
      where a.id = $1`,
    [absenceId, today],
  );
  const row = rows[0]!;
  return {
    owner: { id: row.ownerId, name: row.ownerName, role: row.ownerRole },
    lead: row.leadId ? { id: row.leadId, absentToday: row.leadAbsent } : null,
    start: row.start,
    end: row.end,
    bookedDates: row.bookedDates,
    halfStart: row.halfStart,
    halfEnd: row.halfEnd,
    note: row.note,
  };
}

export async function activeAdminIds(tx: Queryable): Promise<string[]> {
  const { rows } = await tx.query<{ id: string }>(
    `select id from public.bp_employees where role = 'admin' and active and deleted_at is null order by lastname, firstname`,
  );
  return rows.map((row) => row.id);
}

export interface Recipient {
  id: string;
  firstname: string;
  /** Leer, wenn die Person gelöscht ist oder keine Adresse hat. */
  email: string | null;
}

/** Empfänger, die aktiv und nicht gelöscht sind. */
export async function activeRecipients(tx: Queryable, ids: string[]): Promise<Recipient[]> {
  if (ids.length === 0) return [];
  const { rows } = await tx.query<Recipient>(
    `select id, firstname, nullif(email, '') as email from public.bp_employees
      where id = any($1::uuid[]) and active and deleted_at is null`,
    [ids],
  );
  return rows;
}

export interface NewNotification {
  recipientId: string;
  actorId: string;
  absenceId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  link: string;
}

export async function insertNotifications(tx: Queryable, items: NewNotification[]): Promise<void> {
  if (items.length === 0) return;
  await tx.query(
    `insert into public.bp_notifications (recipient_id, actor_id, absence_id, kind, title, body, link)
     select * from unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::text[], $5::text[], $6::text[], $7::text[])`,
    [
      items.map((item) => item.recipientId),
      items.map((item) => item.actorId),
      items.map((item) => item.absenceId),
      items.map((item) => item.kind),
      items.map((item) => item.title),
      items.map((item) => item.body),
      items.map((item) => item.link),
    ],
  );
}

export interface NotificationRow {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string;
  link: string;
  createdAt: string;
  read: boolean;
}

export async function listNotifications(db: Queryable, recipientId: string, limit: number): Promise<NotificationRow[]> {
  const { rows } = await db.query<NotificationRow>(
    `select id::int as id, kind, title, body, link, created_at::text as "createdAt", read_at is not null as read
       from public.bp_notifications where recipient_id = $1 order by id desc limit $2`,
    [recipientId, limit],
  );
  return rows;
}

export async function countUnread(db: Queryable, recipientId: string): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    'select count(*)::int as count from public.bp_notifications where recipient_id = $1 and read_at is null',
    [recipientId],
  );
  return rows[0]!.count;
}

/** Markiert die eigenen Benachrichtigungen als gelesen; `ids` null heißt alle. */
export async function markRead(db: Queryable, recipientId: string, ids: number[] | null): Promise<void> {
  await db.query(
    `update public.bp_notifications set read_at = now()
      where recipient_id = $1 and read_at is null and ($2::bigint[] is null or id = any($2::bigint[]))`,
    [recipientId, ids],
  );
}
