import { randomUUID } from 'node:crypto';
import { createPool, type Db } from '../../src/db/pool.js';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54329/braun_test';

/**
 * Die Tests leeren alle Tabellen. Sie dürfen deshalb nur gegen eine lokale
 * Datenbank laufen, deren Name "test" enthält.
 */
export function assertTestDatabase(url: string): void {
  const parsed = new URL(url);
  const local = ['localhost', '127.0.0.1', '[::1]', 'testdb'].includes(parsed.hostname);
  const name = parsed.pathname.replace(/^\//, '');
  if (!local || !name.includes('test')) {
    throw new Error(`Abbruch: Tests laufen nur gegen eine lokale Test-Datenbank (Host "${parsed.hostname}", DB "${name}").`);
  }
}

export function testPool(): Db {
  assertTestDatabase(TEST_DATABASE_URL);
  return createPool(TEST_DATABASE_URL);
}

export async function resetData(db: Db): Promise<void> {
  await db.query(
    `truncate public.bp_notifications, public.bp_audit, public.bp_absences, public.bp_allowances, public.bp_holidays,
       public.bp_calendar_years, public.bp_employees, public.bp_teams, auth.users restart identity cascade`,
  );
}

// ── Testdaten ────────────────────────────────────────────────────────────────

export async function createTeam(db: Db, name = 'Werkstatt'): Promise<string> {
  const { rows } = await db.query<{ id: string }>('insert into public.bp_teams(name) values ($1) returning id', [name]);
  return rows[0]!.id;
}

export interface EmployeeSeed {
  teamId: string;
  firstname?: string;
  lastname?: string;
  role?: 'admin' | 'mitarbeiter';
  workdays?: number[];
  active?: boolean;
  /** Mit Anmeldekonto anlegen. Ohne Angabe: ja. */
  withLogin?: boolean;
}

export async function createEmployee(
  db: Db,
  seed: EmployeeSeed,
): Promise<{ id: string; authUserId: string | null; email: string }> {
  const email = `${randomUUID()}@test.local`;
  let authUserId: string | null = null;
  if (seed.withLogin ?? true) {
    authUserId = randomUUID();
    await db.query('insert into auth.users(id, email, email_confirmed_at) values ($1, $2, now())', [authUserId, email]);
  }
  const { rows } = await db.query<{ id: string }>(
    `insert into public.bp_employees(auth_user_id, firstname, lastname, email, team_id, role, workdays, active)
     values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
    [authUserId, seed.firstname ?? 'Test', seed.lastname ?? 'Person', email, seed.teamId, seed.role ?? 'mitarbeiter',
      seed.workdays ?? [1, 2, 3, 4, 5], seed.active ?? true],
  );
  return { id: rows[0]!.id, authUserId, email };
}

export async function setAllowance(db: Db, employeeId: string, year: number, days = 30, carry = 0): Promise<void> {
  await db.query(
    'insert into public.bp_allowances(employee_id, year, days, carry, carry_until) values ($1, $2, $3, $4, $5)',
    [employeeId, year, days, carry, `${year}-03-31`],
  );
}

/** Bestätigt den Feiertagskalender eines Jahres und legt die genannten Feiertage an. */
export async function confirmYear(db: Db, year: number, holidays: string[] = []): Promise<void> {
  await db.query('insert into public.bp_calendar_years(year, region) values ($1, $2)', [year, 'Baden-Württemberg']);
  for (const day of holidays) {
    await db.query('insert into public.bp_holidays(day, name) values ($1, $2)', [day, 'Feiertag']);
  }
}
