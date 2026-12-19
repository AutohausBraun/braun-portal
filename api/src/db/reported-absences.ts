import type { IsoDate } from '../domain/dates.js';
import type { ReportedKind } from '../domain/reported-absence.js';
import type { Queryable } from './pool.js';

export interface ReportedRow {
  id: string;
  kind: ReportedKind;
  employeeId: string;
  employeeName: string;
  teamId: string;
  team: string;
  role: 'admin' | 'mitarbeiter';
  start: IsoDate;
  end: IsoDate;
  /** Regelmäßige Arbeitstage der Person, um die betroffenen Tage zu zählen. */
  workdays: number[];
  certificate: boolean;
  status: 'Gemeldet' | 'Storniert';
  reportedBy: string | null;
}

/**
 * Krankmeldungen und Schulungen der Teams (`teamIds` null: alle): laufende und kommende, dazu in den letzten
 * 60 Tagen beendete oder stornierte. Wer davon was sehen darf, entscheidet die Domäne.
 */
export async function listReportedRows(db: Queryable, teamIds: string[] | null, today: IsoDate): Promise<ReportedRow[]> {
  const { rows } = await db.query<ReportedRow>(
    `select a.id, a.kind, a.employee_id as "employeeId", e.firstname || ' ' || e.lastname as "employeeName",
            e.team_id as "teamId", t.name as team, e.role,
            to_char(a.start_date, 'YYYY-MM-DD') as "start", to_char(a.end_date, 'YYYY-MM-DD') as "end",
            e.workdays, a.certificate, a.status,
            case when c.id is null then null else c.firstname || ' ' || c.lastname end as "reportedBy"
       from public.bp_absences a
       join public.bp_employees e on e.id = a.employee_id
       join public.bp_teams t on t.id = e.team_id
       left join public.bp_employees c on c.id = a.created_by
      where a.kind in ('sick', 'training') and e.deleted_at is null
        and ($1::uuid[] is null or e.team_id = any($1::uuid[]))
        and ((a.status = 'Gemeldet' and a.end_date >= $2::date - 60)
             or (a.status = 'Storniert' and a.decided_at > now() - interval '60 days'))
      order by a.start_date, e.lastname, e.firstname`,
    [teamIds, today],
  );
  return rows;
}

export interface ReportablePerson {
  id: string;
  name: string;
  teamId: string;
  team: string;
  role: 'admin' | 'mitarbeiter';
}

/** Aktive Personen der Teams (`teamIds` null: alle), nach Name. */
export async function listReportablePeople(db: Queryable, teamIds: string[] | null): Promise<ReportablePerson[]> {
  const { rows } = await db.query<ReportablePerson>(
    `select e.id, e.firstname || ' ' || e.lastname as name, e.team_id as "teamId", t.name as team, e.role
       from public.bp_employees e join public.bp_teams t on t.id = e.team_id
      where e.active and e.deleted_at is null and ($1::uuid[] is null or e.team_id = any($1::uuid[]))
      order by e.firstname, e.lastname, e.id`,
    [teamIds],
  );
  return rows;
}

export interface PersonToReport {
  id: string;
  teamId: string;
  role: 'admin' | 'mitarbeiter';
  active: boolean;
  workdays: number[];
}

/** Sperrt die Person, damit zwei gleichzeitige Einträge sich nicht überschneiden. */
export async function lockPerson(tx: Queryable, id: string): Promise<PersonToReport | undefined> {
  const { rows } = await tx.query<PersonToReport>(
    `select id, team_id as "teamId", role, active and deleted_at is null as active, workdays
       from public.bp_employees where id = $1 for update`,
    [id],
  );
  return rows[0];
}

export interface LockedReport {
  id: string;
  kind: ReportedKind;
  employeeId: string;
  status: string;
  start: IsoDate;
  end: IsoDate;
  certificate: boolean;
}

export async function lockReport(tx: Queryable, id: string): Promise<LockedReport | undefined> {
  const { rows } = await tx.query<LockedReport>(
    `select id, kind, employee_id as "employeeId", status, certificate,
            to_char(start_date, 'YYYY-MM-DD') as "start", to_char(end_date, 'YYYY-MM-DD') as "end"
       from public.bp_absences where id = $1 and kind in ('sick', 'training') for update`,
    [id],
  );
  return rows[0];
}

export async function findByRequestKey(tx: Queryable, requestKey: string): Promise<{ id: string; employeeId: string; booked: IsoDate[] } | undefined> {
  const { rows } = await tx.query<{ id: string; employeeId: string; booked: IsoDate[] }>(
    `select id, employee_id as "employeeId", booked_dates::text[] as booked from public.bp_absences where request_key = $1`,
    [requestKey],
  );
  return rows[0];
}

/** Art der ersten laufenden Abwesenheit der Person im Zeitraum (ohne den Eintrag selbst), sonst null. */
export async function overlappingKind(
  tx: Queryable, employeeId: string, start: IsoDate, end: IsoDate, exceptId: string | null,
): Promise<'vacation' | ReportedKind | null> {
  const { rows } = await tx.query<{ kind: 'vacation' | ReportedKind }>(
    `select kind from public.bp_absences
      where employee_id = $1 and start_date <= $3 and end_date >= $2
        and status in ('Offen', 'Genehmigt', 'Gemeldet') and ($4::uuid is null or id <> $4)
      order by start_date limit 1`,
    [employeeId, start, end, exceptId],
  );
  return rows[0]?.kind ?? null;
}

export async function holidaysBetween(tx: Queryable, start: IsoDate, end: IsoDate): Promise<IsoDate[]> {
  const { rows } = await tx.query<{ day: IsoDate }>(
    `select to_char(day, 'YYYY-MM-DD') as day from public.bp_holidays where day between $1 and $2`,
    [start, end],
  );
  return rows.map((row) => row.day);
}

export async function insertReport(
  tx: Queryable,
  input: { employeeId: string; kind: ReportedKind; start: IsoDate; end: IsoDate; booked: IsoDate[]; certificate: boolean; requestKey: string; actorId: string },
): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    `insert into public.bp_absences (employee_id, kind, start_date, end_date, status, booked_dates, certificate, request_key, created_by)
     values ($1, $2, $3, $4, 'Gemeldet', $5::date[], $6, $7, $8) returning id`,
    [input.employeeId, input.kind, input.start, input.end, input.booked, input.certificate, input.requestKey, input.actorId],
  );
  return rows[0]!.id;
}

export async function updateReport(
  tx: Queryable, id: string, input: { start: IsoDate; end: IsoDate; booked: IsoDate[]; certificate: boolean },
): Promise<void> {
  await tx.query(
    `update public.bp_absences set start_date = $2, end_date = $3, booked_dates = $4::date[], certificate = $5 where id = $1`,
    [id, input.start, input.end, input.booked, input.certificate],
  );
}

export async function cancelReport(tx: Queryable, id: string, actorId: string): Promise<void> {
  await tx.query(`update public.bp_absences set status = 'Storniert', decided_by = $2, decided_at = now() where id = $1`, [id, actorId]);
}
