import type { Queryable } from '../db/pool.js';
import { transaction } from '../db/pool.js';
import type { Actor } from '../domain/actor.js';
import { DomainError } from '../domain/errors.js';
import { audit, type Deps } from './deps.js';

interface ActorRow extends Actor {
  active: boolean;
}

async function findByAuthUser(db: Queryable, authUserId: string): Promise<ActorRow | undefined> {
  const { rows } = await db.query<ActorRow>(
    `select e.id, e.firstname, e.lastname, e.role, e.active, e.team_id as "teamId",
            array(select t.id::text from public.bp_teams t where t.lead_id = e.id) as "leadsTeamIds"
       from public.bp_employees e where e.auth_user_id = $1`,
    [authUserId],
  );
  return rows[0];
}

/**
 * Der erste Admin wird in Supabase Auth angelegt und bekommt dort `app_metadata.role = "admin"`.
 * Das kann nur mit dem geheimen Schlüssel gesetzt werden, nicht von der Person selbst.
 * Für so ein Konto entsteht das Profil bei der ersten Anmeldung von selbst.
 */
async function bootstrapAdmin(deps: Deps, authUserId: string): Promise<ActorRow | undefined> {
  return transaction(deps.db, async (tx) => {
    const { rows } = await tx.query<{ email: string; firstname: string | null; lastname: string | null }>(
      `select lower(email) as email, raw_user_meta_data->>'firstname' as firstname, raw_user_meta_data->>'lastname' as lastname
         from auth.users
        where id = $1 and email_confirmed_at is not null and raw_app_meta_data->>'role' = 'admin'`,
      [authUserId],
    );
    const login = rows[0];
    if (!login) return undefined;

    await tx.query(`insert into public.bp_teams(name) values ('Verwaltung') on conflict (name) do nothing`);
    const local = login.email.split('@')[0]!;
    const created = await tx.query<{ id: string }>(
      `insert into public.bp_employees(auth_user_id, firstname, lastname, email, team_id, role)
       select $1, $2, $3, $4, t.id, 'admin' from public.bp_teams t where t.name = 'Verwaltung'
       on conflict do nothing returning id`,
      [authUserId, login.firstname?.trim() || local.charAt(0).toUpperCase() + local.slice(1), login.lastname?.trim() || 'Admin', login.email],
    );
    const id = created.rows[0]?.id;
    if (!id) return undefined;
    await audit(tx, id, 'profile.bootstrap_admin', id);
    return findByAuthUser(tx, authUserId);
  });
}

/**
 * Ordnet ein Anmeldekonto dem Mitarbeiterprofil zu. Bei der ersten Anmeldung wird
 * das Profil über die bestätigte E-Mail-Adresse verknüpft.
 */
export async function resolveActor(deps: Deps, authUserId: string): Promise<Actor> {
  let row = await findByAuthUser(deps.db, authUserId);
  if (!row) {
    row = await transaction(deps.db, async (tx) => {
      const claimed = await tx.query<{ id: string }>(
        `update public.bp_employees e set auth_user_id = u.id
           from auth.users u
          where u.id = $1 and u.email_confirmed_at is not null
            and e.email = lower(u.email) and e.auth_user_id is null
        returning e.id`,
        [authUserId],
      );
      const id = claimed.rows[0]?.id;
      if (!id) return undefined;
      await audit(tx, id, 'profile.claim', id);
      return findByAuthUser(tx, authUserId);
    });
  }
  row ??= await bootstrapAdmin(deps, authUserId);
  if (!row) throw new DomainError('forbidden', 'Für dieses Konto ist kein Mitarbeiterprofil hinterlegt.');
  if (!row.active) throw new DomainError('forbidden', 'Dieses Konto ist deaktiviert.');
  const { active: _active, ...actor } = row;
  return actor;
}
