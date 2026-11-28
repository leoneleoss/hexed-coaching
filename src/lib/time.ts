import { DateTime, IANAZone } from 'luxon';

/**
 * Utilidades de zona horaria (HC-SRS-AG-06). Regla: la BD y los servicios solo
 * manejan instantes UTC (`Date`); la conversión a hora local ocurre al presentar.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

export function isValidTimeZone(strTimeZone: string): boolean {
  return IANAZone.isValidZone(strTimeZone);
}

export function safeTimeZone(strTimeZone: string | null | undefined, strFallback = 'UTC'): string {
  return strTimeZone && isValidTimeZone(strTimeZone) ? strTimeZone : strFallback;
}

/** Convierte una hora local de pared (p. ej. "2026-03-08T10:00" en America/New_York) a UTC. */
export function localWallTimeToUtc(strLocalIso: string, strTimeZone: string): Date {
  const dt = DateTime.fromISO(strLocalIso, { zone: safeTimeZone(strTimeZone) });
  if (!dt.isValid) throw new Error(`Fecha local inválida: ${strLocalIso}`);
  return dt.toUTC().toJSDate();
}

export function utcToLocal(dtUtc: Date, strTimeZone: string): DateTime {
  return DateTime.fromJSDate(dtUtc, { zone: 'utc' }).setZone(safeTimeZone(strTimeZone));
}

/** Clave de día local (yyyy-MM-dd) para agrupar slots por día en la zona del alumno. */
export function localDayKey(dtUtc: Date, strTimeZone: string): string {
  return utcToLocal(dtUtc, strTimeZone).toFormat('yyyy-MM-dd');
}

export function formatLocal(
  dtUtc: Date,
  strTimeZone: string,
  strLocale: string,
  objOptions: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
): string {
  return new Intl.DateTimeFormat(strLocale, { ...objOptions, timeZone: safeTimeZone(strTimeZone) }).format(dtUtc);
}

export function addMinutes(dtUtc: Date, nMinutes: number): Date {
  return new Date(dtUtc.getTime() + nMinutes * 60_000);
}

/** Agrupa instantes UTC por día local preservando el orden cronológico. */
export function groupByLocalDay<T>(arrItems: T[], fnGetUtc: (item: T) => Date, strTimeZone: string): Map<string, T[]> {
  const mapGroups = new Map<string, T[]>();
  const arrSorted = [...arrItems].sort((a, b) => fnGetUtc(a).getTime() - fnGetUtc(b).getTime());
  for (const item of arrSorted) {
    const strKey = localDayKey(fnGetUtc(item), strTimeZone);
    const arrGroup = mapGroups.get(strKey) ?? [];
    arrGroup.push(item);
    mapGroups.set(strKey, arrGroup);
  }
  return mapGroups;
}
