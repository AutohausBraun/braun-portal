import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createPool, transaction } from '../src/db/pool.js';
import { todayInBerlin, type Deps } from '../src/usecases/deps.js';
import { requestVacation } from '../src/usecases/request-vacation.js';
import { resolveActor } from '../src/usecases/resolve-actor.js';

// Spielt Testpersonen in die lokale Docker-Datenbank ein. Vorher: npm run db:migrate
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL fehlt.');
if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname)) {
  throw new Error('Abbruch: Testdaten werden nur in eine lokale Datenbank eingespielt.');
}

const db = createPool(url);
const deps: Deps = { db, today: todayInBerlin };
const read = (file: string) => readFile(new URL(file, import.meta.url), 'utf8');
const addDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

try {
  if ((await db.query('select 1 from public.bp_employees limit 1')).rowCount) {
    console.log('Es sind bereits Personen vorhanden, nichts eingespielt. Neu aufsetzen: docker compose down -v');
  } else {
    // Der Anmeldedienst legt seine Tabellen nach dem Start selbst an; darauf warten.
    for (let attempt = 0; ; attempt++) {
      const ready = await db.query(
        `select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'identities' and column_name = 'provider_id'`,
      );
      if (ready.rowCount) break;
      if (attempt === 30) throw new Error('Der Anmeldedienst ist nicht bereit. Läuft "docker compose up -d"?');
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    await db.query(await read('./holidays-bw.sql'));
    await transaction(db, async (tx) => void (await tx.query(await read('./seed.sql'))));

    // Anträge laufen durch denselben Anwendungsfall wie im Portal.
    for (const [email, from, to] of [['lukas.brenner', 14, 18], ['daniel.schmid', 21, 27], ['thomas.wagner', 30, 36]] as const) {
      const login = await db.query<{ id: string }>('select id from auth.users where email = $1', [`${email}@braun.local`]);
      const actor = await resolveActor(deps, login.rows[0]!.id);
      await requestVacation(deps, actor, {
        employeeId: actor.id, start: addDays(from), end: addDays(to), halfStart: false, halfEnd: false, note: '', requestKey: randomUUID(),
      });
    }
    console.log('Testdaten eingespielt.');
  }
} finally {
  await db.end();
}
