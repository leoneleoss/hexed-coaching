import bcrypt from 'bcryptjs';
import { createPgliteDb, type Database } from '@/db/client';
import { availabilitySlots, coachProfiles, sessionTypes, users } from '@/db/schema';
import { DevOutboxEmailSender } from '@/integrations/email/email-sender';
import { createPaymentRegistry, getMockWebhookSecret } from '@/integrations/payments/registry';
import { MOCK_SIGNATURE_HEADER, signMockPayload, type MockWebhookBody } from '@/integrations/payments/mock-gateway';
import { CachedRiotClient, type RiotCacheStore } from '@/integrations/riot/cached-riot-client';
import { MockRiotDataSource } from '@/integrations/riot/mock-riot-data-source';
import type { RiotDataSource } from '@/integrations/riot/types';
import type { ReplayStorage } from '@/integrations/storage/replay-storage';
import { getEnv, resetEnvCache } from '@/lib/env';
import type { Clock } from '@/lib/time';
import { createServices } from '@/services/container';
import type { Actor, ServiceDeps } from '@/services/types';

export class FakeClock implements Clock {
  constructor(private dtCurrent: Date) {}
  now(): Date {
    return new Date(this.dtCurrent);
  }
  set(dtValue: Date): void {
    this.dtCurrent = new Date(dtValue);
  }
  advanceMinutes(nMinutes: number): void {
    this.dtCurrent = new Date(this.dtCurrent.getTime() + nMinutes * 60_000);
  }
}

export function createMemoryCacheStore(): RiotCacheStore & { mapData: Map<string, { payload: unknown; fetchedAt: Date; expiresAt: Date }> } {
  const mapData = new Map<string, { payload: unknown; fetchedAt: Date; expiresAt: Date }>();
  return {
    mapData,
    async get(strKey) {
      return mapData.get(strKey) ?? null;
    },
    async set(strKey, payload, fetchedAt, expiresAt) {
      mapData.set(strKey, { payload, fetchedAt, expiresAt });
    },
  };
}

export const memoryStorage: ReplayStorage = {
  strName: 'memory',
  async save(strName) {
    return { strKey: `mem-${strName}`, strUrl: `memory://${strName}` };
  },
};

export const TEST_NOW = new Date('2026-12-01T15:00:00.000Z');

export async function createTestContext(objOptions: { riotSource?: RiotDataSource } = {}) {
  resetEnvCache();
  const { db, close } = await createPgliteDb('memory://');
  const clock = new FakeClock(TEST_NOW);
  const deps: ServiceDeps = {
    db,
    clock,
    payments: createPaymentRegistry(getEnv()),
    riot: new CachedRiotClient(objOptions.riotSource ?? new MockRiotDataSource(() => clock.now()), createMemoryCacheStore(), clock),
    email: new DevOutboxEmailSender(),
    storage: memoryStorage,
    strAppUrl: 'http://localhost:3000',
    strRiotPlatform: 'la1',
    strRiotRegion: 'americas',
    strCurrency: 'USD',
  };
  const services = createServices(deps, { nBcryptCost: 4 });
  return { db, clock, deps, services, close };
}

export type TestContext = Awaited<ReturnType<typeof createTestContext>>;

/** Datos mínimos: coach, tres tipos de sesión y slots de 90 min en días futuros. */
export async function seedBasics(db: Database, dtNow: Date) {
  const strHash = await bcrypt.hash('Coach12345!', 4);
  const [objCoach] = await db
    .insert(users)
    .values({ email: 'coach@hexed.test', passwordHash: strHash, role: 'COACH_ADMIN', displayName: 'Hexed', timezone: 'America/Mexico_City' })
    .returning();
  if (!objCoach) throw new Error('seed coach');
  await db.insert(coachProfiles).values({
    userId: objCoach.id,
    handle: 'Hexed',
    headlineEs: 'Coach Challenger',
    headlineEn: 'Challenger coach',
    bioEs: 'Bio',
    bioEn: 'Bio',
    peakRank: 'Challenger',
    yearsChallenger: 3,
  });
  const arrTypes = await db
    .insert(sessionTypes)
    .values([
      { slug: 'vod', kind: 'VOD_REVIEW', nameEs: 'Revisión de VOD', nameEn: 'VOD review', descriptionEs: 'd', descriptionEn: 'd', durationMinutes: 60, priceAmount: 2500, sortOrder: 1 },
      { slug: 'live', kind: 'LIVE_COACHING', nameEs: 'Coaching en vivo', nameEn: 'Live coaching', descriptionEs: 'd', descriptionEn: 'd', durationMinutes: 90, priceAmount: 4000, sortOrder: 2 },
      { slug: 'plan', kind: 'RANK_CLIMB_PLAN', nameEs: 'Plan de ascenso', nameEn: 'Climb plan', descriptionEs: 'd', descriptionEn: 'd', durationMinutes: 60, priceAmount: 13000, sessionsIncluded: 4, sortOrder: 3 },
    ])
    .returning();
  const objByKind = Object.fromEntries(arrTypes.map((t) => [t.kind, t])) as Record<'VOD_REVIEW' | 'LIVE_COACHING' | 'RANK_CLIMB_PLAN', (typeof arrTypes)[number]>;
  // Slots: días +1..+5 a las 20:00 UTC y 22:00 UTC, de 90 minutos.
  const arrSlotValues = [];
  for (let nDay = 1; nDay <= 5; nDay++) {
    for (const nHour of [20, 22]) {
      const dtStart = new Date(Date.UTC(dtNow.getUTCFullYear(), dtNow.getUTCMonth(), dtNow.getUTCDate() + nDay, nHour));
      arrSlotValues.push({ coachId: objCoach.id, startUtc: dtStart, endUtc: new Date(dtStart.getTime() + 90 * 60_000) });
    }
  }
  const arrSlots = await db.insert(availabilitySlots).values(arrSlotValues).returning();
  arrSlots.sort((a, b) => a.startUtc.getTime() - b.startUtc.getTime());
  return { objCoach, objByKind, arrSlots, objCoachActor: { strUserId: objCoach.id, eRole: 'COACH_ADMIN' } as Actor };
}

export async function createStudent(ctx: TestContext, strEmail = 'alumno@hexed.test') {
  const objUser = await ctx.services.auth.register({
    strEmail,
    strPassword: 'Password123',
    strDisplayName: 'Alumno Prueba',
    eLocale: 'es',
    strTimezone: 'America/New_York',
    strClientKey: `test-${strEmail}`,
  });
  return { objUser, objActor: { strUserId: objUser.id, eRole: 'STUDENT' } as Actor };
}

/** Simula el webhook firmado que envía la página de checkout mock. */
export async function sendMockWebhook(ctx: TestContext, eProvider: 'STRIPE' | 'PAYPAL' | 'MERCADO_PAGO', objBody: MockWebhookBody) {
  const strRaw = JSON.stringify(objBody);
  return ctx.services.payments.handleWebhook(eProvider, {
    strRawBody: strRaw,
    objHeaders: { [MOCK_SIGNATURE_HEADER]: signMockPayload(strRaw, getMockWebhookSecret()) },
    objQuery: {},
  });
}
