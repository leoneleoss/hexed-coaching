'use client';

import { ImagePlus, Maximize2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type ProofItem = { strSrc: string; strCaption: string };

/**
 * Capturas de evidencia (public/img/media/proof). En producción solo se muestran las
 * que existen, y si no hay ninguna la galería no aparece: un marco vacío restaría
 * credibilidad. En desarrollo los faltantes se ven como espacios por llenar.
 */
export function ProofGallery({ arrItems, strTitle, strBody, bShowPlaceholders }: { arrItems: ProofItem[]; strTitle: string; strBody: string; bShowPlaceholders: boolean }) {
  const [setFailed, setSetFailed] = useState<Set<string>>(() => new Set());
  const markFailed = (strSrc: string) => setSetFailed((s) => (s.has(strSrc) ? s : new Set(s).add(strSrc)));
  const arrVisible = bShowPlaceholders ? arrItems : arrItems.filter((o) => !setFailed.has(o.strSrc));
  if (arrVisible.length === 0) return null;

  return (
    <div className="mt-14">
      <h3 className="text-xl font-semibold">{strTitle}</h3>
      <p className="mt-1 text-sm text-mist">{strBody}</p>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {arrVisible.map((o) => (
          <li key={o.strSrc}>
            <figure>
              {setFailed.has(o.strSrc) ? (
                <div className="flex aspect-[16/10] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-ink px-3 text-center">
                  <ImagePlus aria-hidden className="size-6 text-hex/70" strokeWidth={1.5} />
                  <span className="break-all font-mono text-[0.7rem] text-mist">{o.strSrc.replace('/img/media/', '')}</span>
                </div>
              ) : (
                <a href={o.strSrc} target="_blank" rel="noopener noreferrer" className="group relative block aspect-[16/10] overflow-hidden rounded-xl border border-line bg-ink">
                  <ProofImage strSrc={o.strSrc} strAlt={o.strCaption} onFail={() => markFailed(o.strSrc)} />
                  <span className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-lg bg-ink/80 text-bone opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Maximize2 aria-hidden className="size-4" />
                  </span>
                </a>
              )}
              <figcaption className="mt-2 text-sm font-semibold text-bone">{o.strCaption}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProofImage({ strSrc, strAlt, onFail }: { strSrc: string; strAlt: string; onFail: () => void }) {
  const refImg = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const objImg = refImg.current;
    if (objImg && objImg.complete && objImg.naturalWidth === 0) onFail();
  }, [onFail]);
  // eslint-disable-next-line @next/next/no-img-element -- capturas opcionales en public/img/media
  return <img ref={refImg} src={strSrc} alt={strAlt} loading="lazy" decoding="async" onError={onFail} className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]" />;
}
