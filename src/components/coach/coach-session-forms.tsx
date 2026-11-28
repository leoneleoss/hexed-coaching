'use client';

import { useActionState } from 'react';
import { coachSessionCommandAction, saveFeedbackAction } from '@/app/actions/coach-actions';
import type { BookingStatus, Locale } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { Field, FormMessage, INITIAL_ACTION_STATE, SubmitButton, TextArea, TextInput } from '@/components/ui/form';

export function CoachSessionCommands({
  eLocale,
  t,
  strBookingId,
  eStatus,
  bHasStarted,
  bHasRefundablePayment,
}: {
  eLocale: Locale;
  t: Dictionary;
  strBookingId: string;
  eStatus: BookingStatus;
  bHasStarted: boolean;
  bHasRefundablePayment: boolean;
}) {
  const [objState, fnAction] = useActionState(coachSessionCommandAction, INITIAL_ACTION_STATE);
  const fnHidden = (eCommand: string) => (
    <>
      <input type="hidden" name="eLocale" value={eLocale} />
      <input type="hidden" name="strBookingId" value={strBookingId} />
      <input type="hidden" name="eCommand" value={eCommand} />
    </>
  );
  return (
    <div className="space-y-4">
      <FormMessage state={objState} />
      <div className="flex flex-wrap gap-3">
        {eStatus === 'CONFIRMED' && bHasStarted ? (
          <>
            <form action={fnAction}>
              {fnHidden('complete')}
              <SubmitButton>{t.coach.markCompleted}</SubmitButton>
            </form>
            <form action={fnAction}>
              {fnHidden('noShow')}
              <SubmitButton variant="secondary">{t.coach.markNoShow}</SubmitButton>
            </form>
          </>
        ) : null}
        {eStatus === 'CANCELLED' && bHasRefundablePayment ? (
          <form action={fnAction}>
            {fnHidden('refund')}
            <SubmitButton>{t.coach.refund}</SubmitButton>
          </form>
        ) : null}
      </div>
      {eStatus === 'CONFIRMED' || eStatus === 'PENDING_PAYMENT' ? (
        <form
          action={fnAction}
          className="grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_auto] sm:items-end"
          onSubmit={(e) => {
            if (!window.confirm(t.coach.cancelSession)) e.preventDefault();
          }}
        >
          {fnHidden('cancelRefund')}
          <Field id="strReason" label={t.coach.cancelReason}>
            <TextInput id="strReason" name="strReason" maxLength={300} />
          </Field>
          <SubmitButton variant="danger">{t.coach.cancelSession}</SubmitButton>
        </form>
      ) : null}
    </div>
  );
}

export function FeedbackForm({
  eLocale,
  t,
  strBookingId,
  objDefaults,
}: {
  eLocale: Locale;
  t: Dictionary;
  strBookingId: string;
  objDefaults: { strSummary: string; strStrengths: string; strImprovements: string; strHomework: string };
}) {
  const [objState, fnAction] = useActionState(saveFeedbackAction, INITIAL_ACTION_STATE);
  return (
    <form action={fnAction} className="space-y-4" noValidate>
      <input type="hidden" name="eLocale" value={eLocale} />
      <input type="hidden" name="strBookingId" value={strBookingId} />
      <FormMessage state={objState} />
      <Field id="strSummary" label={t.coach.summary} error={objState.errors?.strSummary}>
        <TextArea id="strSummary" name="strSummary" rows={5} defaultValue={objDefaults.strSummary} required error={objState.errors?.strSummary} />
      </Field>
      <div className="grid gap-4 md:grid-cols-3">
        <Field id="strStrengths" label={t.booking.strengths}>
          <TextArea id="strStrengths" name="strStrengths" rows={4} defaultValue={objDefaults.strStrengths} />
        </Field>
        <Field id="strImprovements" label={t.booking.improvements}>
          <TextArea id="strImprovements" name="strImprovements" rows={4} defaultValue={objDefaults.strImprovements} />
        </Field>
        <Field id="strHomework" label={t.booking.homework}>
          <TextArea id="strHomework" name="strHomework" rows={4} defaultValue={objDefaults.strHomework} />
        </Field>
      </div>
      <SubmitButton>{t.coach.saveFeedback}</SubmitButton>
    </form>
  );
}
