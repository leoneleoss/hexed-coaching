import type { Metadata } from 'next';
import { requireActor } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { BookingList } from '@/components/booking/booking-list';
import { EmptyState, PageHeader, StatTile } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).coach.overviewTitle };
}

export default async function CoachOverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'COACH_ADMIN');
  const services = await getServices();
  const objOverview = await services.coach.getOverview(objActor);
  const objListProps = { eLocale, t, strIntl, strTimezone, strHrefBase: `/${eLocale}/coach-admin/sessions`, bShowStudent: true };

  return (
    <>
      <PageHeader title={t.coach.overviewTitle} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.coach.upcomingCount} value={objOverview.nUpcomingConfirmed} />
        <StatTile label={t.coach.students} value={objOverview.nStudents} />
        <StatTile label={t.coach.monthNet} value={formatMoney(objOverview.curMonthNet, 'USD', eLocale)} />
        <StatTile label={t.coach.pendingRefunds} value={objOverview.arrPendingRefunds.length} />
      </div>
      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="ov-up">
          <h2 id="ov-up" className="mb-4 text-xl font-semibold">
            {t.student.upcoming}
          </h2>
          {objOverview.arrUpcoming.length === 0 ? <EmptyState>{t.coach.noSessions}</EmptyState> : <BookingList arrItems={objOverview.arrUpcoming} {...objListProps} />}
        </section>
        <div className="space-y-10">
          <section aria-labelledby="ov-fb">
            <h2 id="ov-fb" className="mb-4 text-xl font-semibold">
              {t.coach.pendingFeedback}
            </h2>
            {objOverview.arrPendingFeedback.length === 0 ? (
              <EmptyState>{t.coach.noSessions}</EmptyState>
            ) : (
              <BookingList arrItems={objOverview.arrPendingFeedback.slice(0, 6)} {...objListProps} />
            )}
          </section>
          {objOverview.arrPendingRefunds.length > 0 ? (
            <section aria-labelledby="ov-rf">
              <h2 id="ov-rf" className="mb-4 text-xl font-semibold">
                {t.coach.pendingRefunds}
              </h2>
              <BookingList arrItems={objOverview.arrPendingRefunds} {...objListProps} />
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
