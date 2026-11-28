'use client';

import { useActionState } from 'react';
import { useBrowserTimeZone } from '@/components/ui/use-browser-time-zone';
import { addSlotsAction, slotCommandAction } from '@/app/actions/coach-actions';
import type { Locale } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { Field, FormMessage, INITIAL_ACTION_STATE, SubmitButton, TextInput } from '@/components/ui/form';

/** Agregar horarios desde una plantilla semanal en hora local del coach (DASHC-05). */
export function AddSlotsForm({ eLocale, t, strDefaultStart, strDefaultEnd }: { eLocale: Locale; t: Dictionary; strDefaultStart: string; strDefaultEnd: string }) {
  const [objState, fnAction] = useActionState(addSlotsAction, INITIAL_ACTION_STATE);
  const strTz = useBrowserTimeZone('America/Mexico_City');
  return (
    <form action={fnAction} className="space-y-5" noValidate>
      <input type="hidden" name="eLocale" value={eLocale} />
      <input type="hidden" name="strTimezone" value={strTz} />
      <FormMessage state={objState} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="strStartDate" label={t.coach.startDate}>
          <TextInput id="strStartDate" name="strStartDate" type="date" defaultValue={strDefaultStart} required />
        </Field>
        <Field id="strEndDate" label={t.coach.endDate}>
          <TextInput id="strEndDate" name="strEndDate" type="date" defaultValue={strDefaultEnd} required />
        </Field>
      </div>
      <fieldset>
        <legend className="label">{t.coach.weekdays}</legend>
        <div className="flex flex-wrap gap-2">
          {t.coach.weekdayNames.map((strDay, nIndex) => (
            <label key={strDay} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-3 has-[:checked]:border-hex has-[:checked]:bg-hex/10">
              <input type="checkbox" name="arrWeekdays" value={nIndex + 1} defaultChecked={nIndex < 5} className="size-4 accent-[var(--color-hex)]" />
              {strDay}
            </label>
          ))}
        </div>
        {objState.errors?.arrWeekdays ? <p className="mt-1.5 text-sm text-ember">{objState.errors.arrWeekdays}</p> : null}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <Field id="strTimes" label={t.coach.times} error={objState.errors?.arrTimes ?? objState.errors?.['arrTimes.0']}>
          <TextInput id="strTimes" name="strTimes" defaultValue="18:00, 19:30" required />
        </Field>
        <Field id="nSlotMinutes" label={t.coach.slotLength}>
          <TextInput id="nSlotMinutes" name="nSlotMinutes" type="number" min={30} max={240} step={15} defaultValue={90} required />
        </Field>
      </div>
      <p className="hint" suppressHydrationWarning>
        {t.coach.timezoneNote}: <span className="font-semibold text-bone">{strTz}</span>
      </p>
      <SubmitButton>{t.coach.addSlots}</SubmitButton>
    </form>
  );
}

export function SlotRowActions({ eLocale, t, strSlotId, bBlocked, bBooked }: { eLocale: Locale; t: Dictionary; strSlotId: string; bBlocked: boolean; bBooked: boolean }) {
  const [objState, fnAction] = useActionState(slotCommandAction, INITIAL_ACTION_STATE);
  if (bBooked) return <span className="text-sm text-signal">{t.coach.booked}</span>;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {objState.message && !objState.ok ? <span className="text-xs text-ember">{objState.message}</span> : null}
      <form action={fnAction} className="flex items-center gap-2">
        <input type="hidden" name="eLocale" value={eLocale} />
        <input type="hidden" name="strSlotId" value={strSlotId} />
        <input type="hidden" name="eCommand" value={bBlocked ? 'unblock' : 'block'} />
        {!bBlocked ? <input name="strReason" aria-label={t.coach.blockReason} placeholder={t.coach.blockReason} maxLength={140} className="field hidden min-h-9 w-36 py-1 text-sm sm:block" /> : null}
        <SubmitButton variant="secondary" className="min-h-9 px-3 py-1 text-sm">
          {bBlocked ? t.coach.unblock : t.coach.block}
        </SubmitButton>
      </form>
      <form action={fnAction}>
        <input type="hidden" name="eLocale" value={eLocale} />
        <input type="hidden" name="strSlotId" value={strSlotId} />
        <input type="hidden" name="eCommand" value="delete" />
        <SubmitButton variant="ghost" className="min-h-9 px-3 py-1 text-sm text-ember">
          {t.coach.delete}
        </SubmitButton>
      </form>
    </div>
  );
}
