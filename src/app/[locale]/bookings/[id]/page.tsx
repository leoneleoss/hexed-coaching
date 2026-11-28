import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isDomainError } from '@/domain/errors';
import { requireActor } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { isUuid } from '@/lib/validation';
import { getServices } from '@/services/container';
import { CancelBookingForm, PayOptions, RescheduleForm } from '@/components/booking/booking-actions-ui';
import { BookingDetails, FeedbackView, PaymentsTable } from '@/components/booking/booking-summary';
import { Alert, Container, Panel } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).booking.detailTitle, robots: { index: false } };
}

/** Detalle de sesión del alumno: pago, cancelación/reprogramación (24 h), comprobante y feedback. */
export default async function BookingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ checkout?: string }>;
}) {
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  const objActor = await requireActor(eLocale);
  const { id: strId } = await params;
  const { checkout: strCheckout } = await searchParams;
  if (!isUuid(strId)) notFound();
  const services = await getServices();

  let objDetail;
  try {
    objDetail = await services.bookings.getBookingForActor(objActor, strId);
  } catch (err) {
    if (isDomainError(err) && (err.code === 'NOT_FOUND' || err.code === 'FORBIDDEN')) notFound();
    throw err;
  }
  const { booking, sessionType, arrPayments, objFeedback, bCanStudentChange } = objDetail;
  const bIsOwner = objActor.eRole === 'STUDENT' && booking.studentId === objActor.strUserId;
  const bHoldExpired = booking.status === 'PENDING_PAYMENT' && booking.holdExpiresAt !== null && booking.holdExpiresAt < new Date();

  let arrRescheduleSlots: { strSlotId: string; strStartIso: string }[] = [];
  if (bIsOwner && bCanStudentChange) {
    const objAvail = await services.availability.getAvailability({ strSessionTypeId: sessionType.id });
    arrRescheduleSlots = objAvail.arrSlots
      .filter((s) => s.bIsSlotAvailable)
      .map((s) => ({ strSlotId: s.strSlotId, strStartIso: s.dtStartUtc.toISOString() }));
  }

  return (
    <Container className="max-w-4xl space-y-6 py-12">
      {strCheckout === 'cancelled' ? <Alert tone="amber">{t.booking.checkoutCancelled}</Alert> : null}
      <BookingDetails booking={booking} sessionType={sessionType} eLocale={eLocale} t={t} strIntl={strIntl} strTimezone={strTimezone} />

      {bIsOwner && booking.status === 'PENDING_PAYMENT' ? (
        <Panel aria-labelledby="pay-title">
          <h2 id="pay-title" className="mb-4 text-lg font-semibold">
            {t.booking.payTitle}
          </h2>
          {bHoldExpired ? (
            <Alert tone="ember">{t.booking.payExpired}</Alert>
          ) : (
            <PayOptions eLocale={eLocale} t={t} strBookingId={booking.id} arrGateways={services.payments.listAvailableGateways()} />
          )}
        </Panel>
      ) : null}

      {bIsOwner && booking.status === 'CONFIRMED' ? (
        <Panel aria-labelledby="change-title">
          <h2 id="change-title" className="text-lg font-semibold">
            {t.booking.cancelTitle} / {t.booking.rescheduleTitle}
          </h2>
          <p className="mt-2 text-sm text-mist">{t.booking.cancelPolicy}</p>
          {bCanStudentChange ? (
            <div className="mt-6 grid gap-8 lg:grid-cols-2">
              <div>
                <h3 className="mb-3 font-semibold">{t.booking.rescheduleTitle}</h3>
                <RescheduleForm eLocale={eLocale} t={t} strIntl={strIntl} strBookingId={booking.id} arrSlots={arrRescheduleSlots} strFallbackTimeZone={strTimezone} />
              </div>
              <div>
                <h3 className="mb-3 font-semibold">{t.booking.cancelTitle}</h3>
                <CancelBookingForm eLocale={eLocale} t={t} strBookingId={booking.id} />
              </div>
            </div>
          ) : (
            <Alert tone="amber" className="mt-4">
              {t.booking.cancelClosed}
            </Alert>
          )}
        </Panel>
      ) : null}

      {booking.status === 'COMPLETED' || objFeedback ? <FeedbackView objFeedback={objFeedback} t={t} /> : null}
      <PaymentsTable arrPayments={arrPayments} eLocale={eLocale} t={t} strIntl={strIntl} strTimezone={strTimezone} />
    </Container>
  );
}
