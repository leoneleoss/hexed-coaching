import { and, asc, desc, eq, gte, inArray, lt, lte, ne, sql } from 'drizzle-orm';
import type { DbExecutor } from '@/db/client';
import { availabilitySlots, bookingEvents, bookings, sessionTypes, users } from '@/db/schema';
import { ACTIVE_BOOKING_STATUSES, type BookingStatus, type SessionKind } from '@/domain/enums';

export interface CatalogFilterDto {
  arrKinds?: SessionKind[];
  curMinPrice?: number;
  curMaxPrice?: number;
}

export const sessionTypeRepository = {
  /** Catálogo filtrable por tipo y rango de precio (HC-SRS-CAT-01/02). */
  async listActive(db: DbExecutor, dto: CatalogFilterDto = {}) {
    return db
      .select()
      .from(sessionTypes)
      .where(
        and(
          eq(sessionTypes.active, true),
          dto.arrKinds && dto.arrKinds.length > 0 ? inArray(sessionTypes.kind, dto.arrKinds) : undefined,
          dto.curMinPrice !== undefined ? gte(sessionTypes.priceAmount, dto.curMinPrice) : undefined,
          dto.curMaxPrice !== undefined ? lte(sessionTypes.priceAmount, dto.curMaxPrice) : undefined,
        ),
      )
      .orderBy(asc(sessionTypes.sortOrder));
  },
  async findById(db: DbExecutor, strId: string) {
    const [row] = await db.select().from(sessionTypes).where(eq(sessionTypes.id, strId)).limit(1);
    return row ?? null;
  },
  async priceBounds(db: DbExecutor) {
    const [row] = await db
      .select({
        curMin: sql<number>`coalesce(min(${sessionTypes.priceAmount}), 0)::int`,
        curMax: sql<number>`coalesce(max(${sessionTypes.priceAmount}), 0)::int`,
      })
      .from(sessionTypes)
      .where(eq(sessionTypes.active, true));
    return row ?? { curMin: 0, curMax: 0 };
  },
};

export const slotRepository = {
  async listBetween(db: DbExecutor, strCoachId: string, dtFromUtc: Date, dtToUtc: Date) {
    return db
      .select()
      .from(availabilitySlots)
      .where(
        and(
          eq(availabilitySlots.coachId, strCoachId),
          gte(availabilitySlots.startUtc, dtFromUtc),
          lt(availabilitySlots.startUtc, dtToUtc),
        ),
      )
      .orderBy(asc(availabilitySlots.startUtc));
  },
  async findById(db: DbExecutor, strSlotId: string) {
    const [row] = await db.select().from(availabilitySlots).where(eq(availabilitySlots.id, strSlotId)).limit(1);
    return row ?? null;
  },
  async lockById(db: DbExecutor, strSlotId: string) {
    const [row] = await db
      .select()
      .from(availabilitySlots)
      .where(eq(availabilitySlots.id, strSlotId))
      .for('update')
      .limit(1);
    return row ?? null;
  },
  async create(db: DbExecutor, dto: { strCoachId: string; dtStartUtc: Date; dtEndUtc: Date }) {
    const [row] = await db
      .insert(availabilitySlots)
      .values({ coachId: dto.strCoachId, startUtc: dto.dtStartUtc, endUtc: dto.dtEndUtc })
      .onConflictDoNothing()
      .returning();
    return row ?? null;
  },
  async setStatus(db: DbExecutor, strSlotId: string, eStatus: 'OPEN' | 'BLOCKED', strReason: string | null) {
    const [row] = await db
      .update(availabilitySlots)
      .set({ status: eStatus, blockReason: eStatus === 'BLOCKED' ? strReason : null })
      .where(eq(availabilitySlots.id, strSlotId))
      .returning();
    return row ?? null;
  },
  async delete(db: DbExecutor, strSlotId: string) {
    await db.delete(availabilitySlots).where(eq(availabilitySlots.id, strSlotId));
  },
};

export const bookingRepository = {
  async create(
    db: DbExecutor,
    dto: {
      strStudentId: string;
      strCoachId: string;
      strSessionTypeId: string;
      strSlotId: string;
      dtScheduledStartUtc: Date;
      dtScheduledEndUtc: Date;
      dtHoldExpiresAt: Date;
      strReplayUrl: string | null;
      strReplayFileKey: string | null;
      strStudentNotes: string | null;
    },
  ) {
    const [row] = await db
      .insert(bookings)
      .values({
        studentId: dto.strStudentId,
        coachId: dto.strCoachId,
        sessionTypeId: dto.strSessionTypeId,
        slotId: dto.strSlotId,
        scheduledStartUtc: dto.dtScheduledStartUtc,
        scheduledEndUtc: dto.dtScheduledEndUtc,
        holdExpiresAt: dto.dtHoldExpiresAt,
        replayUrl: dto.strReplayUrl,
        replayFileKey: dto.strReplayFileKey,
        studentNotes: dto.strStudentNotes,
        status: 'PENDING_PAYMENT',
      })
      .returning();
    if (!row) throw new Error('No se pudo crear la reserva.');
    return row;
  },
  async findById(db: DbExecutor, strBookingId: string) {
    const [row] = await db.select().from(bookings).where(eq(bookings.id, strBookingId)).limit(1);
    return row ?? null;
  },
  async lockById(db: DbExecutor, strBookingId: string) {
    const [row] = await db.select().from(bookings).where(eq(bookings.id, strBookingId)).for('update').limit(1);
    return row ?? null;
  },
  async update(db: DbExecutor, strBookingId: string, objPatch: Partial<typeof bookings.$inferInsert>) {
    const [row] = await db
      .update(bookings)
      .set({ ...objPatch, updatedAt: new Date(), version: sql`${bookings.version} + 1` })
      .where(eq(bookings.id, strBookingId))
      .returning();
    if (!row) throw new Error('Reserva no encontrada al actualizar.');
    return row;
  },
  async addEvent(
    db: DbExecutor,
    dto: {
      strBookingId: string;
      strActorId: string | null;
      strEventType: string;
      eFromStatus: BookingStatus | null;
      eToStatus: BookingStatus | null;
      objData?: Record<string, unknown>;
    },
  ) {
    await db.insert(bookingEvents).values({
      bookingId: dto.strBookingId,
      actorId: dto.strActorId,
      eventType: dto.strEventType,
      fromStatus: dto.eFromStatus,
      toStatus: dto.eToStatus,
      data: dto.objData ?? null,
    });
  },
  async listEvents(db: DbExecutor, strBookingId: string) {
    return db.select().from(bookingEvents).where(eq(bookingEvents.bookingId, strBookingId)).orderBy(asc(bookingEvents.occurredAt));
  },
  /** Horarios ya ocupados (pendientes de pago o confirmados) en un rango. */
  async listActiveStartsBetween(db: DbExecutor, strCoachId: string, dtFromUtc: Date, dtToUtc: Date) {
    return db
      .select({ id: bookings.id, scheduledStartUtc: bookings.scheduledStartUtc, scheduledEndUtc: bookings.scheduledEndUtc, slotId: bookings.slotId })
      .from(bookings)
      .where(
        and(
          eq(bookings.coachId, strCoachId),
          inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
          lt(bookings.scheduledStartUtc, dtToUtc),
          gte(bookings.scheduledEndUtc, dtFromUtc),
        ),
      );
  },
  async hasActiveOverlap(
    db: DbExecutor,
    strCoachId: string,
    dtStartUtc: Date,
    dtEndUtc: Date,
    strExcludeBookingId?: string,
  ): Promise<boolean> {
    const arrRows = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          eq(bookings.coachId, strCoachId),
          inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
          lt(bookings.scheduledStartUtc, dtEndUtc),
          sql`${bookings.scheduledEndUtc} > ${dtStartUtc}`,
          strExcludeBookingId ? ne(bookings.id, strExcludeBookingId) : undefined,
        ),
      )
      .limit(1);
    return arrRows.length > 0;
  },
  async listDetailed(
    db: DbExecutor,
    dto: { strStudentId?: string; strCoachId?: string; eWhen?: 'upcoming' | 'past'; dtNow: Date; nLimit?: number },
  ) {
    return db
      .select({ booking: bookings, sessionType: sessionTypes, student: users })
      .from(bookings)
      .innerJoin(sessionTypes, eq(sessionTypes.id, bookings.sessionTypeId))
      .innerJoin(users, eq(users.id, bookings.studentId))
      .where(
        and(
          dto.strStudentId ? eq(bookings.studentId, dto.strStudentId) : undefined,
          dto.strCoachId ? eq(bookings.coachId, dto.strCoachId) : undefined,
          dto.eWhen === 'upcoming' ? gte(bookings.scheduledEndUtc, dto.dtNow) : undefined,
          dto.eWhen === 'past' ? lt(bookings.scheduledEndUtc, dto.dtNow) : undefined,
          dto.eWhen ? ne(bookings.status, 'EXPIRED') : undefined,
        ),
      )
      .orderBy(dto.eWhen === 'past' ? desc(bookings.scheduledStartUtc) : asc(bookings.scheduledStartUtc))
      .limit(dto.nLimit ?? 100);
  },
  async findDetailed(db: DbExecutor, strBookingId: string) {
    const [row] = await db
      .select({ booking: bookings, sessionType: sessionTypes, student: users })
      .from(bookings)
      .innerJoin(sessionTypes, eq(sessionTypes.id, bookings.sessionTypeId))
      .innerJoin(users, eq(users.id, bookings.studentId))
      .where(eq(bookings.id, strBookingId))
      .limit(1);
    return row ?? null;
  },
  async listExpiredHolds(db: DbExecutor, dtNow: Date) {
    return db
      .select({ id: bookings.id })
      .from(bookings)
      .where(and(eq(bookings.status, 'PENDING_PAYMENT'), lt(bookings.holdExpiresAt, dtNow)));
  },
};
