'use client';

import { useSyncExternalStore } from 'react';

const fnSubscribe = () => () => {};

/**
 * Zona horaria del navegador (HC-SRS-AG-06). En el servidor y durante la hidratación
 * devuelve `strFallback`; en el cliente, la zona real del dispositivo.
 */
export function useBrowserTimeZone(strFallback: string): string {
  return useSyncExternalStore(
    fnSubscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || strFallback,
    () => strFallback,
  );
}
