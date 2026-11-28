import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import type { DbExecutor } from '@/db/client';
import { bookings, payments, refunds, sessionTypes, users, webhookEvents } from '@/db/schema';
import type { PaymentProvider, PaymentStatus, RefundStatus } from '@/domain/enums';

export const paymentRepository = {
  async create(
    db: DbExecutor,
    dto: { strBookingId: string; eProvider: PaymentProvider; curAmount: number; strCurrency: string },
  ) {
    const [row] = await db
      .insert(payments)
      .values({ bookingId: dto.strBookingId, provider: dto.eProvider, amount: dto.curAmount, currency: dto.strCurrency })
      .returning();
    if (!row) throw new Error('No se pudo crear el pago.');
    return row;
  },
  async findById(db: DbExecutor, strPaymentId: string) {
    const [row] = await db.select().from(payments).where(eq(payments.id, strPaymentId)).limit(1);
    return row ?? null;
  },
  async lockById(db: DbExecutor, strPaymentId: string) {
    const [row] = await db.select().from(payments).where(eq(payments.id, strPaymentId)).for('update').limit(1);
    return row ?? null;
  },
  async findByCheckout(db: DbExecutor, eProvider: PaymentProvider, strCheckoutId: string) {
    const [row] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.provider, eProvider), eq(payments.providerCheckoutId, strCheckoutId)))
      .limit(1);
    return row ?? null;
  },
  async update(
    db: DbExecutor,
    strPaymentId: string,
    objPatch: { status?: PaymentStatus; providerCheckoutId?: string; providerPaymentId?: string; paidAt?: Date },
  ) {
    const [row] = await db
      .update(payments)
      .set({ ...objPatch, updatedAt: new Date() })
      .where(eq(payments.id, strPaymentId))
      .returning();
    if (!row) throw new Error('Pago no encontrado al actualizar.');
    return row;
  },
  async listByBooking(db: DbExecutor, strBookingId: string) {
    return db.select().from(payments).where(eq(payments.bookingId, strBookingId)).orderBy(desc(payments.createdAt));
  },
  async findSucceededForBooking(db: DbExecutor, strBookingId: string) {
    const [row] = await db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.bookingId, strBookingId),
          inArray(payments.status, ['SUCCEEDED', 'REFUND_PENDING', 'REFUND_FAILED', 'REFUNDED']),
        ),
      )
      .orderBy(desc(payments.paidAt))
      .limit(1);
    return row ?? null;
  },
  /** Datos completos para el comprobante (HC-SRS-PAY-06). */
  async findReceiptData(db: DbExecutor, strPaymentId: string) {
    const [row] = await db
      .select({ payment: payments, booking: bookings, sessionType: sessionTypes, student: users })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .innerJoin(sessionTypes, eq(sessionTypes.id, bookings.sessionTypeId))
      .innerJoin(users, eq(users.id, bookings.studentId))
      .where(eq(payments.id, strPaymentId))
      .limit(1);
    return row ?? null;
  },
  /** Ingresos brutos, reembolsos y neto por pasarela (HC-SRS-DASHC-06). */
  async revenueByProvider(db: DbExecutor, dtFromUtc: Date, dtToUtc: Date) {
    const arrGross = await db
      .select({
        eProvider: payments.provider,
        curGross: sql<number>`coalesce(sum(${payments.amount}), 0)::int`,
        nCount: sql<number>`count(*)::int`,
      })
      .from(payments)
      .where(
        and(
          inArray(payments.status, ['SUCCEEDED', 'REFUND_PENDING', 'REFUND_FAILED', 'REFUNDED']),
          gte(payments.paidAt, dtFromUtc),
          lt(payments.paidAt, dtToUtc),
        ),
      )
      .groupBy(payments.provider);
    const arrRefunded = await db
      .select({
        eProvider: payments.provider,
        curRefunded: sql<number>`coalesce(sum(${refunds.amount}), 0)::int`,
      })
      .from(refunds)
      .innerJoin(payments, eq(payments.id, refunds.paymentId))
      .where(and(eq(refunds.status, 'SUCCEEDED'), gte(payments.paidAt, dtFromUtc), lt(payments.paidAt, dtToUtc)))
      .groupBy(payments.provider);
    return { arrGross, arrRefunded };
  },
  async listRecent(db: DbExecutor, nLimit = 20) {
    return db
      .select({ payment: payments, student: users, sessionType: sessionTypes })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .innerJoin(users, eq(users.id, bookings.studentId))
      .innerJoin(sessionTypes, eq(sessionTypes.id, bookings.sessionTypeId))
      .orderBy(desc(payments.createdAt))
      .limit(nLimit);
  },
};

export const refundRepository = {
  async create(
    db: DbExecutor,
    dto: { strPaymentId: string; curAmount: number; strReason: string | null; strRequestedBy: string | null },
  ) {
    const [row] = await db
      .insert(refunds)
      .values({ paymentId: dto.strPaymentId, amount: dto.curAmount, reason: dto.strReason, requestedBy: dto.strRequestedBy })
      .returning();
    if (!row) throw new Error('No se pudo crear el reembolso.');
    return row;
  },
  async update(
    db: DbExecutor,
    strRefundId: string,
    objPatch: { status: RefundStatus; providerRefundId?: string | null; processedAt?: Date },
  ) {
    const [row] = await db.update(refunds).set(objPatch).where(eq(refunds.id, strRefundId)).returning();
    return row ?? null;
  },
  async listByPayment(db: DbExecutor, strPaymentId: string) {
    return db.select().from(refunds).where(eq(refunds.paymentId, strPaymentId)).orderBy(desc(refunds.createdAt));
  },
};

export const webhookEventRepository = {
  /** Registra el evento; devuelve false si ya fue procesado (idempotencia). */
  async tryRecord(db: DbExecutor, eProvider: PaymentProvider, strEventId: string, strEventType: string) {
    const arrRows = await db
      .insert(webhookEvents)
      .values({ provider: eProvider, eventId: strEventId, eventType: strEventType })
      .onConflictDoNothing()
      .returning({ id: webhookEvents.id });
    return arrRows.length > 0;
  },
};
