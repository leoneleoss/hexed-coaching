import type { LaneRole, Tier } from '@/domain/enums';
import { cn } from '@/lib/cn';
import { championIconSrc, rankEmblemSrc, roleIconSrc } from '@/lib/media';
import { MediaImage } from './media-image';

/** Tono de respaldo por rango (solo se ve mientras falta el PNG del emblema). */
const TIER_TONE: Record<Tier, string> = {
  IRON: '#8b8590',
  BRONZE: '#b8835a',
  SILVER: '#b9c2cc',
  GOLD: '#f2c46d',
  PLATINUM: '#5fc9bb',
  EMERALD: '#4fd18b',
  DIAMOND: '#7fa8ff',
  MASTER: '#c58cff',
  GRANDMASTER: '#ff7a7a',
  CHALLENGER: '#ffd98a',
};

/** Sin etiqueta el icono es decorativo (el texto de al lado ya lo nombra). */
function svgA11y(strLabel: string) {
  return strLabel ? { role: 'img' as const, 'aria-label': strLabel } : { 'aria-hidden': true as const };
}

const SIZE: Record<'sm' | 'md' | 'lg', string> = { sm: 'size-6', md: 'size-9', lg: 'size-14' };

/** Emblema de rango: public/img/media/ranks/<tier>.png o un hexágono con la inicial. */
export function RankEmblem({ eTier, strLabel, size = 'md', className }: { eTier: Tier; strLabel: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const strTone = TIER_TONE[eTier];
  const nodeFallback = (
    <svg viewBox="0 0 40 40" {...svgA11y(strLabel)} className={cn(SIZE[size], 'shrink-0', className)}>
      <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill={`color-mix(in oklab, ${strTone} 18%, transparent)`} stroke={strTone} strokeWidth="2" />
      <text x="20" y="25" textAnchor="middle" fontSize="13" fontWeight="700" fill={strTone} fontFamily="var(--font-display)">
        {eTier === 'GRANDMASTER' ? 'GM' : eTier.charAt(0)}
      </text>
    </svg>
  );
  return <MediaImage src={rankEmblemSrc(eTier)} alt={strLabel} className={cn(SIZE[size], 'shrink-0 object-contain', className)} fallback={nodeFallback} />;
}

/** Minimapa con la línea resaltada: respaldo cuando falta roles/<role>.png. */
const ROLE_PATHS: Record<LaneRole, { strLane: string; bDots?: boolean }> = {
  TOP: { strLane: 'M5.5 15V5.5H15' },
  JUNGLE: { strLane: '', bDots: true },
  MID: { strLane: 'M6.5 17.5l11-11' },
  ADC: { strLane: 'M9 18.5h9.5V9' },
  SUPPORT: { strLane: 'M9 18.5h9.5V9' },
};

export function RoleIcon({ eRole, strLabel, size = 'sm', className }: { eRole: LaneRole; strLabel: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const objRole = ROLE_PATHS[eRole];
  const nodeFallback = (
    <svg viewBox="0 0 24 24" {...svgA11y(strLabel)} className={cn(SIZE[size], 'shrink-0 text-hex', className)} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="2.5" width="19" height="19" rx="4" strokeWidth="1.25" strokeOpacity="0.35" />
      {objRole.strLane ? <path d={objRole.strLane} strokeWidth="3" strokeDasharray={eRole === 'SUPPORT' ? '0.5 4' : undefined} /> : null}
      {objRole.bDots ? (
        <g fill="currentColor" stroke="none">
          <circle cx="9" cy="9" r="1.6" />
          <circle cx="15" cy="15" r="1.6" />
          <circle cx="15" cy="9" r="1.6" />
          <circle cx="9" cy="15" r="1.6" />
        </g>
      ) : null}
    </svg>
  );
  return <MediaImage src={roleIconSrc(eRole)} alt={strLabel} className={cn(SIZE[size], 'shrink-0 object-contain', className)} fallback={nodeFallback} />;
}

/** Retrato de campeón: champions/<Nombre>.png o sus iniciales. */
export function ChampionIcon({ strChampion, size = 'sm', className }: { strChampion: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const nodeFallback = (
    <span aria-hidden className={cn(SIZE[size], 'flex shrink-0 items-center justify-center rounded-md bg-raised font-display text-[0.7rem] font-semibold text-hex', className)}>
      {strChampion.slice(0, 2)}
    </span>
  );
  return <MediaImage src={championIconSrc(strChampion)} alt="" className={cn(SIZE[size], 'shrink-0 rounded-md object-cover', className)} fallback={nodeFallback} />;
}
