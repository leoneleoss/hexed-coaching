import type { Database } from '@/db/client';
import type { UserRole } from '@/domain/enums';
import { ForbiddenError, UnauthenticatedError } from '@/domain/errors';
import type { EmailSender } from '@/integrations/email/email-sender';
import type { PaymentGatewayRegistry } from '@/integrations/payments/registry';
import type { CachedRiotClient } from '@/integrations/riot/cached-riot-client';
import type { ReplayStorage } from '@/integrations/storage/replay-storage';
import type { Clock } from '@/lib/time';

/** Dependencias inyectadas a los casos de uso (permite pruebas sin red ni BD real). */
export interface ServiceDeps {
  db: Database;
  clock: Clock;
  payments: PaymentGatewayRegistry;
  riot: CachedRiotClient;
  email: EmailSender;
  storage: ReplayStorage;
  strAppUrl: string;
  strRiotPlatform: string;
  strRiotRegion: string;
  strCurrency: string;
}

/** Identidad autenticada que ejecuta un caso de uso. */
export interface Actor {
  strUserId: string;
  eRole: UserRole;
}

export function assertAuthenticated(objActor: Actor | null | undefined): asserts objActor is Actor {
  if (!objActor) throw new UnauthenticatedError();
}

/** RBAC a nivel de caso de uso (HC-SRS-ATH-06): defensa en profundidad además del proxy. */
export function assertRole(objActor: Actor | null | undefined, eRole: UserRole): asserts objActor is Actor {
  assertAuthenticated(objActor);
  if (objActor.eRole !== eRole) throw new ForbiddenError();
}
