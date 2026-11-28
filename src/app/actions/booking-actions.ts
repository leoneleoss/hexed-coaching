'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { ActionState } from '@/components/ui/form';
import { isDomainError } from '@/domain/errors';
import { MOCK_SIGNATURE_HEADER, signMockPayload } from '@/integrations/payments/mock-gateway';
import { getMockWebhookSecret, isMockGateway } from '@/integrations/payments/registry';
import { paymentRepository } from '@/repositories/payment-repository';
import { getCurrentActor } from '@/lib/auth';
import { getDictionary, resolveLocale } from '@/lib/i18n';
import { describeError } from '@/lib/page-context';
import { CancelSchema, CreateBookingSchema, fieldErrors, RescheduleSchema, StartCheckoutSchema, zUuid } from '@/lib/validation';
import { getServices } from '@/services/container';

export async function createBookingAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = CreateBookingSchema.safeParse({
    strSessionTypeId: objForm.get('strSessionTypeId'),
    strSlotId: objForm.get('strSlotId'),
    strReplayUrl: objForm.get('strReplayUrl'),
    strStudentNotes: objForm.get('strStudentNotes'),
  });
  if (!objParsed.success) return { ok: false, errors: fieldErrors(objParsed.error), message: t.errors.VALIDATION };
  const objFile = objForm.get('objReplayFile');
  const strUploadedUrl = String(objForm.get('strUploadedReplayUrl') ?? '').trim() || null;
  let strBookingId: string;
  try {
    const services = await getServices();
    const objBooking = await services.bookings.createBooking(await getCurrentActor(), {
      ...objParsed.data,
      strUploadedReplayUrl: strUploadedUrl,
      objReplayFile:
        objFile instanceof File && objFile.size > 0
          ? { strName: objFile.name, strContentType: objFile.type || 'application/octet-stream', bufContent: new Uint8Array(await objFile.arrayBuffer()) }
          : null,
    });
    strBookingId = objBooking.id;
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  redirect(`/${eLocale}/bookings/${strBookingId}`);
}

export async function startCheckoutAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = StartCheckoutSchema.safeParse({
    strBookingId: objForm.get('strBookingId'),
    eProvider: objForm.get('eProvider'),
    eLocale,
  });
  if (!objParsed.success) return { ok: false, message: t.errors.VALIDATION };
  let strUrl: string;
  try {
    const services = await getServices();
    const objResult = await services.payments.startCheckout(await getCurrentActor(), objParsed.data);
    strUrl = objResult.strCheckoutUrl;
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  redirect(strUrl);
}

export async function cancelBookingAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = CancelSchema.safeParse({ strBookingId: objForm.get('strBookingId'), strReason: objForm.get('strReason') });
  if (!objParsed.success) return { ok: false, message: t.errors.VALIDATION };
  try {
    const services = await getServices();
    await services.bookings.cancelByStudent(await getCurrentActor(), objParsed.data.strBookingId, objParsed.data.strReason);
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  revalidatePath(`/${eLocale}/bookings/${objParsed.data.strBookingId}`);
  return { ok: true, message: t.booking.cancelled };
}

export async function rescheduleAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = RescheduleSchema.safeParse({ strBookingId: objForm.get('strBookingId'), strNewSlotId: objForm.get('strNewSlotId') });
  if (!objParsed.success) return { ok: false, message: t.errors.VALIDATION };
  try {
    const services = await getServices();
    await services.bookings.reschedule(await getCurrentActor(), objParsed.data.strBookingId, objParsed.data.strNewSlotId);
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  revalidatePath(`/${eLocale}/bookings/${objParsed.data.strBookingId}`);
  return { ok: true, message: t.booking.rescheduled };
}

/**
 * Página de checkout simulada (solo sin credenciales y fuera de producción): firma el evento con
 * el secreto del mock y lo procesa por el mismo camino que un webhook real.
 */
export async function mockCheckoutDecisionAction(objForm: FormData): Promise<void> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const objPaymentId = zUuid.safeParse(objForm.get('strPaymentId'));
  const bApprove = objForm.get('eDecision') === 'approve';
  if (!objPaymentId.success) redirect(`/${eLocale}/bookings`);
  const services = await getServices();
  const objPayment = await paymentRepository.findById(services.deps.db, objPaymentId.data);
  if (!objPayment || !objPayment.providerCheckoutId) redirect(`/${eLocale}/bookings`);
  const objGateway = services.deps.payments.get(objPayment.provider);
  if (!isMockGateway(objGateway)) redirect(`/${eLocale}/bookings/${objPayment.bookingId}`);
  const strRaw = JSON.stringify({
    id: `mock_evt_${randomUUID()}`,
    type: bApprove ? 'payment.succeeded' : 'payment.failed',
    paymentId: objPayment.id,
    checkoutId: objPayment.providerCheckoutId,
    amount: objPayment.amount,
  });
  try {
    await services.payments.handleWebhook(objPayment.provider, {
      strRawBody: strRaw,
      objHeaders: { [MOCK_SIGNATURE_HEADER]: signMockPayload(strRaw, getMockWebhookSecret()) },
      objQuery: {},
    });
  } catch (err) {
    if (!isDomainError(err)) throw err;
  }
  redirect(
    bApprove
      ? `/${eLocale}/checkout/return?payment=${objPayment.id}&provider=${objPayment.provider}`
      : `/${eLocale}/bookings/${objPayment.bookingId}?checkout=cancelled`,
  );
}
