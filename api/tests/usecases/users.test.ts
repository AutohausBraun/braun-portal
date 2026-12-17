import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { createUser, deleteUser, listUsers, sendPasswordLink, updateUser, type UserDeps } from '../../src/usecases/users.js';
import { fakeAuth } from '../helpers/auth.js';
import { createEmployee, createTeam, resetData, setAllowance, testPool } from '../helpers/db.js';

const db = testPool();
afterAll(() => db.end());

let deps: UserDeps;
let calls: string[];
let werkstatt: string;
let service: string;
let admin: Actor;
let adminLogin: string;

beforeEach(async () => {
  await resetData(db);
  const fake = fakeAuth();
  calls = fake.calls;
  deps = { db, today: () => '2027-02-01', auth: fake.auth };
  werkstatt = await createTeam(db, 'Werkstatt');
  service = await createTeam(db, 'Service');
  const created = await createEmployee(db, { teamId: service, firstname: 'Anna', lastname: 'Admin', role: 'admin' });
  adminLogin = created.authUserId!;
  admin = await resolveActor(deps, adminLogin);
});

const input = (over = {}) => ({
  firstname: 'Erika', lastname: 'Muster', email: 'Erika.Muster@Example.org', role: 'mitarbeiter' as const,
  teamId: werkstatt, leadsTeam: false, vacationDays: 28, startDate: '2027-01-01', ...over,
});

describe('Nutzer auflisten', () => {
  it('ist Admins vorbehalten', async () => {
    const other = await createEmployee(db, { teamId: werkstatt });
    const actor = await resolveActor(deps, other.authUserId!);
    await expect(listUsers(deps, actor)).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('liefert Team, Leitung, Status und Resturlaub', async () => {
    const lead = await createEmployee(db, { teamId: werkstatt, firstname: 'Lars', lastname: 'Leiter' });
    await db.query('update bp_teams set lead_id = $1 where id = $2', [lead.id, werkstatt]);
    await setAllowance(db, lead.id, 2027, 30, 2);
    await createEmployee(db, { teamId: werkstatt, firstname: 'Ina', lastname: 'Neu', withLogin: false });
    await createEmployee(db, { teamId: werkstatt, firstname: 'Gerd', lastname: 'Alt', active: false });

    const { users, teams } = await listUsers(deps, admin);
    expect(teams.map((team) => team.name)).toEqual(['Service', 'Werkstatt']);
    expect(users.map((user) => [user.lastname, user.status])).toEqual([
      ['Admin', 'aktiv'], ['Alt', 'gesperrt'], ['Leiter', 'aktiv'], ['Neu', 'eingeladen'],
    ]);
    expect(users.find((user) => user.lastname === 'Leiter')).toMatchObject({
      teamId: werkstatt, teamName: 'Werkstatt', leadsTeam: true, vacationDays: 30, remainingDays: 32, role: 'mitarbeiter',
    });
    expect(users.find((user) => user.lastname === 'Neu')).toMatchObject({ leadsTeam: false, vacationDays: 0, remainingDays: null });
  });
});

describe('Nutzer anlegen', () => {
  it('legt Profil und Urlaubsanspruch an und lädt per Mail ein', async () => {
    const user = await createUser(deps, admin, input({ leadsTeam: true }));
    expect(user).toMatchObject({
      firstname: 'Erika', email: 'erika.muster@example.org', status: 'eingeladen', teamName: 'Werkstatt',
      leadsTeam: true, vacationDays: 28, remainingDays: 28, startDate: '2027-01-01',
    });
    expect(calls).toEqual(['invite erika.muster@example.org']);
    expect((await db.query('select action from bp_audit order by id')).rows.at(-1)).toEqual({ action: 'user.create' });
  });

  it('weist doppelte E-Mail-Adressen und unbekannte Teams ab', async () => {
    await createUser(deps, admin, input());
    await expect(createUser(deps, admin, input())).rejects.toMatchObject({ kind: 'conflict' });
    await expect(createUser(deps, admin, input({ email: 'x@example.org', teamId: '00000000-0000-4000-8000-000000000000' })))
      .rejects.toMatchObject({ kind: 'validation' });
    expect(calls).toHaveLength(1);
  });

  it('legt nichts an, wenn die Einladung scheitert', async () => {
    deps.auth.invite = async () => { throw new Error('Mail kaputt'); };
    await expect(createUser(deps, admin, input())).rejects.toThrow();
    expect((await listUsers(deps, admin)).users).toHaveLength(1);
  });
});

describe('Nutzer bearbeiten', () => {
  it('ändert Angaben, Team und Urlaubsanspruch', async () => {
    const user = await createUser(deps, admin, input({ leadsTeam: true }));
    const updated = await updateUser(deps, admin, user.id, { lastname: 'Neu', teamId: service, vacationDays: 30 });
    expect(updated).toMatchObject({ lastname: 'Neu', teamName: 'Service', leadsTeam: false, vacationDays: 30 });
    expect((await db.query('select lead_id from bp_teams where id = $1', [werkstatt])).rows[0].lead_id).toBeNull();
  });

  it('setzt und ersetzt die Teamleitung', async () => {
    const first = await createUser(deps, admin, input({ leadsTeam: true }));
    const second = await createUser(deps, admin, input({ email: 'zwei@example.org', leadsTeam: true }));
    const { users } = await listUsers(deps, admin);
    expect(users.find((user) => user.id === first.id)!.leadsTeam).toBe(false);
    expect(users.find((user) => user.id === second.id)!.leadsTeam).toBe(true);
    expect((await updateUser(deps, admin, second.id, { leadsTeam: false })).leadsTeam).toBe(false);
  });

  it('ernennt Admins und schützt den letzten sowie die eigene Rolle', async () => {
    const user = await createEmployee(db, { teamId: werkstatt });
    await expect(updateUser(deps, admin, admin.id, { role: 'mitarbeiter' })).rejects.toMatchObject({ kind: 'conflict' });
    expect((await updateUser(deps, admin, user.id, { role: 'admin' })).role).toBe('admin');

    const second = await resolveActor(deps, user.authUserId!);
    expect((await updateUser(deps, second, admin.id, { role: 'mitarbeiter' })).role).toBe('mitarbeiter');
    await expect(updateUser(deps, second, second.id, { locked: true })).rejects.toMatchObject({ kind: 'conflict' });
    await expect(deleteUser(deps, { ...admin, role: 'admin' }, second.id)).rejects.toMatchObject({ kind: 'conflict' });
  });

  it('sperrt und gibt wieder frei; Gesperrte kommen nicht mehr hinein', async () => {
    const user = await createEmployee(db, { teamId: werkstatt });
    await expect(updateUser(deps, admin, admin.id, { locked: true })).rejects.toMatchObject({ kind: 'conflict' });
    expect((await updateUser(deps, admin, user.id, { locked: true })).status).toBe('gesperrt');
    await expect(resolveActor(deps, user.authUserId!)).rejects.toMatchObject({ kind: 'forbidden' });
    expect((await updateUser(deps, admin, user.id, { locked: false })).status).toBe('aktiv');
  });

  it('zieht eine geänderte E-Mail-Adresse im Anmeldekonto nach oder lädt neu ein', async () => {
    const active = await createEmployee(db, { teamId: werkstatt });
    await updateUser(deps, admin, active.id, { email: 'Neu@Example.org' });
    const invited = await createUser(deps, admin, input());
    await updateUser(deps, admin, invited.id, { email: 'richtig@example.org' });
    expect(calls).toEqual([
      `email ${active.authUserId} neu@example.org`, 'invite erika.muster@example.org', 'invite richtig@example.org',
    ]);
  });

  it('meldet unbekannte Personen', async () => {
    await expect(updateUser(deps, admin, '00000000-0000-4000-8000-000000000000', { lastname: 'X' })).rejects.toMatchObject({ kind: 'not_found' });
  });
});

describe('Nutzer löschen', () => {
  it('entfernt Anmeldekonto und Sichtbarkeit, behält aber die Zeile für die Historie', async () => {
    const user = await createEmployee(db, { teamId: werkstatt });
    await db.query('update bp_teams set lead_id = $1 where id = $2', [user.id, werkstatt]);

    await deleteUser(deps, admin, user.id);

    expect((await listUsers(deps, admin)).users.map((u) => u.id)).toEqual([admin.id]);
    expect(calls).toEqual([`delete ${user.authUserId}`]);
    const row = (await db.query('select auth_user_id, active, email, deleted_at from bp_employees where id = $1', [user.id])).rows[0];
    expect(row).toMatchObject({ auth_user_id: null, active: false });
    expect(row.email).not.toBe(user.email);
    expect(row.deleted_at).not.toBeNull();
    expect((await db.query('select lead_id from bp_teams where id = $1', [werkstatt])).rows[0].lead_id).toBeNull();
  });

  it('gibt die E-Mail-Adresse für eine neue Person frei', async () => {
    const user = await createUser(deps, admin, input());
    await deleteUser(deps, admin, user.id);
    await expect(createUser(deps, admin, input())).resolves.toMatchObject({ status: 'eingeladen' });
  });

  it('schützt den eigenen Zugang und den letzten Admin', async () => {
    await expect(deleteUser(deps, admin, admin.id)).rejects.toMatchObject({ kind: 'conflict' });
    const user = await createEmployee(db, { teamId: werkstatt });
    const actor = await resolveActor(deps, user.authUserId!);
    await expect(deleteUser(deps, actor, admin.id)).rejects.toMatchObject({ kind: 'forbidden' });
  });
});

describe('Passwort-Link', () => {
  it('geht an die hinterlegte Adresse', async () => {
    const user = await createEmployee(db, { teamId: werkstatt });
    await sendPasswordLink(deps, admin, user.id);
    expect(calls).toEqual([`link ${user.email}`]);
  });
});

describe('Erster Admin', () => {
  it('bekommt beim ersten Anmelden ein Profil, wenn das Anmeldekonto die Rolle admin trägt', async () => {
    await resetData(db);
    await db.query(
      `insert into auth.users(id, email, email_confirmed_at, raw_app_meta_data) values ($1, $2, now(), '{"role":"admin"}')`,
      ['11111111-1111-4111-8111-111111111111', 'Chef@Example.org'],
    );
    const actor = await resolveActor(deps, '11111111-1111-4111-8111-111111111111');
    expect(actor).toMatchObject({ role: 'admin', firstname: 'Chef' });
    expect((await listUsers(deps, actor)).users).toMatchObject([{ email: 'chef@example.org', teamName: 'Verwaltung', status: 'aktiv' }]);
  });

  it('gilt nicht für Konten ohne diese Rolle', async () => {
    await db.query(`insert into auth.users(id, email, email_confirmed_at) values ($1, $2, now())`, ['22222222-2222-4222-8222-222222222222', 'fremd@example.org']);
    await expect(resolveActor(deps, '22222222-2222-4222-8222-222222222222')).rejects.toMatchObject({ kind: 'forbidden' });
  });
});
