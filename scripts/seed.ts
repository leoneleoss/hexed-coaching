import './load-env';
import { closeDb, getDb } from '@/db/client';
import { SEED_COACH_EMAIL, SEED_DEFAULT_PASSWORD, SEED_STUDENT_EMAIL, seedDatabase } from '@/db/seed';
import { getEnv } from '@/lib/env';

/** Datos de demostración de Hexed Coaching. Se niega a correr en producción. */
async function main() {
  const env = getEnv();
  if (env.NODE_ENV === 'production') throw new Error('El seed de demostración no se ejecuta en producción.');
  const db = await getDb();
  const objResult = await seedDatabase(db, new Date(), process.env.SEED_PASSWORD || SEED_DEFAULT_PASSWORD);
  await closeDb();
  if (objResult.bSkipped) {
    console.log('La base ya tiene datos; seed omitido (usa npm run db:reset para empezar de cero).');
    return;
  }
  console.log(`Seed listo: ${objResult.nStudents} alumnos, ${objResult.nSlots} horarios.`);
  console.log(`Coach:  ${SEED_COACH_EMAIL}`);
  console.log(`Alumno: ${SEED_STUDENT_EMAIL}`);
  console.log('Contraseña: la definida en SEED_PASSWORD o la predeterminada documentada en el README.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
