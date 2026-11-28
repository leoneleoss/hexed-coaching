import { APEX_TIERS, DIVISIONS, TIERS, type Division, type Tier } from './enums';

export interface RankValue {
  eTier: Tier;
  eDivision: Division | null;
  nLp: number;
}

/**
 * Convierte un rango a un número monotónico para graficar progreso (HC-SRS-DASHC-04).
 * Cada división vale 100 puntos; los tiers de ápice comparten escala por LP.
 */
export function rankToScore(objRank: RankValue): number {
  const nTierIndex = TIERS.indexOf(objRank.eTier);
  if (APEX_TIERS.includes(objRank.eTier)) {
    const nMasterBase = TIERS.indexOf('MASTER') * 400;
    return nMasterBase + objRank.nLp;
  }
  const nDivisionIndex = objRank.eDivision ? DIVISIONS.indexOf(objRank.eDivision) : 0;
  return nTierIndex * 400 + nDivisionIndex * 100 + Math.min(objRank.nLp, 100);
}

/** Formatea un rango usando los nombres de tier localizados (p. ej. "Oro II, 52 LP"). */
export function formatRank(
  eTier: Tier | null | undefined,
  eDivision?: Division | null,
  nLp?: number | null,
  objTierNames?: Record<Tier, string>,
): string {
  if (!eTier) return '—';
  const strTier = objTierNames?.[eTier] ?? eTier.charAt(0) + eTier.slice(1).toLowerCase();
  const strDivision = eDivision && !APEX_TIERS.includes(eTier) ? ` ${eDivision}` : '';
  const strLp = typeof nLp === 'number' ? `, ${nLp} LP` : '';
  return `${strTier}${strDivision}${strLp}`;
}

export function isApexTier(eTier: Tier): boolean {
  return APEX_TIERS.includes(eTier);
}
