import 'server-only';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { isLocale, type Locale } from '@/domain/enums';
import { isDomainError } from '@/domain/errors';
import { userRepository } from '@/repositories/user-repository';
import { getServices } from '@/services/container';
import { getCurrentActor } from './auth';
import { errorMessage, getDictionary, intlLocale, type Dictionary } from './i18n';
import { safeTimeZone } from './time';

export const COACH_DEFAULT_TZ = 'America/Mexico_City';

export async function resolveLocaleParam(objParams: Promise<{ locale: string }>): Promise<Locale> {
  const { locale } = await objParams;
  if (!isLocale(locale)) notFound();
  return locale;
}

/** Contexto común de página: idioma, diccionario, actor y zona horaria para renderizar fechas. */
export async function getPageContext(objParams: Promise<{ locale: string }>) {
  const eLocale = await resolveLocaleParam(objParams);
  const t = getDictionary(eLocale);
  const objActor = await getCurrentActor();
  let strTimezone = safeTimeZone((await cookies()).get('hc_tz')?.value, COACH_DEFAULT_TZ);
  if (objActor) {
    const services = await getServices();
    const objUser = await userRepository.findById(services.deps.db, objActor.strUserId);
    if (objUser) strTimezone = safeTimeZone(objUser.timezone, strTimezone);
  }
  return { eLocale, t, objActor, strTimezone, strIntl: intlLocale(eLocale) };
}

/** Traduce un error de dominio a mensaje localizado para la UI. */
export function describeError(t: Dictionary, err: unknown): string {
  if (isDomainError(err)) {
    if (err.code === 'VALIDATION' && err.message) return err.message;
    return errorMessage(t, err.code);
  }
  console.error('[action] error inesperado', err);
  return t.common.errorGeneric;
}
