import { describe, expect, it, vi } from 'vitest';
import { CachedRiotClient, computeKda, summarizeChampions } from '@/integrations/riot/cached-riot-client';
import { MockRiotDataSource } from '@/integrations/riot/mock-riot-data-source';
import { RateLimitExceededError, SlidingWindowRateLimiter, type LimiterClock } from '@/integrations/riot/rate-limiter';
import { RiotHttpDataSource } from '@/integrations/riot/riot-http-data-source';
import { RiotTransientError, type MatchSummaryDto, type RiotDataSource } from '@/integrations/riot/types';
import { createMemoryCacheStore, FakeClock } from '../helpers/test-context';

/** Mitigación del riesgo "Dependencia de la Riot Games API" (HC-SRS-PERF-01, TRUST-01). */
function fakeClockLimiter(): LimiterClock & { nNow: number; arrSleeps: number[] } {
  const objClock = {
    nNow: 0,
    arrSleeps: [] as number[],
    nowMs: () => objClock.nNow,
    sleep: async (nMs: number) => {
      objClock.arrSleeps.push(nMs);
      objClock.nNow += nMs;
    },
  };
  return objClock;
}

function sourceWith(fnRanked: RiotDataSource['getRankedEntries']): RiotDataSource {
  const objMock = new MockRiotDataSource();
  return {
    bIsMock: true,
    getAccountByRiotId: objMock.getAccountByRiotId.bind(objMock),
    getAccountByPuuid: objMock.getAccountByPuuid.bind(objMock),
    getRankedEntries: fnRanked,
    getRecentMatches: objMock.getRecentMatches.bind(objMock),
  };
}

const RANKED = [{ strQueue: 'RANKED_SOLO_5x5', eTier: 'GOLD' as const, eDivision: 'II' as const, nLp: 40, nWins: 10, nLosses: 9 }];

describe('CachedRiotClient', () => {
  it('sirve desde caché mientras está vigente (no llama a Riot)', async () => {
    const fnRanked = vi.fn().mockResolvedValue(RANKED);
    const objClock = new FakeClock(new Date('2026-12-01T00:00:00Z'));
    const objClient = new CachedRiotClient(sourceWith(fnRanked), createMemoryCacheStore(), objClock);
    await objClient.getRankedEntries('p1', 'la1');
    objClock.advanceMinutes(5);
    const objSecond = await objClient.getRankedEntries('p1', 'la1');
    expect(fnRanked).toHaveBeenCalledTimes(1);
    expect(objSecond.bIsStale).toBe(false);
  });

  it('refresca al vencer el TTL (10 min para ranked)', async () => {
    const fnRanked = vi.fn().mockResolvedValue(RANKED);
    const objClock = new FakeClock(new Date('2026-12-01T00:00:00Z'));
    const objClient = new CachedRiotClient(sourceWith(fnRanked), createMemoryCacheStore(), objClock);
    await objClient.getRankedEntries('p1', 'la1');
    objClock.advanceMinutes(11);
    await objClient.getRankedEntries('p1', 'la1');
    expect(fnRanked).toHaveBeenCalledTimes(2);
  });

  it('si Riot falla devuelve la última copia marcada como desactualizada', async () => {
    const fnRanked = vi.fn().mockResolvedValueOnce(RANKED).mockRejectedValue(new RiotTransientError('503', 503));
    const objClock = new FakeClock(new Date('2026-12-01T00:00:00Z'));
    const objClient = new CachedRiotClient(sourceWith(fnRanked), createMemoryCacheStore(), objClock);
    await objClient.getRankedEntries('p1', 'la1');
    objClock.advanceMinutes(30);
    const objResult = await objClient.getRankedEntries('p1', 'la1');
    expect(objResult.bIsStale).toBe(true);
    expect(objResult.data[0]!.eTier).toBe('GOLD');
  });

  it('sin copia en caché lanza RiotUnavailableError (la UI muestra error + Reintentar)', async () => {
    const objClient = new CachedRiotClient(
      sourceWith(vi.fn().mockRejectedValue(new RiotTransientError('timeout'))),
      createMemoryCacheStore(),
      new FakeClock(new Date()),
    );
    await expect(objClient.getRankedEntries('p1', 'la1')).rejects.toMatchObject({ code: 'RIOT_UNAVAILABLE' });
  });

  it('forzar refresco ignora la caché vigente', async () => {
    const fnRanked = vi.fn().mockResolvedValue(RANKED);
    const objClient = new CachedRiotClient(sourceWith(fnRanked), createMemoryCacheStore(), new FakeClock(new Date()));
    await objClient.getRankedEntries('p1', 'la1');
    await objClient.getRankedEntries('p1', 'la1', true);
    expect(fnRanked).toHaveBeenCalledTimes(2);
  });

  it('deduplica solicitudes concurrentes a la misma clave', async () => {
    let fnResolve!: (v: typeof RANKED) => void;
    const fnRanked = vi.fn().mockReturnValue(new Promise((r) => (fnResolve = r)));
    const objClient = new CachedRiotClient(sourceWith(fnRanked), createMemoryCacheStore(), new FakeClock(new Date()));
    const arrPending = [objClient.getRankedEntries('p1', 'la1'), objClient.getRankedEntries('p1', 'la1')];
    await new Promise((r) => setTimeout(r, 0));
    fnResolve(RANKED);
    await Promise.all(arrPending);
    expect(fnRanked).toHaveBeenCalledTimes(1);
  });
});

describe('SlidingWindowRateLimiter', () => {
  it('espera cuando se agota la ventana corta', async () => {
    const objClock = fakeClockLimiter();
    const objLimiter = new SlidingWindowRateLimiter([{ nLimit: 2, nWindowMs: 1000 }], 5000, objClock);
    await objLimiter.acquire();
    await objLimiter.acquire();
    await objLimiter.acquire();
    expect(objClock.arrSleeps).toEqual([1000]);
  });

  it('falla rápido si la espera supera el máximo (para usar la caché)', async () => {
    const objClock = fakeClockLimiter();
    const objLimiter = new SlidingWindowRateLimiter([{ nLimit: 1, nWindowMs: 120_000 }], 1500, objClock);
    await objLimiter.acquire();
    await expect(objLimiter.acquire()).rejects.toBeInstanceOf(RateLimitExceededError);
  });
});

describe('RiotHttpDataSource', () => {
  const fnJson = (objBody: unknown, nStatus = 200, objHeaders: Record<string, string> = {}) =>
    new Response(JSON.stringify(objBody), { status: nStatus, headers: { 'content-type': 'application/json', ...objHeaders } });

  it('reintenta tras un 429 con Retry-After corto y envía la API key en el header', async () => {
    const objClock = fakeClockLimiter();
    const fnFetch = vi
      .fn()
      .mockResolvedValueOnce(fnJson({}, 429, { 'retry-after': '1' }))
      .mockResolvedValueOnce(fnJson([{ queueType: 'RANKED_SOLO_5x5', tier: 'EMERALD', rank: 'III', leaguePoints: 12, wins: 50, losses: 48 }]));
    const objSource = new RiotHttpDataSource({ strApiKey: 'RGAPI-test', fnFetch, objClock, objLimiter: new SlidingWindowRateLimiter([{ nLimit: 100, nWindowMs: 1000 }], 5000, objClock) });
    const arrEntries = await objSource.getRankedEntries('puuid', 'la1');
    expect(arrEntries[0]).toMatchObject({ eTier: 'EMERALD', eDivision: 'III', nLp: 12 });
    expect(fnFetch).toHaveBeenCalledTimes(2);
    expect(fnFetch.mock.calls[0]![1].headers['X-Riot-Token']).toBe('RGAPI-test');
  });

  it('no reintenta un 429 con Retry-After largo: lanza error transitorio', async () => {
    const objClock = fakeClockLimiter();
    const fnFetch = vi.fn().mockResolvedValue(fnJson({}, 429, { 'retry-after': '30' }));
    const objSource = new RiotHttpDataSource({ strApiKey: 'k', fnFetch, objClock });
    await expect(objSource.getRankedEntries('p', 'la1')).rejects.toBeInstanceOf(RiotTransientError);
    expect(fnFetch).toHaveBeenCalledTimes(1);
  });

  it('devuelve null en 404 (cuenta inexistente)', async () => {
    const objSource = new RiotHttpDataSource({ strApiKey: 'k', fnFetch: vi.fn().mockResolvedValue(new Response('{}', { status: 404 })), objClock: fakeClockLimiter() });
    await expect(objSource.getAccountByRiotId('nadie', 'LAN', 'americas')).resolves.toBeNull();
  });

  it('convierte un timeout en error transitorio', async () => {
    const fnFetch = vi.fn().mockImplementation((_url: string, objInit: RequestInit) => new Promise((_, reject) => {
      objInit.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }));
    const objSource = new RiotHttpDataSource({ strApiKey: 'k', fnFetch, nRequestTimeoutMs: 20, objClock: fakeClockLimiter() });
    await expect(objSource.getRankedEntries('p', 'la1')).rejects.toThrow(/Timeout/);
  });
});

describe('Resumen de estadísticas', () => {
  const mkMatch = (strChampion: string, bWin: boolean, k: number, d: number, a: number): MatchSummaryDto => ({
    strMatchId: Math.random().toString(),
    strPlayedAtUtc: new Date().toISOString(),
    strChampion,
    bWin,
    nKills: k,
    nDeaths: d,
    nAssists: a,
    nCs: 200,
    nDurationSec: 1800,
    strRole: 'MIDDLE',
    strQueue: 'RANKED_SOLO',
  });

  it('ordena campeones por partidas y calcula KDA', () => {
    const arrMatches = [mkMatch('Ahri', true, 5, 1, 5), mkMatch('Ahri', false, 2, 4, 2), mkMatch('Syndra', true, 10, 0, 3)];
    const arrTop = summarizeChampions(arrMatches);
    expect(arrTop[0]).toMatchObject({ strChampion: 'Ahri', nGames: 2, nWins: 1, fKda: 2.8 });
    expect(computeKda(arrMatches)).toBe(5.4);
    expect(computeKda([])).toBeNull();
  });

  it('el mock es determinista para el mismo Riot ID', async () => {
    const objA = new MockRiotDataSource(() => new Date('2026-12-01T00:00:00Z'));
    const objAccount = await objA.getAccountByRiotId('Hexed', 'LAN');
    const arrFirst = await objA.getRankedEntries(objAccount!.strPuuid);
    const arrSecond = await new MockRiotDataSource().getRankedEntries(objAccount!.strPuuid);
    expect(arrFirst).toEqual(arrSecond);
    expect(await objA.getAccountByRiotId('notfound123', 'LAN')).toBeNull();
  });
});
