import type { Metadata } from 'next';
import { requireActor } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { BookingList } from '@/components/booking/booking-list';
import { Container, EmptyState, LinkButton, PageHeader } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).nav.bookings };
}

export default async function MyBookingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'STUDENT');
  const services = await getServices();
  const [arrUpcoming, arrPast] = await Promise.all([
    services.bookings.listForStudent(objActor, 'upcoming'),
    services.bookings.listForStudent(objActor, 'past'),
  ]);
  const objListProps = { eLocale, t, strIntl, strTimezone, strHrefBase: `/${eLocale}/bookings` };
  return (
    <Container className="py-12">
      <PageHeader title={t.nav.bookings} actions={<LinkButton href={`/${eLocale}/catalog`}>{t.student.bookCta}</LinkButton>} />
      <section aria-labelledby="up-title" className="mb-10">
        <h2 id="up-title" className="mb-4 text-xl font-semibold">
          {t.student.upcoming}
        </h2>
        {arrUpcoming.length === 0 ? <EmptyState>{t.student.noUpcoming}</EmptyState> : <BookingList arrItems={arrUpcoming} {...objListProps} />}
      </section>
      <section aria-labelledby="past-title">
        <h2 id="past-title" className="mb-4 text-xl font-semibold">
          {t.student.past}
        </h2>
        {arrPast.length === 0 ? <EmptyState>{t.student.noPast}</EmptyState> : <BookingList arrItems={arrPast} {...objListProps} />}
      </section>
    </Container>
  );
}
