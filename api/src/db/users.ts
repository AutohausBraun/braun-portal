import type { Allowance } from '../domain/balance.js';
import type { IsoDate } from '../domain/dates.js';
import type { Queryable } from './pool.js';

export interface UserRow {
  id: string;
  firstname: string;
  lastname: string;
  email: string;
  role: 'admin' | 'mitarbeiter';
  teamId: string;
  teamName: string;
  leadsTeam: boolean;
  active: boolean;
  /** Mit einem Anmeldekonto verknüpft, also schon einmal angemeldet. */
  claimed: boolean;
  authUserId: string | null;
  startDate: IsoDate | null;
}

const SELECT = `select e.id, e.firstname, e.lastname, e.email, e.role, e.team_id as "teamId", t.name as "teamName",
    coalesce(t.lead_id = e.id, false) as "leadsTeam", e.active, e.auth_user_id is not null as claimed,
    e.auth_user_id as "authUserId", e.start_date as "startDate"
  from public.bp_employees e join public.bp_teams t on t.id = e.team_id
  where e.deleted_at is null`;

export async function listUserRows(db: Queryable): Promise<UserRow[]> {
  return (await db.query<UserRow>(`${SELECT} order by e.lastname, e.firstname, e.id`)).rows;
}

/** Sperrt die Zeile bis zum Ende der Transaktion, damit zwei Admins sich nicht überholen. */
export async function findUserRowForUpdate(tx: Queryable, id: string): Promise<UserRow | undefined> {
  return (await tx.query<UserRow>(`${SELECT} and e.id = $1 for update of e`, [id])).rows[0];
}

export async function findUserRow(db: Queryable, id: string): Promise<UserRow | undefined> {
  return (await db.query<UserRow>(`${SELECT} and e.id = $1`, [id])).rows[0];
}

export async function listTeams(db: Queryable): Promise<{ id: string; name: string }[]> {
  return (await db.query<{ id: string; name: string }>('select id, name from public.bp_teams order by name')).rows;
}

export async function teamExists(db: Queryable, id: string): Promise<boolean> {
  return Boolean((await db.query('select 1 from public.bp_teams where id = $1', [id])).rowCount);
}

/** Zählt die aktiven Admins und sperrt sie, damit die Zahl bis zum Ende der Transaktion stimmt. */
export async function countActiveAdminsForUpdate(tx: Queryable): Promise<number> {
  const { rowCount } = await tx.query(
    `select id from public.bp_employees where role = 'admin' and active and deleted_at is null order by id for update`,
  );
  return rowCount ?? 0;
}

export async function listAllowancesForYear(db: Queryable, year: number): Promise<(Allowance & { employeeId: string })[]> {
  const { rows } = await db.query<Allowance & { employeeId: string }>(
    `select employee_id as "employeeId", year, days, carry::float8 as carry, carry_until::text as "carryUntil"
       from public.bp_allowances where year = $1`,
    [year],
  );
  return rows;
}

export interface CountedVacation {
  employeeId: string;
  status: 'Offen' | 'Genehmigt';
  halfStart: boolean;
  halfEnd: boolean;
  bookedDates: IsoDate[];
}

/** Alle offenen und genehmigten Urlaube aller Personen. */
export async function listCountedVacations(db: Queryable): Promise<CountedVacation[]> {
  const { rows } = await db.query<CountedVacation>(
    `select employee_id as "employeeId", status, half_start as "halfStart", half_end as "halfEnd",
            booked_dates::text[] as "bookedDates"
       from public.bp_absences where kind = 'vacation' and status in ('Offen', 'Genehmigt')`,
  );
  return rows;
}

/** Setzt den Jahresanspruch; ein vorhandener Übertrag bleibt unberührt. */
export async function setAllowanceDays(tx: Queryable, employeeId: string, year: number, days: number): Promise<void> {
  await tx.query(
    `insert into public.bp_allowances(employee_id, year, days, carry, carry_until) values ($1, $2, $3, 0, $4)
     on conflict (employee_id, year) do update set days = excluded.days`,
    [employeeId, year, days, `${year}-03-31`],
  );
}

/** Ein Team hat genau eine Leitung: Setzen ersetzt die bisherige. */
export async function setTeamLead(tx: Queryable, teamId: string, employeeId: string): Promise<void> {
  await tx.query('update public.bp_teams set lead_id = $2 where id = $1', [teamId, employeeId]);
}

export async function clearTeamLead(tx: Queryable, employeeId: string): Promise<void> {
  await tx.query('update public.bp_teams set lead_id = null where lead_id = $1', [employeeId]);
}

/** Konto-ID beim Anmeldedienst zu einer E-Mail-Adresse, auch wenn das Profil noch nicht verknüpft ist. */
export async function findAuthUserId(db: Queryable, email: string): Promise<string | undefined> {
  return (await db.query<{ id: string }>('select id from auth.users where lower(email) = $1', [email])).rows[0]?.id;
}
