'use client';

import { useActionState } from 'react';
import { cancelBookingAction, rescheduleAction, startCheckoutAction } from '@/app/actions/booking-actions';
import type { Locale, PaymentProvider } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { Field, FormMessage, INITIAL_ACTION_STATE, SubmitButton, TextInput } from '@/components/ui/form';
import { PaymentLogo } from '@/components/payments/payment-logo';
import { SlotPicker, type SlotOption } from './slot-picker';

/** Selección de pasarela (HC-SRS-PAY-01..04). */
export function PayOptions({
  eLocale,
  t,
  strBookingId,
  arrGateways,
}: {
  eLocale: Locale;
  t: Dictionary;
  strBookingId: string;
  arrGateways: { eProvider: PaymentProvider; strDisplayName: string; bIsSandbox: boolean; bIsMock: boolean }[];
}) {
  const [objState, fnAction] = useActionState(startCheckoutAction, INITIAL_ACTION_STATE);
  return (
    <div className="space-y-4">
      <FormMessage state={objState} />
      {arrGateways.some((g) => g.bIsSandbox) ? <p className="text-sm text-amber">{t.common.sandbox}</p> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        {arrGateways.map((g) => (
          <form key={g.eProvider} action={fnAction}>
            <input type="hidden" name="eLocale" value={eLocale} />
            <input type="hidden" name="strBookingId" value={strBookingId} />
            <input type="hidden" name="eProvider" value={g.eProvider} />
            <SubmitButton variant="secondary" className="h-full min-h-14 w-full py-3" aria-label={`${t.booking.payButton} ${g.strDisplayName}`}>
              <PaymentLogo eProvider={g.eProvider} bShowName strNameClassName="font-display text-base font-semibold" />
            </SubmitButton>
          </form>
        ))}
      </div>
    </div>
  );
}

export function CancelBookingForm({ eLocale, t, strBookingId }: { eLocale: Locale; t: Dictionary; strBookingId: string }) {
  const [objState, fnAction] = useActionState(cancelBookingAction, INITIAL_ACTION_STATE);
  return (
    <form action={fnAction} className="space-y-4">
      <input type="hidden" name="eLocale" value={eLocale} />
      <input type="hidden" name="strBookingId" value={strBookingId} />
      <FormMessage state={objState} />
      {!objState.ok ? (
        <>
          <Field id="strReason" label={t.booking.cancelReason}>
            <TextInput id="strReason" name="strReason" maxLength={300} />
          </Field>
          <SubmitButton variant="danger">{t.booking.cancelButton}</SubmitButton>
        </>
      ) : null}
    </form>
  );
}

export function RescheduleForm({
  eLocale,
  t,
  strIntl,
  strBookingId,
  arrSlots,
  strFallbackTimeZone,
}: {
  eLocale: Locale;
  t: Dictionary;
  strIntl: string;
  strBookingId: string;
  arrSlots: SlotOption[];
  strFallbackTimeZone: string;
}) {
  const [objState, fnAction] = useActionState(rescheduleAction, INITIAL_ACTION_STATE);
  return (
    <form action={fnAction} className="space-y-4">
      <input type="hidden" name="eLocale" value={eLocale} />
      <input type="hidden" name="strBookingId" value={strBookingId} />
      <FormMessage state={objState} />
      <SlotPicker
        arrSlots={arrSlots}
        strName="strNewSlotId"
        strLocale={strIntl}
        strFallbackTimeZone={strFallbackTimeZone}
        strEmptyLabel={t.booking.noSlots}
        strTimezoneLabel={t.common.yourTimezone}
      />
      <SubmitButton variant="secondary" disabled={arrSlots.length === 0}>
        {t.booking.rescheduleButton}
      </SubmitButton>
    </form>
  );
}
