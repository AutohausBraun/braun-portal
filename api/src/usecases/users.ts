import { transaction, type Queryable } from '../db/pool.js';
import {
  clearTeamLead, countActiveAdminsForUpdate, findAuthUserId, findUserRow, findUserRowForUpdate, listAllowancesForYear,
  listCountedVacations, listTeams, listUserRows, setAllowanceDays, setTeamLead, teamExists, type UserRow,
} from '../db/users.js';
import { isAdmin, type Actor } from '../domain/actor.js';
import { calcBalance, type YearBooking } from '../domain/balance.js';
import { parseDate, yearOf, type IsoDate } from '../domain/dates.js';
import { DomainError } from '../domain/errors.js';
import { blockedReason, statusOf, type GuardedAction, type UserStatus } from '../domain/user-admin.js';
import { weigh } from '../domain/vacation-days.js';
import { audit, type Deps } from './deps.js';

/** Der Anmeldedienst (Supabase Auth) mit Verwaltungsrechten. Tests setzen eine Attrappe ein. */
export interface AuthAdmin {
  /** Legt das Anmeldekonto an und schickt die Einladung; die Person vergibt ihr Passwort selbst. */
  invite(email: string): Promise<void>;
  sendPasswordLink(email: string): Promise<void>;
  updateEmail(authUserId: string, email: string): Promise<void>;
  deleteUser(authUserId: string): Promise<void>;
}

export interface UserDeps extends Deps {
  auth: AuthAdmin;
}

export interface PortalUser {
  id: string;
  firstname: string;
  lastname: string;
  email: string;
  role: 'admin' | 'mitarbeiter';
  teamId: string;
  teamName: string;
  leadsTeam: boolean;
  status: UserStatus;
  /** Jahresanspruch im laufenden Jahr; 0, solange keiner hinterlegt ist. */
  vacationDays: number;
  /** Resturlaub im laufenden Jahr; null, solange kein Anspruch hinterlegt ist. */
  remainingDays: number | null;
  startDate: IsoDate | null;
}

export interface UserInput {
  firstname: string;
  lastname: string;
  email: string;
  role: 'admin' | 'mitarbeiter';
  teamId: string;
  leadsTeam: boolean;
  vacationDays: number;
  /** Leer heißt: kein Eintrittsdatum. */
  startDate: string;
}

export type UserPatch = Partial<UserInput> & { locked?: boolean };

function requireAdmin(actor: Actor): void {
  if (!isAdmin(actor)) throw new DomainError('forbidden', 'Die Nutzerverwaltung ist Admins vorbehalten.');
}

const notFound = () => new DomainError('not_found', 'Diese Person gibt es nicht (mehr).');

function guard(action: GuardedAction, target: UserRow, actor: Actor, activeAdmins: number): void {
  const reason = blockedReason(action, target, actor.id, activeAdmins);
  if (reason) throw new DomainError('conflict', reason);
}

function cleanDate(value: string): IsoDate | null {
  if (!value) return null;
  parseDate(value);
  return value;
}

/** Übersetzt Verstöße gegen Regeln der Datenbank in Meldungen für den Nutzer. */
async function translated<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === '23505') throw new DomainError('conflict', 'Diese E-Mail-Adresse ist bereits vergeben.');
    if (code === '23514') throw new DomainError('validation', 'Bitte die Eingaben prüfen.');
    throw error;
  }
}

async function toPortalUsers(deps: Deps, rows: UserRow[]): Promise<PortalUser[]> {
  const today = deps.today();
  const year = yearOf(today);
  const [allowances, vacations] = await Promise.all([listAllowancesForYear(deps.db, year), listCountedVacations(deps.db)]);

  return rows.map((row) => {
    const allowance = allowances.find((item) => item.employeeId === row.id);
    const bookings: YearBooking[] = vacations
      .filter((vacation) => vacation.employeeId === row.id)
      .flatMap((vacation) => weigh(vacation.bookedDates, vacation.halfStart, vacation.halfEnd).map((item) => ({ ...item, status: vacation.status })))
      .filter((item) => yearOf(item.day) === year);
    return {
      id: row.id,
      firstname: row.firstname,
      lastname: row.lastname,
      email: row.email,
      role: row.role,
      teamId: row.teamId,
      teamName: row.teamName,
      leadsTeam: row.leadsTeam,
      status: statusOf(row),
      vacationDays: allowance?.days ?? 0,
      remainingDays: allowance ? calcBalance(allowance, bookings, today).remaining : null,
      startDate: row.startDate,
    };
  });
}

async function loadUser(deps: Deps, id: string): Promise<PortalUser> {
  const row = await findUserRow(deps.db, id);
  if (!row) throw notFound();
  return (await toPortalUsers(deps, [row]))[0]!;
}

export async function listUsers(deps: UserDeps, actor: Actor): Promise<{ users: PortalUser[]; teams: { id: string; name: string }[] }> {
  requireAdmin(actor);
  const [rows, teams] = await Promise.all([listUserRows(deps.db), listTeams(deps.db)]);
  return { users: await toPortalUsers(deps, rows), teams };
}

async function requireTeam(db: Queryable, teamId: string): Promise<void> {
  if (!(await teamExists(db, teamId))) throw new DomainError('validation', 'Dieses Team gibt es nicht.');
}

export async function createUser(deps: UserDeps, actor: Actor, input: UserInput): Promise<PortalUser> {
  requireAdmin(actor);
  const email = input.email.trim().toLowerCase();
  const startDate = cleanDate(input.startDate);

  const id = await translated(() =>
    transaction(deps.db, async (tx) => {
      await requireTeam(tx, input.teamId);
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.bp_employees(firstname, lastname, email, team_id, role, start_date)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [input.firstname.trim(), input.lastname.trim(), email, input.teamId, input.role, startDate],
      );
      const created = rows[0]!.id;
      if (input.leadsTeam) await setTeamLead(tx, input.teamId, created);
      await setAllowanceDays(tx, created, yearOf(deps.today()), input.vacationDays);
      await audit(tx, actor.id, 'user.create', created);
      // Scheitert die Einladung, wird nichts angelegt: Sonst gäbe es ein Profil ohne Zugang.
      await deps.auth.invite(email);
      return created;
    }),
  );
  return loadUser(deps, id);
}

export async function updateUser(deps: UserDeps, actor: Actor, id: string, patch: UserPatch): Promise<PortalUser> {
  requireAdmin(actor);
  const email = patch.email?.trim().toLowerCase();

  await translated(() =>
    transaction(deps.db, async (tx) => {
      const activeAdmins = await countActiveAdminsForUpdate(tx);
      const target = await findUserRowForUpdate(tx, id);
      if (!target) throw notFound();

      if (patch.role === 'mitarbeiter' && target.role === 'admin') guard('demote', target, actor, activeAdmins);
      if (patch.locked === true && target.active) guard('lock', target, actor, activeAdmins);
      if (patch.teamId !== undefined) await requireTeam(tx, patch.teamId);

      await tx.query(
        `update public.bp_employees set
           firstname = coalesce($2, firstname), lastname = coalesce($3, lastname), email = coalesce($4, email),
           role = coalesce($5, role), team_id = coalesce($6, team_id), active = coalesce($7, active),
           start_date = case when $8 then $9 else start_date end
         where id = $1`,
        [
          id, patch.firstname?.trim() ?? null, patch.lastname?.trim() ?? null, email ?? null, patch.role ?? null,
          patch.teamId ?? null, patch.locked === undefined ? null : !patch.locked,
          patch.startDate !== undefined, patch.startDate === undefined ? null : cleanDate(patch.startDate),
        ],
      );

      // Leitung: Sie gilt für das eigene Team. Wer das Team wechselt, gibt sie ab.
      const teamId = patch.teamId ?? target.teamId;
      const leads = patch.leadsTeam ?? (teamId === target.teamId && target.leadsTeam);
      if (teamId !== target.teamId || !leads) await clearTeamLead(tx, id);
      if (leads) await setTeamLead(tx, teamId, id);

      if (patch.vacationDays !== undefined) await setAllowanceDays(tx, id, yearOf(deps.today()), patch.vacationDays);

      const action = patch.locked === undefined ? 'user.update' : patch.locked ? 'user.lock' : 'user.unlock';
      await audit(tx, actor.id, action, id);

      if (email && email !== target.email) {
        // Angemeldete behalten ihr Konto unter der neuen Adresse; wer noch nie da war, wird neu eingeladen.
        if (target.authUserId) await deps.auth.updateEmail(target.authUserId, email);
        else await deps.auth.invite(email);
      }
    }),
  );
  return loadUser(deps, id);
}

/**
 * Löscht den Zugang endgültig. Die Zeile bleibt für Anträge und Protokoll erhalten,
 * verliert aber Anmeldekonto und E-Mail-Adresse und taucht nirgends mehr auf.
 */
export async function deleteUser(deps: UserDeps, actor: Actor, id: string): Promise<void> {
  requireAdmin(actor);
  const authUserId = await transaction(deps.db, async (tx) => {
    const activeAdmins = await countActiveAdminsForUpdate(tx);
    const target = await findUserRowForUpdate(tx, id);
    if (!target) throw notFound();
    guard('delete', target, actor, activeAdmins);

    const login = target.authUserId ?? (await findAuthUserId(tx, target.email));
    await clearTeamLead(tx, id);
    await tx.query(
      `update public.bp_employees
          set deleted_at = now(), active = false, auth_user_id = null, email = 'geloescht-' || id || '@geloescht.invalid'
        where id = $1`,
      [id],
    );
    await audit(tx, actor.id, 'user.delete', id);
    return login;
  });
  // Erst nach dem Abschluss: Das Anmeldekonto hängt an der Zeile, die eben noch gesperrt war.
  if (authUserId) await deps.auth.deleteUser(authUserId);
}

export async function sendPasswordLink(deps: UserDeps, actor: Actor, id: string): Promise<void> {
  requireAdmin(actor);
  const target = await findUserRow(deps.db, id);
  if (!target) throw notFound();
  await deps.auth.sendPasswordLink(target.email);
  await audit(deps.db, actor.id, 'user.password_link', id);
}
