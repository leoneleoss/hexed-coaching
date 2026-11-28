import { and, asc, desc, eq, gt, lt, sql } from 'drizzle-orm';
import type { DbExecutor } from '@/db/client';
import {
  emailOutbox,
  rateLimitBuckets,
  reviews,
  riotCache,
  sessionFeedback,
  statSnapshots,
  users,
  type ChampionStat,
} from '@/db/schema';
import type { Division, EmailTemplate, Tier } from '@/domain/enums';

export const feedbackRepository = {
  async upsert(
    db: DbExecutor,
    dto: {
      strBookingId: string;
      strCoachId: string;
      strSummary: string;
      strStrengths: string | null;
      strImprovements: string | null;
      strHomework: string | null;
    },
  ) {
    const objValues = {
      summary: dto.strSummary,
      strengths: dto.strStrengths,
      improvements: dto.strImprovements,
      homework: dto.strHomework,
      updatedAt: new Date(),
    };
    const [row] = await db
      .insert(sessionFeedback)
      .values({ bookingId: dto.strBookingId, coachId: dto.strCoachId, ...objValues })
      .onConflictDoUpdate({ target: sessionFeedback.bookingId, set: objValues })
      .returning();
    return row ?? null;
  },
  async findByBooking(db: DbExecutor, strBookingId: string) {
    const [row] = await db.select().from(sessionFeedback).where(eq(sessionFeedback.bookingId, strBookingId)).limit(1);
    return row ?? null;
  },
};

export const riotCacheRepository = {
  async get(db: DbExecutor, strKey: string) {
    const [row] = await db.select().from(riotCache).where(eq(riotCache.key, strKey)).limit(1);
    return row ?? null;
  },
  async set(db: DbExecutor, strKey: string, payload: unknown, dtFetchedAt: Date, dtExpiresAt: Date) {
    await db
      .insert(riotCache)
      .values({ key: strKey, payload, fetchedAt: dtFetchedAt, expiresAt: dtExpiresAt })
      .onConflictDoUpdate({ target: riotCache.key, set: { payload, fetchedAt: dtFetchedAt, expiresAt: dtExpiresAt } });
  },
  async deleteByPrefix(db: DbExecutor, strPrefix: string) {
    await db.delete(riotCache).where(sql`${riotCache.key} like ${`${strPrefix}%`}`);
  },
};

export const statSnapshotRepository = {
  async create(
    db: DbExecutor,
    dto: {
      strUserId: string;
      dtCapturedAt: Date;
      eTier: Tier | null;
      eDivision: Division | null;
      nLp: number | null;
      fKda: number | null;
      fWinRate: number | null;
      arrTopChampions: ChampionStat[];
    },
  ) {
    await db.insert(statSnapshots).values({
      userId: dto.strUserId,
      capturedAt: dto.dtCapturedAt,
      tier: dto.eTier,
      division: dto.eDivision,
      lp: dto.nLp,
      kda: dto.fKda,
      winRate: dto.fWinRate,
      topChampions: dto.arrTopChampions,
    });
  },
  async listByUser(db: DbExecutor, strUserId: string, nLimit = 60) {
    const arrRows = await db
      .select()
      .from(statSnapshots)
      .where(eq(statSnapshots.userId, strUserId))
      .orderBy(desc(statSnapshots.capturedAt))
      .limit(nLimit);
    return arrRows.reverse();
  },
  async latestForUser(db: DbExecutor, strUserId: string) {
    const [row] = await db
      .select()
      .from(statSnapshots)
      .where(eq(statSnapshots.userId, strUserId))
      .orderBy(desc(statSnapshots.capturedAt))
      .limit(1);
    return row ?? null;
  },
};

export const reviewRepository = {
  async listApproved(db: DbExecutor, nLimit = 6) {
    return db
      .select({ review: reviews, studentName: users.displayName })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.studentId))
      .where(eq(reviews.approved, true))
      .orderBy(desc(reviews.createdAt))
      .limit(nLimit);
  },
  async stats(db: DbExecutor) {
    const [row] = await db
      .select({ nCount: sql<number>`count(*)::int`, fAverage: sql<number>`coalesce(avg(${reviews.rating}), 0)::float` })
      .from(reviews)
      .where(eq(reviews.approved, true));
    return row ?? { nCount: 0, fAverage: 0 };
  },
};

export const emailOutboxRepository = {
  async enqueue(db: DbExecutor, dto: { strTo: string; eTemplate: EmailTemplate; strSubject: string; strHtml: string }) {
    const [row] = await db
      .insert(emailOutbox)
      .values({ toAddress: dto.strTo, template: dto.eTemplate, subject: dto.strSubject, html: dto.strHtml })
      .returning();
    if (!row) throw new Error('No se pudo encolar el correo.');
    return row;
  },
  async markSent(db: DbExecutor, strId: string) {
    await db.update(emailOutbox).set({ status: 'SENT', sentAt: new Date() }).where(eq(emailOutbox.id, strId));
  },
  async markFailed(db: DbExecutor, strId: string, strError: string) {
    await db.update(emailOutbox).set({ status: 'FAILED', error: strError.slice(0, 500) }).where(eq(emailOutbox.id, strId));
  },
  async listRecent(db: DbExecutor, nLimit = 50) {
    return db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(nLimit);
  },
  async listRecentForRecipient(db: DbExecutor, strToAddress: string, nLimit = 50) {
    return db.select().from(emailOutbox).where(eq(emailOutbox.toAddress, strToAddress)).orderBy(desc(emailOutbox.createdAt)).limit(nLimit);
  },
  async listByTemplate(db: DbExecutor, eTemplate: EmailTemplate) {
    return db.select().from(emailOutbox).where(eq(emailOutbox.template, eTemplate)).orderBy(asc(emailOutbox.createdAt));
  },
};

export const rateLimitRepository = {
  /**
   * Ventana fija persistente. Devuelve el conteo tras incrementar.
   * Persistir en BD evita depender de memoria en entornos serverless.
   */
  async hit(db: DbExecutor, strKey: string, nWindowSeconds: number, dtNow: Date): Promise<number> {
    const dtWindowStart = new Date(dtNow.getTime() - nWindowSeconds * 1000);
    const [row] = await db
      .insert(rateLimitBuckets)
      .values({ key: strKey, count: 1, windowStartsAt: dtNow })
      .onConflictDoUpdate({
        target: rateLimitBuckets.key,
        set: {
          count: sql`case when ${rateLimitBuckets.windowStartsAt} < ${dtWindowStart} then 1 else ${rateLimitBuckets.count} + 1 end`,
          windowStartsAt: sql`case when ${rateLimitBuckets.windowStartsAt} < ${dtWindowStart} then ${dtNow} else ${rateLimitBuckets.windowStartsAt} end`,
        },
      })
      .returning({ count: rateLimitBuckets.count });
    return row?.count ?? 1;
  },
  async purgeOlderThan(db: DbExecutor, dtCutoff: Date) {
    await db.delete(rateLimitBuckets).where(lt(rateLimitBuckets.windowStartsAt, dtCutoff));
  },
  async peek(db: DbExecutor, strKey: string, dtAfter: Date) {
    const [row] = await db
      .select()
      .from(rateLimitBuckets)
      .where(and(eq(rateLimitBuckets.key, strKey), gt(rateLimitBuckets.windowStartsAt, dtAfter)))
      .limit(1);
    return row ?? null;
  },
};
