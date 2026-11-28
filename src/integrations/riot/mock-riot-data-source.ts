import { createHash } from 'node:crypto';
import { DIVISIONS, TIERS } from '@/domain/enums';
import type { MatchSummaryDto, RankedEntryDto, RiotAccountDto, RiotDataSource } from './types';

const CHAMPIONS = [
  'Ahri', 'Orianna', 'Syndra', 'Viktor', 'LeeSin', 'Viego', 'Graves', 'Jinx', 'Kaisa', 'Ezreal',
  'Thresh', 'Nautilus', 'Lulu', 'Aatrox', 'Renekton', 'Jayce', 'Azir', 'Sylas', 'Vi', 'Xayah',
];
const ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];

/** PRNG determinista a partir de una semilla (mulberry32). */
function createRng(strSeed: string): () => number {
  let nState = parseInt(createHash('sha256').update(strSeed).digest('hex').slice(0, 8), 16);
  return () => {
    nState = (nState + 0x6d2b79f5) | 0;
    let t = Math.imul(nState ^ (nState >>> 15), 1 | nState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mockPuuidFor(strGameName: string, strTagLine: string): string {
  return `mock-${createHash('sha256').update(`${strGameName.toLowerCase()}#${strTagLine.toLowerCase()}`).digest('hex').slice(0, 40)}`;
}

/**
 * Fuente de datos simulada y determinista para desarrollo sin RIOT_API_KEY.
 * El mismo Riot ID siempre produce el mismo rango e historial.
 * Riot IDs cuyo nombre empieza con "notfound" devuelven 404 (útil para probar errores).
 */
export class MockRiotDataSource implements RiotDataSource {
  readonly bIsMock = true;
  private readonly mapAccounts = new Map<string, RiotAccountDto>();

  constructor(private readonly dtNow: () => Date = () => new Date()) {}

  async getAccountByRiotId(strGameName: string, strTagLine: string): Promise<RiotAccountDto | null> {
    if (strGameName.toLowerCase().startsWith('notfound')) return null;
    const objAccount = { strPuuid: mockPuuidFor(strGameName, strTagLine), strGameName, strTagLine };
    this.mapAccounts.set(objAccount.strPuuid, objAccount);
    return objAccount;
  }

  async getAccountByPuuid(strPuuid: string): Promise<RiotAccountDto | null> {
    return this.mapAccounts.get(strPuuid) ?? { strPuuid, strGameName: 'Invocador', strTagLine: 'MOCK' };
  }

  async getRankedEntries(strPuuid: string): Promise<RankedEntryDto[]> {
    const fnRng = createRng(`rank:${strPuuid}`);
    const nTierIndex = Math.floor(fnRng() * 7); // Iron..Diamond
    const eTier = TIERS[nTierIndex] ?? 'GOLD';
    const nWins = 40 + Math.floor(fnRng() * 120);
    return [
      {
        strQueue: 'RANKED_SOLO_5x5',
        eTier,
        eDivision: DIVISIONS[Math.floor(fnRng() * 4)] ?? 'IV',
        nLp: Math.floor(fnRng() * 100),
        nWins,
        nLosses: nWins - 10 + Math.floor(fnRng() * 25),
      },
    ];
  }

  async getRecentMatches(strPuuid: string, _strRegion: string, nCount: number): Promise<MatchSummaryDto[]> {
    const fnRng = createRng(`matches:${strPuuid}`);
    const arrPool = [0, 1, 2, 3].map(() => CHAMPIONS[Math.floor(fnRng() * CHAMPIONS.length)] ?? 'Ahri');
    const strRole = ROLES[Math.floor(fnRng() * ROLES.length)] ?? 'MIDDLE';
    const nNowMs = this.dtNow().getTime();
    return Array.from({ length: nCount }, (_, i) => {
      const nDeaths = Math.floor(fnRng() * 9);
      return {
        strMatchId: `MOCK_${strPuuid.slice(5, 13)}_${i}`,
        strPlayedAtUtc: new Date(nNowMs - (i + 1) * 5.5 * 3600_000).toISOString(),
        strChampion: arrPool[Math.floor(fnRng() * arrPool.length)] ?? 'Ahri',
        bWin: fnRng() > 0.46,
        nKills: Math.floor(fnRng() * 14),
        nDeaths,
        nAssists: Math.floor(fnRng() * 16),
        nCs: 120 + Math.floor(fnRng() * 160),
        nDurationSec: 1300 + Math.floor(fnRng() * 900),
        strRole,
        strQueue: 'RANKED_SOLO',
      };
    });
  }
}
