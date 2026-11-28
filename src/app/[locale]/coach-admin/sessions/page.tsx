import type { Metadata } from 'next';
import Link from 'next/link';
import { requireActor } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { BookingList } from '@/components/booking/booking-list';
import { EmptyState, PageHeader } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).coach.sessionsTitle };
}

/** Sesiones próximas y pasadas (HC-SRS-DASHC-01). */
export default async function CoachSessionsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ view?: string }> }) {
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'COACH_ADMIN');
  const { view } = await searchParams;
  const eWhen = view === 'past' ? 'past' : 'upcoming';
  const services = await getServices();
  const arrItems = await services.coach.listSessions(objActor, eWhen);
  const strBase = `/${eLocale}/coach-admin/sessions`;
  return (
    <>
      <PageHeader title={t.coach.sessionsTitle} />
      <div role="tablist" aria-label={t.coach.sessionsTitle} className="mb-6 inline-flex rounded-lg border border-line p-1">
        {(['upcoming', 'past'] as const).map((e) => (
          <Link
            key={e}
            role="tab"
            aria-selected={eWhen === e}
            href={`${strBase}?view=${e}`}
            className={cn('min-h-10 rounded-md px-4 py-2 text-sm font-semibold', eWhen === e ? 'bg-raised text-bone' : 'text-mist hover:text-bone')}
          >
            {e === 'upcoming' ? t.coach.tabUpcoming : t.coach.tabPast}
          </Link>
        ))}
      </div>
      {arrItems.length === 0 ? (
        <EmptyState>{t.coach.noSessions}</EmptyState>
      ) : (
        <BookingList arrItems={arrItems} eLocale={eLocale} t={t} strIntl={strIntl} strTimezone={strTimezone} strHrefBase={strBase} bShowStudent />
      )}
    </>
  );
}
