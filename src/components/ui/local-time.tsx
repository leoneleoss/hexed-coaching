'use client';

import { useEffect } from 'react';
import { useBrowserTimeZone } from './use-browser-time-zone';

/**
 * Muestra un instante UTC en la zona horaria del navegador (HC-SRS-AG-06).
 * En SSR usa la zona conocida (perfil/cookie) y al hidratar se ajusta a la del dispositivo.
 */
export function LocalTime({
  iso,
  locale,
  fallbackTimeZone,
  options = { dateStyle: 'medium', timeStyle: 'short' },
  className,
}: {
  iso: string;
  locale: string;
  fallbackTimeZone: string;
  options?: Intl.DateTimeFormatOptions;
  className?: string;
}) {
  const strTz = useBrowserTimeZone(fallbackTimeZone);
  const strText = new Intl.DateTimeFormat(locale, { ...options, timeZone: strTz }).format(new Date(iso));
  return (
    <time dateTime={iso} className={className} suppressHydrationWarning>
      {strText}
    </time>
  );
}

/** Guarda la zona horaria del navegador en una cookie para que el servidor la use en el siguiente render. */
export function TimezoneCookieSync() {
  useEffect(() => {
    try {
      const strTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (strTz && !document.cookie.includes(`hc_tz=${encodeURIComponent(strTz)}`)) {
        document.cookie = `hc_tz=${encodeURIComponent(strTz)}; path=/; max-age=31536000; samesite=lax`;
      }
    } catch {
      /* sin acceso a cookies: se usa la zona del perfil */
    }
  }, []);
  return null;
}
