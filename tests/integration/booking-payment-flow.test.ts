import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { emailOutboxRepository } from '@/repositories/misc-repository';
import { auditRepository } from '@/repositories/audit-repository';
import { paymentRepository } from '@/repositories/payment-repository';
import { bookingRepository } from '@/repositories/scheduling-repository';
import { createStudent, createTestContext, seedBasics, sendMockWebhook, type TestContext } from '../helpers/test-context';

/**
 * Pruebas de integración del flujo crítico reserva → pago → confirmación → cancelación → reembolso,
 * sobre PostgreSQL real (PGlite) con las migraciones del proyecto.
 */
describe('Flujo de reserva y pago (HC-SRS-AG-02, PAY-01..07, AUD-01)', () => {
  let ctx: TestContext;
  let seed: Awaited<ReturnType<typeof seedBasics>>;

  beforeEach(async () => {
    ctx = await createTestContext();
    seed = await seedBasics(ctx.db, ctx.clock.now());
  });
  afterEach(async () => {
    await ctx.close();
  });

  async function bookAndPay(eProvider: 'STRIPE' | 'PAYPAL' | 'MERCADO_PAGO' = 'PAYPAL', nSlotIndex = 0) {
    const { objActor } = await createStudent(ctx, `alumno-${eProvider}-${nSlotIndex}@hexed.test`);
    const objBooking = await ctx.services.bookings.createBooking(objActor, {
      strSessionTypeId: seed.objByKind.LIVE_COACHING.id,
      strSlotId: seed.arrSlots[nSlotIndex]!.id,
    });
    const { strPaymentId } = await ctx.services.payments.startCheckout(objActor, { strBookingId: objBooking.id, eProvider, eLocale: 'es' });
    const objPayment = await paymentRepository.findById(ctx.db, strPaymentId);
    await sendMockWebhook(ctx, eProvider, {
      id: `evt_${strPaymentId}`,
      type: 'payment.succeeded',
      paymentId: strPaymentId,
      checkoutId: objPayment!.providerCheckoutId!,
      amount: objPayment!.amount,
    });
    return { objActor, objBooking, strPaymentId };
  }

  it('crea la reserva en PENDING_PAYMENT con retención de 15 minutos', async () => {
    const { objActor } = await createStudent(ctx);
    const objBooking = await ctx.services.bookings.createBooking(objActor, {
      strSessionTypeId: seed.objByKind.LIVE_COACHING.id,
      strSlotId: seed.arrSlots[0]!.id,
    });
    expect(objBooking.status).toBe('PENDING_PAYMENT');
    expect(objBooking.holdExpiresAt!.getTime() - ctx.clock.now().getTime()).toBe(15 * 60_000);
    expect(objBooking.scheduledEndUtc.getTime() - objBooking.scheduledStartUtc.getTime()).toBe(90 * 60_000);
  });

  it('rechaza una doble reserva del mismo horario (índice único + validación)', async () => {
    const { objActor: a } = await createStudent(ctx, 'a@hexed.test');
    const { objActor: b } = await createStudent(ctx, 'b@hexed.test');
    const strSlotId = seed.arrSlots[0]!.id;
    const strTypeId = seed.objByKind.VOD_REVIEW.id;
    const arrResults = await Promise.allSettled([
      ctx.services.bookings.createBooking(a, { strSessionTypeId: strTypeId, strSlotId, strReplayUrl: 'https://youtu.be/abc' }),
      ctx.services.bookings.createBooking(b, { strSessionTypeId: strTypeId, strSlotId, strReplayUrl: 'https://youtu.be/def' }),
    ]);
    expect(arrResults.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const objRejected = arrResults.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(objRejected.reason.code).toBe('SLOT_UNAVAILABLE');
  });

  it('exige replay para revisión de VOD (AG-05)', async () => {
    const { objActor } = await createStudent(ctx);
    await expect(
      ctx.services.bookings.createBooking(objActor, { strSessionTypeId: seed.objByKind.VOD_REVIEW.id, strSlotId: seed.arrSlots[0]!.id }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('confirma la reserva tras el webhook firmado y envía correos al alumno y al coach', async () => {
    const { objBooking, strPaymentId } = await bookAndPay('PAYPAL');
    const objFresh = await bookingRepository.findById(ctx.db, objBooking.id);
    expect(objFresh!.status).toBe('CONFIRMED');
    const objPayment = await paymentRepository.findById(ctx.db, strPaymentId);
    expect(objPayment!.status).toBe('SUCCEEDED');
    expect(objPayment!.paidAt).not.toBeNull();
    expect(await emailOutboxRepository.listByTemplate(ctx.db, 'PAYMENT_CONFIRMED_STUDENT')).toHaveLength(1);
    expect(await emailOutboxRepository.listByTemplate(ctx.db, 'BOOKING_CREATED_COACH')).toHaveLength(1);
  });

  it('procesa un webhook duplicado una sola vez (idempotencia)', async () => {
    const { strPaymentId } = await bookAndPay('STRIPE');
    const objPayment = await paymentRepository.findById(ctx.db, strPaymentId);
    const objResult = await sendMockWebhook(ctx, 'STRIPE', {
      id: `evt_${strPaymentId}`,
      type: 'payment.succeeded',
      paymentId: strPaymentId,
      checkoutId: objPayment!.providerCheckoutId!,
      amount: objPayment!.amount,
    });
    expect(objResult.bProcessed).toBe(false);
    expect(await emailOutboxRepository.listByTemplate(ctx.db, 'PAYMENT_CONFIRMED_STUDENT')).toHaveLength(1);
  });

  it('rechaza webhooks con firma inválida', async () => {
    await expect(
      ctx.services.payments.handleWebhook('PAYPAL', {
        strRawBody: JSON.stringify({ id: 'x', type: 'payment.succeeded', paymentId: 'x', checkoutId: 'x', amount: 1 }),
        objHeaders: { 'x-hexed-mock-signature': 'deadbeef' },
        objQuery: {},
      }),
    ).rejects.toMatchObject({ code: 'WEBHOOK_SIGNATURE_INVALID' });
  });

  it('cancelación del alumno con ≥24 h → reembolso del coach → REFUNDED con auditoría encadenada', async () => {
    const { objActor, objBooking, strPaymentId } = await bookAndPay('MERCADO_PAGO');
    const objCancelled = await ctx.services.bookings.cancelByStudent(objActor, objBooking.id, 'No puedo asistir');
    expect(objCancelled.status).toBe('CANCELLED');

    await ctx.services.refunds.refundBooking(seed.objCoachActor, objBooking.id, 'Política 24 h');
    expect((await bookingRepository.findById(ctx.db, objBooking.id))!.status).toBe('REFUNDED');
    expect((await paymentRepository.findById(ctx.db, strPaymentId))!.status).toBe('REFUNDED');

    const arrPaymentAudit = await auditRepository.listByEntity(ctx.db, 'PAYMENT', strPaymentId);
    expect(arrPaymentAudit.map((a) => a.action)).toEqual(['PAYMENT_CREATED', 'CHECKOUT_STARTED', 'PAYMENT_SUCCEEDED']);
    const objChain = await auditRepository.verifyChain(ctx.db);
    expect(objChain.bIsValid).toBe(true);
    expect(await emailOutboxRepository.listByTemplate(ctx.db, 'REFUND_PROCESSED')).toHaveLength(1);
  });

  it('impide cancelar con menos de 24 h (AG-03)', async () => {
    const { objActor, objBooking } = await bookAndPay('PAYPAL');
    ctx.clock.set(new Date(objBooking.scheduledStartUtc.getTime() - 23 * 3600_000));
    await expect(ctx.services.bookings.cancelByStudent(objActor, objBooking.id, null)).rejects.toMatchObject({
      code: 'CANCELLATION_WINDOW_CLOSED',
    });
  });

  it('el coach puede cancelar en cualquier momento y reembolsar de inmediato', async () => {
    const { objBooking } = await bookAndPay('PAYPAL');
    ctx.clock.set(new Date(objBooking.scheduledStartUtc.getTime() - 2 * 3600_000));
    const objResult = await ctx.services.bookings.cancelByCoach(seed.objCoachActor, objBooking.id, 'Imprevisto', true);
    expect(objResult!.status).toBe('REFUNDED');
  });

  it('no permite reembolsar una reserva confirmada (no cancelada)', async () => {
    const { objBooking } = await bookAndPay('PAYPAL');
    await expect(ctx.services.refunds.refundBooking(seed.objCoachActor, objBooking.id, null)).rejects.toMatchObject({
      code: 'REFUND_NOT_ALLOWED',
    });
  });

  it('reprogramar libera el horario anterior y ocupa el nuevo (AG-04)', async () => {
    const { objActor, objBooking } = await bookAndPay('PAYPAL', 0);
    const strNewSlot = seed.arrSlots[3]!.id;
    const objMoved = await ctx.services.bookings.reschedule(objActor, objBooking.id, strNewSlot);
    expect(objMoved.slotId).toBe(strNewSlot);
    expect(objMoved.status).toBe('CONFIRMED');
    const objAvail = await ctx.services.availability.getAvailability({ strSessionTypeId: seed.objByKind.LIVE_COACHING.id });
    expect(objAvail.arrSlots.find((s) => s.strSlotId === seed.arrSlots[0]!.id)!.bIsSlotAvailable).toBe(true);
    expect(objAvail.arrSlots.find((s) => s.strSlotId === strNewSlot)!.eReason).toBe('BOOKED');
    expect(await emailOutboxRepository.listByTemplate(ctx.db, 'BOOKING_RESCHEDULED')).toHaveLength(1);
  });

  it('expira retenciones vencidas y cancela el pago abierto', async () => {
    const { objActor } = await createStudent(ctx);
    const objBooking = await ctx.services.bookings.createBooking(objActor, {
      strSessionTypeId: seed.objByKind.LIVE_COACHING.id,
      strSlotId: seed.arrSlots[1]!.id,
    });
    const { strPaymentId } = await ctx.services.payments.startCheckout(objActor, { strBookingId: objBooking.id, eProvider: 'STRIPE', eLocale: 'en' });
    ctx.clock.advanceMinutes(16);
    expect(await ctx.services.bookings.expireHolds()).toBe(1);
    expect((await bookingRepository.findById(ctx.db, objBooking.id))!.status).toBe('EXPIRED');
    expect((await paymentRepository.findById(ctx.db, strPaymentId))!.status).toBe('CANCELLED');
  });

  it('libera de forma perezosa una retención vencida: otro alumno puede reservar sin esperar al cron', async () => {
    const { objActor: a } = await createStudent(ctx, 'hold-a@hexed.test');
    const { objActor: b } = await createStudent(ctx, 'hold-b@hexed.test');
    const strSlotId = seed.arrSlots[2]!.id;
    const objFirst = await ctx.services.bookings.createBooking(a, { strSessionTypeId: seed.objByKind.LIVE_COACHING.id, strSlotId });
    await expect(ctx.services.bookings.createBooking(b, { strSessionTypeId: seed.objByKind.LIVE_COACHING.id, strSlotId })).rejects.toMatchObject({ code: 'SLOT_UNAVAILABLE' });
    ctx.clock.advanceMinutes(16);
    const objSecond = await ctx.services.bookings.createBooking(b, { strSessionTypeId: seed.objByKind.LIVE_COACHING.id, strSlotId });
    expect(objSecond.status).toBe('PENDING_PAYMENT');
    expect((await bookingRepository.findById(ctx.db, objFirst.id))!.status).toBe('EXPIRED');
  });

  it('la bitácora de auditoría es inmutable a nivel de base de datos', async () => {
    await bookAndPay('PAYPAL');
    const fnCauseMessage = async (objPromise: Promise<unknown>) => {
      try {
        await objPromise;
        return 'NO_ERROR';
      } catch (err) {
        const objErr = err as { message: string; cause?: { message?: string } };
        return `${objErr.message} ${objErr.cause?.message ?? ''}`;
      }
    };
    expect(await fnCauseMessage(ctx.db.execute(sql`update audit_log set action = 'HACKED'`))).toMatch(/inmutable/);
    expect(await fnCauseMessage(ctx.db.execute(sql`delete from audit_log`))).toMatch(/inmutable/);
    expect((await auditRepository.verifyChain(ctx.db)).bIsValid).toBe(true);
  });

  it('genera un comprobante PDF solo para el dueño del pago o el coach (PAY-06)', async () => {
    const { objActor, strPaymentId } = await bookAndPay('PAYPAL');
    const { bufPdf } = await ctx.services.receipts.generateReceiptPdf(objActor, strPaymentId, 'es');
    expect(Buffer.from(bufPdf.slice(0, 5)).toString()).toBe('%PDF-');
    const { objActor: other } = await createStudent(ctx, 'otro@hexed.test');
    await expect(ctx.services.receipts.generateReceiptPdf(other, strPaymentId, 'es')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(ctx.services.receipts.generateReceiptPdf(seed.objCoachActor, strPaymentId, 'en')).resolves.toBeTruthy();
  });

  it('desglosa ingresos por método de pago descontando reembolsos (DASHC-06)', async () => {
    await bookAndPay('PAYPAL', 0);
    await bookAndPay('STRIPE', 2);
    const { objActor, objBooking } = await bookAndPay('MERCADO_PAGO', 4);
    await ctx.services.bookings.cancelByStudent(objActor, objBooking.id, null);
    await ctx.services.refunds.refundBooking(seed.objCoachActor, objBooking.id, null);
    const arrRows = await ctx.services.coach.revenueByProvider(seed.objCoachActor, new Date(0), new Date('2100-01-01'));
    const objByProvider = Object.fromEntries(arrRows.map((r) => [r.eProvider, r]));
    expect(objByProvider.PAYPAL!.curNet).toBe(4000);
    expect(objByProvider.STRIPE!.curNet).toBe(4000);
    expect(objByProvider.MERCADO_PAGO!.curGross).toBe(4000);
    expect(objByProvider.MERCADO_PAGO!.curNet).toBe(0);
  });
});
