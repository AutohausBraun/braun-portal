import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Deps } from '../../src/usecases/deps.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { createEmployee, createTeam, resetData, testPool } from '../helpers/db.js';

const db = testPool();
const deps: Deps = { db, today: () => '2026-12-16' };
afterAll(() => db.end());

let teamId: string;
beforeEach(async () => {
  await resetData(db);
  teamId = await createTeam(db);
});

async function createLogin(email: string, confirmed = true): Promise<string> {
  const id = randomUUID();
  await db.query('insert into auth.users(id, email, email_confirmed_at) values ($1, $2, $3)', [id, email, confirmed ? new Date() : null]);
  return id;
}

describe('Anmeldekonto dem Profil zuordnen', () => {
  it('liefert Rolle, Team und geleitete Teams', async () => {
    const lead = await createEmployee(db, { teamId, firstname: 'Thomas' });
    await db.query('update bp_teams set lead_id = $1 where id = $2', [lead.id, teamId]);

    expect(await resolveActor(deps, lead.authUserId!)).toEqual({
      id: lead.id, firstname: 'Thomas', lastname: 'Person', role: 'mitarbeiter', teamId, leadsTeamIds: [teamId],
    });
  });

  it('verknüpft bei der ersten Anmeldung über die bestätigte E-Mail-Adresse', async () => {
    const petra = await createEmployee(db, { teamId, withLogin: false });
    const login = await createLogin(petra.email);

    expect((await resolveActor(deps, login)).id).toBe(petra.id);
    expect((await db.query('select auth_user_id from bp_employees where id = $1', [petra.id])).rows[0].auth_user_id).toBe(login);
    expect((await db.query('select action from bp_audit')).rows).toEqual([{ action: 'profile.claim' }]);
  });

  it('verknüpft nicht, solange die E-Mail-Adresse unbestätigt ist', async () => {
    const petra = await createEmployee(db, { teamId, withLogin: false });
    const login = await createLogin(petra.email, false);
    await expect(resolveActor(deps, login)).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('übernimmt kein Profil, das schon ein Konto hat', async () => {
    const lukas = await createEmployee(db, { teamId });
    const second = await createLogin(lukas.email);
    await expect(resolveActor(deps, second)).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('weist deaktivierte und unbekannte Konten ab', async () => {
    const karl = await createEmployee(db, { teamId, active: false });
    await expect(resolveActor(deps, karl.authUserId!)).rejects.toMatchObject({ message: 'Dieses Konto ist deaktiviert.' });
    await expect(resolveActor(deps, randomUUID())).rejects.toMatchObject({ kind: 'forbidden' });
  });
});
