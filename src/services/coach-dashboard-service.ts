import type { Locale, PaymentProvider } from '@/domain/enums';
import { NotFoundError, ValidationError } from '@/domain/errors';
import { auditRepository } from '@/repositories/audit-repository';
import { feedbackRepository } from '@/repositories/misc-repository';
import { paymentRepository } from '@/repositories/payment-repository';
import { bookingRepository } from '@/repositories/scheduling-repository';
import { riotAccountRepository, userRepository } from '@/repositories/user-repository';
import { sanitizeOptional, sanitizeText } from '@/lib/sanitize';
import type { NotificationService } from './notification-service';
import type { RiotStatsService } from './riot-stats-service';
import { assertRole, type Actor, type ServiceDeps } from './types';

export interface RevenueRow {
  eProvider: PaymentProvider;
  nCount: number;
  curGross: number;
  curRefunded: number;
  curNet: number;
}

/** Dashboard del coach (HC-SRS-DASHC-01..06) y disparo de NOT-01. */
export function createCoachDashboardService(deps: ServiceDeps, notifications: NotificationService, riotStats: RiotStatsService) {
  return {
    /** DASHC-01: sesiones próximas y pasadas. */
    async listSessions(objActor: Actor | null, eWhen: 'upcoming' | 'past') {
      assertRole(objActor, 'COACH_ADMIN');
      return bookingRepository.listDetailed(deps.db, { strCoachId: objActor.strUserId, eWhen, dtNow: deps.clock.now(), nLimit: 200 });
    },

    async getOverview(objActor: Actor | null) {
      assertRole(objActor, 'COACH_ADMIN');
      const dtNow = deps.clock.now();
      const dtMonthStart = new Date(Date.UTC(dtNow.getUTCFullYear(), dtNow.getUTCMonth(), 1));
      const [arrUpcoming, arrPast, nStudents, arrRevenue] = await Promise.all([
        bookingRepository.listDetailed(deps.db, { strCoachId: objActor.strUserId, eWhen: 'upcoming', dtNow, nLimit: 50 }),
        bookingRepository.listDetailed(deps.db, { strCoachId: objActor.strUserId, eWhen: 'past', dtNow, nLimit: 50 }),
        userRepository.countStudents(deps.db),
        this.revenueByProvider(objActor, dtMonthStart, new Date(dtNow.getTime() + 1)),
      ]);
      const arrPendingFeedback = arrPast.filter((r) => r.booking.status === 'CONFIRMED' || r.booking.status === 'COMPLETED');
      const arrPendingRefunds = [...arrUpcoming, ...arrPast].filter((r) => r.booking.status === 'CANCELLED');
      return {
        arrUpcoming: arrUpcoming.filter((r) => r.booking.status === 'CONFIRMED').slice(0, 6),
        nUpcomingConfirmed: arrUpcoming.filter((r) => r.booking.status === 'CONFIRMED').length,
        arrPendingFeedback,
        arrPendingRefunds,
        nStudents,
        curMonthNet: arrRevenue.reduce((n, r) => n + r.curNet, 0),
        arrRevenue,
      };
    },

    /** DASHC-02 + NOT-01: notas de retroalimentación por sesión completada. */
    async saveFeedback(
      objActor: Actor | null,
      dto: { strBookingId: string; strSummary: string; strStrengths: string | null; strImprovements: string | null; strHomework: string | null },
    ) {
      assertRole(objActor, 'COACH_ADMIN');
      const objDetail = await bookingRepository.findDetailed(deps.db, dto.strBookingId);
      if (!objDetail) throw new NotFoundError('Reserva', dto.strBookingId);
      if (objDetail.booking.status !== 'COMPLETED') {
        throw new ValidationError('Marca la sesión como completada antes de registrar retroalimentación.');
      }
      const objExisting = await feedbackRepository.findByBooking(deps.db, dto.strBookingId);
      const objSaved = await feedbackRepository.upsert(deps.db, {
        strBookingId: dto.strBookingId,
        strCoachId: objActor.strUserId,
        strSummary: sanitizeText(dto.strSummary, 4000),
        strStrengths: sanitizeOptional(dto.strStrengths),
        strImprovements: sanitizeOptional(dto.strImprovements),
        strHomework: sanitizeOptional(dto.strHomework),
      });
      if (!objExisting && objSaved) {
        const eLocale: Locale = objDetail.student.locale === 'en' ? 'en' : 'es';
        await notifications.feedbackPostedForStudent(
          { strTo: objDetail.student.email, eLocale, strTimezone: objDetail.student.timezone },
          {
            strSessionName: eLocale === 'en' ? objDetail.sessionType.nameEn : objDetail.sessionType.nameEs,
            strSummary: objSaved.summary,
            strBookingId: dto.strBookingId,
          },
        );
      }
      return objSaved;
    },

    /** DASHC-03: búsqueda y listado de alumnos. */
    async searchStudents(objActor: Actor | null, strQuery?: string) {
      assertRole(objActor, 'COACH_ADMIN');
      return userRepository.searchStudents(deps.db, strQuery?.trim().slice(0, 60) || undefined);
    },

    /** PR-03, PR-04, DASHC-04: ficha del alumno con historial reciente y evolución. */
    async getStudentDetail(objActor: Actor | null, strStudentId: string) {
      assertRole(objActor, 'COACH_ADMIN');
      const objUser = await userRepository.findById(deps.db, strStudentId);
      if (!objUser || objUser.role !== 'STUDENT') throw new NotFoundError('Alumno', strStudentId);
      const [objProfile, objRiot, arrSnapshots, arrSessions] = await Promise.all([
        userRepository.getStudentProfile(deps.db, strStudentId),
        riotAccountRepository.findByUser(deps.db, strStudentId),
        riotStats.getProgress(strStudentId),
        bookingRepository.listDetailed(deps.db, { strStudentId, dtNow: deps.clock.now(), nLimit: 50 }),
      ]);
      return { objUser, objProfile, objRiot, arrSnapshots, arrSessions };
    },

    /** DASHC-06: ingresos desglosados por método de pago (bruto, reembolsado, neto). */
    async revenueByProvider(objActor: Actor | null, dtFromUtc: Date, dtToUtc: Date): Promise<RevenueRow[]> {
      assertRole(objActor, 'COACH_ADMIN');
      const { arrGross, arrRefunded } = await paymentRepository.revenueByProvider(deps.db, dtFromUtc, dtToUtc);
      const arrProviders: PaymentProvider[] = ['PAYPAL', 'MERCADO_PAGO', 'STRIPE'];
      return arrProviders.map((eProvider) => {
        const objGross = arrGross.find((g) => g.eProvider === eProvider);
        const curRefunded = arrRefunded.find((r) => r.eProvider === eProvider)?.curRefunded ?? 0;
        const curGross = objGross?.curGross ?? 0;
        return { eProvider, nCount: objGross?.nCount ?? 0, curGross, curRefunded, curNet: curGross - curRefunded };
      });
    },

    async listRecentPayments(objActor: Actor | null) {
      assertRole(objActor, 'COACH_ADMIN');
      return paymentRepository.listRecent(deps.db, 25);
    },

    /** AUD-01: consulta de la bitácora y verificación de integridad de la cadena. */
    async getAuditTrail(objActor: Actor | null) {
      assertRole(objActor, 'COACH_ADMIN');
      const [arrEntries, objIntegrity] = await Promise.all([auditRepository.listRecent(deps.db, 40), auditRepository.verifyChain(deps.db)]);
      return { arrEntries, objIntegrity };
    },
  };
}

export type CoachDashboardService = ReturnType<typeof createCoachDashboardService>;
