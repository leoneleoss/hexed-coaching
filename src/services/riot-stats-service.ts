import type { Division, Tier } from '@/domain/enums';
import { DomainError, NotFoundError } from '@/domain/errors';
import { computeKda, summarizeChampions } from '@/integrations/riot/cached-riot-client';
import type { MatchSummaryDto, RankedEntryDto } from '@/integrations/riot/types';
import { riotAccountRepository, userRepository } from '@/repositories/user-repository';
import { statSnapshotRepository } from '@/repositories/misc-repository';
import type { ServiceDeps } from './types';

export interface StudentGameStats {
  objAccount: { strGameName: string; strTagLine: string; strPuuid: string; strPlatform: string } | null;
  objSoloQueue: RankedEntryDto | null;
  arrRecentMatches: MatchSummaryDto[];
  arrTopChampions: ReturnType<typeof summarizeChampions>;
  fKda: number | null;
  fWinRate: number | null;
  bIsStale: boolean;
  dtFetchedAtUtc: Date | null;
  bIsMockData: boolean;
}

const SNAPSHOT_MIN_INTERVAL_MS = 12 * 3600_000;

/**
 * Estadísticas de juego del alumno vía Riot API (HC-SRS-PR-01/03/04, DASHC-04).
 * Con caché + degradación elegante: si Riot no responde se sirve la última copia (bIsStale).
 */
export function createRiotStatsService(deps: ServiceDeps) {
  return {
    async getStudentStats(strStudentId: string, bForceRefresh = false): Promise<StudentGameStats> {
      const objRiot = await riotAccountRepository.findByUser(deps.db, strStudentId);
      if (!objRiot) {
        return {
          objAccount: null,
          objSoloQueue: null,
          arrRecentMatches: [],
          arrTopChampions: [],
          fKda: null,
          fWinRate: null,
          bIsStale: false,
          dtFetchedAtUtc: null,
          bIsMockData: deps.riot.bIsMock,
        };
      }
      const [objRanked, objMatches] = await Promise.all([
        deps.riot.getRankedEntries(objRiot.puuid, objRiot.platform, bForceRefresh),
        deps.riot.getRecentMatches(objRiot.puuid, objRiot.region, 10, bForceRefresh),
      ]);
      const objSolo = objRanked.data.find((e) => e.strQueue === 'RANKED_SOLO_5x5') ?? objRanked.data[0] ?? null;
      const arrMatches = objMatches.data;
      const fKda = computeKda(arrMatches);
      const fWinRate = arrMatches.length ? arrMatches.filter((m) => m.bWin).length / arrMatches.length : null;
      const arrTop = summarizeChampions(arrMatches);

      if (!objRanked.bIsStale && objSolo) {
        await this.persistRankAndSnapshot(strStudentId, objSolo.eTier, objSolo.eDivision, objSolo.nLp, fKda, fWinRate, arrTop);
      }

      return {
        objAccount: { strGameName: objRiot.gameName, strTagLine: objRiot.tagLine, strPuuid: objRiot.puuid, strPlatform: objRiot.platform },
        objSoloQueue: objSolo,
        arrRecentMatches: arrMatches,
        arrTopChampions: arrTop,
        fKda,
        fWinRate,
        bIsStale: objRanked.bIsStale || objMatches.bIsStale,
        dtFetchedAtUtc: objRanked.dtFetchedAtUtc,
        bIsMockData: deps.riot.bIsMock,
      };
    },

    /** Actualiza el rango cacheado en el perfil y guarda un snapshot para la evolución histórica. */
    async persistRankAndSnapshot(
      strStudentId: string,
      eTier: Tier,
      eDivision: Division | null,
      nLp: number,
      fKda: number | null,
      fWinRate: number | null,
      arrTop: ReturnType<typeof summarizeChampions>,
    ) {
      const dtNow = deps.clock.now();
      await userRepository.upsertStudentProfile(deps.db, strStudentId, {
        eCurrentTier: eTier,
        eCurrentDivision: eDivision,
        nCurrentLp: nLp,
        dtRankSyncedAt: dtNow,
      });
      const objLast = await statSnapshotRepository.latestForUser(deps.db, strStudentId);
      if (!objLast || dtNow.getTime() - objLast.capturedAt.getTime() >= SNAPSHOT_MIN_INTERVAL_MS) {
        await statSnapshotRepository.create(deps.db, {
          strUserId: strStudentId,
          dtCapturedAt: dtNow,
          eTier,
          eDivision,
          nLp,
          fKda,
          fWinRate,
          arrTopChampions: arrTop,
        });
      }
    },

    /** Resuelve un Riot ID a PUUID (vinculación sin RSO). */
    async resolveRiotId(strGameName: string, strTagLine: string) {
      const objResult = await deps.riot.getAccountByRiotId(strGameName.trim(), strTagLine.trim().replace(/^#/, ''), deps.strRiotRegion);
      if (!objResult.data) throw new DomainError('RIOT_ACCOUNT_NOT_FOUND', 'No encontramos esa cuenta de Riot. Revisa el nombre y la etiqueta.');
      return objResult.data;
    },

    async getProgress(strStudentId: string) {
      if (!(await userRepository.findById(deps.db, strStudentId))) throw new NotFoundError('Alumno', strStudentId);
      return statSnapshotRepository.listByUser(deps.db, strStudentId);
    },
  };
}

export type RiotStatsService = ReturnType<typeof createRiotStatsService>;
