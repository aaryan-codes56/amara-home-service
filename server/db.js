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
  await db.exec(schema);
  return db;
}

async function openServer(url) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on('error', (err) => console.error('Idle database connection failed:', err.message));
  return {
    query: (text, params) => pool.query(text, params),
    exec: (text) => pool.query(text),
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
    close: () => lite.close(),
  };
}

export const PG_EXCLUSION_VIOLATION = '23P01';
export const PG_UNIQUE_VIOLATION = '23505';
