import type { Metadata } from 'next';
import Link from 'next/link';
import { isUuid } from '@/lib/validation';
import { requireActor } from '@/lib/auth';
import { getEnv } from '@/lib/env';
import { getDictionary } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { cn } from '@/lib/cn';
import { getServices } from '@/services/container';
import { BookingForm } from '@/components/booking/booking-form';
import { Container, PageHeader, Panel } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).booking.newTitle };
}

/** Reserva: tipo de sesión + horario disponible en la zona local del alumno (HC-SRS-AG-01/02/06). */
export default async function NewBookingPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ type?: string }> }) {
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  await requireActor(eLocale, 'STUDENT');
  const { type: strTypeParam } = await searchParams;
  const services = await getServices();
  const { arrSessionTypes } = await services.catalog.listCatalog();
  const objSelected = arrSessionTypes.find((s) => s.id === strTypeParam && isUuid(strTypeParam ?? '')) ?? arrSessionTypes[0];
  const objAvailability = objSelected ? await services.availability.getAvailability({ strSessionTypeId: objSelected.id }) : null;
  const env = getEnv();

  return (
    <Container className="max-w-5xl py-12">
      <PageHeader title={t.booking.newTitle} />
      <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
        <nav aria-label={t.booking.chooseType} className="space-y-2">
          <p className="label">{t.booking.chooseType}</p>
          {arrSessionTypes.map((objType) => {
            const bActive = objType.id === objSelected?.id;
            return (
              <Link
                key={objType.id}
                href={`/${eLocale}/bookings/new?type=${objType.id}`}
                aria-current={bActive ? 'page' : undefined}
                className={cn(
                  'block rounded-xl border px-4 py-3 transition-colors',
                  bActive ? 'border-hex bg-hex/10' : 'border-line bg-surface hover:border-line-strong',
                )}
              >
                <span className="block font-semibold">{eLocale === 'en' ? objType.nameEn : objType.nameEs}</span>
                <span className="tabular text-sm text-mist">
                  {formatMoney(objType.priceAmount, objType.currency, eLocale)}, {objType.durationMinutes} {t.common.minutes}
                </span>
              </Link>
            );
          })}
        </nav>
        {objSelected && objAvailability ? (
          <Panel>
            <BookingForm
              key={objSelected.id}
              eLocale={eLocale}
              t={t}
              strIntl={strIntl}
              strSessionTypeId={objSelected.id}
              eKind={objSelected.kind}
              strFallbackTimeZone={strTimezone}
              nReplayMaxMb={env.REPLAY_MAX_MB}
              bBlobEnabled={Boolean(env.BLOB_READ_WRITE_TOKEN)}
              arrSlots={objAvailability.arrSlots
                .filter((s) => s.bIsSlotAvailable)
                .map((s) => ({ strSlotId: s.strSlotId, strStartIso: s.dtStartUtc.toISOString() }))}
            />
          </Panel>
        ) : null}
      </div>
    </Container>
  );
}
