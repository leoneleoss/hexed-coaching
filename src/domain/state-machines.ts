import type { BookingStatus, PaymentStatus } from './enums';
import { InvalidStateTransitionError } from './errors';

/**
 * Máquinas de estado puras. Cada transición permitida está declarada en una tabla;
 * cualquier combinación no declarada lanza InvalidStateTransitionError.
 */
export type BookingEvent =
  | 'PAYMENT_SUCCEEDED'
  | 'HOLD_EXPIRED'
  | 'STUDENT_ABANDON'
  | 'RESCHEDULE'
  | 'STUDENT_CANCEL'
  | 'COACH_CANCEL'
  | 'REFUND_SUCCEEDED'
  | 'MARK_COMPLETED'
  | 'MARK_NO_SHOW';

const BOOKING_TRANSITIONS: Readonly<Record<BookingStatus, Partial<Record<BookingEvent, BookingStatus>>>> = {
  PENDING_PAYMENT: {
    PAYMENT_SUCCEEDED: 'CONFIRMED',
    HOLD_EXPIRED: 'EXPIRED',
    STUDENT_ABANDON: 'EXPIRED',
  },
  CONFIRMED: {
    RESCHEDULE: 'CONFIRMED',
    STUDENT_CANCEL: 'CANCELLED',
    COACH_CANCEL: 'CANCELLED',
    MARK_COMPLETED: 'COMPLETED',
    MARK_NO_SHOW: 'NO_SHOW',
  },
  CANCELLED: { REFUND_SUCCEEDED: 'REFUNDED' },
  EXPIRED: {},
  REFUNDED: {},
  COMPLETED: {},
  NO_SHOW: {},
};

export function transitionBooking(eFrom: BookingStatus, eEvent: BookingEvent): BookingStatus {
  const eTo = BOOKING_TRANSITIONS[eFrom][eEvent];
  if (!eTo) throw new InvalidStateTransitionError('Booking', eFrom, eEvent);
  return eTo;
}

export function canTransitionBooking(eFrom: BookingStatus, eEvent: BookingEvent): boolean {
  return BOOKING_TRANSITIONS[eFrom][eEvent] !== undefined;
}

export type PaymentEvent =
  | 'CHECKOUT_STARTED'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUND_REQUESTED'
  | 'REFUND_SUCCEEDED'
  | 'REFUND_FAILED';

const PAYMENT_TRANSITIONS: Readonly<Record<PaymentStatus, Partial<Record<PaymentEvent, PaymentStatus>>>> = {
  CREATED: { CHECKOUT_STARTED: 'PENDING', SUCCEEDED: 'SUCCEEDED', FAILED: 'FAILED', CANCELLED: 'CANCELLED' },
  PENDING: { SUCCEEDED: 'SUCCEEDED', FAILED: 'FAILED', CANCELLED: 'CANCELLED' },
  SUCCEEDED: { REFUND_REQUESTED: 'REFUND_PENDING' },
  REFUND_PENDING: { REFUND_SUCCEEDED: 'REFUNDED', REFUND_FAILED: 'REFUND_FAILED' },
  REFUND_FAILED: { REFUND_REQUESTED: 'REFUND_PENDING' },
  FAILED: {},
  CANCELLED: {},
  REFUNDED: {},
};

export function transitionPayment(eFrom: PaymentStatus, eEvent: PaymentEvent): PaymentStatus {
  const eTo = PAYMENT_TRANSITIONS[eFrom][eEvent];
  if (!eTo) throw new InvalidStateTransitionError('Payment', eFrom, eEvent);
  return eTo;
}

export function canTransitionPayment(eFrom: PaymentStatus, eEvent: PaymentEvent): boolean {
  return PAYMENT_TRANSITIONS[eFrom][eEvent] !== undefined;
}
