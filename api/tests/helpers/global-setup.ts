import { migrate } from '../../src/db/migrate.js';
import { testPool } from './db.js';

/** Einmal vor allen Tests: leeres Schema anlegen und alle Migrationen einspielen. */
export default async function setup(): Promise<void> {
  const db = testPool();
  try {
    await db.query('drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; create schema auth');
    // Platzhalter für die Nutzertabelle von Supabase Auth.
    await db.query('create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb)');
    await migrate(db);
  } finally {
    await db.end();
  }
}
