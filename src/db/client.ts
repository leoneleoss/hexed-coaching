import path from 'node:path';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { getEnv } from '@/lib/env';
import * as schema from './schema';

export type Schema = typeof schema;
export type Database = PgDatabase<PgQueryResultHKT, Schema>;
export type DbTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];
/** Cualquier ejecutor de consultas: la BD o una transacción en curso. */
export type DbExecutor = Database | DbTransaction;

interface DbHandle {
  db: Database;
  close: () => Promise<void>;
}

const MIGRATIONS_FOLDER = path.join(process.cwd(), 'drizzle');

/**
 * PGlite (Postgres en WASM) cuando no hay DATABASE_URL: dev local sin instalar nada.
 * Con `strDataDir = 'memory://'` se obtiene una BD efímera para pruebas.
 */
export async function createPgliteDb(strDataDir: string, bRunMigrations = true): Promise<DbHandle> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const client = new PGlite(strDataDir);
  const db = drizzle({ client, schema }) as unknown as Database;
  if (bRunMigrations) {
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    await migrate(db as never, { migrationsFolder: MIGRATIONS_FOLDER });
  }
  return { db, close: () => client.close() };
}

/** Postgres administrado (Neon / Vercel Postgres) vía WebSocket pool: soporta transacciones interactivas. */
export async function createNeonDb(strUrl: string): Promise<DbHandle> {
  const { Pool } = await import('@neondatabase/serverless');
  const { drizzle } = await import('drizzle-orm/neon-serverless');
  const pool = new Pool({ connectionString: strUrl });
  const db = drizzle({ client: pool, schema }) as unknown as Database;
  return { db, close: () => pool.end() };
}

export async function runNeonMigrations(db: Database): Promise<void> {
  const { migrate } = await import('drizzle-orm/neon-serverless/migrator');
  await migrate(db as never, { migrationsFolder: MIGRATIONS_FOLDER });
}

const objGlobal = globalThis as unknown as { __hexedDb?: Promise<DbHandle> };

/** Singleton por proceso (sobrevive al hot-reload en desarrollo). */
export function getDb(): Promise<Database> {
  if (!objGlobal.__hexedDb) {
    const env = getEnv();
    objGlobal.__hexedDb = env.DATABASE_URL
      ? createNeonDb(env.DATABASE_URL)
      : createPgliteDb(path.resolve(/* turbopackIgnore: true */ process.cwd(), env.PGLITE_DIR));
    objGlobal.__hexedDb.catch(() => {
      objGlobal.__hexedDb = undefined;
    });
  }
  return objGlobal.__hexedDb.then((h) => h.db);
}

export async function closeDb(): Promise<void> {
  if (objGlobal.__hexedDb) {
    const handle = await objGlobal.__hexedDb;
    objGlobal.__hexedDb = undefined;
    await handle.close();
  }
}

export { schema };
