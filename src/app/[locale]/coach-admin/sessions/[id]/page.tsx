import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isDomainError } from '@/domain/errors';
import { requireActor } from '@/lib/auth';
import { getPageContext } from '@/lib/page-context';
import { isUuid } from '@/lib/validation';
import { getServices } from '@/services/container';
import { BookingDetails, PaymentsTable } from '@/components/booking/booking-summary';
import { CoachSessionCommands, FeedbackForm } from '@/components/coach/coach-session-forms';
import { LocalTime } from '@/components/ui/local-time';
import { Alert, Panel } from '@/components/ui/primitives';

/** Ficha de sesión para el coach (DASHC-01/02, PAY-07). */
export default async function CoachSessionDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'COACH_ADMIN');
  const { id: strId } = await params;
  if (!isUuid(strId)) notFound();
  const services = await getServices();
  let objDetail;
  try {
    objDetail = await services.bookings.getBookingForActor(objActor, strId);
  } catch (err) {
    if (isDomainError(err) && err.code === 'NOT_FOUND') notFound();
    throw err;
  }
  const { booking, sessionType, student, arrPayments, objFeedback, arrEvents } = objDetail;
  const bHasRefundablePayment = arrPayments.some((p) => p.status === 'SUCCEEDED' || p.status === 'REFUND_FAILED');

  return (
    <div className="space-y-6">
      <Link href={`/${eLocale}/coach-admin/students/${student.id}`} className="text-sm font-semibold text-hex underline-offset-4 hover:underline">
        {student.displayName}
      </Link>
      <BookingDetails booking={booking} sessionType={sessionType} eLocale={eLocale} t={t} strIntl={strIntl} strTimezone={strTimezone} strStudentName={student.displayName} />
      <Panel>
        <CoachSessionCommands
          eLocale={eLocale}
          t={t}
          strBookingId={booking.id}
          eStatus={booking.status}
          bHasStarted={booking.scheduledStartUtc <= new Date()}
          bHasRefundablePayment={bHasRefundablePayment}
        />
      </Panel>
      <Panel aria-labelledby="fb-title">
        <h2 id="fb-title" className="mb-4 text-lg font-semibold">
          {t.coach.feedbackTitle}
        </h2>
        {booking.status === 'COMPLETED' ? (
          <FeedbackForm
            eLocale={eLocale}
            t={t}
            strBookingId={booking.id}
            objDefaults={{
              strSummary: objFeedback?.summary ?? '',
              strStrengths: objFeedback?.strengths ?? '',
              strImprovements: objFeedback?.improvements ?? '',
              strHomework: objFeedback?.homework ?? '',
            }}
          />
        ) : (
          <Alert>{t.coach.feedbackLocked}</Alert>
        )}
      </Panel>
      <PaymentsTable arrPayments={arrPayments} eLocale={eLocale} t={t} strIntl={strIntl} strTimezone={strTimezone} />
      <Panel aria-labelledby="hist-title">
        <h2 id="hist-title" className="mb-4 text-lg font-semibold">
          {t.booking.history}
        </h2>
        <ol className="space-y-2 text-sm">
          {arrEvents.map((e) => (
            <li key={e.id} className="flex flex-wrap justify-between gap-2 border-b border-line pb-2">
              <span>
                <span className="font-semibold">{e.eventType}</span>
                {e.toStatus ? <span className="text-mist"> → {t.bookingStatus[e.toStatus]}</span> : null}
              </span>
              <LocalTime iso={e.occurredAt.toISOString()} locale={strIntl} fallbackTimeZone={strTimezone} className="text-mist" />
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
