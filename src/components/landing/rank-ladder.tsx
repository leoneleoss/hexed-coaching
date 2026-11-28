import { TIERS, type Tier } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { RankEmblem } from '@/components/media/game-icons';

/**
 * Elemento memorable del hero: la escalera de rangos real del juego, de Hierro a Retador.
 * Los peldaños entre el rango del alumno y el del coach forman el "camino" y se iluminan
 * en una única secuencia de entrada (respeta prefers-reduced-motion).
 */
export function RankLadder({ t, eStudentTier = 'GOLD' }: { t: Dictionary; eStudentTier?: Tier }) {
  const arrTopDown = [...TIERS].reverse();
  const nStudentIndex = TIERS.indexOf(eStudentTier);
  return (
    <figure aria-label={t.landing.ladderLabel} className="cut-lg relative border border-line bg-surface p-5 sm:p-7">
      <ol className="space-y-1.5">
        {arrTopDown.map((eTier) => {
          const nIndex = TIERS.indexOf(eTier);
          const bIsCoach = eTier === 'CHALLENGER';
          const bIsStudent = nIndex === nStudentIndex;
          const bOnPath = nIndex >= nStudentIndex;
          const nWidth = 34 + nIndex * 7.2; // peldaños que crecen hacia la cima
          return (
            <li key={eTier} className="flex items-center gap-3">
              <span className={cn('w-24 shrink-0 text-right text-sm tabular sm:w-28', bOnPath ? 'text-bone' : 'text-mist/70')}>{t.tiers[eTier]}</span>
              <RankEmblem eTier={eTier} strLabel="" size="sm" className={cn(!bOnPath && 'opacity-45')} />
              <div className="relative h-7 flex-1">
                <div
                  className={cn(
                    'absolute inset-y-0 left-0 rounded-r-md',
                    bIsCoach ? 'bg-hex' : bOnPath ? 'bg-hex/25 ring-1 ring-inset ring-hex/40' : 'bg-raised',
                    bOnPath && 'motion-safe:animate-[ladder-rise_700ms_var(--ease-out-quart)_both]',
                  )}
                  style={{
                    width: `${nWidth}%`,
                    animationDelay: bOnPath ? `${(nIndex - nStudentIndex) * 90 + 150}ms` : undefined,
                    ['--rise-from' as string]: '10px',
                  }}
                />
                {bIsCoach ? (
                  <span className="absolute inset-y-0 left-3 flex items-center text-xs font-bold text-on-hex">{t.landing.ladderCoach}</span>
                ) : null}
                {bIsStudent ? (
                  <span className="absolute inset-y-0 flex items-center pl-3 text-xs font-semibold text-hex" style={{ left: `${nWidth}%` }}>
                    ← {t.landing.ladderYou}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
