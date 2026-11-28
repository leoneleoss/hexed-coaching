import path from 'node:path';
import type { BookingRow } from '@/db/schema';
import type { DbExecutor } from '@/db/client';
import {
  CancellationWindowClosedError,
  ForbiddenError,
  NotFoundError,
  SlotUnavailableError,
  ValidationError,
} from '@/domain/errors';
import { computeHoldExpiry, hoursUntil, isWithinStudentChangeWindow } from '@/domain/policy';
import { transitionBooking, type BookingEvent } from '@/domain/state-machines';
import { isAllowedReplayFile } from '@/integrations/storage/replay-storage';
import { auditRepository } from '@/repositories/audit-repository';
import { paymentRepository } from '@/repositories/payment-repository';
import { bookingRepository, sessionTypeRepository, slotRepository } from '@/repositories/scheduling-repository';
import { userRepository } from '@/repositories/user-repository';
import { feedbackRepository } from '@/repositories/misc-repository';
import { getEnv } from '@/lib/env';
import { isSafeHttpUrl, sanitizeOptional } from '@/lib/sanitize';
import { addMinutes } from '@/lib/time';
import { MIN_BOOKING_LEAD_MINUTES } from './availability-service';
import { cancelOpenPayments, expireStaleHolds } from './hold-expiry';
import type { NotificationService } from './notification-service';
import { assertAuthenticated, assertRole, type Actor, type ServiceDeps } from './types';
import type { Locale } from '@/domain/enums';

export interface ReplayFileDto {
  strName: string;
  strContentType: string;
  bufContent: Uint8Array;
}

export interface CreateBookingDto {
  strSessionTypeId: string;
  strSlotId: string;
  strReplayUrl?: string | null;
  objReplayFile?: ReplayFileDto | null;
  strUploadedReplayUrl?: string | null;
  strStudentNotes?: string | null;
}

function isUniqueViolation(err: unknown): boolean {
  const strMessage = String((err as { message?: string })?.message ?? '');
  const strCode = (err as { code?: string })?.code ?? (err as { cause?: { code?: string } })?.cause?.code;
  return strCode === '23505' || strMessage.includes('bookings_active_slot_uq') || strMessage.includes('duplicate key');
}

/** Agenda y gestión de sesiones (HC-SRS-AG-02..05). */
export function createBookingService(
  deps: ServiceDeps,
  notifications: NotificationService,
  fnProcessRefund: (objActor: Actor, strBookingId: string, strReason: string | null) => Promise<unknown>,
) {
  async function applyTransition(
    tx: DbExecutor,
    objBooking: BookingRow,
    eEvent: BookingEvent,
    strActorId: string | null,
    objPatch: Partial<BookingRow> = {},
    objData?: Record<string, unknown>,
  ) {
    const eTo = transitionBooking(objBooking.status, eEvent);
    const objUpdated = await bookingRepository.update(tx, objBooking.id, { ...objPatch, status: eTo });
    await bookingRepository.addEvent(tx, {
      strBookingId: objBooking.id,
      strActorId,
      strEventType: eEvent,
      eFromStatus: objBooking.status,
      eToStatus: eTo,
      objData,
    });
    return objUpdated;
  }

  async function validateTargetSlot(tx: DbExecutor, strSlotId: string, nDurationMinutes: number, strExcludeBookingId?: string) {
    const objSlot = await slotRepository.lockById(tx, strSlotId);
    if (!objSlot || objSlot.status !== 'OPEN') throw new SlotUnavailableError();
    const dtStart = objSlot.startUtc;
    const dtEnd = addMinutes(dtStart, nDurationMinutes);
    if (dtEnd > objSlot.endUtc) throw new SlotUnavailableError();
    if (dtStart < addMinutes(deps.clock.now(), MIN_BOOKING_LEAD_MINUTES)) throw new SlotUnavailableError();
    if (await bookingRepository.hasActiveOverlap(tx, objSlot.coachId, dtStart, dtEnd, strExcludeBookingId)) {
      throw new SlotUnavailableError();
    }
    return { objSlot, dtStart, dtEnd };
  }

  async function contextFor(strUserId: string) {
    const objUser = await userRepository.findById(deps.db, strUserId);
    if (!objUser) return null;
    return { strTo: objUser.email, eLocale: (objUser.locale === 'en' ? 'en' : 'es') as Locale, strTimezone: objUser.timezone };
  }

  return {
    /** AG-02 + AG-05: reserva con retención temporal del horario mientras se paga. */
    async createBooking(objActor: Actor | null, dto: CreateBookingDto) {
      assertRole(objActor, 'STUDENT');
      const objType = await sessionTypeRepository.findById(deps.db, dto.strSessionTypeId);
      if (!objType || !objType.active) throw new NotFoundError('Tipo de sesión', dto.strSessionTypeId);

      const strReplayUrl = dto.strReplayUrl?.trim() || null;
      if (strReplayUrl && !isSafeHttpUrl(strReplayUrl)) throw new ValidationError('El enlace del replay debe ser una URL http(s).');
      let strReplayFileKey: string | null = null;
      if (dto.objReplayFile && dto.objReplayFile.bufContent.byteLength > 0) {
        const nMaxBytes = getEnv().REPLAY_MAX_MB * 1024 * 1024;
        if (!isAllowedReplayFile(dto.objReplayFile.strName)) {
          throw new ValidationError(`Formato no permitido (${path.extname(dto.objReplayFile.strName) || 'sin extensión'}).`);
        }
        if (dto.objReplayFile.bufContent.byteLength > nMaxBytes) throw new ValidationError('El archivo supera el tamaño máximo.');
        const objSaved = await deps.storage.save(dto.objReplayFile.strName, dto.objReplayFile.bufContent, dto.objReplayFile.strContentType);
        strReplayFileKey = objSaved.strKey;
      } else if (dto.strUploadedReplayUrl) {
        // Archivo subido directo del navegador a Vercel Blob (evita el límite de 4.5 MB de las funciones).
        const bIsBlobHost = isSafeHttpUrl(dto.strUploadedReplayUrl) && new URL(dto.strUploadedReplayUrl).hostname.endsWith('.blob.vercel-storage.com');
        if (!bIsBlobHost) throw new ValidationError('El archivo de replay no es válido.');
        strReplayFileKey = dto.strUploadedReplayUrl;
      }
      if (objType.kind === 'VOD_REVIEW' && !strReplayUrl && !strReplayFileKey) {
        throw new ValidationError('La revisión de VOD necesita un enlace o archivo de replay.');
      }
      await expireStaleHolds(deps);

      try {
        return await deps.db.transaction(async (tx) => {
          const { objSlot, dtStart, dtEnd } = await validateTargetSlot(tx, dto.strSlotId, objType.durationMinutes);
          const objBooking = await bookingRepository.create(tx, {
            strStudentId: objActor.strUserId,
            strCoachId: objSlot.coachId,
            strSessionTypeId: objType.id,
            strSlotId: objSlot.id,
            dtScheduledStartUtc: dtStart,
            dtScheduledEndUtc: dtEnd,
            dtHoldExpiresAt: computeHoldExpiry(deps.clock.now()),
            strReplayUrl,
            strReplayFileKey,
            strStudentNotes: sanitizeOptional(dto.strStudentNotes, 1000),
          });
          await bookingRepository.addEvent(tx, {
            strBookingId: objBooking.id,
            strActorId: objActor.strUserId,
            strEventType: 'CREATED',
            eFromStatus: null,
            eToStatus: 'PENDING_PAYMENT',
          });
          return objBooking;
        });
      } catch (err) {
        if (isUniqueViolation(err)) throw new SlotUnavailableError();
        throw err;
      }
    },

    async getBookingForActor(objActor: Actor | null, strBookingId: string) {
      assertAuthenticated(objActor);
      const objDetail = await bookingRepository.findDetailed(deps.db, strBookingId);
      if (!objDetail) throw new NotFoundError('Reserva', strBookingId);
      if (objActor.eRole === 'STUDENT' && objDetail.booking.studentId !== objActor.strUserId) throw new ForbiddenError();
      const [arrPayments, objFeedback, arrEvents] = await Promise.all([
        paymentRepository.listByBooking(deps.db, strBookingId),
        feedbackRepository.findByBooking(deps.db, strBookingId),
        bookingRepository.listEvents(deps.db, strBookingId),
      ]);
      const bCanStudentChange =
        objDetail.booking.status === 'CONFIRMED' &&
        isWithinStudentChangeWindow(objDetail.booking.scheduledStartUtc, deps.clock.now());
      return { ...objDetail, arrPayments, objFeedback, arrEvents, bCanStudentChange };
    },

    async listForStudent(objActor: Actor | null, eWhen: 'upcoming' | 'past') {
      assertRole(objActor, 'STUDENT');
      return bookingRepository.listDetailed(deps.db, { strStudentId: objActor.strUserId, eWhen, dtNow: deps.clock.now() });
    },

    /** AG-03: cancelación del alumno con al menos 24 h de antelación. */
    async cancelByStudent(objActor: Actor | null, strBookingId: string, strReason: string | null) {
      assertRole(objActor, 'STUDENT');
      const dtNow = deps.clock.now();
      const objResult = await deps.db.transaction(async (tx) => {
        const objBooking = await bookingRepository.lockById(tx, strBookingId);
        if (!objBooking) throw new NotFoundError('Reserva', strBookingId);
        if (objBooking.studentId !== objActor.strUserId) throw new ForbiddenError();
        if (objBooking.status === 'PENDING_PAYMENT') {
          const objUpdated = await applyTransition(tx, objBooking, 'STUDENT_ABANDON', objActor.strUserId);
          await cancelOpenPayments(tx, objBooking.id);
          return { objBooking: objUpdated, bWasPaid: false };
        }
        if (!isWithinStudentChangeWindow(objBooking.scheduledStartUtc, dtNow)) {
          throw new CancellationWindowClosedError(Math.max(0, hoursUntil(objBooking.scheduledStartUtc, dtNow)));
        }
        const objUpdated = await applyTransition(tx, objBooking, 'STUDENT_CANCEL', objActor.strUserId, {
          cancelledAt: dtNow,
          cancelledBy: objActor.strUserId,
          cancelReason: sanitizeOptional(strReason, 300),
        });
        await auditRepository.append(tx, {
          strActorId: objActor.strUserId,
          strEntityType: 'BOOKING',
          strEntityId: objBooking.id,
          strAction: 'BOOKING_CANCELLED_BY_STUDENT',
          objPayload: { hoursBeforeStart: Number(hoursUntil(objBooking.scheduledStartUtc, dtNow).toFixed(2)) },
        }, dtNow);
        return { objBooking: objUpdated, bWasPaid: true };
      });
      if (objResult.bWasPaid) {
        const objCtx = await contextFor(objActor.strUserId);
        const objType = await sessionTypeRepository.findById(deps.db, objResult.objBooking.sessionTypeId);
        if (objCtx && objType) {
          await notifications.bookingCancelled(objCtx, {
            strSessionName: objCtx.eLocale === 'en' ? objType.nameEn : objType.nameEs,
            dtStartUtc: objResult.objBooking.scheduledStartUtc,
            bByCoach: false,
          });
        }
      }
      return objResult.objBooking;
    },

    /** Cancelación por el coach (sin restricción de 24 h) con reembolso opcional inmediato (PAY-07). */
    async cancelByCoach(objActor: Actor | null, strBookingId: string, strReason: string | null, bRefundNow: boolean) {
      assertRole(objActor, 'COACH_ADMIN');
      const dtNow = deps.clock.now();
      const objBooking = await deps.db.transaction(async (tx) => {
        const objCurrent = await bookingRepository.lockById(tx, strBookingId);
        if (!objCurrent) throw new NotFoundError('Reserva', strBookingId);
        if (objCurrent.status === 'PENDING_PAYMENT') {
          const objUpdated = await applyTransition(tx, objCurrent, 'HOLD_EXPIRED', objActor.strUserId);
          await cancelOpenPayments(tx, objCurrent.id);
          return objUpdated;
        }
        const objUpdated = await applyTransition(tx, objCurrent, 'COACH_CANCEL', objActor.strUserId, {
          cancelledAt: dtNow,
          cancelledBy: objActor.strUserId,
          cancelReason: sanitizeOptional(strReason, 300),
        });
        await auditRepository.append(tx, {
          strActorId: objActor.strUserId,
          strEntityType: 'BOOKING',
          strEntityId: objCurrent.id,
          strAction: 'BOOKING_CANCELLED_BY_COACH',
          objPayload: { reason: sanitizeOptional(strReason, 300) },
        }, dtNow);
        return objUpdated;
      });
      if (objBooking.status === 'CANCELLED') {
        const objCtx = await contextFor(objBooking.studentId);
        const objType = await sessionTypeRepository.findById(deps.db, objBooking.sessionTypeId);
        if (objCtx && objType) {
          await notifications.bookingCancelled(objCtx, {
            strSessionName: objCtx.eLocale === 'en' ? objType.nameEn : objType.nameEs,
            dtStartUtc: objBooking.scheduledStartUtc,
            bByCoach: true,
          });
        }
        if (bRefundNow) await fnProcessRefund(objActor, objBooking.id, strReason);
      }
      return bookingRepository.findById(deps.db, strBookingId);
    },

    /** AG-04: reprogramar a otro horario disponible (misma regla de 24 h sobre la cita actual). */
    async reschedule(objActor: Actor | null, strBookingId: string, strNewSlotId: string) {
      assertRole(objActor, 'STUDENT');
      const dtNow = deps.clock.now();
      let dtOldStart: Date | null = null;
      let objUpdated: BookingRow;
      await expireStaleHolds(deps);
      try {
        objUpdated = await deps.db.transaction(async (tx) => {
          const objBooking = await bookingRepository.lockById(tx, strBookingId);
          if (!objBooking) throw new NotFoundError('Reserva', strBookingId);
          if (objBooking.studentId !== objActor.strUserId) throw new ForbiddenError();
          transitionBooking(objBooking.status, 'RESCHEDULE');
          if (!isWithinStudentChangeWindow(objBooking.scheduledStartUtc, dtNow)) {
            throw new CancellationWindowClosedError(Math.max(0, hoursUntil(objBooking.scheduledStartUtc, dtNow)));
          }
          if (objBooking.slotId === strNewSlotId) throw new ValidationError('Elige un horario distinto al actual.');
          const objType = await sessionTypeRepository.findById(tx, objBooking.sessionTypeId);
          if (!objType) throw new NotFoundError('Tipo de sesión');
          const { objSlot, dtStart, dtEnd } = await validateTargetSlot(tx, strNewSlotId, objType.durationMinutes, objBooking.id);
          dtOldStart = objBooking.scheduledStartUtc;
          return applyTransition(
            tx,
            objBooking,
            'RESCHEDULE',
            objActor.strUserId,
            { slotId: objSlot.id, scheduledStartUtc: dtStart, scheduledEndUtc: dtEnd },
            { oldStartUtc: objBooking.scheduledStartUtc.toISOString(), newStartUtc: dtStart.toISOString() },
          );
        });
      } catch (err) {
        if (isUniqueViolation(err)) throw new SlotUnavailableError();
        throw err;
      }
      const objCtx = await contextFor(objActor.strUserId);
      const objType = await sessionTypeRepository.findById(deps.db, objUpdated.sessionTypeId);
      if (objCtx && objType && dtOldStart) {
        await notifications.bookingRescheduled(objCtx, {
          strSessionName: objCtx.eLocale === 'en' ? objType.nameEn : objType.nameEs,
          dtOldStartUtc: dtOldStart,
          dtNewStartUtc: objUpdated.scheduledStartUtc,
        });
      }
      return objUpdated;
    },

    async markCompleted(objActor: Actor | null, strBookingId: string) {
      assertRole(objActor, 'COACH_ADMIN');
      return deps.db.transaction(async (tx) => {
        const objBooking = await bookingRepository.lockById(tx, strBookingId);
        if (!objBooking) throw new NotFoundError('Reserva', strBookingId);
        if (objBooking.scheduledStartUtc > deps.clock.now()) {
          throw new ValidationError('Solo puedes completar una sesión después de su hora de inicio.');
        }
        return applyTransition(tx, objBooking, 'MARK_COMPLETED', objActor.strUserId);
      });
    },

    async markNoShow(objActor: Actor | null, strBookingId: string) {
      assertRole(objActor, 'COACH_ADMIN');
      return deps.db.transaction(async (tx) => {
        const objBooking = await bookingRepository.lockById(tx, strBookingId);
        if (!objBooking) throw new NotFoundError('Reserva', strBookingId);
        if (objBooking.scheduledStartUtc > deps.clock.now()) {
          throw new ValidationError('Solo puedes marcar inasistencia después de la hora de inicio.');
        }
        return applyTransition(tx, objBooking, 'MARK_NO_SHOW', objActor.strUserId);
      });
    },

    /** Libera horarios retenidos cuyo pago no se completó a tiempo (cron). */
    async expireHolds(): Promise<number> {
      return expireStaleHolds(deps);
    },
  };
}

export type BookingService = ReturnType<typeof createBookingService>;
