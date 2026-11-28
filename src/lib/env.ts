import { z } from 'zod';

/**
 * Configuración tipada y validada del entorno (HC-SRS-MAINT-01).
 * Las integraciones externas son opcionales: si faltan credenciales se usan
 * adaptadores mock, excepto en producción donde los pagos mock están prohibidos.
 */
const strOptional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined));

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: strOptional,
  PGLITE_DIR: z.string().default('./.pglite'),
  APP_URL: z.string().url().default('http://localhost:3000'),
  AUTH_SECRET: strOptional,
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(168),
  DEFAULT_CURRENCY: z.string().length(3).default('USD'),
  RIOT_API_KEY: strOptional,
  RIOT_DEFAULT_PLATFORM: z.string().default('la1'),
  RIOT_DEFAULT_REGION: z.string().default('americas'),
  RSO_CLIENT_ID: strOptional,
  RSO_CLIENT_SECRET: strOptional,
  STRIPE_SECRET_KEY: strOptional,
  STRIPE_WEBHOOK_SECRET: strOptional,
  MERCADOPAGO_ACCESS_TOKEN: strOptional,
  MERCADOPAGO_WEBHOOK_SECRET: strOptional,
  PAYPAL_CLIENT_ID: strOptional,
  PAYPAL_CLIENT_SECRET: strOptional,
  PAYPAL_WEBHOOK_ID: strOptional,
  PAYPAL_ENV: z.enum(['sandbox', 'live']).default('sandbox'),
  RESEND_API_KEY: strOptional,
  EMAIL_FROM: z.string().default('Hexed Coaching <no-reply@hexedcoaching.gg>'),
  BLOB_READ_WRITE_TOKEN: strOptional,
  REPLAY_MAX_MB: z.coerce.number().positive().default(100),
  CRON_SECRET: strOptional,
  /**
   * Modo demostración para un despliegue de presentación: habilita las pasarelas de
   * prueba (sin cargos reales) y el buzón /dev/mail aun con NODE_ENV=production.
   * Nunca activarlo en un despliegue con clientes reales.
   */
  DEMO_MODE: z
    .string()
    .optional()
    .transform((v) => v?.trim().toLowerCase() === 'true'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

let objCachedEnv: AppEnv | undefined;

export function getEnv(): AppEnv {
  if (objCachedEnv) return objCachedEnv;
  const objParsed = EnvSchema.safeParse(process.env);
  if (!objParsed.success) {
    throw new Error(`Variables de entorno inválidas: ${objParsed.error.message}`);
  }
  const env = objParsed.data;
  if (env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
    if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 32) {
      throw new Error('AUTH_SECRET (>=32 caracteres) es obligatorio en producción.');
    }
  }
  objCachedEnv = env;
  return env;
}

/** Secreto de firma de sesión; en dev/test se usa un valor fijo no apto para producción. */
export function getAuthSecret(): Uint8Array {
  const env = getEnv();
  const strSecret = env.AUTH_SECRET ?? 'dev-only-insecure-secret-change-me-please-0123456789';
  return new TextEncoder().encode(strSecret);
}

export function isProduction(): boolean {
  return getEnv().NODE_ENV === 'production';
}

/** true cuando el despliegue es una demostración (DEMO_MODE=true). */
export function isDemoMode(): boolean {
  return getEnv().DEMO_MODE;
}

/** Solo para pruebas: fuerza la relectura del entorno. */
export function resetEnvCache(): void {
  objCachedEnv = undefined;
}
