import type { TeamAbsence } from '../domain/approval.js';
import type { IsoDate } from '../domain/dates.js';
import type { Queryable } from './pool.js';

export interface DecisionRow {
  id: string;
  employeeId: string;
  employeeName: string;
  teamId: string;
  team: string;
  start: IsoDate;
  end: IsoDate;
  halfStart: boolean;
  halfEnd: boolean;
  bookedDates: IsoDate[];
  status: 'Offen' | 'Genehmigt' | 'Abgelehnt' | 'Storniert';
  note: string;
  decisionNote: string;
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: string;
}

/**
 * Urlaubsanträge, über die jemand entscheiden darf: offene, genehmigte, die noch nicht begonnen haben, und in den
 * letzten 60 Tagen entschiedene oder von der Leitung stornierte. `teamIds` null heißt alle Teams (Admin); sonst ohne
 * Anträge von Admins. Die eigenen Anträge sind nie dabei.
 */
export async function listDecisionRows(db: Queryable, actorId: string, teamIds: string[] | null, today: IsoDate): Promise<DecisionRow[]> {
  const { rows } = await db.query<DecisionRow>(
    `select a.id, a.employee_id as "employeeId", e.firstname || ' ' || e.lastname as "employeeName",
            e.team_id as "teamId", t.name as team, a.start_date as "start", a.end_date as "end",
            a.half_start as "halfStart", a.half_end as "halfEnd", a.booked_dates::text[] as "bookedDates",
            a.status, a.note, a.decision_note as "decisionNote",
            case when d.id is null then null else d.firstname || ' ' || d.lastname end as "decidedBy",
            a.decided_at::text as "decidedAt", a.created_at::text as "createdAt"
       from public.bp_absences a
       join public.bp_employees e on e.id = a.employee_id
       join public.bp_teams t on t.id = e.team_id
       left join public.bp_employees d on d.id = a.decided_by
      where a.kind = 'vacation' and a.employee_id <> $1 and e.deleted_at is null
        and ($2::uuid[] is null or (e.team_id = any($2::uuid[]) and e.role <> 'admin'))
        and (a.status = 'Offen'
             or (a.status = 'Genehmigt' and a.start_date > $3)
             or (a.status in ('Genehmigt', 'Abgelehnt') and a.decided_at > now() - interval '60 days')
             or (a.status = 'Storniert' and a.decided_by is distinct from a.employee_id and a.decided_at > now() - interval '60 days'))
      order by a.start_date, e.lastname, e.firstname`,
    [actorId, teamIds, today],
  );
  return rows;
}

/** Laufende Abwesenheiten (Urlaub offen oder genehmigt, Krankheit) der Teams im Zeitraum. */
export async function listTeamAbsences(db: Queryable, teamIds: string[], from: IsoDate, to: IsoDate): Promise<TeamAbsence[]> {
  if (teamIds.length === 0) return [];
  const { rows } = await db.query<TeamAbsence>(
    `select a.employee_id as "employeeId", e.firstname || ' ' || e.lastname as name, e.team_id as "teamId",
            a.start_date as "start", a.end_date as "end"
       from public.bp_absences a join public.bp_employees e on e.id = a.employee_id
      where e.team_id = any($1::uuid[]) and e.deleted_at is null
        and a.status in ('Offen', 'Genehmigt', 'Gemeldet')
        and a.end_date >= $2 and a.start_date <= $3`,
    [teamIds, from, to],
  );
  return rows;
}

export interface LockedVacation {
  id: string;
  employeeId: string;
  teamId: string;
  role: 'admin' | 'mitarbeiter';
  status: string;
  start: IsoDate;
}

/** Sperrt den Antrag bis zum Ende der Transaktion, damit nur eine Entscheidung durchgeht. */
export async function lockVacation(tx: Queryable, id: string): Promise<LockedVacation | undefined> {
  const { rows } = await tx.query<LockedVacation>(
    `select a.id, a.employee_id as "employeeId", e.team_id as "teamId", e.role, a.status, a.start_date as "start"
       from public.bp_absences a join public.bp_employees e on e.id = a.employee_id
      where a.id = $1 and a.kind = 'vacation'
      for update of a`,
    [id],
  );
  return rows[0];
}

export async function setVacationStatus(
  tx: Queryable,
  id: string,
  status: 'Genehmigt' | 'Abgelehnt' | 'Storniert',
  actorId: string,
  note: string,
): Promise<void> {
  await tx.query(
    `update public.bp_absences set status = $2, decision_note = $3, decided_by = $4, decided_at = now() where id = $1`,
    [id, status, note, actorId],
  );
}

/** Aktive Leitung des Teams, außer der Person selbst. */
export async function activeLeadName(db: Queryable, teamId: string, exceptId: string): Promise<string | null> {
  const { rows } = await db.query<{ name: string }>(
    `select l.firstname || ' ' || l.lastname as name
       from public.bp_teams t join public.bp_employees l on l.id = t.lead_id
      where t.id = $1 and l.id <> $2 and l.active and l.deleted_at is null`,
    [teamId, exceptId],
  );
  return rows[0]?.name ?? null;
}
