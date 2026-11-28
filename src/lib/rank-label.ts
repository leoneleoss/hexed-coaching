import { TIERS, type Tier } from '@/domain/enums';
import { getDictionary } from '@/lib/i18n';

/** Convierte un rango escrito a mano ("Oro II", "Emerald I") en su Tier, en español o inglés. */
export function tierFromLabel(strLabel: string | null | undefined): Tier | null {
  if (!strLabel) return null;
  const strName = strLabel.trim().replace(/\s+(I|II|III|IV)$/i, '').toLowerCase();
  for (const eLocale of ['es', 'en'] as const) {
    const objTiers = getDictionary(eLocale).tiers;
    const eTier = TIERS.find((e) => objTiers[e].toLowerCase() === strName);
    if (eTier) return eTier;
  }
  return null;
}
