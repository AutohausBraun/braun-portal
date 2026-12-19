import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import { decideVacation, listRequestsToDecide, withdrawVacation } from '../../src/usecases/decide-vacation.js';
import type { Deps } from '../../src/usecases/deps.js';
import { getMyVacation } from '../../src/usecases/get-my-vacation.js';
import { requestVacation } from '../../src/usecases/request-vacation.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { confirmYear, createEmployee, createTeam, resetData, setAllowance, testPool } from '../helpers/db.js';

const db = testPool();
const deps: Deps = { db, today: () => '2027-01-02' };
afterAll(() => db.end());

let werkstatt: string;
let lead: Actor;
let lukas: Actor;
let mia: Actor;
let admin: Actor;
let otherAdmin: Actor;
let verkaufLead: Actor;

async function person(teamId: string, firstname: string, role: 'admin' | 'mitarbeiter' = 'mitarbeiter') {
  const created = await createEmployee(db, { teamId, firstname, lastname: 'Test', role });
  await setAllowance(db, created.id, 2027, 30);
  return created;
}
const signIn = async (authUserId: string | null) => resolveActor(deps, authUserId!);

/** Antrag Mo 08.03. bis Fr 12.03.2027 (5 Tage) oder anderer Zeitraum. */
const ask = (who: Actor, start = '2027-03-08', end = '2027-03-12', note = '') =>
  requestVacation(deps, who, { employeeId: who.id, start, end, halfStart: false, halfEnd: false, note, requestKey: randomUUID() });

const status = async (id: string) =>
  (await db.query<{ status: string; decision_note: string; decided_by: string | null }>(
    'select status, decision_note, decided_by from bp_absences where id = $1', [id])).rows[0];
const actions = async () => (await db.query<{ action: string }>('select action from bp_audit order by id')).rows.map((r) => r.action);

beforeEach(async () => {
  await resetData(db);
  await confirmYear(db, 2027);
  werkstatt = await createTeam(db, 'Werkstatt');
  const verkauf = await createTeam(db, 'Verkauf');
  const verwaltung = await createTeam(db, 'Verwaltung');

  const leadRow = await person(werkstatt, 'Thomas');
  await db.query('update bp_teams set lead_id = $1 where id = $2', [leadRow.id, werkstatt]);
  const verkaufLeadRow = await person(verkauf, 'Vera');
  await db.query('update bp_teams set lead_id = $1 where id = $2', [verkaufLeadRow.id, verkauf]);

  lead = await signIn(leadRow.authUserId);
  verkaufLead = await signIn(verkaufLeadRow.authUserId);
  lukas = await signIn((await person(werkstatt, 'Lukas')).authUserId);
  mia = await signIn((await person(werkstatt, 'Mia')).authUserId);
  admin = await signIn((await person(verwaltung, 'Hannes', 'admin')).authUserId);
  otherAdmin = await signIn((await person(verwaltung, 'Peter', 'admin')).authUserId);
  await db.query('delete from bp_audit');
});

describe('Antrag entscheiden', () => {
  it('genehmigt durch die Teamleitung und schreibt das Protokoll', async () => {
    const { id } = await ask(lukas);
    await decideVacation(deps, lead, id, { decision: 'Genehmigt', note: ' Viel Spaß ' });
    expect(await status(id)).toEqual({ status: 'Genehmigt', decision_note: 'Viel Spaß', decided_by: lead.id });
    expect(await actions()).toEqual(['vacation.request', 'vacation.approve']);

    const mine = await getMyVacation(deps, lukas);
    expect(mine.requests[0]).toMatchObject({ status: 'Genehmigt', decisionNote: 'Viel Spaß', decidedBy: 'Thomas Test' });
    expect(mine.balances[0]).toMatchObject({ approved: 5, pending: 0 });
  });

  it('lehnt mit Grund ab; ohne Grund nicht', async () => {
    const { id } = await ask(lukas);
    await expect(decideVacation(deps, admin, id, { decision: 'Abgelehnt', note: '' })).rejects.toMatchObject({ kind: 'validation' });
    await decideVacation(deps, admin, id, { decision: 'Abgelehnt', note: 'Inventur' });
    expect(await status(id)).toMatchObject({ status: 'Abgelehnt', decided_by: admin.id });
    expect(await actions()).toEqual(['vacation.request', 'vacation.reject']);
    expect((await getMyVacation(deps, lukas)).balances[0]).toMatchObject({ approved: 0, pending: 0 });
  });

  it('lässt Kollegen, fremde Leitungen und die Person selbst nicht entscheiden', async () => {
    const { id } = await ask(lukas);
    for (const who of [mia, verkaufLead, lukas]) {
      await expect(decideVacation(deps, who, id, { decision: 'Genehmigt', note: '' })).rejects.toMatchObject({ kind: 'forbidden' });
    }
  });

  it('lässt über den Antrag eines Admins nur einen anderen Admin entscheiden', async () => {
    const { id } = await ask(admin);
    await expect(decideVacation(deps, admin, id, { decision: 'Genehmigt', note: '' })).rejects.toMatchObject({ kind: 'forbidden' });
    await expect(decideVacation(deps, lead, id, { decision: 'Genehmigt', note: '' })).rejects.toMatchObject({ kind: 'forbidden' });
    await decideVacation(deps, otherAdmin, id, { decision: 'Genehmigt', note: '' });
    expect((await status(id))!.status).toBe('Genehmigt');
  });

  it('zeigt und überlässt den Antrag eines Admins im eigenen Team nicht der Teamleitung', async () => {
    const chef = await signIn((await person(werkstatt, 'Hannes', 'admin')).authUserId);
    const { id } = await ask(chef);
    expect((await listRequestsToDecide(deps, lead)).open).toEqual([]);
    await expect(decideVacation(deps, lead, id, { decision: 'Genehmigt', note: '' })).rejects.toMatchObject({ kind: 'forbidden' });
    expect((await getMyVacation(deps, chef)).approver).toBe('ein anderer Admin');
  });

  it('entscheidet einen Antrag nur einmal', async () => {
    const { id } = await ask(lukas);
    await decideVacation(deps, lead, id, { decision: 'Genehmigt', note: '' });
    await expect(decideVacation(deps, admin, id, { decision: 'Abgelehnt', note: 'Doch nicht' })).rejects.toMatchObject({ kind: 'conflict' });
    await expect(decideVacation(deps, admin, randomUUID(), { decision: 'Genehmigt', note: '' })).rejects.toMatchObject({ kind: 'not_found' });
  });
});

describe('Antrag zurückziehen', () => {
  it('zieht den eigenen offenen Antrag zurück und gibt die Tage frei', async () => {
    const { id } = await ask(lukas);
    await withdrawVacation(deps, lukas, id);
    expect((await status(id))!.status).toBe('Storniert');
    expect(await actions()).toEqual(['vacation.request', 'vacation.withdraw']);
    expect((await getMyVacation(deps, lukas)).balances[0]).toMatchObject({ pending: 0, remaining: 30 });
    // Der Zeitraum ist wieder frei.
    await ask(lukas);
  });

  it('nur die Person selbst und nur solange der Antrag offen ist', async () => {
    const { id } = await ask(lukas);
    await expect(withdrawVacation(deps, lead, id)).rejects.toMatchObject({ kind: 'forbidden' });
    await decideVacation(deps, lead, id, { decision: 'Genehmigt', note: '' });
    await expect(withdrawVacation(deps, lukas, id)).rejects.toMatchObject({ kind: 'conflict' });
  });
});

describe('Anträge zum Entscheiden', () => {
  it('zeigt der Leitung die offenen Anträge ihres Teams mit Überschneidungen', async () => {
    const lukasAsk = await ask(lukas, '2027-03-08', '2027-03-12', 'Hochzeit');
    await ask(mia, '2027-03-11', '2027-03-19');
    await ask(lead, '2027-03-01', '2027-03-02');
    await ask(verkaufLead, '2027-03-08', '2027-03-12');

    const { open, decided } = await listRequestsToDecide(deps, lead);
    expect(decided).toEqual([]);
    expect(open.map((item) => item.employee.name)).toEqual(['Lukas Test', 'Mia Test']);
    expect(open[0]).toMatchObject({
      id: lukasAsk.id, team: 'Werkstatt', start: '2027-03-08', end: '2027-03-12', days: 5, note: 'Hochzeit', status: 'Offen',
      overlaps: ['Mia Test'],
    });
  });

  it('zeigt Admins alles außer den eigenen Anträgen, dazu kommenden Urlaub und kürzlich Entschiedenes', async () => {
    const { id } = await ask(lukas);
    await ask(lead, '2027-04-05', '2027-04-06');
    await ask(admin, '2027-05-03', '2027-05-04');
    const rejected = await ask(mia, '2027-06-07', '2027-06-08');
    await decideVacation(deps, otherAdmin, id, { decision: 'Genehmigt', note: '' });
    await decideVacation(deps, otherAdmin, rejected.id, { decision: 'Abgelehnt', note: 'Inventur' });

    const { open, upcoming, decided } = await listRequestsToDecide(deps, admin);
    expect(open.map((item) => item.employee.name)).toEqual(['Thomas Test']);
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0]).toMatchObject({ id, status: 'Genehmigt', decidedBy: 'Peter Test' });
    expect(decided.map((item) => item.id)).toEqual([rejected.id]);
  });

  it('zeigt Mitarbeitenden ohne Leitung nichts', async () => {
    await ask(lukas);
    expect(await listRequestsToDecide(deps, mia)).toEqual({ open: [], upcoming: [], decided: [] });
  });
});

describe('Wer entscheidet', () => {
  it('nennt die Teamleitung, sonst die Admins', async () => {
    expect((await getMyVacation(deps, lukas)).approver).toBe('Thomas Test');
    expect((await getMyVacation(deps, lead)).approver).toBe('ein Admin');
    expect((await getMyVacation(deps, admin)).approver).toBe('ein anderer Admin');
    await db.query('update bp_teams set lead_id = null where id = $1', [werkstatt]);
    expect((await getMyVacation(deps, lukas)).approver).toBe('ein Admin');
  });
});
