import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { users } from '@/db/schema';
import { seedDatabase } from '@/db/seed';
import { RiotTransientError, type RiotDataSource } from '@/integrations/riot/types';
import { MockRiotDataSource } from '@/integrations/riot/mock-riot-data-source';
import { auditRepository } from '@/repositories/audit-repository';
import { emailOutboxRepository, statSnapshotRepository } from '@/repositories/misc-repository';
import { bookingRepository } from '@/repositories/scheduling-repository';
import { createStudent, createTestContext, seedBasics, sendMockWebhook, type TestContext } from '../helpers/test-context';
import { paymentRepository } from '@/repositories/payment-repository';

describe('Autenticación (HC-SRS-ATH-01/02/05, SEC-02)', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await createTestContext();
  });
  afterEach(async () => ctx.close());

  it('guarda la contraseña con hash bcrypt (nunca en texto plano) y permite iniciar sesión', async () => {
    const { objUser } = await createStudent(ctx, 'Ana@Hexed.test');
    const [objRow] = await ctx.db.select().from(users).where(eq(users.id, objUser.id));
    expect(objRow!.email).toBe('ana@hexed.test');
    expect(objRow!.passwordHash).not.toContain('Password123');
    expect(objRow!.passwordHash).toMatch(/^\$2[aby]\$/);
    await expect(ctx.services.auth.login({ strEmail: 'ana@hexed.test', strPassword: 'Password123', strClientKey: 'k' })).resolves.toMatchObject({ id: objUser.id });
  });

  it('rechaza correo duplicado y credenciales incorrectas con mensaje genérico', async () => {
    await createStudent(ctx, 'dup@hexed.test');
    await expect(createStudent(ctx, 'dup@hexed.test')).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
    await expect(ctx.services.auth.login({ strEmail: 'dup@hexed.test', strPassword: 'mala', strClientKey: 'k2' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(ctx.services.auth.login({ strEmail: 'nadie@hexed.test', strPassword: 'mala', strClientKey: 'k2' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('limita intentos de inicio de sesión', async () => {
    await createStudent(ctx, 'rl@hexed.test');
    for (let i = 0; i < 10; i++) {
      await ctx.services.auth.login({ strEmail: 'rl@hexed.test', strPassword: 'mala', strClientKey: 'ip' }).catch(() => undefined);
    }
    await expect(ctx.services.auth.login({ strEmail: 'rl@hexed.test', strPassword: 'Password123', strClientKey: 'ip' })).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('recupera la contraseña con token de un solo uso enviado por correo', async () => {
    await createStudent(ctx, 'reset@hexed.test');
    const { strDebugToken } = await ctx.services.auth.requestPasswordReset({ strEmail: 'reset@hexed.test', eLocale: 'es' });
    expect(strDebugToken).toBeTruthy();
    const arrMails = await emailOutboxRepository.listByTemplate(ctx.db, 'PASSWORD_RESET');
    expect(arrMails[0]!.html).toContain(`/es/reset-password/${strDebugToken}`);
    await ctx.services.auth.resetPassword({ strToken: strDebugToken!, strNewPassword: 'NuevaClave2026' });
    await expect(ctx.services.auth.login({ strEmail: 'reset@hexed.test', strPassword: 'NuevaClave2026', strClientKey: 'x' })).resolves.toBeTruthy();
    await expect(ctx.services.auth.resetPassword({ strToken: strDebugToken!, strNewPassword: 'OtraClave2026' })).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
  });

  it('el token de recuperación vence a los 30 minutos', async () => {
    await createStudent(ctx, 'exp@hexed.test');
    const { strDebugToken } = await ctx.services.auth.requestPasswordReset({ strEmail: 'exp@hexed.test', eLocale: 'en' });
    ctx.clock.advanceMinutes(31);
    await expect(ctx.services.auth.resetPassword({ strToken: strDebugToken!, strNewPassword: 'NuevaClave2026' })).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
  });

  it('no revela si el correo existe al pedir recuperación', async () => {
    await expect(ctx.services.auth.requestPasswordReset({ strEmail: 'fantasma@hexed.test', eLocale: 'es' })).resolves.toEqual({});
  });
});

describe('RBAC (HC-SRS-ATH-06)', () => {
  let ctx: TestContext;
  let seed: Awaited<ReturnType<typeof seedBasics>>;
  beforeEach(async () => {
    ctx = await createTestContext();
    seed = await seedBasics(ctx.db, ctx.clock.now());
  });
  afterEach(async () => ctx.close());

  it('un alumno no puede ejecutar casos de uso del coach', async () => {
    const { objActor } = await createStudent(ctx);
    await expect(ctx.services.coach.searchStudents(objActor)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(ctx.services.availability.setSlotBlocked(objActor, seed.arrSlots[0]!.id, true, null)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(ctx.services.refunds.refundBooking(objActor, seed.arrSlots[0]!.id, null)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('el coach no puede reservar como alumno y un anónimo no puede hacer nada', async () => {
    await expect(
      ctx.services.bookings.createBooking(seed.objCoachActor, { strSessionTypeId: seed.objByKind.LIVE_COACHING.id, strSlotId: seed.arrSlots[0]!.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(ctx.services.profile.getOwnProfile(null)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('un alumno no ve la reserva de otro', async () => {
    const { objActor: a } = await createStudent(ctx, 'a@hexed.test');
    const { objActor: b } = await createStudent(ctx, 'b@hexed.test');
    const objBooking = await ctx.services.bookings.createBooking(a, { strSessionTypeId: seed.objByKind.LIVE_COACHING.id, strSlotId: seed.arrSlots[0]!.id });
    await expect(ctx.services.bookings.getBookingForActor(b, objBooking.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(ctx.services.bookings.getBookingForActor(seed.objCoachActor, objBooking.id)).resolves.toBeTruthy();
  });
});

describe('Perfil y cuenta Riot (HC-SRS-PR-01..05, ATH-03/04)', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await createTestContext();
    await seedBasics(ctx.db, ctx.clock.now());
  });
  afterEach(async () => ctx.close());

  it('vincula por Riot ID, sincroniza rango y guarda snapshot; luego desvincula', async () => {
    const { objActor } = await createStudent(ctx);
    const objLinked = await ctx.services.profile.linkRiotById(objActor, { strGameName: 'ValeMid', strTagLine: '#LAN' });
    expect(objLinked!.puuid).toMatch(/^mock-/);
    const { objProfile } = await ctx.services.profile.getOwnProfile(objActor);
    expect(objProfile!.currentTier).toBeTruthy();
    expect(await statSnapshotRepository.listByUser(ctx.db, objActor.strUserId)).toHaveLength(1);
    const objStats = await ctx.services.riotStats.getStudentStats(objActor.strUserId);
    expect(objStats.arrRecentMatches).toHaveLength(10);
    expect(objStats.arrTopChampions.length).toBeGreaterThan(0);

    await ctx.services.profile.unlinkRiot(objActor);
    const objAfter = await ctx.services.profile.getOwnProfile(objActor);
    expect(objAfter.objRiot).toBeNull();
    expect(objAfter.objProfile!.currentTier).toBeNull();
  });

  it('no permite vincular la misma cuenta Riot a dos usuarios', async () => {
    const { objActor: a } = await createStudent(ctx, 'a@hexed.test');
    const { objActor: b } = await createStudent(ctx, 'b@hexed.test');
    await ctx.services.profile.linkRiotById(a, { strGameName: 'Unico', strTagLine: 'LAN' });
    await expect(ctx.services.profile.linkRiotById(b, { strGameName: 'Unico', strTagLine: 'LAN' })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('informa cuando el Riot ID no existe', async () => {
    const { objActor } = await createStudent(ctx);
    await expect(ctx.services.profile.linkRiotById(objActor, { strGameName: 'notfoundXYZ', strTagLine: 'LAN' })).rejects.toMatchObject({ code: 'RIOT_ACCOUNT_NOT_FOUND' });
  });

  it('actualiza datos personales, meta de rango y rol (sanitizando la bio)', async () => {
    const { objActor } = await createStudent(ctx);
    const objUser = await ctx.services.profile.updatePersonalInfo(objActor, {
      strDisplayName: 'Vale',
      strAvatarUrl: 'https://example.com/a.png',
      strBio: '<b>Main</b> Ahri',
      strTimezone: 'Zona/Invalida',
      strLocale: 'en',
    });
    expect(objUser).toMatchObject({ displayName: 'Vale', bio: 'Main Ahri', timezone: 'America/Mexico_City', locale: 'en' });
    const objProfile = await ctx.services.profile.updateGoals(objActor, { eTargetTier: 'MASTER', eTargetDivision: 'II', eMainRole: 'MID' });
    expect(objProfile).toMatchObject({ targetTier: 'MASTER', targetDivision: null, mainRole: 'MID' });
    await expect(
      ctx.services.profile.updatePersonalInfo(objActor, { strDisplayName: 'X1', strAvatarUrl: 'javascript:alert(1)', strBio: null, strTimezone: 'UTC', strLocale: 'es' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('Degradación elegante con Riot caída (HC-SRS-TRUST-01)', () => {
  it('la vinculación queda hecha aunque Riot falle al sincronizar, y las estadísticas reportan indisponibilidad', async () => {
    const objMock = new MockRiotDataSource();
    const objFailing: RiotDataSource = {
      bIsMock: true,
      getAccountByRiotId: objMock.getAccountByRiotId.bind(objMock),
      getAccountByPuuid: objMock.getAccountByPuuid.bind(objMock),
      getRankedEntries: async () => {
        throw new RiotTransientError('503', 503);
      },
      getRecentMatches: async () => {
        throw new RiotTransientError('503', 503);
      },
    };
    const ctx = await createTestContext({ riotSource: objFailing });
    try {
      await seedBasics(ctx.db, ctx.clock.now());
      const { objActor } = await createStudent(ctx);
      await expect(ctx.services.profile.linkRiotById(objActor, { strGameName: 'Caido', strTagLine: 'LAN' })).resolves.toBeTruthy();
      await expect(ctx.services.riotStats.getStudentStats(objActor.strUserId)).rejects.toMatchObject({ code: 'RIOT_UNAVAILABLE' });
    } finally {
      await ctx.close();
    }
  });
});

describe('Dashboard del coach (HC-SRS-DASHC-02/03/05, AG-07, NOT-01)', () => {
  let ctx: TestContext;
  let seed: Awaited<ReturnType<typeof seedBasics>>;
  beforeEach(async () => {
    ctx = await createTestContext();
    seed = await seedBasics(ctx.db, ctx.clock.now());
  });
  afterEach(async () => ctx.close());

  it('solo permite feedback en sesiones completadas y notifica al alumno por correo', async () => {
    const { objActor } = await createStudent(ctx);
    const objBooking = await ctx.services.bookings.createBooking(objActor, { strSessionTypeId: seed.objByKind.LIVE_COACHING.id, strSlotId: seed.arrSlots[0]!.id });
    const { strPaymentId } = await ctx.services.payments.startCheckout(objActor, { strBookingId: objBooking.id, eProvider: 'PAYPAL', eLocale: 'es' });
    const objPayment = await paymentRepository.findById(ctx.db, strPaymentId);
    await sendMockWebhook(ctx, 'PAYPAL', { id: 'evt-fb', type: 'payment.succeeded', paymentId: strPaymentId, checkoutId: objPayment!.providerCheckoutId!, amount: objPayment!.amount });

    const objFeedback = { strBookingId: objBooking.id, strSummary: 'Buen control de oleadas en línea.', strStrengths: null, strImprovements: 'Rotaciones', strHomework: null };
    await expect(ctx.services.coach.saveFeedback(seed.objCoachActor, objFeedback)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(ctx.services.bookings.markCompleted(seed.objCoachActor, objBooking.id)).rejects.toMatchObject({ code: 'VALIDATION' });

    ctx.clock.set(new Date(objBooking.scheduledEndUtc.getTime() + 60_000));
    await ctx.services.bookings.markCompleted(seed.objCoachActor, objBooking.id);
    await ctx.services.coach.saveFeedback(seed.objCoachActor, objFeedback);
    await ctx.services.coach.saveFeedback(seed.objCoachActor, { ...objFeedback, strSummary: 'Versión editada del resumen.' });
    expect(await emailOutboxRepository.listByTemplate(ctx.db, 'FEEDBACK_POSTED_STUDENT')).toHaveLength(1);
    const objDetail = await ctx.services.bookings.getBookingForActor(objActor, objBooking.id);
    expect(objDetail.objFeedback!.summary).toBe('Versión editada del resumen.');
  });

  it('agrega slots desde plantilla, bloquea uno y lo excluye de la disponibilidad', async () => {
    const { nCreated } = await ctx.services.availability.addSlots(seed.objCoachActor, {
      strStartDate: '2026-12-14',
      strEndDate: '2026-12-18',
      arrWeekdays: [1, 2, 3, 4, 5],
      arrTimes: ['10:00'],
      nSlotMinutes: 90,
      strTimezone: 'America/Mexico_City',
    });
    expect(nCreated).toBe(5);
    const objTarget = seed.arrSlots[2]!;
    await ctx.services.availability.setSlotBlocked(seed.objCoachActor, objTarget.id, true, 'Torneo');
    const objAvail = await ctx.services.availability.getAvailability({ strSessionTypeId: seed.objByKind.VOD_REVIEW.id });
    expect(objAvail.arrSlots.find((s) => s.strSlotId === objTarget.id)!.eReason).toBe('BLOCKED');
    expect(objAvail.arrSlots.filter((s) => s.bIsSlotAvailable).length).toBeGreaterThan(5);
  });

  it('no permite eliminar ni bloquear un horario con reserva activa', async () => {
    const { objActor } = await createStudent(ctx);
    await ctx.services.bookings.createBooking(objActor, { strSessionTypeId: seed.objByKind.LIVE_COACHING.id, strSlotId: seed.arrSlots[0]!.id });
    await expect(ctx.services.availability.removeSlot(seed.objCoachActor, seed.arrSlots[0]!.id)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(ctx.services.availability.setSlotBlocked(seed.objCoachActor, seed.arrSlots[0]!.id, true, null)).rejects.toMatchObject({ code: 'CONFLICT' });
    await ctx.services.availability.removeSlot(seed.objCoachActor, seed.arrSlots[1]!.id);
  });

  it('busca alumnos por nombre o correo', async () => {
    await createStudent(ctx, 'valeria@hexed.test');
    await createStudent(ctx, 'diego@hexed.test');
    expect(await ctx.services.coach.searchStudents(seed.objCoachActor, 'diego')).toHaveLength(1);
    expect(await ctx.services.coach.searchStudents(seed.objCoachActor)).toHaveLength(2);
  });
});

describe('Seed de demostración', () => {
  it('genera datos coherentes con bitácora íntegra', async () => {
    const ctx = await createTestContext();
    try {
      const objResult = await seedDatabase(ctx.db, ctx.clock.now(), 'SeedTest2026');
      expect(objResult.bSkipped).toBe(false);
      expect((await auditRepository.verifyChain(ctx.db)).bIsValid).toBe(true);
      const objCoach = await ctx.services.catalog.getCoachPublicProfile();
      expect(objCoach!.profile.yearsChallenger).toBeGreaterThanOrEqual(3);
      const { arrReviews } = await ctx.services.catalog.listTestimonials();
      expect(arrReviews.length).toBeGreaterThan(0);
      expect((await bookingRepository.listDetailed(ctx.db, { dtNow: ctx.clock.now() })).length).toBeGreaterThan(5);
      expect((await seedDatabase(ctx.db)).bSkipped).toBe(true);
    } finally {
      await ctx.close();
    }
  });
});
