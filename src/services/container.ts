import os from 'node:os';
import path from 'node:path';
import type { Database } from '@/db/client';
import { getDb } from '@/db/client';
import { DevOutboxEmailSender, ResendEmailSender } from '@/integrations/email/email-sender';
import { createPaymentRegistry } from '@/integrations/payments/registry';
import { CachedRiotClient, type RiotCacheStore } from '@/integrations/riot/cached-riot-client';
import { MockRiotDataSource } from '@/integrations/riot/mock-riot-data-source';
import { RiotHttpDataSource } from '@/integrations/riot/riot-http-data-source';
import { LocalDiskReplayStorage, VercelBlobReplayStorage } from '@/integrations/storage/replay-storage';
import { riotCacheRepository } from '@/repositories/misc-repository';
import { getEnv } from '@/lib/env';
import { systemClock } from '@/lib/time';
import { createAuthService } from './auth-service';
import { createAvailabilityService } from './availability-service';
import { createBookingService } from './booking-service';
import { createCatalogService } from './catalog-service';
import { createCoachDashboardService } from './coach-dashboard-service';
import { createNotificationService } from './notification-service';
import { createPaymentService } from './payment-service';
import { createProfileService } from './profile-service';
import { createReceiptService } from './receipt-service';
import { createRefundService } from './refund-service';
import { createRiotStatsService } from './riot-stats-service';
import type { ServiceDeps } from './types';

export function createDbRiotCacheStore(db: Database): RiotCacheStore {
  return {
    get: (strKey) => riotCacheRepository.get(db, strKey),
    set: (strKey, payload, dtFetchedAt, dtExpiresAt) => riotCacheRepository.set(db, strKey, payload, dtFetchedAt, dtExpiresAt),
  };
}

/** Composición de casos de uso a partir de dependencias explícitas (usado por la app y las pruebas). */
export function createServices(deps: ServiceDeps, objOptions: { nBcryptCost?: number } = {}) {
  const notifications = createNotificationService(deps);
  const riotStats = createRiotStatsService(deps);
  const refunds = createRefundService(deps, notifications);
  const payments = createPaymentService(deps, notifications, (strPaymentId, strReason) => refunds.autoRefundPayment(strPaymentId, strReason));
  const bookings = createBookingService(deps, notifications, (objActor, strBookingId, strReason) =>
    refunds.refundBooking(objActor, strBookingId, strReason),
  );
  return {
    deps,
    notifications,
    auth: createAuthService(deps, notifications, objOptions.nBcryptCost),
    profile: createProfileService(deps, riotStats),
    riotStats,
    catalog: createCatalogService(deps),
    availability: createAvailabilityService(deps),
    bookings,
    payments,
    refunds,
    receipts: createReceiptService(deps),
    coach: createCoachDashboardService(deps, notifications, riotStats),
  };
}

export type Services = ReturnType<typeof createServices>;

/** Dependencias de producción/desarrollo a partir del entorno. */
export async function createDefaultDeps(): Promise<ServiceDeps> {
  const env = getEnv();
  const db = await getDb();
  const objSource = env.RIOT_API_KEY ? new RiotHttpDataSource({ strApiKey: env.RIOT_API_KEY }) : new MockRiotDataSource();
  return {
    db,
    clock: systemClock,
    payments: createPaymentRegistry(env),
    riot: new CachedRiotClient(objSource, createDbRiotCacheStore(db), systemClock),
    email: env.RESEND_API_KEY ? new ResendEmailSender(env.RESEND_API_KEY, env.EMAIL_FROM) : new DevOutboxEmailSender(),
    // En Vercel el disco del proyecto es de solo lectura: sin Blob se usa /tmp (efímero, solo para demos).
    storage: env.BLOB_READ_WRITE_TOKEN
      ? new VercelBlobReplayStorage(env.BLOB_READ_WRITE_TOKEN)
      : new LocalDiskReplayStorage(process.env.VERCEL ? path.join(os.tmpdir(), 'hexed-uploads') : undefined),
    strAppUrl: env.APP_URL.replace(/\/$/, ''),
    strRiotPlatform: env.RIOT_DEFAULT_PLATFORM,
    strRiotRegion: env.RIOT_DEFAULT_REGION,
    strCurrency: env.DEFAULT_CURRENCY,
  };
}

const objGlobal = globalThis as unknown as { __hexedServices?: Promise<Services> };

export function getServices(): Promise<Services> {
  if (!objGlobal.__hexedServices) {
    objGlobal.__hexedServices = createDefaultDeps().then((deps) => createServices(deps));
    objGlobal.__hexedServices.catch(() => {
      objGlobal.__hexedServices = undefined;
    });
  }
  return objGlobal.__hexedServices;
}
