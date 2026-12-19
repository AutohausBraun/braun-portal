import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../src/domain/actor.js';
import type { Mail } from '../../src/mail/mailer.js';
import { cancelVacation, decideVacation, listRequestsToDecide, withdrawVacation } from '../../src/usecases/decide-vacation.js';
import type { Deps } from '../../src/usecases/deps.js';
import { getMyVacation } from '../../src/usecases/get-my-vacation.js';
import { listAuditLog, listMyNotifications, markNotificationsRead } from '../../src/usecases/notifications.js';
import { requestVacation } from '../../src/usecases/request-vacation.js';
import { resolveActor } from '../../src/usecases/resolve-actor.js';
import { confirmYear, createEmployee, createTeam, resetData, setAllowance, testPool } from '../helpers/db.js';

const db = testPool();
let sent: Mail[] = [];
let failMail = false;
const deps: Deps = {
  db,
  today: () => '2027-01-04',
  mailer: {
    async send(mail) {
      if (failMail) throw new Error('Postfach nicht erreichbar');
      sent.push(mail);
    },
  },
};
afterAll(() => db.end());

let werkstatt: string;
let lead: Actor;
let lukas: Actor;
let admin: Actor;
let otherAdmin: Actor;

async function person(teamId: string, firstname: string, role: 'admin' | 'mitarbeiter' = 'mitarbeiter') {
  const created = await createEmployee(db, { teamId, firstname, lastname: 'Test', role });
  await setAllowance(db, created.id, 2027, 30);
  return resolveActor(deps, created.authUserId!);
}

const ask = (who: Actor, start = '2027-03-08', end = '2027-03-12', note = '') =>
  requestVacation(deps, who, { employeeId: who.id, start, end, halfStart: false, halfEnd: false, note, requestKey: randomUUID() });
const titles = async (who: Actor) => (await listMyNotifications(deps, who)).items.map((item) => item.title);

beforeEach(async () => {
  await resetData(db);
  await confirmYear(db, 2027);
  werkstatt = await createTeam(db, 'Werkstatt');
  const verwaltung = await createTeam(db, 'Verwaltung');
  lead = await person(werkstatt, 'Thomas');
  await db.query('update bp_teams set lead_id = $1 where id = $2', [lead.id, werkstatt]);
  lead = await resolveActor(deps, (await db.query<{ auth_user_id: string }>('select auth_user_id from bp_employees where id = $1', [lead.id])).rows[0]!.auth_user_id);
  lukas = await person(werkstatt, 'Lukas');
  admin = await person(verwaltung, 'Hannes', 'admin');
  otherAdmin = await person(verwaltung, 'Peter', 'admin');
  sent = [];
  failMail = false;
});

describe('Benachrichtigungen', () => {
  it('meldet einen neuen Antrag der Teamleitung, im Portal und per Mail', async () => {
    await ask(lukas, '2027-03-08', '2027-03-12', 'Hochzeit');

    expect(await titles(lead)).toEqual(['Lukas Test beantragt Urlaub']);
    expect(await titles(admin)).toEqual([]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ name: 'Thomas', subject: 'Lukas Test beantragt Urlaub', link: '/antraege' });
    expect(sent[0]!.text).toContain('„Hochzeit“');
  });

  it('meldet an die Admins, wenn die Leitung heute im Urlaub ist', async () => {
    const own = await ask(lead, '2027-01-04', '2027-01-08');
    await decideVacation(deps, admin, own.id, { decision: 'Genehmigt', note: '' });
    sent = [];
    await ask(lukas);
    expect(await titles(admin)).toContain('Lukas Test beantragt Urlaub');
    expect(await titles(otherAdmin)).toContain('Lukas Test beantragt Urlaub');
    expect(sent.map((mail) => mail.name).sort()).toEqual(['Hannes', 'Peter']);
  });

  it('meldet die Entscheidung der Person und das Zurückziehen der Leitung', async () => {
    const first = await ask(lukas);
    await decideVacation(deps, lead, first.id, { decision: 'Abgelehnt', note: 'Inventur' });
    const second = await ask(lukas, '2027-04-05', '2027-04-06');
    await withdrawVacation(deps, lukas, second.id);

    expect(await titles(lukas)).toEqual(['Dein Urlaubsantrag ist abgelehnt']);
    expect((await titles(lead))[0]).toBe('Lukas Test hat einen Urlaubsantrag zurückgezogen');
  });

  it('zählt Ungelesenes und markiert gelesen', async () => {
    await ask(lukas);
    await ask(lukas, '2027-04-05', '2027-04-06');
    const before = await listMyNotifications(deps, lead);
    expect(before.unread).toBe(2);

    await markNotificationsRead(deps, lead, [before.items[0]!.id]);
    expect((await listMyNotifications(deps, lead)).unread).toBe(1);
    await markNotificationsRead(deps, lukas);
    expect((await listMyNotifications(deps, lead)).unread).toBe(1);
    await markNotificationsRead(deps, lead);
    expect((await listMyNotifications(deps, lead)).unread).toBe(0);
  });

  it('speichert den Antrag auch, wenn die Mail nicht rausgeht', async () => {
    failMail = true;
    const { id } = await ask(lukas);
    expect(id).toBeTruthy();
    expect(await titles(lead)).toHaveLength(1);
  });
});

describe('Genehmigten Urlaub stornieren', () => {
  async function approved(start = '2027-03-08', end = '2027-03-12') {
    const { id } = await ask(lukas, start, end);
    await decideVacation(deps, lead, id, { decision: 'Genehmigt', note: '' });
    return id;
  }

  it('lässt die Leitung stornieren, gibt die Tage frei und benachrichtigt die Person', async () => {
    const id = await approved();
    sent = [];
    await cancelVacation(deps, lead, id, { note: ' Messe ' });

    const mine = await getMyVacation(deps, lukas);
    expect(mine.requests[0]).toMatchObject({ status: 'Storniert', cancelled: true, decisionNote: 'Messe', decidedBy: 'Thomas Test' });
    expect(mine.balances[0]!.remaining).toBe(30);
    expect((await titles(lukas))[0]).toBe('Dein genehmigter Urlaub ist storniert');
    expect(sent.map((mail) => mail.name)).toEqual(['Lukas']);

    const list = await listRequestsToDecide(deps, lead);
    expect(list.upcoming).toEqual([]);
    expect(list.decided[0]).toMatchObject({ id, status: 'Storniert' });
  });

  it('meldet der Leitung, wenn ein Admin storniert', async () => {
    const id = await approved();
    await cancelVacation(deps, admin, id, { note: 'Messe' });
    expect((await titles(lead))[0]).toBe('Urlaub von Lukas Test storniert');
  });

  it('verlangt einen Grund und die Berechtigung', async () => {
    const id = await approved();
    await expect(cancelVacation(deps, lead, id, { note: ' ' })).rejects.toMatchObject({ kind: 'validation' });
    await expect(cancelVacation(deps, lukas, id, { note: 'x' })).rejects.toMatchObject({ kind: 'forbidden' });
    const mia = await person(werkstatt, 'Mia');
    await expect(cancelVacation(deps, mia, id, { note: 'x' })).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('storniert nur genehmigten Urlaub, der noch nicht begonnen hat', async () => {
    const { id: open } = await ask(lukas, '2027-04-05', '2027-04-06');
    await expect(cancelVacation(deps, lead, open, { note: 'x' })).rejects.toMatchObject({ kind: 'conflict' });

    const started = await approved('2027-01-04', '2027-01-08');
    await expect(cancelVacation(deps, lead, started, { note: 'x' })).rejects.toMatchObject({
      kind: 'conflict',
      message: 'Dieser Urlaub hat schon begonnen und lässt sich nicht mehr stornieren.',
    });
  });

  it('zeigt eigenes Zurückziehen nicht als Stornierung', async () => {
    const { id } = await ask(lukas);
    await withdrawVacation(deps, lukas, id);
    expect((await getMyVacation(deps, lukas)).requests[0]).toMatchObject({ status: 'Storniert', cancelled: false });
    expect((await listRequestsToDecide(deps, lead)).decided).toEqual([]);
  });
});

describe('Protokoll', () => {
  it('zeigt Admins die Einträge mit Person und Antrag, neueste zuerst', async () => {
    const { id } = await ask(lukas);
    await decideVacation(deps, lead, id, { decision: 'Genehmigt', note: '' });

    const { entries, next } = await listAuditLog(deps, admin);
    expect(next).toBeNull();
    expect(entries.slice(0, 2)).toMatchObject([
      { actor: 'Thomas Test', label: 'Urlaub genehmigt', subject: 'Lukas Test · 08.03.2027 – 12.03.2027' },
      { actor: 'Lukas Test', label: 'Urlaub beantragt' },
    ]);
  });

  it('blättert in Seiten zu 50', async () => {
    await db.query(`insert into bp_audit(actor, action, record_id) select $1, 'calendar.confirm', '2027' from generate_series(1, 60)`, [admin.id]);
    const first = await listAuditLog(deps, admin);
    expect(first.entries).toHaveLength(50);
    const second = await listAuditLog(deps, admin, first.next!);
    expect(second.entries.length).toBeGreaterThanOrEqual(10);
    expect(second.entries[0]!.id).toBeLessThan(first.entries[49]!.id);
  });

  it('ist nur für Admins', async () => {
    await expect(listAuditLog(deps, lead)).rejects.toMatchObject({ kind: 'forbidden' });
  });
});
