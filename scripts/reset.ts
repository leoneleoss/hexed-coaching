import './load-env';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { getEnv } from '@/lib/env';

/** Borra la base PGlite local (solo desarrollo). Para Postgres administrado no hace nada. */
async function main() {
  const env = getEnv();
  if (env.DATABASE_URL) {
    console.error('db:reset solo opera sobre PGlite local. Para Postgres administrado recrea la base desde su consola.');
    process.exit(1);
  }
  await rm(path.resolve(process.cwd(), env.PGLITE_DIR), { recursive: true, force: true });
  console.log(`Base local eliminada (${env.PGLITE_DIR}). Ejecuta npm run db:migrate && npm run db:seed.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
