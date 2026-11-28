import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  BOOKING_STATUSES,
  DIVISIONS,
  EMAIL_TEMPLATES,
  LANE_ROLES,
  PAYMENT_PROVIDERS,
  PAYMENT_STATUSES,
  REFUND_STATUSES,
  SESSION_KINDS,
  SLOT_STATUSES,
  TIERS,
  USER_ROLES,
} from '@/domain/enums';

/** Todas las marcas de tiempo se guardan como timestamptz en UTC. */
const tsUtc = (strName: string) => timestamp(strName, { withTimezone: true, mode: 'date' });

export const userRoleEnum = pgEnum('user_role', USER_ROLES);
export const sessionKindEnum = pgEnum('session_kind', SESSION_KINDS);
export const laneRoleEnum = pgEnum('lane_role', LANE_ROLES);
export const tierEnum = pgEnum('tier', TIERS);
export const divisionEnum = pgEnum('division', DIVISIONS);
export const slotStatusEnum = pgEnum('slot_status', SLOT_STATUSES);
export const bookingStatusEnum = pgEnum('booking_status', BOOKING_STATUSES);
export const paymentProviderEnum = pgEnum('payment_provider', PAYMENT_PROVIDERS);
export const paymentStatusEnum = pgEnum('payment_status', PAYMENT_STATUSES);
export const refundStatusEnum = pgEnum('refund_status', REFUND_STATUSES);
export const emailTemplateEnum = pgEnum('email_template', EMAIL_TEMPLATES);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: userRoleEnum('role').notNull().default('STUDENT'),
    displayName: text('display_name').notNull(),
    avatarUrl: text('avatar_url'),
    bio: text('bio'),
    locale: text('locale').notNull().default('es'),
    timezone: text('timezone').notNull().default('America/Mexico_City'),
    createdAt: tsUtc('created_at').notNull().defaultNow(),
    updatedAt: tsUtc('updated_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_email_uq').on(t.email)],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: tsUtc('expires_at').notNull(),
    usedAt: tsUtc('used_at'),
    createdAt: tsUtc('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('prt_token_hash_uq').on(t.tokenHash)],
);

export const riotAccounts = pgTable(
  'riot_accounts',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    puuid: text('puuid').notNull(),
    gameName: text('game_name').notNull(),
    tagLine: text('tag_line').notNull(),
    platform: text('platform').notNull(),
    region: text('region').notNull(),
    linkedVia: text('linked_via', { enum: ['RSO', 'RIOT_ID'] }).notNull(),
    linkedAt: tsUtc('linked_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('riot_accounts_puuid_uq').on(t.puuid)],
);

export const studentProfiles = pgTable('student_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  currentTier: tierEnum('current_tier'),
  currentDivision: divisionEnum('current_division'),
  currentLp: integer('current_lp'),
  targetTier: tierEnum('target_tier'),
  targetDivision: divisionEnum('target_division'),
  mainRole: laneRoleEnum('main_role'),
  rankSyncedAt: tsUtc('rank_synced_at'),
});

export interface CoachChannels {
  twitch?: string;
  youtube?: string;
  x?: string;
  tiktok?: string;
}

export const coachProfiles = pgTable('coach_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  handle: text('handle').notNull(),
  headlineEs: text('headline_es').notNull(),
  headlineEn: text('headline_en').notNull(),
  bioEs: text('bio_es').notNull(),
  bioEn: text('bio_en').notNull(),
  peakRank: text('peak_rank').notNull(),
  peakLp: integer('peak_lp'),
  yearsChallenger: integer('years_challenger').notNull(),
  mainRoles: jsonb('main_roles').$type<string[]>().notNull().default([]),
  secondaryRoles: jsonb('secondary_roles').$type<string[]>().notNull().default([]),
  challengerSinceSeason: integer('challenger_since_season'),
  peakLadderRank: integer('peak_ladder_rank'),
  signatureChampion: text('signature_champion'),
  channels: jsonb('channels').$type<CoachChannels>().notNull().default({}),
  timezone: text('timezone').notNull().default('America/Mexico_City'),
});

export const sessionTypes = pgTable('session_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  kind: sessionKindEnum('kind').notNull(),
  nameEs: text('name_es').notNull(),
  nameEn: text('name_en').notNull(),
  descriptionEs: text('description_es').notNull(),
  descriptionEn: text('description_en').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  priceAmount: integer('price_amount').notNull(),
  currency: text('currency').notNull().default('USD'),
  sessionsIncluded: integer('sessions_included').notNull().default(1),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const availabilitySlots = pgTable(
  'availability_slots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    coachId: uuid('coach_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    startUtc: tsUtc('start_utc').notNull(),
    endUtc: tsUtc('end_utc').notNull(),
    status: slotStatusEnum('status').notNull().default('OPEN'),
    blockReason: text('block_reason'),
    createdAt: tsUtc('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('slots_coach_start_uq').on(t.coachId, t.startUtc),
    index('slots_start_idx').on(t.startUtc),
  ],
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    coachId: uuid('coach_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    sessionTypeId: uuid('session_type_id')
      .notNull()
      .references(() => sessionTypes.id, { onDelete: 'restrict' }),
    slotId: uuid('slot_id').references(() => availabilitySlots.id, { onDelete: 'set null' }),
    scheduledStartUtc: tsUtc('scheduled_start_utc').notNull(),
    scheduledEndUtc: tsUtc('scheduled_end_utc').notNull(),
    status: bookingStatusEnum('status').notNull().default('PENDING_PAYMENT'),
    replayUrl: text('replay_url'),
    replayFileKey: text('replay_file_key'),
    studentNotes: text('student_notes'),
    holdExpiresAt: tsUtc('hold_expires_at'),
    cancelledAt: tsUtc('cancelled_at'),
    cancelledBy: uuid('cancelled_by').references(() => users.id),
    cancelReason: text('cancel_reason'),
    version: integer('version').notNull().default(1),
    createdAt: tsUtc('created_at').notNull().defaultNow(),
    updatedAt: tsUtc('updated_at').notNull().defaultNow(),
  },
  (t) => [
    // Garantía a nivel BD contra doble reserva del mismo horario.
    uniqueIndex('bookings_active_slot_uq')
      .on(t.coachId, t.scheduledStartUtc)
      .where(sql`${t.status} in ('PENDING_PAYMENT', 'CONFIRMED')`),
    index('bookings_student_idx').on(t.studentId),
    index('bookings_start_idx').on(t.scheduledStartUtc),
  ],
);

export const bookingEvents = pgTable(
  'booking_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id').references(() => users.id),
    eventType: text('event_type').notNull(),
    fromStatus: bookingStatusEnum('from_status'),
    toStatus: bookingStatusEnum('to_status'),
    data: jsonb('data').$type<Record<string, unknown>>(),
    occurredAt: tsUtc('occurred_at').notNull().defaultNow(),
  },
  (t) => [index('booking_events_booking_idx').on(t.bookingId)],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'restrict' }),
    provider: paymentProviderEnum('provider').notNull(),
    providerCheckoutId: text('provider_checkout_id'),
    providerPaymentId: text('provider_payment_id'),
    amount: integer('amount').notNull(),
    currency: text('currency').notNull(),
    status: paymentStatusEnum('status').notNull().default('CREATED'),
    receiptNumber: serial('receipt_number'),
    paidAt: tsUtc('paid_at'),
    createdAt: tsUtc('created_at').notNull().defaultNow(),
    updatedAt: tsUtc('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('payments_booking_idx').on(t.bookingId),
    uniqueIndex('payments_provider_checkout_uq').on(t.provider, t.providerCheckoutId),
  ],
);

export const refunds = pgTable('refunds', {
  id: uuid('id').primaryKey().defaultRandom(),
  paymentId: uuid('payment_id')
    .notNull()
    .references(() => payments.id, { onDelete: 'restrict' }),
  providerRefundId: text('provider_refund_id'),
  amount: integer('amount').notNull(),
  status: refundStatusEnum('status').notNull().default('PENDING'),
  reason: text('reason'),
  requestedBy: uuid('requested_by').references(() => users.id),
  processedAt: tsUtc('processed_at'),
  createdAt: tsUtc('created_at').notNull().defaultNow(),
});

export const webhookEvents = pgTable(
  'webhook_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provider: paymentProviderEnum('provider').notNull(),
    eventId: text('event_id').notNull(),
    eventType: text('event_type').notNull(),
    receivedAt: tsUtc('received_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('webhook_events_uq').on(t.provider, t.eventId)],
);

/** Bitácora inmutable (HC-SRS-AUD-01). UPDATE/DELETE bloqueados por trigger. */
export const auditLog = pgTable(
  'audit_log',
  {
    id: serial('id').primaryKey(),
    occurredAt: tsUtc('occurred_at').notNull().defaultNow(),
    actorId: uuid('actor_id'),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    provider: paymentProviderEnum('provider'),
    amount: integer('amount'),
    currency: text('currency'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    prevHash: text('prev_hash').notNull(),
    hash: text('hash').notNull(),
  },
  (t) => [index('audit_entity_idx').on(t.entityType, t.entityId)],
);

export const sessionFeedback = pgTable('session_feedback', {
  bookingId: uuid('booking_id')
    .primaryKey()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  coachId: uuid('coach_id')
    .notNull()
    .references(() => users.id),
  summary: text('summary').notNull(),
  strengths: text('strengths'),
  improvements: text('improvements'),
  homework: text('homework'),
  createdAt: tsUtc('created_at').notNull().defaultNow(),
  updatedAt: tsUtc('updated_at').notNull().defaultNow(),
});

export const riotCache = pgTable('riot_cache', {
  key: text('key').primaryKey(),
  payload: jsonb('payload').notNull(),
  fetchedAt: tsUtc('fetched_at').notNull(),
  expiresAt: tsUtc('expires_at').notNull(),
});

export interface ChampionStat {
  strChampion: string;
  nGames: number;
  nWins: number;
  fKda: number;
}

export const statSnapshots = pgTable(
  'stat_snapshots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    capturedAt: tsUtc('captured_at').notNull().defaultNow(),
    tier: tierEnum('tier'),
    division: divisionEnum('division'),
    lp: integer('lp'),
    kda: real('kda'),
    winRate: real('win_rate'),
    topChampions: jsonb('top_champions').$type<ChampionStat[]>().notNull().default([]),
  },
  (t) => [index('stat_snapshots_user_idx').on(t.userId, t.capturedAt)],
);

export const reviews = pgTable('reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  body: text('body').notNull(),
  locale: text('locale').notNull().default('es'),
  rankBefore: text('rank_before'),
  rankAfter: text('rank_after'),
  approved: boolean('approved').notNull().default(false),
  createdAt: tsUtc('created_at').notNull().defaultNow(),
});

export const emailOutbox = pgTable('email_outbox', {
  id: uuid('id').primaryKey().defaultRandom(),
  toAddress: text('to_address').notNull(),
  template: emailTemplateEnum('template').notNull(),
  subject: text('subject').notNull(),
  html: text('html').notNull(),
  status: text('status', { enum: ['QUEUED', 'SENT', 'FAILED'] }).notNull().default('QUEUED'),
  error: text('error'),
  createdAt: tsUtc('created_at').notNull().defaultNow(),
  sentAt: tsUtc('sent_at'),
});

/** Ventanas de rate limit persistentes (login, registro, reset). */
export const rateLimitBuckets = pgTable('rate_limit_buckets', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStartsAt: tsUtc('window_starts_at').notNull(),
});

// ---------- Relaciones ----------
export const usersRelations = relations(users, ({ one, many }) => ({
  studentProfile: one(studentProfiles, { fields: [users.id], references: [studentProfiles.userId] }),
  riotAccount: one(riotAccounts, { fields: [users.id], references: [riotAccounts.userId] }),
  coachProfile: one(coachProfiles, { fields: [users.id], references: [coachProfiles.userId] }),
  bookings: many(bookings, { relationName: 'studentBookings' }),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  student: one(users, { fields: [bookings.studentId], references: [users.id], relationName: 'studentBookings' }),
  sessionType: one(sessionTypes, { fields: [bookings.sessionTypeId], references: [sessionTypes.id] }),
  slot: one(availabilitySlots, { fields: [bookings.slotId], references: [availabilitySlots.id] }),
  payments: many(payments),
  feedback: one(sessionFeedback, { fields: [bookings.id], references: [sessionFeedback.bookingId] }),
  events: many(bookingEvents),
}));

export const paymentsRelations = relations(payments, ({ one, many }) => ({
  booking: one(bookings, { fields: [payments.bookingId], references: [bookings.id] }),
  refunds: many(refunds),
}));

export const refundsRelations = relations(refunds, ({ one }) => ({
  payment: one(payments, { fields: [refunds.paymentId], references: [payments.id] }),
}));

export const bookingEventsRelations = relations(bookingEvents, ({ one }) => ({
  booking: one(bookings, { fields: [bookingEvents.bookingId], references: [bookings.id] }),
}));

export const sessionFeedbackRelations = relations(sessionFeedback, ({ one }) => ({
  booking: one(bookings, { fields: [sessionFeedback.bookingId], references: [bookings.id] }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  student: one(users, { fields: [reviews.studentId], references: [users.id] }),
}));

export type UserRow = typeof users.$inferSelect;
export type SessionTypeRow = typeof sessionTypes.$inferSelect;
export type SlotRow = typeof availabilitySlots.$inferSelect;
export type BookingRow = typeof bookings.$inferSelect;
export type PaymentRow = typeof payments.$inferSelect;
export type RefundRow = typeof refunds.$inferSelect;
export type AuditRow = typeof auditLog.$inferSelect;
export type FeedbackRow = typeof sessionFeedback.$inferSelect;
export type StudentProfileRow = typeof studentProfiles.$inferSelect;
export type RiotAccountRow = typeof riotAccounts.$inferSelect;
export type CoachProfileRow = typeof coachProfiles.$inferSelect;
export type StatSnapshotRow = typeof statSnapshots.$inferSelect;
export type ReviewRow = typeof reviews.$inferSelect;
