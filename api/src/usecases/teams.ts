import { transaction } from '../db/pool.js';
import {
  deleteTeamRow, findMemberRow, findTeamRowForUpdate, insertTeam, listMemberRows, listTeamRows, updateTeamRow,
  type MemberRow, type TeamRow,
} from '../db/teams.js';
import { isAdmin, type Actor } from '../domain/actor.js';
import { DomainError } from '../domain/errors.js';
import { deleteBlockedReason, leadBlockedReason } from '../domain/teams.js';
import { audit, type Deps } from './deps.js';

export interface TeamMember {
  id: string;
  firstname: string;
  lastname: string;
  /** Gesperrte Personen bleiben im Team, können es aber nicht leiten. */
  active: boolean;
}

export interface TeamOverview {
  id: string;
  name: string;
  leadId: string | null;
  members: TeamMember[];
}

export interface TeamPatch {
  name?: string;
  /** null entfernt die Leitung. */
  leadId?: string | null;
}

function requireAdmin(actor: Actor): void {
  if (!isAdmin(actor)) throw new DomainError('forbidden', 'Die Teamverwaltung ist Admins vorbehalten.');
}

const notFound = () => new DomainError('not_found', 'Dieses Team gibt es nicht (mehr).');

/** Ein doppelter Name scheitert an der Datenbank; das wird hier zur Meldung für den Nutzer. */
async function uniqueName<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw new DomainError('conflict', 'Ein Team mit diesem Namen gibt es schon.');
    throw error;
  }
}

function overview(team: TeamRow, members: MemberRow[]): TeamOverview {
  return {
    id: team.id,
    name: team.name,
    leadId: team.leadId,
    members: members
      .filter((member) => member.teamId === team.id)
      .map(({ id, firstname, lastname, active }) => ({ id, firstname, lastname, active })),
  };
}

export async function listTeamOverview(deps: Deps, actor: Actor): Promise<TeamOverview[]> {
  requireAdmin(actor);
  const [teams, members] = await Promise.all([listTeamRows(deps.db), listMemberRows(deps.db)]);
  return teams.map((team) => overview(team, members));
}

async function loadTeam(deps: Deps, id: string): Promise<TeamOverview> {
  const team = (await listTeamRows(deps.db)).find((row) => row.id === id);
  if (!team) throw notFound();
  return overview(team, await listMemberRows(deps.db, id));
}

export async function createTeam(deps: Deps, actor: Actor, input: { name: string }): Promise<TeamOverview> {
  requireAdmin(actor);
  const id = await uniqueName(() =>
    transaction(deps.db, async (tx) => {
      const created = await insertTeam(tx, input.name.trim());
      await audit(tx, actor.id, 'team.create', created);
      return created;
    }),
  );
  return loadTeam(deps, id);
}

export async function updateTeam(deps: Deps, actor: Actor, id: string, patch: TeamPatch): Promise<TeamOverview> {
  requireAdmin(actor);
  await uniqueName(() =>
    transaction(deps.db, async (tx) => {
      const team = await findTeamRowForUpdate(tx, id);
      if (!team) throw notFound();

      const leadId = patch.leadId === undefined ? team.leadId : patch.leadId;
      if (leadId && leadId !== team.leadId) {
        const reason = leadBlockedReason(id, await findMemberRow(tx, leadId));
        if (reason) throw new DomainError('validation', reason);
      }

      await updateTeamRow(tx, id, patch.name?.trim() ?? team.name, leadId);
      await audit(tx, actor.id, 'team.update', id);
    }),
  );
  return loadTeam(deps, id);
}

export async function deleteTeam(deps: Deps, actor: Actor, id: string): Promise<void> {
  requireAdmin(actor);
  await transaction(deps.db, async (tx) => {
    const team = await findTeamRowForUpdate(tx, id);
    if (!team) throw notFound();
    const reason = deleteBlockedReason((await listMemberRows(tx, id)).length);
    if (reason) throw new DomainError('conflict', reason);
    await deleteTeamRow(tx, id);
    await audit(tx, actor.id, 'team.delete', id);
  });
}
