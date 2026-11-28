import type { BookingRow, FeedbackRow, PaymentRow, SessionTypeRow } from '@/db/schema';
import { PaymentLogo } from '@/components/payments/payment-logo';
import type { Locale } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { LocalTime } from '@/components/ui/local-time';
import { Panel } from '@/components/ui/primitives';
import { BookingStatusBadge, PaymentStatusBadge } from './status-badge';

const RECEIPT_STATUSES = new Set(['SUCCEEDED', 'REFUND_PENDING', 'REFUND_FAILED', 'REFUNDED']);

export function BookingDetails({
  booking,
  sessionType,
  eLocale,
  t,
  strIntl,
  strTimezone,
  strStudentName,
}: {
  booking: BookingRow;
  sessionType: SessionTypeRow;
  eLocale: Locale;
  t: Dictionary;
  strIntl: string;
  strTimezone: string;
  strStudentName?: string;
}) {
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-2xl font-semibold">{eLocale === 'en' ? sessionType.nameEn : sessionType.nameEs}</h2>
        <BookingStatusBadge eStatus={booking.status} t={t} />
      </div>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        {strStudentName ? (
          <div>
            <dt className="text-sm text-mist">{t.coach.student}</dt>
            <dd className="font-semibold">{strStudentName}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-sm text-mist">{t.booking.when}</dt>
          <dd className="font-semibold">
            <LocalTime iso={booking.scheduledStartUtc.toISOString()} locale={strIntl} fallbackTimeZone={strTimezone} options={{ dateStyle: 'full', timeStyle: 'short' }} />
          </dd>
        </div>
        <div>
          <dt className="text-sm text-mist">{t.booking.duration}</dt>
          <dd className="tabular font-semibold">
            {sessionType.durationMinutes} {t.common.minutes}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-mist">{t.booking.price}</dt>
          <dd className="tabular font-semibold">{formatMoney(sessionType.priceAmount, sessionType.currency, eLocale)}</dd>
        </div>
        {booking.replayUrl || booking.replayFileKey ? (
          <div className="sm:col-span-2">
            <dt className="text-sm text-mist">{t.booking.replay}</dt>
            <dd className="break-all">
              {booking.replayUrl ? (
                <a href={booking.replayUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-hex underline-offset-4 hover:underline">
                  {booking.replayUrl}
                </a>
              ) : null}
              {booking.replayFileKey ? <span className="block text-sm text-mist">{booking.replayFileKey.replace(/^.*\//, '')}</span> : null}
            </dd>
          </div>
        ) : null}
        {booking.studentNotes ? (
          <div className="sm:col-span-2">
            <dt className="text-sm text-mist">{t.booking.notesLabel}</dt>
            <dd className="whitespace-pre-line">{booking.studentNotes}</dd>
          </div>
        ) : null}
      </dl>
    </Panel>
  );
}

export function PaymentsTable({ arrPayments, eLocale, t, strIntl, strTimezone }: { arrPayments: PaymentRow[]; eLocale: Locale; t: Dictionary; strIntl: string; strTimezone: string }) {
  if (arrPayments.length === 0) return null;
  return (
    <Panel aria-labelledby="payments-title">
      <h2 id="payments-title" className="mb-4 text-lg font-semibold">
        {t.booking.payments}
      </h2>
      <ul className="divide-y divide-line">
        {arrPayments.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="flex items-center gap-2 font-semibold">
                <PaymentLogo eProvider={p.provider} bShowName className="size-4 text-mist" /> <span className="tabular font-normal text-mist">{formatMoney(p.amount, p.currency, eLocale)}</span>
              </p>
              <p className="text-sm text-mist">
                <LocalTime iso={(p.paidAt ?? p.createdAt).toISOString()} locale={strIntl} fallbackTimeZone={strTimezone} options={{ dateStyle: 'medium', timeStyle: 'short' }} />
              </p>
            </div>
            <div className="flex items-center gap-3">
              <PaymentStatusBadge eStatus={p.status} t={t} />
              {RECEIPT_STATUSES.has(p.status) ? (
                <a href={`/api/receipts/${p.id}?locale=${eLocale}`} className="text-sm font-semibold text-hex underline-offset-4 hover:underline">
                  {t.booking.receipt} #{p.receiptNumber}
                </a>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function FeedbackView({ objFeedback, t }: { objFeedback: FeedbackRow | null; t: Dictionary }) {
  return (
    <Panel aria-labelledby="feedback-title">
      <h2 id="feedback-title" className="text-lg font-semibold">
        {t.booking.feedbackTitle}
      </h2>
      {!objFeedback ? (
        <p className="mt-3 text-mist">{t.booking.feedbackPending}</p>
      ) : (
        <div className="mt-4 space-y-4">
          <p className="whitespace-pre-line">{objFeedback.summary}</p>
          {[
            [t.booking.strengths, objFeedback.strengths],
            [t.booking.improvements, objFeedback.improvements],
            [t.booking.homework, objFeedback.homework],
          ].map(([strLabel, strValue]) =>
            strValue ? (
              <div key={strLabel} className="border-l-2 border-hex/60 pl-4">
                <h3 className="text-sm font-semibold text-hex">{strLabel}</h3>
                <p className="mt-1 whitespace-pre-line text-[0.9375rem]">{strValue}</p>
              </div>
            ) : null,
          )}
        </div>
      )}
    </Panel>
  );
}
