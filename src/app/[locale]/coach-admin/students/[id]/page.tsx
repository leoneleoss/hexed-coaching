import { notFound } from 'next/navigation';
import { isDomainError } from '@/domain/errors';
import { formatRank, rankToScore } from '@/domain/rank';
import { requireActor } from '@/lib/auth';
import { loadStudentStats } from '@/lib/load-stats';
import { getPageContext } from '@/lib/page-context';
import { isUuid } from '@/lib/validation';
import { getServices } from '@/services/container';
import { BookingList } from '@/components/booking/booking-list';
import { ProgressChart } from '@/components/coach/progress-chart';
import { GameStatsPanel } from '@/components/riot/game-stats-panel';
import { EmptyState, PageHeader, Panel } from '@/components/ui/primitives';

/** Ficha del alumno: historial (PR-03), campeones (PR-04) y evolución de LP/KDA (DASHC-04). */
export default async function CoachStudentDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'COACH_ADMIN');
  const { id: strId } = await params;
  if (!isUuid(strId)) notFound();
  const services = await getServices();
  let objDetail;
  try {
    objDetail = await services.coach.getStudentDetail(objActor, strId);
  } catch (err) {
    if (isDomainError(err) && err.code === 'NOT_FOUND') notFound();
    throw err;
  }
  const objStats = await loadStudentStats(services, strId);
  const { objUser, objProfile, arrSnapshots, arrSessions } = objDetail;
  const arrRanked = arrSnapshots.filter((s) => s.tier);
  const arrKda = arrSnapshots.filter((s) => s.kda !== null);

  return (
    <>
      <PageHeader title={objUser.displayName} description={objUser.bio ?? objUser.email} />
      <div className="space-y-6">
        <GameStatsPanel
          objStats={objStats.objStats}
          bRiotDown={objStats.bRiotDown}
          eLocale={eLocale}
          t={t}
          strIntl={strIntl}
          strTimezone={strTimezone}
          strStudentId={strId}
          bIsCoachView
          objGoals={{
            eTargetTier: objProfile?.targetTier ?? null,
            strTargetDivision: objProfile?.targetDivision ?? null,
            strMainRole: objProfile?.mainRole ?? null,
          }}
        />
        <Panel aria-labelledby="progress-title">
          <h2 id="progress-title" className="mb-4 text-xl font-semibold">
            {t.coach.progressTitle}
          </h2>
          {arrSnapshots.length < 2 ? (
            <EmptyState>{t.common.none}</EmptyState>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              <ProgressChart
                strTitle={t.coach.lpChart}
                strLocale={strIntl}
                fnTickLabel="rank"
                strDateHeader={t.booking.when}
                strTableValueHeader={t.student.currentRank}
                arrPoints={arrRanked.map((s) => ({
                  strIso: s.capturedAt.toISOString(),
                  fValue: rankToScore({ eTier: s.tier!, eDivision: s.division, nLp: s.lp ?? 0 }),
                  strValueLabel: formatRank(s.tier, s.division, s.lp, t.tiers),
                }))}
              />
              <ProgressChart
                strTitle={t.coach.kdaChart}
                strLocale={strIntl}
                fnTickLabel="number"
                strDateHeader={t.booking.when}
                strTableValueHeader="KDA"
                arrPoints={arrKda.map((s) => ({ strIso: s.capturedAt.toISOString(), fValue: s.kda!, strValueLabel: `KDA ${s.kda!.toFixed(2)}` }))}
              />
            </div>
          )}
        </Panel>
        <section aria-labelledby="sess-title">
          <h2 id="sess-title" className="mb-4 text-xl font-semibold">
            {t.coach.sessionsTitle}
          </h2>
          {arrSessions.length === 0 ? (
            <EmptyState>{t.coach.noSessions}</EmptyState>
          ) : (
            <BookingList arrItems={arrSessions} eLocale={eLocale} t={t} strIntl={strIntl} strTimezone={strTimezone} strHrefBase={`/${eLocale}/coach-admin/sessions`} />
          )}
        </section>
      </div>
    </>
  );
}
