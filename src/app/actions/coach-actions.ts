'use server';

import { revalidatePath } from 'next/cache';
import type { ActionState } from '@/components/ui/form';
import { getCurrentActor } from '@/lib/auth';
import { getDictionary, resolveLocale } from '@/lib/i18n';
import { describeError } from '@/lib/page-context';
import { BlockSlotSchema, fieldErrors, FeedbackSchema, SlotTemplateSchema, zUuid } from '@/lib/validation';
import { getServices } from '@/services/container';

function revalidateCoach(eLocale: string, strBookingId?: string) {
  revalidatePath(`/${eLocale}/coach-admin`, 'layout');
  if (strBookingId) revalidatePath(`/${eLocale}/bookings/${strBookingId}`);
}

type SessionCommand = 'complete' | 'noShow' | 'cancelRefund' | 'refund';

/** Acciones del coach sobre una sesión (DASHC-01, PAY-07). */
export async function coachSessionCommandAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objId = zUuid.safeParse(objForm.get('strBookingId'));
  const eCommand = String(objForm.get('eCommand')) as SessionCommand;
  const strReason = String(objForm.get('strReason') ?? '').trim() || null;
  if (!objId.success) return { ok: false, message: t.errors.VALIDATION };
  try {
    const services = await getServices();
    const objActor = await getCurrentActor();
    switch (eCommand) {
      case 'complete':
        await services.bookings.markCompleted(objActor, objId.data);
        break;
      case 'noShow':
        await services.bookings.markNoShow(objActor, objId.data);
        break;
      case 'cancelRefund':
        await services.bookings.cancelByCoach(objActor, objId.data, strReason, true);
        break;
      case 'refund':
        await services.refunds.refundBooking(objActor, objId.data, strReason);
        break;
      default:
        return { ok: false, message: t.errors.VALIDATION };
    }
  } catch (err) {
    revalidateCoach(eLocale, objId.data);
    return { ok: false, message: describeError(t, err) };
  }
  revalidateCoach(eLocale, objId.data);
  return { ok: true, message: eCommand === 'refund' || eCommand === 'cancelRefund' ? t.coach.refundDone : t.common.saved };
}

export async function saveFeedbackAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = FeedbackSchema.safeParse({
    strBookingId: objForm.get('strBookingId'),
    strSummary: objForm.get('strSummary'),
    strStrengths: objForm.get('strStrengths'),
    strImprovements: objForm.get('strImprovements'),
    strHomework: objForm.get('strHomework'),
  });
  if (!objParsed.success) return { ok: false, errors: fieldErrors(objParsed.error), message: t.errors.VALIDATION };
  try {
    const services = await getServices();
    await services.coach.saveFeedback(await getCurrentActor(), objParsed.data);
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  revalidateCoach(eLocale, objParsed.data.strBookingId);
  return { ok: true, message: t.coach.feedbackSaved };
}

export async function addSlotsAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = SlotTemplateSchema.safeParse({
    strStartDate: objForm.get('strStartDate'),
    strEndDate: objForm.get('strEndDate'),
    arrWeekdays: objForm.getAll('arrWeekdays'),
    arrTimes: String(objForm.get('strTimes') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    nSlotMinutes: objForm.get('nSlotMinutes'),
    strTimezone: objForm.get('strTimezone'),
  });
  if (!objParsed.success) return { ok: false, errors: fieldErrors(objParsed.error), message: t.errors.VALIDATION };
  try {
    const services = await getServices();
    const { nCreated } = await services.availability.addSlots(await getCurrentActor(), objParsed.data);
    revalidateCoach(eLocale);
    return { ok: true, message: `${nCreated} ${t.coach.slotsCreated}` };
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
}

export async function slotCommandAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const eCommand = String(objForm.get('eCommand'));
  try {
    const services = await getServices();
    const objActor = await getCurrentActor();
    if (eCommand === 'delete') {
      const objId = zUuid.parse(objForm.get('strSlotId'));
      await services.availability.removeSlot(objActor, objId);
    } else {
      const objParsed = BlockSlotSchema.parse({
        strSlotId: objForm.get('strSlotId'),
        bBlocked: eCommand === 'block',
        strReason: objForm.get('strReason'),
      });
      await services.availability.setSlotBlocked(objActor, objParsed.strSlotId, objParsed.bBlocked, objParsed.strReason);
    }
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  revalidateCoach(eLocale);
  return { ok: true, message: t.common.saved };
}
