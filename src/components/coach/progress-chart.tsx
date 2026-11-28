'use client';

import { useId, useMemo, useState } from 'react';

export interface ChartPoint {
  strIso: string;
  fValue: number;
  /** Etiqueta legible del valor (p. ej. "Oro II, 40 LP"). */
  strValueLabel: string;
}

const W = 640;
const H = 220;
const PAD = { top: 16, right: 16, bottom: 28, left: 52 };

/**
 * Línea de una sola serie (HC-SRS-DASHC-04): sin leyenda (el título la nombra), línea de 2 px,
 * marcadores de 8 px, rejilla recesiva, crosshair + tooltip al pasar el cursor o con teclado,
 * y tabla equivalente para lectores de pantalla.
 */
export function ProgressChart({
  strTitle,
  arrPoints,
  strLocale,
  fnTickLabel,
  strTableValueHeader,
  strDateHeader,
}: {
  strTitle: string;
  arrPoints: ChartPoint[];
  strLocale: string;
  fnTickLabel?: 'rank' | 'number';
  strTableValueHeader: string;
  strDateHeader: string;
}) {
  const strId = useId();
  const [nActive, setActive] = useState<number | null>(null);
  const fnDate = useMemo(() => new Intl.DateTimeFormat(strLocale, { day: 'numeric', month: 'short' }), [strLocale]);

  const objGeom = useMemo(() => {
    if (arrPoints.length === 0) return null;
    const arrValues = arrPoints.map((p) => p.fValue);
    let fMin = Math.min(...arrValues);
    let fMax = Math.max(...arrValues);
    if (fMin === fMax) {
      fMin -= 1;
      fMax += 1;
    }
    const fPad = (fMax - fMin) * 0.12;
    fMin -= fPad;
    fMax += fPad;
    const nInnerW = W - PAD.left - PAD.right;
    const nInnerH = H - PAD.top - PAD.bottom;
    const fnX = (i: number) => PAD.left + (arrPoints.length === 1 ? nInnerW / 2 : (i / (arrPoints.length - 1)) * nInnerW);
    const fnY = (v: number) => PAD.top + (1 - (v - fMin) / (fMax - fMin)) * nInnerH;
    const arrTicks = Array.from({ length: 4 }, (_, i) => fMin + ((fMax - fMin) * i) / 3);
    const strPath = arrPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${fnX(i).toFixed(1)},${fnY(p.fValue).toFixed(1)}`).join(' ');
    return { fnX, fnY, arrTicks, strPath };
  }, [arrPoints]);

  if (!objGeom) return null;
  const objActivePoint = nActive !== null ? arrPoints[nActive] : undefined;

  function handleMove(objEvent: React.PointerEvent<SVGRectElement>) {
    const objRect = objEvent.currentTarget.getBoundingClientRect();
    const fRatio = (objEvent.clientX - objRect.left) / objRect.width;
    const nIndex = Math.round(fRatio * (arrPoints.length - 1));
    setActive(Math.max(0, Math.min(arrPoints.length - 1, nIndex)));
  }

  return (
    <figure className="rounded-xl border border-line bg-ink p-4">
      <figcaption id={`${strId}-title`} className="mb-2 text-sm font-semibold">
        {strTitle}
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full touch-none"
          role="img"
          aria-labelledby={`${strId}-title`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') setActive((n) => Math.min(arrPoints.length - 1, (n ?? -1) + 1));
            if (e.key === 'ArrowLeft') setActive((n) => Math.max(0, (n ?? arrPoints.length) - 1));
            if (e.key === 'Escape') setActive(null);
          }}
          onBlur={() => setActive(null)}
        >
          {objGeom.arrTicks.map((fTick) => (
            <g key={fTick}>
              <line x1={PAD.left} x2={W - PAD.right} y1={objGeom.fnY(fTick)} y2={objGeom.fnY(fTick)} stroke="var(--color-line)" strokeWidth="1" />
              <text x={PAD.left - 8} y={objGeom.fnY(fTick)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="var(--color-mist)">
                {fnTickLabel === 'rank' ? Math.round(fTick) : fTick.toFixed(1)}
              </text>
            </g>
          ))}
          {arrPoints.map((p, i) =>
            i === 0 || i === arrPoints.length - 1 || arrPoints.length <= 6 ? (
              <text key={p.strIso} x={objGeom.fnX(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-mist)">
                {fnDate.format(new Date(p.strIso))}
              </text>
            ) : null,
          )}
          <path d={objGeom.strPath} fill="none" stroke="var(--color-hex)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {objActivePoint && nActive !== null ? (
            <line x1={objGeom.fnX(nActive)} x2={objGeom.fnX(nActive)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--color-line-strong)" strokeWidth="1" />
          ) : null}
          {arrPoints.map((p, i) => (
            <circle
              key={p.strIso}
              cx={objGeom.fnX(i)}
              cy={objGeom.fnY(p.fValue)}
              r={nActive === i ? 5 : 4}
              fill="var(--color-hex)"
              stroke="var(--color-ink)"
              strokeWidth="2"
            />
          ))}
          {/* Zona de captura mayor que las marcas */}
          <rect
            x={PAD.left}
            y={PAD.top}
            width={W - PAD.left - PAD.right}
            height={H - PAD.top - PAD.bottom}
            fill="transparent"
            onPointerMove={handleMove}
            onPointerLeave={() => setActive(null)}
          />
        </svg>
        {objActivePoint && nActive !== null ? (
          <div
            role="status"
            className="pointer-events-none absolute top-1 -translate-x-1/2 rounded-lg border border-line-strong bg-raised px-3 py-2 text-xs shadow-lg"
            style={{ left: `${(objGeom.fnX(nActive) / W) * 100}%` }}
          >
            <p className="text-mist">{fnDate.format(new Date(objActivePoint.strIso))}</p>
            <p className="tabular font-semibold text-bone">{objActivePoint.strValueLabel}</p>
          </div>
        ) : null}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-mist hover:text-bone">{strTableValueHeader}</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-xs text-mist">
            <tr>
              <th scope="col" className="py-1 font-semibold">
                {strDateHeader}
              </th>
              <th scope="col" className="py-1 font-semibold">
                {strTableValueHeader}
              </th>
            </tr>
          </thead>
          <tbody className="tabular">
            {arrPoints.map((p) => (
              <tr key={p.strIso} className="border-t border-line">
                <td className="py-1">{fnDate.format(new Date(p.strIso))}</td>
                <td className="py-1">{p.strValueLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
