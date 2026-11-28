import Link from 'next/link';
import type { Locale, Tier } from '@/domain/enums';
import { formatRank } from '@/domain/rank';
import type { Dictionary } from '@/lib/i18n';
import { refreshRiotStatsAction } from '@/app/actions/profile-actions';
import type { StudentGameStats } from '@/services/riot-stats-service';
import { Alert, buttonClasses, Panel, StatTile } from '@/components/ui/primitives';
import { LocalTime } from '@/components/ui/local-time';
import { Crosshair, Flag, Trophy, TrendingUp } from 'lucide-react';
import { normalizeRole } from '@/lib/media';
import { ChampionIcon, RankEmblem, RoleIcon } from '@/components/media/game-icons';

const TILE_ICON = 'size-4 text-hex';

function RetryForm({ eLocale, t, strStudentId }: { eLocale: Locale; t: Dictionary; strStudentId?: string }) {
  return (
    <form action={refreshRiotStatsAction}>
      <input type="hidden" name="eLocale" value={eLocale} />
      {strStudentId ? <input type="hidden" name="strStudentId" value={strStudentId} /> : null}
      <button type="submit" className={buttonClasses('secondary', 'min-h-10 px-4 text-sm')}>
        {t.common.retry}
      </button>
    </form>
  );
}

/**
 * Estadísticas de Riot del alumno (HC-SRS-PR-01/03/04) con degradación elegante (TRUST-01):
 * datos guardados marcados como desactualizados o error claro con botón de reintento.
 */
export function GameStatsPanel({
  objStats,
  bRiotDown,
  eLocale,
  t,
  strIntl,
  strTimezone,
  objGoals,
  strStudentId,
  bIsCoachView = false,
}: {
  objStats: StudentGameStats | null;
  bRiotDown: boolean;
  eLocale: Locale;
  t: Dictionary;
  strIntl: string;
  strTimezone: string;
  objGoals?: { eTargetTier: Tier | null; strTargetDivision: string | null; strMainRole: string | null };
  strStudentId?: string;
  bIsCoachView?: boolean;
}) {
  const strTarget = objGoals?.eTargetTier ? formatRank(objGoals.eTargetTier, objGoals.strTargetDivision as never, null, t.tiers) : '—';
  const strRole = objGoals?.strMainRole ? (t.roles[objGoals.strMainRole as keyof typeof t.roles] ?? objGoals.strMainRole) : '—';
  const eMainRole = normalizeRole(objGoals?.strMainRole);

  if (bRiotDown) {
    return (
      <Panel aria-labelledby="stats-title">
        <h2 id="stats-title" className="text-xl font-semibold">
          {t.student.statsTitle}
        </h2>
        <Alert tone="ember" className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span>{t.student.riotDown}</span>
          <RetryForm eLocale={eLocale} t={t} strStudentId={strStudentId} />
        </Alert>
      </Panel>
    );
  }

  if (!objStats?.objAccount) {
    return (
      <Panel aria-labelledby="stats-title">
        <h2 id="stats-title" className="text-xl font-semibold">
          {t.student.statsTitle}
        </h2>
        <p className="mt-3 text-mist">{bIsCoachView ? t.errors.RIOT_NOT_LINKED : t.student.linkRiotCta}</p>
        {!bIsCoachView ? (
          <Link href={`/${eLocale}/profile#riot`} className={buttonClasses('secondary', 'mt-4')}>
            {t.profile.linkById}
          </Link>
        ) : null}
      </Panel>
    );
  }

  const objSolo = objStats.objSoloQueue;
  return (
    <Panel aria-labelledby="stats-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="stats-title" className="text-xl font-semibold">
            {t.student.statsTitle}
          </h2>
          <p className="text-sm text-mist">
            {objStats.objAccount.strGameName}
            <span className="text-mist/70">#{objStats.objAccount.strTagLine}</span>
            {objStats.dtFetchedAtUtc ? (
              <>
                {' '}
                ({t.student.updatedAt}{' '}
                <LocalTime iso={objStats.dtFetchedAtUtc.toISOString()} locale={strIntl} fallbackTimeZone={strTimezone} options={{ timeStyle: 'short', dateStyle: 'short' }} />)
              </>
            ) : null}
          </p>
        </div>
        <RetryForm eLocale={eLocale} t={t} strStudentId={strStudentId} />
      </div>

      {objStats.bIsStale ? (
        <Alert tone="amber" className="mt-4">
          {t.student.staleData}
        </Alert>
      ) : null}
      {objStats.bIsMockData ? <p className="mt-3 text-xs text-mist">{t.student.mockData}</p> : null}

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.student.currentRank}
          icon={<TrendingUp aria-hidden className={TILE_ICON} strokeWidth={1.75} />}
          media={objSolo ? <RankEmblem eTier={objSolo.eTier} strLabel="" size="md" /> : null}
          value={objSolo ? formatRank(objSolo.eTier, objSolo.eDivision, null, t.tiers) : '—'}
          hint={objSolo ? `${objSolo.nLp} LP` : undefined}
        />
        <StatTile
          label={t.student.targetRank}
          icon={<Flag aria-hidden className={TILE_ICON} strokeWidth={1.75} />}
          media={objGoals?.eTargetTier ? <RankEmblem eTier={objGoals.eTargetTier} strLabel="" size="md" /> : null}
          value={strTarget}
          hint={
            <span className="flex items-center gap-1.5">
              {eMainRole ? <RoleIcon eRole={eMainRole} strLabel="" className="size-4" /> : null}
              {t.student.mainRole}: {strRole}
            </span>
          }
        />
        <StatTile label={t.student.kda} icon={<Crosshair aria-hidden className={TILE_ICON} strokeWidth={1.75} />} value={objStats.fKda ?? '—'} />
        <StatTile
          label={t.student.winRate}
          icon={<Trophy aria-hidden className={TILE_ICON} strokeWidth={1.75} />}
          value={objStats.fWinRate !== null ? `${Math.round(objStats.fWinRate * 100)}%` : '—'}
          hint={`${objStats.arrRecentMatches.length} ${t.student.games}`}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <h3 className="text-base font-semibold">{t.student.topChampions}</h3>
          <ul className="mt-3 space-y-2">
            {objStats.arrTopChampions.map((c) => (
              <li key={c.strChampion} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-ink px-3 py-2 text-sm">
                <span className="flex items-center gap-2.5">
                  <ChampionIcon strChampion={c.strChampion} />
                  <span className="font-semibold">{c.strChampion}</span>
                </span>
                <span className="tabular text-mist">
                  {c.nGames} {t.student.games}, {Math.round((c.nWins / c.nGames) * 100)}%, KDA {c.fKda}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-base font-semibold">{t.student.recentMatches}</h3>
          <div className="mt-3 overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[30rem] text-sm">
              <caption className="sr-only">{t.student.recentMatches}</caption>
              <thead className="bg-raised text-left text-xs text-mist">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    &nbsp;
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    {eLocale === 'en' ? 'Champion' : 'Campeón'}
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    {eLocale === 'en' ? 'Lane' : 'Línea'}
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    K/D/A
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    CS
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    {eLocale === 'en' ? 'When' : 'Cuándo'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {objStats.arrRecentMatches.map((m) => (
                  <tr key={m.strMatchId}>
                    <td className="px-3 py-2">
                      <span className={m.bWin ? 'font-semibold text-signal' : 'font-semibold text-ember'}>{m.bWin ? t.student.win : t.student.loss}</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2">
                        <ChampionIcon strChampion={m.strChampion} />
                        {m.strChampion}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {(() => {
                        const eRole = normalizeRole(m.strRole);
                        return eRole ? <RoleIcon eRole={eRole} strLabel={t.roles[eRole]} /> : '—';
                      })()}
                    </td>
                    <td className="tabular px-3 py-2">
                      {m.nKills}/{m.nDeaths}/{m.nAssists}
                    </td>
                    <td className="tabular px-3 py-2">{m.nCs}</td>
                    <td className="px-3 py-2 text-right text-mist">
                      <LocalTime iso={m.strPlayedAtUtc} locale={strIntl} fallbackTimeZone={strTimezone} options={{ day: 'numeric', month: 'short' }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Panel>
  );
}
