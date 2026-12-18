import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import type { Deps } from '../../src/usecases/deps.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { createTeam, deleteTeam, listTeamOverview, updateTeam } from '../../src/usecases/teams.js';
import { createEmployee, createTeam as seedTeam, resetData, testPool } from '../helpers/db.js';

const db = testPool();
afterAll(() => db.end());

let deps: Deps;
let service: string;
let werkstatt: string;
let admin: Actor;

beforeEach(async () => {
  await resetData(db);
  deps = { db, today: () => '2027-02-01' };
  service = await seedTeam(db, 'Service');
  werkstatt = await seedTeam(db, 'Werkstatt');
  const created = await createEmployee(db, { teamId: service, firstname: 'Anna', lastname: 'Admin', role: 'admin' });
  admin = await resolveActor(deps, created.authUserId!);
});

const actions = async () => (await db.query<{ action: string }>('select action from bp_audit order by id')).rows.map((r) => r.action);

describe('Teams auflisten', () => {
  it('ist Admins vorbehalten', async () => {
    const other = await createEmployee(db, { teamId: werkstatt });
    const actor = await resolveActor(deps, other.authUserId!);
    await expect(listTeamOverview(deps, actor)).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('liefert Leitung und Mitglieder je Team, gelöschte Personen nicht', async () => {
    const lars = await createEmployee(db, { teamId: werkstatt, firstname: 'Lars', lastname: 'Leiter' });
    await createEmployee(db, { teamId: werkstatt, firstname: 'Gerd', lastname: 'Gesperrt', active: false });
    const gone = await createEmployee(db, { teamId: werkstatt, firstname: 'Weg', lastname: 'Gelöscht' });
    await db.query('update bp_employees set deleted_at = now() where id = $1', [gone.id]);
    await db.query('update bp_teams set lead_id = $1 where id = $2', [lars.id, werkstatt]);
    await seedTeam(db, 'Lager');

    const teams = await listTeamOverview(deps, admin);
    expect(teams.map((team) => [team.name, team.members.length])).toEqual([['Lager', 0], ['Service', 1], ['Werkstatt', 2]]);
    expect(teams[2]).toMatchObject({
      id: werkstatt,
      leadId: lars.id,
      members: [
        { firstname: 'Gerd', lastname: 'Gesperrt', active: false },
        { id: lars.id, firstname: 'Lars', lastname: 'Leiter', active: true },
      ],
    });
    expect(teams[0]).toMatchObject({ leadId: null, members: [] });
  });
});

describe('Team anlegen', () => {
  it('legt ein leeres Team ohne Leitung an und protokolliert das', async () => {
    const team = await createTeam(deps, admin, { name: '  Teile & Lager ' });
    expect(team).toMatchObject({ name: 'Teile & Lager', leadId: null, members: [] });
    expect(await actions()).toEqual(['team.create']);
  });

  it('lehnt doppelte Namen ab', async () => {
    await expect(createTeam(deps, admin, { name: 'Werkstatt' })).rejects.toMatchObject({
      kind: 'conflict', message: 'Ein Team mit diesem Namen gibt es schon.',
    });
  });

  it('ist Admins vorbehalten', async () => {
    const other = await createEmployee(db, { teamId: werkstatt });
    const actor = await resolveActor(deps, other.authUserId!);
    await expect(createTeam(deps, actor, { name: 'Neu' })).rejects.toMatchObject({ kind: 'forbidden' });
  });
});

describe('Team bearbeiten', () => {
  it('benennt um', async () => {
    const team = await updateTeam(deps, admin, werkstatt, { name: 'Werkstatt Wildberg' });
    expect(team.name).toBe('Werkstatt Wildberg');
    expect(await actions()).toEqual(['team.update']);
  });

  it('setzt, wechselt und entfernt die Leitung', async () => {
    const lars = await createEmployee(db, { teamId: werkstatt, firstname: 'Lars' });
    const mia = await createEmployee(db, { teamId: werkstatt, firstname: 'Mia' });

    expect((await updateTeam(deps, admin, werkstatt, { leadId: lars.id })).leadId).toBe(lars.id);
    expect((await updateTeam(deps, admin, werkstatt, { leadId: mia.id })).leadId).toBe(mia.id);
    expect((await updateTeam(deps, admin, werkstatt, { leadId: null })).leadId).toBeNull();
  });

  it('nimmt als Leitung nur aktive Personen aus dem eigenen Team', async () => {
    const fremd = await createEmployee(db, { teamId: service });
    const gesperrt = await createEmployee(db, { teamId: werkstatt, active: false });

    await expect(updateTeam(deps, admin, werkstatt, { leadId: fremd.id })).rejects.toMatchObject({ kind: 'validation' });
    await expect(updateTeam(deps, admin, werkstatt, { leadId: gesperrt.id })).rejects.toMatchObject({ kind: 'validation' });
    expect(await actions()).toEqual([]);
  });

  it('meldet unbekannte Teams und doppelte Namen', async () => {
    await expect(updateTeam(deps, admin, '00000000-0000-4000-8000-000000000000', { name: 'X' })).rejects.toMatchObject({ kind: 'not_found' });
    await expect(updateTeam(deps, admin, werkstatt, { name: 'Service' })).rejects.toMatchObject({ kind: 'conflict' });
  });
});

describe('Team löschen', () => {
  it('löscht ein leeres Team', async () => {
    const lager = await seedTeam(db, 'Lager');
    await deleteTeam(deps, admin, lager);
    expect((await listTeamOverview(deps, admin)).map((team) => team.name)).toEqual(['Service', 'Werkstatt']);
    expect(await actions()).toEqual(['team.delete']);
  });

  it('lässt ein Team mit Personen stehen, auch wenn sie gesperrt sind', async () => {
    await createEmployee(db, { teamId: werkstatt, active: false });
    await expect(deleteTeam(deps, admin, werkstatt)).rejects.toMatchObject({ kind: 'conflict' });
  });

  it('löscht ein Team, in dem nur noch gelöschte Personen stehen; diese verlieren die Zuordnung', async () => {
    const gone = await createEmployee(db, { teamId: werkstatt });
    await db.query('update bp_employees set deleted_at = now(), active = false where id = $1', [gone.id]);

    await deleteTeam(deps, admin, werkstatt);
    const { rows } = await db.query<{ team_id: string | null }>('select team_id from bp_employees where id = $1', [gone.id]);
    expect(rows[0]?.team_id).toBeNull();
  });

  it('erlaubt kein fehlendes Team bei Personen, die nicht gelöscht sind', async () => {
    const person = await createEmployee(db, { teamId: werkstatt });
    await expect(db.query('update bp_employees set team_id = null where id = $1', [person.id])).rejects.toMatchObject({ code: '23514' });
  });

  it('meldet unbekannte Teams', async () => {
    await expect(deleteTeam(deps, admin, '00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({ kind: 'not_found' });
  });
});
