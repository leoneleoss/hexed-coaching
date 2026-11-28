'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Imagen opcional de public/img/media. Si el archivo no existe muestra `fallback`
 * (o nada), en lugar del icono de imagen rota. También detecta el error ocurrido
 * antes de hidratar (la imagen ya terminó de cargar sin píxeles).
 */
export function MediaImage({
  src,
  alt,
  className,
  fallback = null,
  loading = 'lazy',
}: {
  src: string;
  alt: string;
  className?: string;
  fallback?: ReactNode;
  loading?: 'lazy' | 'eager';
}) {
  const [bFailed, setFailed] = useState(false);
  const refImg = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const objImg = refImg.current;
    if (objImg && objImg.complete && objImg.naturalWidth === 0) setFailed(true);
  }, []);

  if (bFailed) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- archivos locales opcionales; next/image no permite respaldo sin ellos
    <img ref={refImg} src={src} alt={alt} loading={loading} decoding="async" onError={() => setFailed(true)} className={cn(className)} />
  );
}
