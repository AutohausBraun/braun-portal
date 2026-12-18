import type { Queryable } from './pool.js';

export interface TeamRow {
  id: string;
  name: string;
  leadId: string | null;
}

export interface MemberRow {
  id: string;
  teamId: string;
  firstname: string;
  lastname: string;
  active: boolean;
}

export async function listTeamRows(db: Queryable): Promise<TeamRow[]> {
  return (await db.query<TeamRow>('select id, name, lead_id as "leadId" from public.bp_teams order by name, id')).rows;
}

/** Sperrt das Team bis zum Ende der Transaktion; so kommt beim Löschen niemand mehr hinein. */
export async function findTeamRowForUpdate(tx: Queryable, id: string): Promise<TeamRow | undefined> {
  return (await tx.query<TeamRow>('select id, name, lead_id as "leadId" from public.bp_teams where id = $1 for update', [id])).rows[0];
}

/** Alle nicht gelöschten Personen, auf Wunsch nur die eines Teams. */
export async function listMemberRows(db: Queryable, teamId?: string): Promise<MemberRow[]> {
  const { rows } = await db.query<MemberRow>(
    `select id, team_id as "teamId", firstname, lastname, active from public.bp_employees
      where deleted_at is null and ($1::uuid is null or team_id = $1)
      order by lastname, firstname, id`,
    [teamId ?? null],
  );
  return rows;
}

export async function findMemberRow(db: Queryable, id: string): Promise<MemberRow | undefined> {
  return (
    await db.query<MemberRow>(
      `select id, team_id as "teamId", firstname, lastname, active from public.bp_employees
        where id = $1 and deleted_at is null`,
      [id],
    )
  ).rows[0];
}

export async function insertTeam(tx: Queryable, name: string): Promise<string> {
  return (await tx.query<{ id: string }>('insert into public.bp_teams(name) values ($1) returning id', [name])).rows[0]!.id;
}

export async function updateTeamRow(tx: Queryable, id: string, name: string, leadId: string | null): Promise<void> {
  await tx.query('update public.bp_teams set name = $2, lead_id = $3 where id = $1', [id, name, leadId]);
}

/** Löst gelöschte Personen vom Team und entfernt es danach. */
export async function deleteTeamRow(tx: Queryable, id: string): Promise<void> {
  await tx.query('update public.bp_employees set team_id = null where team_id = $1 and deleted_at is not null', [id]);
  await tx.query('delete from public.bp_teams where id = $1', [id]);
}
