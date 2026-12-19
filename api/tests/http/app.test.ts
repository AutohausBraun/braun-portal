import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/http/app.js';
import { createTokenVerifier } from '../../src/http/auth.js';
import { fakeAuth } from '../helpers/auth.js';
import { confirmYear, createEmployee, createTeam, resetData, setAllowance, testPool } from '../helpers/db.js';

const SECRET = 'test-secret-with-at-least-32-characters!';
const db = testPool();
const fake = fakeAuth();
const app = createApp({
  db,
  today: () => '2027-01-02',
  auth: fake.auth,
  holidaySource: async (year) => [{ day: `${year}-01-01`, name: 'Neujahr' }],
  verifyToken: createTokenVerifier({ jwtSecret: SECRET }),
});
afterAll(() => db.end());

const token = (sub: string, secret = SECRET, expiresIn = '1h') =>
  new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(sub).setAudience('authenticated').setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(secret));

let authUserId: string;
let employeeId: string;

beforeEach(async () => {
  await resetData(db);
  const teamId = await createTeam(db);
  const employee = await createEmployee(db, { teamId, firstname: 'Lukas' });
  authUserId = employee.authUserId!;
  employeeId = employee.id;
  await confirmYear(db, 2027);
  await setAllowance(db, employeeId, 2027);
});

const post = async (body: unknown, bearer?: string) =>
  app.request('/api/vacations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
    body: JSON.stringify(body),
  });

describe('API', () => {
  it('meldet sich ohne Anmeldung als erreichbar', async () => {
    const response = await app.request('/api/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('weist Anfragen ohne, mit fremdem oder abgelaufenem Token ab', async () => {
    expect((await app.request('/api/me')).status).toBe(401);
    for (const bad of [await token(authUserId, 'another-secret-with-at-least-32-chars!!'), await token(authUserId, SECRET, '-1h'), 'kein-token']) {
      expect((await app.request('/api/me', { headers: { authorization: `Bearer ${bad}` } })).status).toBe(401);
    }
  });

  it('liefert das eigene Profil', async () => {
    const response = await app.request('/api/me', { headers: { authorization: `Bearer ${await token(authUserId)}` } });
    expect(await response.json()).toMatchObject({ id: employeeId, firstname: 'Lukas', role: 'mitarbeiter' });
  });

  it('nimmt einen Urlaubsantrag an und zeigt ihn im Urlaubskonto', async () => {
    const bearer = await token(authUserId);
    const created = await post({ start: '2027-01-11', end: '2027-01-15', halfEnd: true, requestKey: randomUUID() }, bearer);
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ days: 4.5 });

    const mine = await (await app.request('/api/vacations', { headers: { authorization: `Bearer ${bearer}` } })).json();
    expect(mine).toMatchObject({ balances: [{ year: 2027, pending: 4.5, remaining: 25.5 }], requests: [{ status: 'Offen', days: 4.5 }] });
  });

  it('lässt die Leitung entscheiden und die Person zurückziehen', async () => {
    const bearer = await token(authUserId);
    const teamId = (await db.query<{ team_id: string }>('select team_id from bp_employees where id = $1', [employeeId])).rows[0]!.team_id;
    const lead = await createEmployee(db, { teamId, firstname: 'Thomas' });
    await db.query('update bp_teams set lead_id = $1 where id = $2', [lead.id, teamId]);
    const asLead = { authorization: `Bearer ${await token(lead.authUserId!)}`, 'content-type': 'application/json' };
    const asLukas = { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' };

    const first = (await (await post({ start: '2027-01-11', end: '2027-01-12', requestKey: randomUUID() }, bearer)).json()) as { id: string };
    const second = (await (await post({ start: '2027-02-01', end: '2027-02-02', requestKey: randomUUID() }, bearer)).json()) as { id: string };

    const list = await (await app.request('/api/requests', { headers: asLead })).json();
    expect(list.open.map((item: { id: string }) => item.id)).toEqual([first.id, second.id]);
    expect(await (await app.request('/api/requests', { headers: asLukas })).json()).toEqual({ open: [], upcoming: [], decided: [] });

    const decide = (id: string, body: unknown, headers = asLead) =>
      app.request(`/api/vacations/${id}/decision`, { method: 'POST', headers, body: JSON.stringify(body) });
    expect((await decide(first.id, { decision: 'Vielleicht' })).status).toBe(400);
    expect((await decide('kein-antrag', { decision: 'Genehmigt' })).status).toBe(400);
    expect((await decide(first.id, { decision: 'Genehmigt' }, asLukas)).status).toBe(403);
    expect((await decide(first.id, { decision: 'Abgelehnt' })).status).toBe(400);
    expect((await decide(first.id, { decision: 'Genehmigt', note: 'Gern' })).status).toBe(204);
    expect((await decide(first.id, { decision: 'Genehmigt' })).status).toBe(409);

    const withdraw = (id: string, headers = asLukas) => app.request(`/api/vacations/${id}/withdraw`, { method: 'POST', headers });
    expect((await withdraw(second.id, asLead)).status).toBe(403);
    expect((await withdraw(second.id)).status).toBe(204);
    expect((await withdraw(first.id)).status).toBe(409);

    const mine = await (await app.request('/api/vacations', { headers: asLukas })).json();
    expect(mine.approver).toBe('Thomas Person');
    expect(mine.requests.map((r: { status: string }) => r.status)).toEqual(['Storniert', 'Genehmigt']);

    const cancel = (id: string, body: unknown, headers = asLead) =>
      app.request(`/api/vacations/${id}/cancel`, { method: 'POST', headers, body: JSON.stringify(body) });
    expect((await cancel(first.id, {})).status).toBe(400);
    expect((await cancel(first.id, { note: 'Messe' }, asLukas)).status).toBe(403);
    expect((await cancel(first.id, { note: 'Messe' })).status).toBe(204);

    const bell = await (await app.request('/api/notifications', { headers: asLukas })).json();
    expect(bell.unread).toBe(2);
    expect(bell.items[0].title).toBe('Dein genehmigter Urlaub ist storniert');
    const read = await app.request('/api/notifications/read', { method: 'POST', headers: asLukas, body: JSON.stringify({}) });
    expect(read.status).toBe(204);
    expect((await (await app.request('/api/notifications', { headers: asLukas })).json()).unread).toBe(0);

    expect((await app.request('/api/audit', { headers: asLead })).status).toBe(403);
    expect((await app.request('/api/audit?before=abc', { headers: asLead })).status).toBe(400);

    const calendar = await app.request('/api/team-calendar?month=2027-01', { headers: asLukas });
    expect(calendar.status).toBe(200);
    expect((await calendar.json()).month).toBe('2027-01');
    expect((await app.request('/api/team-calendar?month=2027-13', { headers: asLukas })).status).toBe(400);
    expect((await app.request('/api/team-calendar', { headers: asLukas })).status).toBe(400);
    expect((await app.request('/api/team-calendar?month=2027-01')).status).toBe(401);

    const myCalendar = await app.request('/api/my-calendar?year=2027', { headers: asLukas });
    expect(myCalendar.status).toBe(200);
    expect((await myCalendar.json()).year).toBe(2027);
    expect((await app.request('/api/my-calendar?year=abc', { headers: asLukas })).status).toBe(400);
    expect((await app.request('/api/my-calendar?year=2027')).status).toBe(401);

    const overview = await app.request('/api/overview', { headers: asLukas });
    expect(overview.status).toBe(200);
    expect((await overview.json()).week.start).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((await app.request('/api/overview')).status).toBe(401);
    const otherWeek = await app.request('/api/week?day=2027-03-17', { headers: asLukas });
    expect(otherWeek.status).toBe(200);
    expect((await otherWeek.json()).week).toEqual({ start: '2027-03-15', end: '2027-03-21' });
    expect((await app.request('/api/week?day=abc', { headers: asLukas })).status).toBe(400);
  });

  it('trägt Krankmeldungen über die API ein, ändert und storniert sie', async () => {
    const teamId = await createTeam(db, 'Verwaltung');
    const admin = await createEmployee(db, { teamId, role: 'admin' });
    const headers = { authorization: `Bearer ${await token(admin.authUserId!)}`, 'content-type': 'application/json' };
    const send = (method: string, path: string, body?: unknown) =>
      app.request(`/api/absences${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });

    const created = await send('POST', '', { employeeId, kind: 'sick', start: '2027-01-11', end: '2027-01-12', certificate: true, requestKey: randomUUID() });
    expect(created.status).toBe(201);
    const { id, days } = await created.json();
    expect(days).toBe(2);
    expect((await send('PATCH', `/${id}`, { end: '2027-01-15' })).status).toBe(200);
    expect((await (await send('GET', '')).json()).current[0]).toMatchObject({ id, end: '2027-01-15', days: 5 });
    expect((await send('POST', `/${id}/cancel`)).status).toBe(204);

    expect((await send('POST', '', { employeeId, kind: 'urlaub', start: '2027-01-11', end: '2027-01-12', requestKey: randomUUID() })).status).toBe(400);
    expect((await send('PATCH', '/kein-eintrag', { end: '2027-01-15' })).status).toBe(400);
    const asLukas = { authorization: `Bearer ${await token(authUserId)}`, 'content-type': 'application/json' };
    const own = await app.request('/api/absences', {
      method: 'POST', headers: asLukas,
      body: JSON.stringify({ employeeId, kind: 'sick', start: '2027-01-18', end: '2027-01-18', requestKey: randomUUID() }),
    });
    expect(own.status).toBe(403);
  });

  it('übersetzt fehlerhafte Eingaben und fachliche Fehler in Statuscodes', async () => {
    const bearer = await token(authUserId);
    expect((await post({ start: '11.01.2027', end: '2027-01-15', requestKey: randomUUID() }, bearer)).status).toBe(400);
    expect((await post({ start: '2027-01-15', end: '2027-01-11', requestKey: randomUUID() }, bearer)).status).toBe(400);

    const other = await post({ employeeId: randomUUID(), start: '2027-01-11', end: '2027-01-15', requestKey: randomUUID() }, bearer);
    expect(other.status).toBe(403);

    await post({ start: '2027-01-11', end: '2027-01-15', requestKey: randomUUID() }, bearer);
    const overlap = await post({ start: '2027-01-12', end: '2027-01-13', requestKey: randomUUID() }, bearer);
    expect(overlap.status).toBe(409);
    expect(await overlap.json()).toEqual({ error: 'In diesem Zeitraum gibt es bereits einen Urlaubsantrag.' });
  });

  it('lässt die Nutzerverwaltung nur Admins benutzen und prüft Eingaben', async () => {
    const teamId = await createTeam(db, 'Service');
    const admin = await createEmployee(db, { teamId, role: 'admin' });
    const asEmployee = { authorization: `Bearer ${await token(authUserId)}` };
    const asAdmin = { authorization: `Bearer ${await token(admin.authUserId!)}`, 'content-type': 'application/json' };
    const send = (method: string, path: string, body?: unknown) =>
      app.request(`/api/users${path}`, { method, headers: asAdmin, body: body === undefined ? undefined : JSON.stringify(body) });

    expect((await app.request('/api/users')).status).toBe(401);
    expect((await app.request('/api/users', { headers: asEmployee })).status).toBe(403);

    const person = { firstname: 'Erika', lastname: 'Muster', email: 'erika@example.org', role: 'mitarbeiter', teamId, leadsTeam: false, vacationDays: 30, startDate: '' };
    expect((await send('POST', '', { ...person, email: 'kein-at' })).status).toBe(400);
    expect((await send('POST', '', { ...person, vacationDays: 24.5 })).status).toBe(400);

    const created = await send('POST', '', person);
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    expect((await send('POST', '', person)).status).toBe(409);

    const list = (await (await send('GET', '')).json()) as { users: unknown[]; teams: unknown[] };
    expect(list.users).toHaveLength(3);
    expect(list.teams).toHaveLength(2);

    expect(await (await send('PATCH', `/${id}`, { locked: true })).json()).toMatchObject({ status: 'gesperrt' });
    expect((await send('PATCH', `/${id}`, { role: 'chef' })).status).toBe(400);
    expect((await send('PATCH', '/keine-id', { locked: true })).status).toBe(400);
    expect((await send('PATCH', `/${admin.id}`, { locked: true })).status).toBe(409);
    expect((await send('POST', `/${id}/password-link`)).status).toBe(204);
    expect((await send('DELETE', `/${id}`)).status).toBe(204);
    expect((await send('DELETE', `/${id}`)).status).toBe(404);
    expect(fake.calls).toEqual(['invite erika@example.org', 'link erika@example.org']);
  });

  it('lässt die Teamverwaltung nur Admins benutzen und prüft Eingaben', async () => {
    const teamId = await createTeam(db, 'Service');
    const admin = await createEmployee(db, { teamId, role: 'admin' });
    const asEmployee = { authorization: `Bearer ${await token(authUserId)}` };
    const asAdmin = { authorization: `Bearer ${await token(admin.authUserId!)}`, 'content-type': 'application/json' };
    const send = (method: string, path: string, body?: unknown) =>
      app.request(`/api/teams${path}`, { method, headers: asAdmin, body: body === undefined ? undefined : JSON.stringify(body) });

    expect((await app.request('/api/teams')).status).toBe(401);
    expect((await app.request('/api/teams', { headers: asEmployee })).status).toBe(403);

    expect((await send('POST', '', { name: '' })).status).toBe(400);
    expect((await send('POST', '', { name: 'x'.repeat(81) })).status).toBe(400);
    const created = await send('POST', '', { name: 'Lager' });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    expect((await send('POST', '', { name: 'Lager' })).status).toBe(409);

    expect(((await (await send('GET', '')).json()) as unknown[]).length).toBe(3);
    expect(await (await send('PATCH', `/${id}`, { name: 'Teile & Lager' })).json()).toMatchObject({ name: 'Teile & Lager' });
    expect((await send('PATCH', `/${id}`, { leadId: 'keine-id' })).status).toBe(400);
    expect((await send('PATCH', `/${id}`, { leadId: admin.id })).status).toBe(400);
    expect((await send('PATCH', '/keine-id', { name: 'X' })).status).toBe(400);
    expect((await send('DELETE', `/${teamId}`)).status).toBe(409);
    expect((await send('DELETE', `/${id}`)).status).toBe(204);
    expect((await send('DELETE', `/${id}`)).status).toBe(404);
  });

  it('lässt Kontingente nur Admins pflegen und prüft Eingaben', async () => {
    const teamId = await createTeam(db, 'Service');
    const admin = await createEmployee(db, { teamId, role: 'admin' });
    const person = await createEmployee(db, { teamId });
    const asEmployee = { authorization: `Bearer ${await token(authUserId)}` };
    const asAdmin = { authorization: `Bearer ${await token(admin.authUserId!)}`, 'content-type': 'application/json' };
    const send = (method: string, path: string, body?: unknown) =>
      app.request(`/api/users/${person.id}/allowances${path}`, { method, headers: asAdmin, body: body === undefined ? undefined : JSON.stringify(body) });
    const valid = { days: 30, carry: 2.5, carryUntil: '2027-03-31' };

    expect((await app.request(`/api/users/${person.id}/allowances`)).status).toBe(401);
    expect((await app.request(`/api/users/${person.id}/allowances`, { headers: asEmployee })).status).toBe(403);

    expect((await send('PUT', '/2027', { ...valid, days: 'dreißig' })).status).toBe(400);
    expect((await send('PUT', '/2027', { ...valid, carryUntil: '31.03.2027' })).status).toBe(400);
    expect((await send('PUT', '/zwanzig', valid)).status).toBe(400);
    expect((await send('PUT', '/2027', { ...valid, carryUntil: '2028-03-31' })).status).toBe(400);
    expect((await send('PUT', '/2027', valid)).status).toBe(204);

    const listed = (await (await send('GET', '')).json()) as { years: { year: number; carry: number }[] };
    expect(listed.years).toMatchObject([{ year: 2027, carry: 2.5 }]);
    expect((await send('DELETE', '/2027')).status).toBe(204);
    expect((await send('DELETE', '/2027')).status).toBe(404);
    expect((await app.request(`/api/users/${randomUUID()}/allowances`, { headers: asAdmin })).status).toBe(404);
  });

  it('lässt Feiertage nur Admins pflegen und prüft Eingaben', async () => {
    const teamId = await createTeam(db, 'Service');
    const admin = await createEmployee(db, { teamId, role: 'admin' });
    const asEmployee = { authorization: `Bearer ${await token(authUserId)}` };
    const asAdmin = { authorization: `Bearer ${await token(admin.authUserId!)}`, 'content-type': 'application/json' };
    const send = (method: string, path: string, body?: unknown) =>
      app.request(`/api/calendar${path}`, { method, headers: asAdmin, body: body === undefined ? undefined : JSON.stringify(body) });

    expect((await app.request('/api/calendar/2030')).status).toBe(401);
    expect((await app.request('/api/calendar/2030', { headers: asEmployee })).status).toBe(403);
    expect((await send('GET', '/zwanzig')).status).toBe(400);

    expect(await (await send('POST', '/2030/import')).json()).toEqual({ added: 1 });
    expect((await send('POST', '/holidays', { day: '2030-12-24', name: '' })).status).toBe(400);
    expect((await send('POST', '/holidays', { day: '24.12.2030', name: 'Heiligabend' })).status).toBe(400);
    expect((await send('POST', '/holidays', { day: '2030-12-24', name: 'Heiligabend' })).status).toBe(201);
    expect((await send('DELETE', '/holidays/2030-12-24')).status).toBe(204);
    expect((await send('DELETE', '/holidays/kein-tag')).status).toBe(400);

    expect((await send('POST', '/2030/confirm')).status).toBe(204);
    expect(await (await send('GET', '/2030')).json()).toEqual({
      year: 2030, confirmed: true, holidays: [{ day: '2030-01-01', name: 'Neujahr' }],
    });
    expect((await send('POST', '/holidays', { day: '2030-12-24', name: 'Heiligabend' })).status).toBe(409);
    expect((await send('DELETE', '/2030/confirm')).status).toBe(204);
  });
});
