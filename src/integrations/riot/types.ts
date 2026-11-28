import type { Division, Tier } from '@/domain/enums';

export interface RiotAccountDto {
  strPuuid: string;
  strGameName: string;
  strTagLine: string;
}

export interface RankedEntryDto {
  strQueue: string;
  eTier: Tier;
  eDivision: Division | null;
  nLp: number;
  nWins: number;
  nLosses: number;
}

export interface MatchSummaryDto {
  strMatchId: string;
  strPlayedAtUtc: string;
  strChampion: string;
  bWin: boolean;
  nKills: number;
  nDeaths: number;
  nAssists: number;
  nCs: number;
  nDurationSec: number;
  strRole: string;
  strQueue: string;
}

/**
 * Fuente de datos de juego. Implementaciones: HTTP real (Riot Games API) y mock determinista.
 * No incluye caché: eso lo agrega CachedRiotClient.
 */
export interface RiotDataSource {
  readonly bIsMock: boolean;
  getAccountByRiotId(strGameName: string, strTagLine: string, strRegion: string): Promise<RiotAccountDto | null>;
  getAccountByPuuid(strPuuid: string, strRegion: string): Promise<RiotAccountDto | null>;
  getRankedEntries(strPuuid: string, strPlatform: string): Promise<RankedEntryDto[]>;
  getRecentMatches(strPuuid: string, strRegion: string, nCount: number): Promise<MatchSummaryDto[]>;
}

/** Error transitorio del origen (429, 5xx, timeout, red). */
export class RiotTransientError extends Error {
  constructor(
    message: string,
    readonly nStatus?: number,
    readonly nRetryAfterMs?: number,
  ) {
    super(message);
    this.name = 'RiotTransientError';
  }
}
