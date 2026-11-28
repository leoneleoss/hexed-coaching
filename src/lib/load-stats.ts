import 'server-only';
import { isDomainError } from '@/domain/errors';
import type { Services } from '@/services/container';
import type { StudentGameStats } from '@/services/riot-stats-service';

/** Carga estadísticas sin romper la página si la Riot API está caída (HC-SRS-TRUST-01). */
export async function loadStudentStats(services: Services, strStudentId: string): Promise<{ objStats: StudentGameStats | null; bRiotDown: boolean }> {
  try {
    return { objStats: await services.riotStats.getStudentStats(strStudentId), bRiotDown: false };
  } catch (err) {
    if (isDomainError(err) && err.code === 'RIOT_UNAVAILABLE') return { objStats: null, bRiotDown: true };
    throw err;
  }
}
