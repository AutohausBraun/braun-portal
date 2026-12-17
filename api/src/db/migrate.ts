import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Db } from './pool.js';
import { transaction } from './pool.js';

const MIGRATIONS_DIR = fileURLToPath(new URL('./migrations/', import.meta.url));

/**
 * Spielt alle noch fehlenden Migrationen in Dateinamen-Reihenfolge ein, jede in
 * einer eigenen Transaktion. Bereits eingespielte Dateien werden nie erneut ausgeführt.
 */
export async function migrate(db: Db): Promise<string[]> {
  await db.query(
    'create table if not exists public.bp_migrations (name text primary key, applied_at timestamptz not null default now())',
  );
  const done = new Set((await db.query<{ name: string }>('select name from public.bp_migrations')).rows.map((r) => r.name));
  const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith('.sql')).sort();
  const applied: string[] = [];
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(`${MIGRATIONS_DIR}${file}`, 'utf8');
    await transaction(db, async (tx) => {
      await tx.query(sql);
      await tx.query('insert into public.bp_migrations(name) values ($1)', [file]);
    });
    applied.push(file);
  }
  return applied;
}
