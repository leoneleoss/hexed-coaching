import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { sql } from 'drizzle-orm';
import type { Database } from './client';
import {
  availabilitySlots,
  bookingEvents,
  bookings,
  coachProfiles,
  payments,
  refunds,
  reviews,
  riotAccounts,
  sessionFeedback,
  sessionTypes,
  statSnapshots,
  studentProfiles,
  users,
} from './schema';
import type { BookingStatus, Division, LaneRole, PaymentProvider, Tier } from '@/domain/enums';
import { rankToScore } from '@/domain/rank';
import { TIERS, DIVISIONS } from '@/domain/enums';
import { mockPuuidFor } from '@/integrations/riot/mock-riot-data-source';
import { auditRepository } from '@/repositories/audit-repository';

/**
 * Credenciales de prueba SOLO para desarrollo local (documentadas en README).
 * Se pueden cambiar con SEED_PASSWORD. Nunca ejecutar este seed en producción.
 */
export const SEED_COACH_EMAIL = 'coach@hexedcoaching.test';
export const SEED_STUDENT_EMAIL = 'alumno@hexedcoaching.test';
export const SEED_DEFAULT_PASSWORD = 'HexedDemo2026';

const COACH_TZ = 'America/Mexico_City';

interface SeedStudent {
  strName: string;
  strEmail: string;
  strGameName: string;
  strTag: string;
  eTier: Tier;
  eDivision: Division | null;
  nLp: number;
  eTargetTier: Tier;
  eTargetDivision: Division | null;
  eRole: LaneRole;
  strTimezone: string;
  strLocale: 'es' | 'en';
  strBio: string;
}

const STUDENTS: SeedStudent[] = [
  { strName: 'Valeria Ortiz', strEmail: SEED_STUDENT_EMAIL, strGameName: 'ValeMidOrFeed', strTag: 'LAN', eTier: 'GOLD', eDivision: 'II', nLp: 54, eTargetTier: 'PLATINUM', eTargetDivision: 'IV', eRole: 'MID', strTimezone: 'America/Mexico_City', strLocale: 'es', strBio: 'Main Ahri. Quiero dejar de tirar la línea después de los 15 minutos.' },
  { strName: 'Diego Ramírez', strEmail: 'diego@hexedcoaching.test', strGameName: 'DiegoJgl', strTag: 'LAN', eTier: 'PLATINUM', eDivision: 'I', nLp: 78, eTargetTier: 'EMERALD', eTargetDivision: 'IV', eRole: 'JUNGLE', strTimezone: 'America/Bogota', strLocale: 'es', strBio: 'Jungla de tempo. Me cuesta leer al jungla rival.' },
  { strName: 'Sofía Herrera', strEmail: 'sofia@hexedcoaching.test', strGameName: 'SofiSupp', strTag: 'LAS', eTier: 'SILVER', eDivision: 'I', nLp: 32, eTargetTier: 'GOLD', eTargetDivision: 'IV', eRole: 'SUPPORT', strTimezone: 'America/Argentina/Buenos_Aires', strLocale: 'es', strBio: 'Soporte de enganche. Quiero mejorar el roaming.' },
  { strName: 'Mateo López', strEmail: 'mateo@hexedcoaching.test', strGameName: 'MateoTopGap', strTag: 'LAN', eTier: 'EMERALD', eDivision: 'III', nLp: 12, eTargetTier: 'DIAMOND', eTargetDivision: 'IV', eRole: 'TOP', strTimezone: 'America/Mexico_City', strLocale: 'es', strBio: 'Top de tanques. Necesito entender cuándo hacer TP.' },
  { strName: 'Lucas Fernández', strEmail: 'lucas@hexedcoaching.test', strGameName: 'LucasADC', strTag: 'LAS', eTier: 'GOLD', eDivision: 'IV', nLp: 8, eTargetTier: 'GOLD', eTargetDivision: 'I', eRole: 'ADC', strTimezone: 'America/Santiago', strLocale: 'es', strBio: 'Tirador. Muero demasiado en peleas de equipo.' },
  { strName: 'Emily Carter', strEmail: 'emily@hexedcoaching.test', strGameName: 'EmCarter', strTag: 'NA1', eTier: 'DIAMOND', eDivision: 'IV', nLp: 41, eTargetTier: 'MASTER', eTargetDivision: null, eRole: 'MID', strTimezone: 'America/New_York', strLocale: 'en', strBio: 'Control mage player chasing Master this split.' },
  { strName: 'Andrés Morales', strEmail: 'andres@hexedcoaching.test', strGameName: 'AndyClimbs', strTag: 'LAN', eTier: 'BRONZE', eDivision: 'I', nLp: 67, eTargetTier: 'SILVER', eTargetDivision: 'II', eRole: 'JUNGLE', strTimezone: 'America/Guatemala', strLocale: 'es', strBio: 'Empecé hace un año. Quiero una base sólida.' },
  { strName: 'Noah Kim', strEmail: 'noah@hexedcoaching.test', strGameName: 'NoahWard', strTag: 'NA1', eTier: 'PLATINUM', eDivision: 'III', nLp: 25, eTargetTier: 'EMERALD', eTargetDivision: 'IV', eRole: 'SUPPORT', strTimezone: 'America/Los_Angeles', strLocale: 'en', strBio: 'Enchanter support, want better vision control.' },
];

/** Rango N "pasos" de 100 LP por debajo del actual (para simular progreso histórico). */
function rankStepsBelow(eTier: Tier, eDivision: Division | null, nLp: number, nStepsLp: number): { eTier: Tier; eDivision: Division | null; nLp: number } {
  let nScore = rankToScore({ eTier, eDivision, nLp }) - nStepsLp;
  nScore = Math.max(0, nScore);
  const nMasterBase = TIERS.indexOf('MASTER') * 400;
  if (nScore >= nMasterBase) return { eTier: 'MASTER', eDivision: null, nLp: nScore - nMasterBase };
  const nTier = Math.floor(nScore / 400);
  const nDiv = Math.floor((nScore % 400) / 100);
  return { eTier: TIERS[nTier] ?? 'IRON', eDivision: DIVISIONS[nDiv] ?? 'IV', nLp: nScore % 100 };
}

export async function seedDatabase(db: Database, dtNow: Date = new Date(), strPassword = SEED_DEFAULT_PASSWORD) {
  // Se omite solo si ya hay un coach: así puede sembrarse una base donde alguien ya se registró.
  const [{ n: nExisting } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(users).where(sql`${users.role} = 'COACH_ADMIN'`);
  if (nExisting > 0) return { bSkipped: true };

  const strHash = await bcrypt.hash(strPassword, 10);

  // --- Coach ---
  const [objCoach] = await db
    .insert(users)
    .values({ email: SEED_COACH_EMAIL, passwordHash: strHash, role: 'COACH_ADMIN', displayName: 'Hexed', timezone: COACH_TZ, locale: 'es', bio: 'Challenger, coach y creador de contenido.' })
    .returning();
  if (!objCoach) throw new Error('No se pudo crear el coach');
  await db.insert(coachProfiles).values({
    userId: objCoach.id,
    handle: 'Hexed',
    headlineEs: 'Challenger por más de 3 años. Mid y jungla.',
    headlineEn: 'Challenger for over 3 years. Mid and jungle.',
    bioEs:
      'Juego en la cima de la escalera clasificatoria desde hace más de tres años y transmito mis partidas explicando cada decisión. En las sesiones revisamos tus replays, detectamos los patrones que te cuestan partidas y salimos con un plan concreto para tus próximas 20 partidas.\n\nTrabajo sobre todo macro, manejo de oleadas, tempo de jungla y toma de decisiones en medio juego.',
    bioEn:
      "I've played at the top of the ranked ladder for over three years and stream my games explaining every decision. In sessions we review your replays, find the patterns that lose you games and leave with a concrete plan for your next 20 games.\n\nI mostly work on macro, wave management, jungle tempo and mid-game decision making.",
    peakRank: 'Challenger',
    peakLp: 1420,
    yearsChallenger: 3,
    mainRoles: ['MID', 'JUNGLE'],
    // Reemplazar por los canales reales del coach.
    channels: { twitch: 'https://www.twitch.tv/', youtube: 'https://www.youtube.com/', x: 'https://x.com/' },
    timezone: COACH_TZ,
  });

  // --- Catálogo ---
  const arrTypes = await db
    .insert(sessionTypes)
    .values([
      {
        slug: 'vod-review',
        kind: 'VOD_REVIEW',
        nameEs: 'Revisión de VOD',
        nameEn: 'VOD review',
        descriptionEs: 'Analizamos juntos una de tus partidas: decisiones, posicionamiento y uso del mapa. Recibes notas y tres puntos a corregir.',
        descriptionEn: 'We go through one of your games together: decisions, positioning and map usage. You get notes and three things to fix.',
        durationMinutes: 60,
        priceAmount: 2500,
        sortOrder: 1,
      },
      {
        slug: 'live-coaching',
        kind: 'LIVE_COACHING',
        nameEs: 'Coaching en vivo por rol',
        nameEn: 'Live role coaching',
        descriptionEs: 'Juegas mientras te acompaño por voz. Corregimos en el momento las decisiones de tu rol y repasamos al final.',
        descriptionEn: 'You play while I coach you over voice. We fix your role decisions in the moment and debrief at the end.',
        durationMinutes: 90,
        priceAmount: 4000,
        sortOrder: 2,
      },
      {
        slug: 'rank-climb-plan',
        kind: 'RANK_CLIMB_PLAN',
        nameEs: 'Plan de ascenso de rango',
        nameEn: 'Rank climbing plan',
        descriptionEs: 'Cuatro sesiones en un mes con objetivos semanales, revisión de progreso con tus estadísticas y ajustes del champion pool.',
        descriptionEn: 'Four sessions over a month with weekly goals, progress reviews using your stats and champion pool adjustments.',
        durationMinutes: 60,
        priceAmount: 13000,
        sessionsIncluded: 4,
        sortOrder: 3,
      },
    ])
    .returning();
  const objType = Object.fromEntries(arrTypes.map((t) => [t.kind, t])) as Record<'VOD_REVIEW' | 'LIVE_COACHING' | 'RANK_CLIMB_PLAN', (typeof arrTypes)[number]>;

  // --- Agenda: lunes a sábado, 3 bloques de 90 min en hora de CDMX, de -21 a +21 días ---
  const dtTodayLocal = DateTime.fromJSDate(dtNow).setZone(COACH_TZ).startOf('day');
  const arrSlotValues: (typeof availabilitySlots.$inferInsert)[] = [];
  for (let nDay = -21; nDay <= 21; nDay++) {
    const dtDay = dtTodayLocal.plus({ days: nDay });
    if (dtDay.weekday === 7) continue;
    for (const [nHour, nMinute] of [
      [17, 0],
      [18, 30],
      [20, 0],
    ] as const) {
      const dtStart = dtDay.set({ hour: nHour, minute: nMinute }).toUTC().toJSDate();
      const bBlocked = nDay > 0 && dtDay.weekday === 3 && nHour === 20; // miércoles noche: stream
      arrSlotValues.push({
        coachId: objCoach.id,
        startUtc: dtStart,
        endUtc: new Date(dtStart.getTime() + 90 * 60_000),
        status: bBlocked ? 'BLOCKED' : 'OPEN',
        blockReason: bBlocked ? 'Stream programado' : null,
      });
    }
  }
  const arrSlots = (await db.insert(availabilitySlots).values(arrSlotValues).returning()).sort((a, b) => a.startUtc.getTime() - b.startUtc.getTime());
  const arrPastSlots = arrSlots.filter((s) => s.endUtc < dtNow && s.status === 'OPEN');
  const arrFutureSlots = arrSlots.filter((s) => s.startUtc.getTime() > dtNow.getTime() + 3 * 3600_000 && s.status === 'OPEN');

  // --- Alumnos ---
  const arrStudentRows: (typeof users.$inferSelect)[] = [];
  for (const objStudent of STUDENTS) {
    const [objUser] = await db
      .insert(users)
      .values({ email: objStudent.strEmail, passwordHash: strHash, role: 'STUDENT', displayName: objStudent.strName, timezone: objStudent.strTimezone, locale: objStudent.strLocale, bio: objStudent.strBio })
      .returning();
    if (!objUser) continue;
    const bIsNa = objStudent.strTag === 'NA1';
    await db.insert(studentProfiles).values({
      userId: objUser.id,
      currentTier: objStudent.eTier,
      currentDivision: objStudent.eDivision,
      currentLp: objStudent.nLp,
      targetTier: objStudent.eTargetTier,
      targetDivision: objStudent.eTargetDivision,
      mainRole: objStudent.eRole,
      rankSyncedAt: dtNow,
    });
    await db.insert(riotAccounts).values({
      userId: objUser.id,
      puuid: mockPuuidFor(objStudent.strGameName, objStudent.strTag),
      gameName: objStudent.strGameName,
      tagLine: objStudent.strTag,
      platform: bIsNa ? 'na1' : objStudent.strTag === 'LAS' ? 'la2' : 'la1',
      region: 'americas',
      linkedVia: 'RIOT_ID',
    });
    // 8 capturas semanales con tendencia ascendente (y algún bache) hasta el rango actual.
    for (let nWeek = 7; nWeek >= 0; nWeek--) {
      const nBehind = nWeek * 38 + (nWeek % 3 === 1 ? 25 : 0);
      const objRank = rankStepsBelow(objStudent.eTier, objStudent.eDivision, objStudent.nLp, nBehind);
      await db.insert(statSnapshots).values({
        userId: objUser.id,
        capturedAt: new Date(dtNow.getTime() - nWeek * 7 * 86_400_000 - 3600_000),
        tier: objRank.eTier,
        division: objRank.eDivision,
        lp: objRank.nLp,
        kda: Number((2.1 + (7 - nWeek) * 0.12 + (nWeek % 2 ? -0.15 : 0.1)).toFixed(2)),
        winRate: Number((0.46 + (7 - nWeek) * 0.01).toFixed(2)),
        topChampions: [],
      });
    }
    arrStudentRows.push(objUser);
  }

  // --- Reservas y pagos con su bitácora ---
  const arrProviders: PaymentProvider[] = ['PAYPAL', 'MERCADO_PAGO', 'STRIPE'];
  let nReceipt = 0;
  async function createBookingWithPayment(dto: {
    nStudent: number;
    objSlot: (typeof arrSlots)[number];
    eKind: 'VOD_REVIEW' | 'LIVE_COACHING' | 'RANK_CLIMB_PLAN';
    eStatus: BookingStatus;
    eProvider?: PaymentProvider;
    bRefunded?: boolean;
    strNotes?: string;
  }) {
    const objStudent = arrStudentRows[dto.nStudent];
    if (!objStudent) return null;
    const objSessionType = objType[dto.eKind];
    const dtStart = dto.objSlot.startUtc;
    const [objBooking] = await db
      .insert(bookings)
      .values({
        studentId: objStudent.id,
        coachId: objCoach!.id,
        sessionTypeId: objSessionType.id,
        slotId: dto.objSlot.id,
        scheduledStartUtc: dtStart,
        scheduledEndUtc: new Date(dtStart.getTime() + objSessionType.durationMinutes * 60_000),
        status: dto.eStatus,
        replayUrl: dto.eKind === 'VOD_REVIEW' ? 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' : null,
        studentNotes: dto.strNotes ?? null,
        holdExpiresAt: dto.eStatus === 'PENDING_PAYMENT' ? new Date(dtNow.getTime() + 15 * 60_000) : null,
        cancelledAt: dto.eStatus === 'CANCELLED' || dto.eStatus === 'REFUNDED' ? new Date(Math.min(dtStart.getTime() - 3 * 86_400_000, dtNow.getTime() - 3_600_000)) : null,
        cancelledBy: dto.eStatus === 'CANCELLED' || dto.eStatus === 'REFUNDED' ? objStudent.id : null,
        cancelReason: dto.eStatus === 'CANCELLED' || dto.eStatus === 'REFUNDED' ? 'Se me cruzó un examen.' : null,
        // Nunca en el futuro: una reserva próxima se "creó" horas antes de ejecutar el seed (DEF-01).
        createdAt: new Date(Math.min(dtStart.getTime() - 5 * 86_400_000, dtNow.getTime() - (nReceipt + 2) * 3_600_000)),
      })
      .returning();
    if (!objBooking) return null;
    await db.insert(bookingEvents).values({ bookingId: objBooking.id, eventType: 'CREATED', toStatus: 'PENDING_PAYMENT', actorId: objStudent.id, occurredAt: objBooking.createdAt });
    if (dto.eStatus === 'PENDING_PAYMENT' || !dto.eProvider) return objBooking;

    const dtPaid = new Date(objBooking.createdAt.getTime() + 6 * 60_000);
    nReceipt++;
    const strCheckout = `seed_${dto.eProvider.toLowerCase()}_${nReceipt}`;
    const [objPayment] = await db
      .insert(payments)
      .values({
        bookingId: objBooking.id,
        provider: dto.eProvider,
        providerCheckoutId: strCheckout,
        providerPaymentId: `${strCheckout}_pay`,
        amount: objSessionType.priceAmount,
        currency: 'USD',
        status: dto.bRefunded ? 'REFUNDED' : 'SUCCEEDED',
        paidAt: dtPaid,
        createdAt: objBooking.createdAt,
      })
      .returning();
    if (!objPayment) return objBooking;
    const objAuditBase = { strActorId: objStudent.id, strEntityType: 'PAYMENT' as const, strEntityId: objPayment.id, eProvider: dto.eProvider, curAmount: objPayment.amount, strCurrency: 'USD', objPayload: { bookingId: objBooking.id, seed: true } };
    await auditRepository.append(db, { ...objAuditBase, strAction: 'PAYMENT_CREATED' }, objBooking.createdAt);
    await auditRepository.append(db, { ...objAuditBase, strAction: 'CHECKOUT_STARTED' }, new Date(objBooking.createdAt.getTime() + 1000));
    await auditRepository.append(db, { ...objAuditBase, strActorId: null, strAction: 'PAYMENT_SUCCEEDED' }, dtPaid);
    await db.insert(bookingEvents).values({ bookingId: objBooking.id, eventType: 'PAYMENT_SUCCEEDED', fromStatus: 'PENDING_PAYMENT', toStatus: 'CONFIRMED', occurredAt: dtPaid });
    if (dto.bRefunded) {
      const dtRefund = new Date(Math.min(dtStart.getTime() - 2 * 86_400_000, dtNow.getTime() - 1_800_000));
      const [objRefund] = await db
        .insert(refunds)
        .values({ paymentId: objPayment.id, amount: objPayment.amount, status: 'SUCCEEDED', providerRefundId: `${strCheckout}_refund`, reason: 'Cancelación con más de 24 h', requestedBy: objCoach!.id, processedAt: dtRefund })
        .returning();
      if (objRefund) {
        const objRefundAudit = { strActorId: objCoach!.id, strEntityType: 'REFUND' as const, strEntityId: objRefund.id, eProvider: dto.eProvider, curAmount: objRefund.amount, strCurrency: 'USD', objPayload: { paymentId: objPayment.id, seed: true } };
        await auditRepository.append(db, { ...objRefundAudit, strAction: 'REFUND_REQUESTED' }, dtRefund);
        await auditRepository.append(db, { ...objRefundAudit, strAction: 'REFUND_SUCCEEDED' }, new Date(dtRefund.getTime() + 2000));
      }
    }
    // Historial coherente con el estado final (lo que muestra el detalle de la sesión).
    if (objBooking.cancelledAt) {
      await db.insert(bookingEvents).values({ bookingId: objBooking.id, eventType: 'STUDENT_CANCEL', fromStatus: 'CONFIRMED', toStatus: 'CANCELLED', actorId: objStudent.id, occurredAt: objBooking.cancelledAt });
    }
    if (dto.eStatus === 'REFUNDED') {
      const dtRefunded = new Date(Math.min(dtStart.getTime() - 2 * 86_400_000, dtNow.getTime() - 1_800_000) + 2000);
      await db.insert(bookingEvents).values({ bookingId: objBooking.id, eventType: 'REFUND_SUCCEEDED', fromStatus: 'CANCELLED', toStatus: 'REFUNDED', actorId: objCoach!.id, occurredAt: dtRefunded });
    }
    if (dto.eStatus === 'COMPLETED' || dto.eStatus === 'NO_SHOW') {
      const eEvent = dto.eStatus === 'COMPLETED' ? 'MARK_COMPLETED' : 'MARK_NO_SHOW';
      await db.insert(bookingEvents).values({ bookingId: objBooking.id, eventType: eEvent, fromStatus: 'CONFIRMED', toStatus: dto.eStatus, actorId: objCoach!.id, occurredAt: objBooking.scheduledEndUtc });
    }
    return objBooking;
  }

  // Pasadas: completadas con feedback, una inasistencia y una reembolsada.
  const arrFeedback = [
    { strSummary: 'Buen laning, pero perdiste el control del mapa después de la primera torre. Rotaste tarde a los dragones 2 y 3.', strStrengths: 'Trading en nivel 2-3 y uso del cooldown del rival.', strImprovements: 'Empujar la oleada antes de rotar; mirar el temporizador de objetivos.', strHomework: 'En 10 partidas: rotar al río 45 s antes de cada dragón y anotar si llegaste primero.' },
    { strSummary: 'Tu ruta inicial es sólida; el problema está en los minutos 6 a 10, donde no sigues al jungla rival.', strStrengths: 'Full clear limpio y buen smite en objetivos.', strImprovements: 'Trackear al jungla rival según su primer campamento.', strHomework: 'Antes de cada partida, escribe en el chat de equipo dónde crees que empieza el jungla rival.' },
    { strSummary: 'Mucho mejor posicionamiento en peleas. Aún entras demasiado pronto cuando el engage no está disponible.', strStrengths: 'Visión en la jungla rival antes de Barón.', strImprovements: 'Esperar el engage de tu equipo; revisar cooldowns clave.', strHomework: 'Revisa 3 peleas de tus replays y anota quién inició y por qué.' },
  ];
  let nPast = 0;
  for (const objSlot of arrPastSlots.filter((_, i) => i % 4 === 0).slice(0, 12)) {
    const nStudent = nPast % arrStudentRows.length;
    const eKind = (['VOD_REVIEW', 'LIVE_COACHING', 'RANK_CLIMB_PLAN'] as const)[nPast % 3] ?? 'VOD_REVIEW';
    const eStatus: BookingStatus = nPast === 5 ? 'NO_SHOW' : nPast === 8 ? 'REFUNDED' : 'COMPLETED';
    const objBooking = await createBookingWithPayment({ nStudent, objSlot, eKind, eStatus, eProvider: arrProviders[nPast % 3], bRefunded: eStatus === 'REFUNDED' });
    if (objBooking && eStatus === 'COMPLETED' && nPast % 2 === 0) {
      const objFb = arrFeedback[nPast % arrFeedback.length]!;
      await db.insert(sessionFeedback).values({
        bookingId: objBooking.id,
        coachId: objCoach.id,
        summary: objFb.strSummary,
        strengths: objFb.strStrengths,
        improvements: objFb.strImprovements,
        homework: objFb.strHomework,
        createdAt: objBooking.scheduledEndUtc,
      });
    }
    nPast++;
  }

  // Próximas: confirmadas, una pendiente de pago (alumno demo) y una cancelada pendiente de reembolso.
  const arrUpcomingSlots = arrFutureSlots.filter((_, i) => i % 3 === 1);
  const arrUpcomingPlan: { nStudent: number; eKind: 'VOD_REVIEW' | 'LIVE_COACHING' | 'RANK_CLIMB_PLAN'; eStatus: BookingStatus; strNotes?: string }[] = [
    { nStudent: 0, eKind: 'LIVE_COACHING', eStatus: 'CONFIRMED', strNotes: 'Quiero trabajar el medio juego con Ahri.' },
    { nStudent: 1, eKind: 'VOD_REVIEW', eStatus: 'CONFIRMED', strNotes: 'Partida donde perdimos con 5k de oro de ventaja.' },
    { nStudent: 3, eKind: 'RANK_CLIMB_PLAN', eStatus: 'CONFIRMED' },
    { nStudent: 5, eKind: 'LIVE_COACHING', eStatus: 'CONFIRMED' },
    { nStudent: 2, eKind: 'VOD_REVIEW', eStatus: 'CANCELLED' },
    { nStudent: 7, eKind: 'VOD_REVIEW', eStatus: 'CONFIRMED' },
  ];
  for (const [nIndex, objPlan] of arrUpcomingPlan.entries()) {
    const objSlot = arrUpcomingSlots[nIndex + 1];
    if (!objSlot) break;
    await createBookingWithPayment({ ...objPlan, objSlot, eProvider: arrProviders[nIndex % 3] });
  }

  // --- Reseñas (LAN-02) ---
  const arrReviewData = [
    { n: 0, rating: 5, locale: 'es', before: 'Plata I', after: 'Oro II', body: 'En tres sesiones entendí por qué perdía partidas ganadas. Las tareas después de cada sesión son lo mejor.' },
    { n: 1, rating: 5, locale: 'es', before: 'Oro III', after: 'Platino I', body: 'Me enseñó a trackear al jungla rival desde el minuto uno. Mi tasa de victorias subió muchísimo.' },
    { n: 5, rating: 5, locale: 'en', before: 'Emerald I', after: 'Diamond IV', body: 'Clear, honest feedback. The VOD review showed me habits I had no idea I had.' },
    { n: 3, rating: 4, locale: 'es', before: 'Esmeralda IV', after: 'Esmeralda III', body: 'Muy buen análisis de oleadas. Me hubiera gustado más tiempo para preguntas, pero vale cada peso.' },
    { n: 7, rating: 5, locale: 'en', before: 'Gold I', after: 'Platinum III', body: 'Finally understand when to roam as support and when to stay. Booking in my time zone was easy.' },
    { n: 2, rating: 5, locale: 'es', before: 'Bronce I', after: 'Plata I', body: 'Paciente y muy claro. El plan de ascenso me dio una rutina para cada semana.' },
  ];
  for (const objReview of arrReviewData) {
    const objStudent = arrStudentRows[objReview.n];
    if (!objStudent) continue;
    await db.insert(reviews).values({ studentId: objStudent.id, rating: objReview.rating, body: objReview.body, locale: objReview.locale, rankBefore: objReview.before, rankAfter: objReview.after, approved: true });
  }

  return { bSkipped: false, nStudents: arrStudentRows.length, nSlots: arrSlots.length };
}
