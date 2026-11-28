import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * Carga variables para los scripts de línea de comandos (Next lo hace solo en la app).
 * ENV_FILE permite apuntar a otro archivo, p. ej. el que genera `vercel env pull`,
 * para migrar o sembrar la base de un despliegue desde esta máquina.
 */
const arrFiles = process.env.ENV_FILE ? [process.env.ENV_FILE] : ['.env.local', '.env'];
for (const strFile of arrFiles) {
  const strPath = path.resolve(process.cwd(), strFile);
  if (existsSync(strPath)) process.loadEnvFile(strPath);
  else if (process.env.ENV_FILE) throw new Error(`No existe ENV_FILE: ${strPath}`);
}
