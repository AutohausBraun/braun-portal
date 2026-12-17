import pg from 'pg';

// Datumswerte bleiben Text ('YYYY-MM-DD'), damit keine Zeitzone sie verschiebt.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number.parseFloat);

export type Db = pg.Pool;
/** Eine laufende Transaktion. Abfragen nehmen `Db | Tx`, damit sie in beiden laufen. */
export type Tx = pg.PoolClient;
export type Queryable = Db | Tx;

export function createPool(connectionString: string): Db {
  // Auf Vercel lebt eine Funktion nur kurz; wenige Verbindungen genügen.
  return new pg.Pool({ connectionString, max: 5 });
}

export async function transaction<T>(db: Db, work: (tx: Tx) => Promise<T>): Promise<T> {
  const tx = await db.connect();
  try {
    await tx.query('begin');
    const result = await work(tx);
    await tx.query('commit');
    return result;
  } catch (error) {
    await tx.query('rollback');
    throw error;
  } finally {
    tx.release();
  }
}
