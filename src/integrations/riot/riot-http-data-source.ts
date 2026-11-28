import { DIVISIONS, TIERS, type Division, type Tier } from '@/domain/enums';
import { RateLimitExceededError, RIOT_DEV_KEY_WINDOWS, SlidingWindowRateLimiter, type LimiterClock, realLimiterClock } from './rate-limiter';
import { RiotTransientError, type MatchSummaryDto, type RankedEntryDto, type RiotAccountDto, type RiotDataSource } from './types';

export interface RiotHttpOptions {
  strApiKey: string;
  fnFetch?: typeof fetch;
  nRequestTimeoutMs?: number;
  nMaxRetries?: number;
  objLimiter?: SlidingWindowRateLimiter;
  objClock?: LimiterClock;
}

interface RiotParticipant {
  puuid: string;
  championName: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  totalMinionsKilled: number;
  neutralMinionsKilled: number;
  teamPosition: string;
}

interface RiotMatch {
  metadata: { matchId: string };
  info: { gameStartTimestamp: number; gameDuration: number; queueId: number; participants: RiotParticipant[] };
}

const QUEUE_NAMES: Record<number, string> = { 420: 'RANKED_SOLO', 440: 'RANKED_FLEX', 400: 'NORMAL_DRAFT', 450: 'ARAM' };

/**
 * Cliente HTTP de la Riot Games API con limitador de tasa, timeout y reintentos
 * respetando `Retry-After` (mitigación del riesgo "Dependencia de la Riot Games API").
 */
export class RiotHttpDataSource implements RiotDataSource {
  readonly bIsMock = false;
  private readonly fnFetch: typeof fetch;
  private readonly nTimeoutMs: number;
  private readonly nMaxRetries: number;
  private readonly objLimiter: SlidingWindowRateLimiter;
  private readonly objClock: LimiterClock;

  constructor(private readonly objOptions: RiotHttpOptions) {
    this.fnFetch = objOptions.fnFetch ?? fetch;
    this.nTimeoutMs = objOptions.nRequestTimeoutMs ?? 2500;
    this.nMaxRetries = objOptions.nMaxRetries ?? 1;
    this.objClock = objOptions.objClock ?? realLimiterClock;
    this.objLimiter = objOptions.objLimiter ?? new SlidingWindowRateLimiter(RIOT_DEV_KEY_WINDOWS, 1500, this.objClock);
  }

  /** GET JSON; devuelve null en 404. Lanza RiotTransientError ante fallos recuperables. */
  async getJson<T>(strUrl: string): Promise<T | null> {
    let nAttempt = 0;
    for (;;) {
      try {
        await this.objLimiter.acquire();
      } catch (err) {
        if (err instanceof RateLimitExceededError) throw new RiotTransientError('Rate limit local', 429, err.nWaitMs);
        throw err;
      }
      const objAbort = new AbortController();
      const objTimer = setTimeout(() => objAbort.abort(), this.nTimeoutMs);
      let objRes: Response;
      try {
        objRes = await this.fnFetch(strUrl, {
          headers: { 'X-Riot-Token': this.objOptions.strApiKey, Accept: 'application/json' },
          signal: objAbort.signal,
          cache: 'no-store',
        });
      } catch (err) {
        clearTimeout(objTimer);
        const bIsAbort = (err as Error).name === 'AbortError';
        if (nAttempt < this.nMaxRetries && !bIsAbort) {
          nAttempt++;
          await this.objClock.sleep(200 * nAttempt);
          continue;
        }
        throw new RiotTransientError(bIsAbort ? 'Timeout consultando Riot API' : `Error de red: ${(err as Error).message}`);
      }
      clearTimeout(objTimer);

      if (objRes.status === 404) return null;
      if (objRes.ok) return (await objRes.json()) as T;

      if (objRes.status === 429 || objRes.status >= 500) {
        const nRetryAfterMs = Number(objRes.headers.get('retry-after') ?? '1') * 1000;
        if (objRes.status === 429) this.objLimiter.penalize(nRetryAfterMs);
        if (nAttempt < this.nMaxRetries && nRetryAfterMs <= 1000) {
          nAttempt++;
          await this.objClock.sleep(Math.max(nRetryAfterMs, 200 * nAttempt));
          continue;
        }
        throw new RiotTransientError(`Riot API respondió ${objRes.status}`, objRes.status, nRetryAfterMs);
      }
      // 400/401/403: error de configuración (p. ej. API key expirada); no se reintenta.
      throw new RiotTransientError(`Riot API rechazó la solicitud (${objRes.status})`, objRes.status);
    }
  }

  async getAccountByRiotId(strGameName: string, strTagLine: string, strRegion: string): Promise<RiotAccountDto | null> {
    const objJson = await this.getJson<{ puuid: string; gameName: string; tagLine: string }>(
      `https://${strRegion}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(strGameName)}/${encodeURIComponent(strTagLine)}`,
    );
    return objJson ? { strPuuid: objJson.puuid, strGameName: objJson.gameName, strTagLine: objJson.tagLine } : null;
  }

  async getAccountByPuuid(strPuuid: string, strRegion: string): Promise<RiotAccountDto | null> {
    const objJson = await this.getJson<{ puuid: string; gameName: string; tagLine: string }>(
      `https://${strRegion}.api.riotgames.com/riot/account/v1/accounts/by-puuid/${encodeURIComponent(strPuuid)}`,
    );
    return objJson ? { strPuuid: objJson.puuid, strGameName: objJson.gameName, strTagLine: objJson.tagLine } : null;
  }

  async getRankedEntries(strPuuid: string, strPlatform: string): Promise<RankedEntryDto[]> {
    const arrJson =
      (await this.getJson<{ queueType: string; tier: string; rank: string; leaguePoints: number; wins: number; losses: number }[]>(
        `https://${strPlatform}.api.riotgames.com/lol/league/v4/entries/by-puuid/${encodeURIComponent(strPuuid)}`,
      )) ?? [];
    return arrJson
      .filter((e) => (TIERS as readonly string[]).includes(e.tier))
      .map((e) => ({
        strQueue: e.queueType,
        eTier: e.tier as Tier,
        eDivision: (DIVISIONS as readonly string[]).includes(e.rank) ? (e.rank as Division) : null,
        nLp: e.leaguePoints,
        nWins: e.wins,
        nLosses: e.losses,
      }));
  }

  async getRecentMatches(strPuuid: string, strRegion: string, nCount: number): Promise<MatchSummaryDto[]> {
    const arrIds =
      (await this.getJson<string[]>(
        `https://${strRegion}.api.riotgames.com/lol/match/v5/matches/by-puuid/${encodeURIComponent(strPuuid)}/ids?count=${nCount}`,
      )) ?? [];
    const arrMatches: MatchSummaryDto[] = [];
    for (const strMatchId of arrIds) {
      const objMatch = await this.getJson<RiotMatch>(`https://${strRegion}.api.riotgames.com/lol/match/v5/matches/${strMatchId}`);
      const objMe = objMatch?.info.participants.find((p) => p.puuid === strPuuid);
      if (!objMatch || !objMe) continue;
      arrMatches.push({
        strMatchId,
        strPlayedAtUtc: new Date(objMatch.info.gameStartTimestamp).toISOString(),
        strChampion: objMe.championName,
        bWin: objMe.win,
        nKills: objMe.kills,
        nDeaths: objMe.deaths,
        nAssists: objMe.assists,
        nCs: objMe.totalMinionsKilled + objMe.neutralMinionsKilled,
        nDurationSec: objMatch.info.gameDuration,
        strRole: objMe.teamPosition || 'UNKNOWN',
        strQueue: QUEUE_NAMES[objMatch.info.queueId] ?? `QUEUE_${objMatch.info.queueId}`,
      });
    }
    return arrMatches;
  }
}
