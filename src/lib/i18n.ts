import { DEFAULT_LOCALE, isLocale, type Locale } from '@/domain/enums';
import { en } from '@/messages/en';
import { es, type Dictionary } from '@/messages/es';

/** i18n ES/EN (HC-SRS-USE-02) con rutas `/[locale]` y diccionarios tipados. */
const DICTIONARIES: Record<Locale, Dictionary> = { es, en };

export function getDictionary(eLocale: Locale): Dictionary {
  return DICTIONARIES[eLocale];
}

export function resolveLocale(strValue: string | undefined | null): Locale {
  return strValue && isLocale(strValue) ? strValue : DEFAULT_LOCALE;
}

export function intlLocale(eLocale: Locale): string {
  return eLocale === 'en' ? 'en-US' : 'es-MX';
}

export function errorMessage(objDict: Dictionary, strCode: string | undefined): string {
  if (strCode && strCode in objDict.errors) return objDict.errors[strCode as keyof Dictionary['errors']];
  return objDict.common.errorGeneric;
}

export type { Dictionary };
