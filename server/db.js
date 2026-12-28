import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

/**
 * Opens a database and applies the schema.
 *
 * With a connection string it uses a normal Postgres server. Without one it
 * runs PGlite, which is Postgres compiled to WebAssembly, so the project works
 * after `npm install` with nothing else to set up. Both run the same SQL.
 */
export async function openDb({ url, dataDir } = {}) {
  const db = url ? await openServer(url) : await openEmbedded(dataDir);
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  const version = createHash('sha256').update(schema).digest('hex');
  await db.setUp(async (tx) => {
    await tx.exec('CREATE TABLE IF NOT EXISTS app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    // Even a schema that changes nothing locks tables, which would hold up visitors on every start.
    if (await markDone(tx, 'schema', version)) await tx.exec(schema);
  });
  return db;
}

/** Notes that a piece of setup was done for `value`. Returns false if it already had been. */
export async function markDone(tx, key, value) {
  const { rows } = await tx.query(
    `INSERT INTO app_state (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE app_state.value <> excluded.value
     RETURNING key`,
    [key, value],
  );
  return rows.length > 0;
}

// Any fixed number: it only has to be the same in every copy of the app.
const SETUP_LOCK = 20_260_107;

async function openServer(url) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on('error', (err) => console.error('Idle database connection failed:', err.message));
  return {
    query: (text, params) => pool.query(text, params),
    exec: (text) => pool.query(text),
    // Hosts such as Vercel start several copies at once. They set up one at a time, all or nothing.
    async setUp(work) {
      const client = await pool.connect();
      const tx = { query: (text, params) => client.query(text, params), exec: (text) => client.query(text) };
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [SETUP_LOCK]);
        await work(tx);
        await client.query('COMMIT');
        client.release();
      } catch (err) {
        client.release(err); // closing the connection undoes the unfinished work
        throw err;
      }
    },
    close: () => pool.end(),
  };
}

async function openEmbedded(dataDir) {
  const [{ PGlite }, { btree_gist }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('@electric-sql/pglite/contrib/btree_gist'),
  ]);
  const lite = await PGlite.create({ dataDir, extensions: { btree_gist } });
  return {
    query: (text, params) => lite.query(text, params),
    exec: (text) => lite.exec(text),
    setUp: (work) => lite.transaction((tx) => work({ query: (text, params) => tx.query(text, params), exec: (text) => tx.exec(text) })),
    close: () => lite.close(),
  };
}

export const PG_EXCLUSION_VIOLATION = '23P01';
export const PG_UNIQUE_VIOLATION = '23505';
