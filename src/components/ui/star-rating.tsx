import { Star } from 'lucide-react';

/** Calificación de 1 a 5 con estrellas de línea; las vacías quedan en el tono de borde. */
export function StarRating({ nRating }: { nRating: number }) {
  const nFilled = Math.max(0, Math.min(5, Math.round(nRating)));
  return (
    <span role="img" aria-label={`${nFilled} / 5`} className="inline-flex items-center gap-0.5">
      {[0, 1, 2, 3, 4].map((n) => (
        <Star key={n} aria-hidden className={n < nFilled ? 'size-4 fill-amber text-amber' : 'size-4 text-line-strong'} strokeWidth={1.75} />
      ))}
    </span>
  );
}
