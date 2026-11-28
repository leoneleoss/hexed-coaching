import Link from 'next/link';
import type { BookingRow, SessionTypeRow, UserRow } from '@/db/schema';
import type { Locale } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { LocalTime } from '@/components/ui/local-time';
import { BookingStatusBadge } from './status-badge';

export interface BookingListItem {
  booking: BookingRow;
  sessionType: SessionTypeRow;
  student: UserRow;
}

export function BookingList({
  arrItems,
  eLocale,
  t,
  strIntl,
  strTimezone,
  strHrefBase,
  bShowStudent = false,
}: {
  arrItems: BookingListItem[];
  eLocale: Locale;
  t: Dictionary;
  strIntl: string;
  strTimezone: string;
  strHrefBase: string;
  bShowStudent?: boolean;
}) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
      {arrItems.map(({ booking, sessionType, student }) => (
        <li key={booking.id}>
          <Link
            href={`${strHrefBase}/${booking.id}`}
            className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-raised sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold">
                {eLocale === 'en' ? sessionType.nameEn : sessionType.nameEs}
                {bShowStudent ? <span className="font-normal text-mist"> {student.displayName}</span> : null}
              </p>
              <p className="text-sm text-mist">
                <LocalTime
                  iso={booking.scheduledStartUtc.toISOString()}
                  locale={strIntl}
                  fallbackTimeZone={strTimezone}
                  options={{ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }}
                />
                <span aria-hidden> </span>
                <span className="tabular">({sessionType.durationMinutes} {t.common.minutes})</span>
              </p>
            </div>
            <BookingStatusBadge eStatus={booking.status} t={t} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
