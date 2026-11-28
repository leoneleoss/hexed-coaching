import { RiotUnavailableError } from '@/domain/errors';
import type { Clock } from '@/lib/time';
import { RiotTransientError, type MatchSummaryDto, type RankedEntryDto, type RiotAccountDto, type RiotDataSource } from './types';

export interface RiotCacheStore {
  get(strKey: string): Promise<{ payload: unknown; fetchedAt: Date; expiresAt: Date } | null>;
  set(strKey: string, payload: unknown, dtFetchedAt: Date, dtExpiresAt: Date): Promise<void>;
}

export interface CachedResult<T> {
  data: T;
  bIsStale: boolean;
  dtFetchedAtUtc: Date;
}

/** TTL por tipo de dato (segundos). */
export const RIOT_CACHE_TTL = {
  account: 24 * 3600,
  ranked: 10 * 60,
  matches: 30 * 60,
} as const;

/**
 * Envoltura con caché persistente y degradación elegante (HC-SRS-PERF-01, TRUST-01):
 * 1) caché vigente → se devuelve sin llamar a Riot;
 * 2) caché vencida o ausente → se consulta Riot y se refresca;
 * 3) Riot falla → se devuelve la última copia marcada `bIsStale`, o RiotUnavailableError si no hay copia.
 */
export class CachedRiotClient {
  private readonly mapInFlight = new Map<string, Promise<unknown>>();

  constructor(
    private readonly objSource: RiotDataSource,
    private readonly objStore: RiotCacheStore,
    private readonly objClock: Clock,
  ) {}

  get bIsMock(): boolean {
    return this.objSource.bIsMock;
  }

  private async withCache<T>(strKey: string, nTtlSeconds: number, fnLoad: () => Promise<T>, bForceRefresh = false): Promise<CachedResult<T>> {
    const dtNow = this.objClock.now();
    const objCached = await this.objStore.get(strKey);
    if (objCached && !bForceRefresh && objCached.expiresAt > dtNow) {
      return { data: objCached.payload as T, bIsStale: false, dtFetchedAtUtc: objCached.fetchedAt };
    }
    try {
      // Deduplica solicitudes concurrentes a la misma clave.
      let objPromise = this.mapInFlight.get(strKey) as Promise<T> | undefined;
      if (!objPromise) {
        objPromise = fnLoad();
        this.mapInFlight.set(strKey, objPromise);
      }
      const data = await objPromise.finally(() => this.mapInFlight.delete(strKey));
      await this.objStore.set(strKey, data, dtNow, new Date(dtNow.getTime() + nTtlSeconds * 1000));
      return { data, bIsStale: false, dtFetchedAtUtc: dtNow };
    } catch (err) {
      if (!(err instanceof RiotTransientError)) throw err;
      if (objCached) return { data: objCached.payload as T, bIsStale: true, dtFetchedAtUtc: objCached.fetchedAt };
      throw new RiotUnavailableError();
    }
  }

  async getAccountByRiotId(strGameName: string, strTagLine: string, strRegion: string): Promise<CachedResult<RiotAccountDto | null>> {
    const strKey = `account:${strRegion}:${strGameName.toLowerCase()}#${strTagLine.toLowerCase()}`;
    return this.withCache(strKey, RIOT_CACHE_TTL.account, () => this.objSource.getAccountByRiotId(strGameName, strTagLine, strRegion));
  }

  async getRankedEntries(strPuuid: string, strPlatform: string, bForceRefresh = false): Promise<CachedResult<RankedEntryDto[]>> {
    return this.withCache(
      `ranked:${strPlatform}:${strPuuid}`,
      RIOT_CACHE_TTL.ranked,
      () => this.objSource.getRankedEntries(strPuuid, strPlatform),
      bForceRefresh,
    );
  }

  async getRecentMatches(strPuuid: string, strRegion: string, nCount = 10, bForceRefresh = false): Promise<CachedResult<MatchSummaryDto[]>> {
    return this.withCache(
      `matches:${strRegion}:${strPuuid}:${nCount}`,
      RIOT_CACHE_TTL.matches,
      () => this.objSource.getRecentMatches(strPuuid, strRegion, nCount),
      bForceRefresh,
    );
  }
}

/** Agrega campeones más jugados a partir del historial (HC-SRS-PR-04). */
export function summarizeChampions(arrMatches: MatchSummaryDto[], nTop = 5) {
  const mapStats = new Map<string, { nGames: number; nWins: number; nKills: number; nDeaths: number; nAssists: number }>();
  for (const objMatch of arrMatches) {
    const objStat = mapStats.get(objMatch.strChampion) ?? { nGames: 0, nWins: 0, nKills: 0, nDeaths: 0, nAssists: 0 };
    objStat.nGames++;
    if (objMatch.bWin) objStat.nWins++;
    objStat.nKills += objMatch.nKills;
    objStat.nDeaths += objMatch.nDeaths;
    objStat.nAssists += objMatch.nAssists;
    mapStats.set(objMatch.strChampion, objStat);
  }
  return [...mapStats.entries()]
    .map(([strChampion, s]) => ({
      strChampion,
      nGames: s.nGames,
      nWins: s.nWins,
      fKda: Number(((s.nKills + s.nAssists) / Math.max(1, s.nDeaths)).toFixed(2)),
    }))
    .sort((a, b) => b.nGames - a.nGames || b.nWins - a.nWins)
    .slice(0, nTop);
}

export function computeKda(arrMatches: MatchSummaryDto[]): number | null {
  if (arrMatches.length === 0) return null;
  const nKa = arrMatches.reduce((n, m) => n + m.nKills + m.nAssists, 0);
  const nDeaths = arrMatches.reduce((n, m) => n + m.nDeaths, 0);
  return Number((nKa / Math.max(1, nDeaths)).toFixed(2));
}
