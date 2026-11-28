import type { Metadata } from 'next';
import { userRepository } from '@/repositories/user-repository';
import { requireActor } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import { loadStudentStats } from '@/lib/load-stats';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { BookingList } from '@/components/booking/booking-list';
import { GameStatsPanel } from '@/components/riot/game-stats-panel';
import { Container, EmptyState, LinkButton, PageHeader } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).student.dashboardTitle };
}

export default async function StudentDashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'STUDENT');
  const services = await getServices();
  const [objStatsResult, arrUpcoming, objProfile] = await Promise.all([
    loadStudentStats(services, objActor.strUserId),
    services.bookings.listForStudent(objActor, 'upcoming'),
    userRepository.getStudentProfile(services.deps.db, objActor.strUserId),
  ]);
  const arrVisible = arrUpcoming.filter((r) => r.booking.status === 'CONFIRMED' || r.booking.status === 'PENDING_PAYMENT');

  return (
    <Container className="py-12">
      <PageHeader
        title={`${t.student.welcome}, ${objActor.strName}`}
        actions={<LinkButton href={`/${eLocale}/catalog`}>{t.student.bookCta}</LinkButton>}
      />
      <div className="space-y-10">
        <section aria-labelledby="upcoming-title">
          <h2 id="upcoming-title" className="mb-4 text-xl font-semibold">
            {t.student.upcoming}
          </h2>
          {arrVisible.length === 0 ? (
            <EmptyState action={<LinkButton href={`/${eLocale}/catalog`} variant="secondary">{t.student.bookCta}</LinkButton>}>{t.student.noUpcoming}</EmptyState>
          ) : (
            <BookingList arrItems={arrVisible} eLocale={eLocale} t={t} strIntl={strIntl} strTimezone={strTimezone} strHrefBase={`/${eLocale}/bookings`} />
          )}
        </section>
        <GameStatsPanel
          objStats={objStatsResult.objStats}
          bRiotDown={objStatsResult.bRiotDown}
          eLocale={eLocale}
          t={t}
          strIntl={strIntl}
          strTimezone={strTimezone}
          objGoals={{
            eTargetTier: objProfile?.targetTier ?? null,
            strTargetDivision: objProfile?.targetDivision ?? null,
            strMainRole: objProfile?.mainRole ?? null,
          }}
        />
      </div>
    </Container>
  );
}
