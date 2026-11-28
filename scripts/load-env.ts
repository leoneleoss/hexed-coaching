import { existsSync } from 'node:fs';
import path from 'node:path';

/** Carga .env.local / .env para los scripts de línea de comandos (Next lo hace solo en la app). */
for (const strFile of ['.env.local', '.env']) {
  const strPath = path.join(process.cwd(), strFile);
  if (existsSync(strPath)) process.loadEnvFile(strPath);
}
