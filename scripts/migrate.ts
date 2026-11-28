import './load-env';
import path from 'node:path';
import { createNeonDb, createPgliteDb, runNeonMigrations } from '@/db/client';
import { getEnv } from '@/lib/env';

/** Aplica las migraciones de ./drizzle (PGlite local o Postgres administrado). */
async function main() {
  const env = getEnv();
  if (env.DATABASE_URL) {
    const { db, close } = await createNeonDb(env.DATABASE_URL);
    await runNeonMigrations(db);
    await close();
    console.log('Migraciones aplicadas en DATABASE_URL.');
  } else {
    const { close } = await createPgliteDb(path.resolve(process.cwd(), env.PGLITE_DIR));
    await close();
    console.log(`Migraciones aplicadas en PGlite (${env.PGLITE_DIR}).`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
