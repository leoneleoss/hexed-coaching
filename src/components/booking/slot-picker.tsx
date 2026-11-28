'use client';

import { useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { useBrowserTimeZone } from '@/components/ui/use-browser-time-zone';

export interface SlotOption {
  strSlotId: string;
  strStartIso: string;
}

/**
 * Selector de horarios agrupados por día en la zona horaria del navegador (HC-SRS-AG-01, AG-06).
 * Los instantes llegan en UTC; aquí solo se presentan.
 */
export function SlotPicker({
  arrSlots,
  strLocale,
  strFallbackTimeZone,
  strName = 'strSlotId',
  strEmptyLabel,
  strTimezoneLabel,
}: {
  arrSlots: SlotOption[];
  strLocale: string;
  strFallbackTimeZone: string;
  strName?: string;
  strEmptyLabel: string;
  strTimezoneLabel: string;
}) {
  const strTz = useBrowserTimeZone(strFallbackTimeZone);
  const [strSelected, setSelected] = useState<string | null>(null);

  const arrDays = useMemo(() => {
    const fnDayKey = new Intl.DateTimeFormat('en-CA', { timeZone: strTz, year: 'numeric', month: '2-digit', day: '2-digit' });
    const fnDayLabel = new Intl.DateTimeFormat(strLocale, { timeZone: strTz, weekday: 'long', day: 'numeric', month: 'long' });
    const fnTime = new Intl.DateTimeFormat(strLocale, { timeZone: strTz, hour: 'numeric', minute: '2-digit' });
    const mapDays = new Map<string, { strLabel: string; arrTimes: { strSlotId: string; strTime: string; strFull: string }[] }>();
    for (const objSlot of [...arrSlots].sort((a, b) => a.strStartIso.localeCompare(b.strStartIso))) {
      const dt = new Date(objSlot.strStartIso);
      const strKey = fnDayKey.format(dt);
      const objDay = mapDays.get(strKey) ?? { strLabel: fnDayLabel.format(dt), arrTimes: [] };
      objDay.arrTimes.push({ strSlotId: objSlot.strSlotId, strTime: fnTime.format(dt), strFull: `${objDay.strLabel}, ${fnTime.format(dt)}` });
      mapDays.set(strKey, objDay);
    }
    return [...mapDays.entries()];
  }, [arrSlots, strLocale, strTz]);

  if (arrSlots.length === 0) {
    return <p className="rounded-xl border border-dashed border-line-strong px-5 py-6 text-center text-mist">{strEmptyLabel}</p>;
  }

  return (
    <div>
      <p className="mb-4 text-sm text-mist" suppressHydrationWarning>
        {strTimezoneLabel}: <span className="font-semibold text-bone">{strTz.replace(/_/g, ' ')}</span>
      </p>
      <div className="max-h-[28rem] space-y-5 overflow-y-auto pr-1">
        {arrDays.map(([strKey, objDay]) => (
          <fieldset key={strKey}>
            <legend className="mb-2 text-sm font-semibold capitalize" suppressHydrationWarning>
              {objDay.strLabel}
            </legend>
            <div className="flex flex-wrap gap-2">
              {objDay.arrTimes.map((objTime) => {
                const bChecked = strSelected === objTime.strSlotId;
                return (
                  <label
                    key={objTime.strSlotId}
                    className={cn(
                      'tabular relative inline-flex min-h-11 min-w-24 cursor-pointer items-center justify-center rounded-[10px] border px-4 text-[0.9375rem] transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-hex',
                      bChecked ? 'border-hex bg-hex text-on-hex font-semibold' : 'border-line bg-ink hover:border-signal/60',
                    )}
                    suppressHydrationWarning
                  >
                    <input
                      type="radio"
                      name={strName}
                      value={objTime.strSlotId}
                      required
                      className="sr-only"
                      aria-label={objTime.strFull}
                      checked={bChecked}
                      onChange={() => setSelected(objTime.strSlotId)}
                    />
                    {objTime.strTime}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
    </div>
  );
}
