import type { BookingStatus, PaymentStatus } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { Badge } from '@/components/ui/primitives';

const BOOKING_TONES: Record<BookingStatus, 'neutral' | 'hex' | 'signal' | 'amber' | 'ember'> = {
  PENDING_PAYMENT: 'amber',
  CONFIRMED: 'signal',
  EXPIRED: 'neutral',
  CANCELLED: 'ember',
  REFUNDED: 'neutral',
  COMPLETED: 'hex',
  NO_SHOW: 'ember',
};

const PAYMENT_TONES: Record<PaymentStatus, 'neutral' | 'hex' | 'signal' | 'amber' | 'ember'> = {
  CREATED: 'neutral',
  PENDING: 'amber',
  SUCCEEDED: 'signal',
  FAILED: 'ember',
  CANCELLED: 'neutral',
  REFUND_PENDING: 'amber',
  REFUNDED: 'neutral',
  REFUND_FAILED: 'ember',
};

export function BookingStatusBadge({ eStatus, t }: { eStatus: BookingStatus; t: Dictionary }) {
  return <Badge tone={BOOKING_TONES[eStatus]}>{t.bookingStatus[eStatus]}</Badge>;
}

export function PaymentStatusBadge({ eStatus, t }: { eStatus: PaymentStatus; t: Dictionary }) {
  return <Badge tone={PAYMENT_TONES[eStatus]}>{t.paymentStatus[eStatus]}</Badge>;
}
