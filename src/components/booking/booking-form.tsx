'use client';

import { useActionState, useState } from 'react';
import { createBookingAction } from '@/app/actions/booking-actions';
import type { Locale, SessionKind } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { Field, FormMessage, INITIAL_ACTION_STATE, SubmitButton, TextArea, TextInput } from '@/components/ui/form';
import { Alert } from '@/components/ui/primitives';
import { SlotPicker, type SlotOption } from './slot-picker';

/** Formulario de reserva (HC-SRS-AG-02, AG-05). */
export function BookingForm({
  eLocale,
  t,
  strIntl,
  strSessionTypeId,
  eKind,
  arrSlots,
  strFallbackTimeZone,
  nReplayMaxMb,
  bBlobEnabled,
}: {
  eLocale: Locale;
  t: Dictionary;
  strIntl: string;
  strSessionTypeId: string;
  eKind: SessionKind;
  arrSlots: SlotOption[];
  strFallbackTimeZone: string;
  nReplayMaxMb: number;
  bBlobEnabled: boolean;
}) {
  const [objState, fnAction] = useActionState(createBookingAction, INITIAL_ACTION_STATE);
  const [strUploadedUrl, setUploadedUrl] = useState('');
  const [strUploadStatus, setUploadStatus] = useState<string | null>(null);

  /** Con Vercel Blob el archivo viaja directo del navegador al almacenamiento (sin pasar por la función). */
  async function handleFileChange(objEvent: React.ChangeEvent<HTMLInputElement>) {
    const objFile = objEvent.target.files?.[0];
    if (!bBlobEnabled || !objFile) return;
    setUploadStatus(t.common.loading);
    try {
      const { upload } = await import('@vercel/blob/client');
      const objBlob = await upload(`replays/${objFile.name}`, objFile, { access: 'public', handleUploadUrl: '/api/replays/upload', multipart: objFile.size > 20 * 1024 * 1024 });
      setUploadedUrl(objBlob.url);
      setUploadStatus(objFile.name);
      objEvent.target.value = '';
    } catch {
      setUploadStatus(t.common.errorGeneric);
    }
  }

  return (
    <form action={fnAction} className="space-y-8">
      <input type="hidden" name="eLocale" value={eLocale} />
      <input type="hidden" name="strSessionTypeId" value={strSessionTypeId} />
      <input type="hidden" name="strUploadedReplayUrl" value={strUploadedUrl} />
      <FormMessage state={objState} />

      <section aria-labelledby="slot-title">
        <h2 id="slot-title" className="mb-3 text-lg font-semibold">
          {t.booking.chooseSlot}
        </h2>
        <SlotPicker arrSlots={arrSlots} strLocale={strIntl} strFallbackTimeZone={strFallbackTimeZone} strEmptyLabel={t.booking.noSlots} strTimezoneLabel={t.common.yourTimezone} />
        {objState.errors?.strSlotId ? <p className="mt-2 text-sm text-ember">{objState.errors.strSlotId}</p> : null}
      </section>

      {eKind === 'VOD_REVIEW' ? (
        <section aria-labelledby="replay-title" className="space-y-4">
          <h2 id="replay-title" className="text-lg font-semibold">
            {t.booking.replayTitle}
          </h2>
          <Field id="strReplayUrl" label={t.booking.replayUrl} error={objState.errors?.strReplayUrl}>
            <TextInput id="strReplayUrl" name="strReplayUrl" type="url" inputMode="url" placeholder="https://" error={objState.errors?.strReplayUrl} />
          </Field>
          <Field id="objReplayFile" label={t.booking.replayFile} hint={`${t.booking.replayHelp}: ${nReplayMaxMb} MB`}>
            <input
              id="objReplayFile"
              name={bBlobEnabled ? undefined : 'objReplayFile'}
              type="file"
              accept=".rofl,.mp4,.webm,.mov,.mkv"
              onChange={handleFileChange}
              className="field cursor-pointer file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-raised file:px-3 file:py-1.5 file:text-bone"
            />
          </Field>
          {strUploadStatus ? <p className="text-sm text-mist">{strUploadStatus}</p> : null}
        </section>
      ) : null}

      <Field id="strStudentNotes" label={`${t.booking.notes} (${t.common.optional})`}>
        <TextArea id="strStudentNotes" name="strStudentNotes" maxLength={1000} rows={4} placeholder={t.booking.notesPlaceholder} />
      </Field>

      <Alert tone="hex">{t.booking.holdNotice}</Alert>
      <SubmitButton className="w-full sm:w-auto" disabled={arrSlots.length === 0}>
        {t.booking.submit}
      </SubmitButton>
    </form>
  );
}
