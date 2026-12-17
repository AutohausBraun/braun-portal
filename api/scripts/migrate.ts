import { migrate } from '../src/db/migrate.js';
import { createPool } from '../src/db/pool.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL fehlt.');
const db = createPool(url);
try {
  const applied = await migrate(db);
  console.log(applied.length ? `Eingespielt: ${applied.join(', ')}` : 'Datenbank ist aktuell.');
} finally {
  await db.end();
}
