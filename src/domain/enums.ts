export const USER_ROLES = ['STUDENT', 'COACH_ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const SESSION_KINDS = ['VOD_REVIEW', 'LIVE_COACHING', 'RANK_CLIMB_PLAN'] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

export const LANE_ROLES = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'] as const;
export type LaneRole = (typeof LANE_ROLES)[number];

export const TIERS = [
  'IRON',
  'BRONZE',
  'SILVER',
  'GOLD',
  'PLATINUM',
  'EMERALD',
  'DIAMOND',
  'MASTER',
  'GRANDMASTER',
  'CHALLENGER',
] as const;
export type Tier = (typeof TIERS)[number];

export const DIVISIONS = ['IV', 'III', 'II', 'I'] as const;
export type Division = (typeof DIVISIONS)[number];

/** Los tiers de ápice no tienen divisiones. */
export const APEX_TIERS: readonly Tier[] = ['MASTER', 'GRANDMASTER', 'CHALLENGER'];

export const SLOT_STATUSES = ['OPEN', 'BLOCKED'] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

export const BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'EXPIRED',
  'CANCELLED',
  'REFUNDED',
  'COMPLETED',
  'NO_SHOW',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Estados que ocupan el horario del coach. */
export const ACTIVE_BOOKING_STATUSES: readonly BookingStatus[] = ['PENDING_PAYMENT', 'CONFIRMED'];

export const PAYMENT_PROVIDERS = ['STRIPE', 'MERCADO_PAGO', 'PAYPAL', 'MOCK'] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export const PAYMENT_STATUSES = [
  'CREATED',
  'PENDING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'REFUND_PENDING',
  'REFUNDED',
  'REFUND_FAILED',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const REFUND_STATUSES = ['PENDING', 'SUCCEEDED', 'FAILED'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'es';

export const EMAIL_TEMPLATES = [
  'BOOKING_CREATED_COACH',
  'PAYMENT_CONFIRMED_STUDENT',
  'FEEDBACK_POSTED_STUDENT',
  'PASSWORD_RESET',
  'BOOKING_CANCELLED',
  'REFUND_PROCESSED',
  'BOOKING_RESCHEDULED',
] as const;
export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number];

export function isLocale(strValue: string): strValue is Locale {
  return (LOCALES as readonly string[]).includes(strValue);
}
