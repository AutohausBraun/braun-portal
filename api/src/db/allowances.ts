import type { Allowance } from '../domain/balance.js';
import type { Queryable } from './pool.js';

/** Alle Kontingente einer Person, das neueste Jahr zuerst. */
export async function listAllAllowances(db: Queryable, employeeId: string): Promise<Allowance[]> {
  const { rows } = await db.query<Allowance>(
    `select year, days, carry, carry_until as "carryUntil" from public.bp_allowances
      where employee_id = $1 order by year desc`,
    [employeeId],
  );
  return rows;
}

/** Sperrt die Person, damit kein Urlaubsantrag gleichzeitig gegen das alte Kontingent geprüft wird. */
export async function lockActiveEmployee(tx: Queryable, employeeId: string): Promise<boolean> {
  const { rowCount } = await tx.query(
    'select id from public.bp_employees where id = $1 and deleted_at is null for update',
    [employeeId],
  );
  return (rowCount ?? 0) > 0;
}

export async function employeeExists(db: Queryable, employeeId: string): Promise<boolean> {
  const { rowCount } = await db.query('select id from public.bp_employees where id = $1 and deleted_at is null', [employeeId]);
  return (rowCount ?? 0) > 0;
}

export async function upsertAllowance(tx: Queryable, employeeId: string, allowance: Allowance): Promise<void> {
  await tx.query(
    `insert into public.bp_allowances(employee_id, year, days, carry, carry_until) values ($1, $2, $3, $4, $5)
     on conflict (employee_id, year) do update
       set days = excluded.days, carry = excluded.carry, carry_until = excluded.carry_until`,
    [employeeId, allowance.year, allowance.days, allowance.carry, allowance.carryUntil],
  );
}

export async function deleteAllowanceRow(tx: Queryable, employeeId: string, year: number): Promise<boolean> {
  const { rowCount } = await tx.query('delete from public.bp_allowances where employee_id = $1 and year = $2', [employeeId, year]);
  return (rowCount ?? 0) > 0;
}
