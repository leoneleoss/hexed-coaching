import { DateTime } from 'luxon';
import type { SlotRow } from '@/db/schema';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/errors';
import { bookingRepository, sessionTypeRepository, slotRepository } from '@/repositories/scheduling-repository';
import { userRepository } from '@/repositories/user-repository';
import { sanitizeOptional } from '@/lib/sanitize';
import { addMinutes, safeTimeZone } from '@/lib/time';
import { expireStaleHolds } from './hold-expiry';
import { assertRole, type Actor, type ServiceDeps } from './types';

/** Antelación mínima para reservar un horario. */
export const MIN_BOOKING_LEAD_MINUTES = 120;
export const AVAILABILITY_HORIZON_DAYS = 28;

export interface BookableSlot {
  strSlotId: string;
  dtStartUtc: Date;
  dtEndUtc: Date;
  bIsSlotAvailable: boolean;
  eReason: 'OK' | 'BLOCKED' | 'BOOKED' | 'TOO_SOON' | 'TOO_SHORT';
}

/**
 * Regla pura de disponibilidad (HC-SRS-AG-01): un slot es reservable si está OPEN,
 * cabe la duración de la sesión, no se traslapa con reservas activas y respeta la antelación mínima.
 */
export function computeBookableSlots(
  arrSlots: Pick<SlotRow, 'id' | 'startUtc' | 'endUtc' | 'status'>[],
  arrActiveBookings: { scheduledStartUtc: Date; scheduledEndUtc: Date }[],
  nDurationMinutes: number,
  dtNowUtc: Date,
  nMinLeadMinutes = MIN_BOOKING_LEAD_MINUTES,
): BookableSlot[] {
  const dtEarliest = addMinutes(dtNowUtc, nMinLeadMinutes);
  return arrSlots
    .slice()
    .sort((a, b) => a.startUtc.getTime() - b.startUtc.getTime())
    .map((objSlot) => {
      const dtSessionEnd = addMinutes(objSlot.startUtc, nDurationMinutes);
      const bOverlaps = arrActiveBookings.some(
        (b) => b.scheduledStartUtc < dtSessionEnd && b.scheduledEndUtc > objSlot.startUtc,
      );
      let eReason: BookableSlot['eReason'] = 'OK';
      if (objSlot.status === 'BLOCKED') eReason = 'BLOCKED';
      else if (bOverlaps) eReason = 'BOOKED';
      else if (objSlot.startUtc < dtEarliest) eReason = 'TOO_SOON';
      else if (dtSessionEnd > objSlot.endUtc) eReason = 'TOO_SHORT';
      return {
        strSlotId: objSlot.id,
        dtStartUtc: objSlot.startUtc,
        dtEndUtc: objSlot.endUtc,
        bIsSlotAvailable: eReason === 'OK',
        eReason,
      };
    });
}

export interface SlotTemplateDto {
  strStartDate: string; // yyyy-MM-dd (local del coach)
  strEndDate: string; // yyyy-MM-dd inclusive
  arrWeekdays: number[]; // 1 = lunes … 7 = domingo (ISO)
  arrTimes: string[]; // "HH:mm" hora local
  nSlotMinutes: number;
  strTimezone: string;
}

/**
 * Expande una plantilla semanal en hora local del coach a instantes UTC.
 * Usa Luxon, por lo que respeta cambios de horario de verano (DST).
 */
export function expandSlotTemplate(dto: SlotTemplateDto): { dtStartUtc: Date; dtEndUtc: Date }[] {
  const strZone = safeTimeZone(dto.strTimezone);
  let dtDay = DateTime.fromISO(dto.strStartDate, { zone: strZone }).startOf('day');
  const dtLast = DateTime.fromISO(dto.strEndDate, { zone: strZone }).startOf('day');
  if (!dtDay.isValid || !dtLast.isValid || dtLast < dtDay) throw new ValidationError('Rango de fechas inválido.');
  if (dtLast.diff(dtDay, 'days').days > 92) throw new ValidationError('El rango máximo es de 92 días.');
  const arrResult: { dtStartUtc: Date; dtEndUtc: Date }[] = [];
  while (dtDay <= dtLast) {
    if (dto.arrWeekdays.includes(dtDay.weekday)) {
      for (const strTime of dto.arrTimes) {
        const [strH, strM] = strTime.split(':');
        const dtLocal = dtDay.set({ hour: Number(strH), minute: Number(strM ?? 0), second: 0, millisecond: 0 });
        if (!dtLocal.isValid) continue;
        const dtStartUtc = dtLocal.toUTC().toJSDate();
        arrResult.push({ dtStartUtc, dtEndUtc: addMinutes(dtStartUtc, dto.nSlotMinutes) });
      }
    }
    dtDay = dtDay.plus({ days: 1 });
  }
  return arrResult;
}

export function createAvailabilityService(deps: ServiceDeps) {
  async function requireCoach() {
    const objCoach = await userRepository.findCoach(deps.db);
    if (!objCoach) throw new NotFoundError('Coach');
    return objCoach;
  }

  return {
    /** AG-01: horarios reservables para un tipo de sesión (instantes UTC; la UI convierte a hora local). */
    async getAvailability(dto: { strSessionTypeId: string; dtFromUtc?: Date; nDays?: number }) {
      const objCoach = await requireCoach();
      const objType = await sessionTypeRepository.findById(deps.db, dto.strSessionTypeId);
      if (!objType || !objType.active) throw new NotFoundError('Tipo de sesión', dto.strSessionTypeId);
      await expireStaleHolds(deps);
      const dtNow = deps.clock.now();
      const dtFrom = dto.dtFromUtc && dto.dtFromUtc > dtNow ? dto.dtFromUtc : dtNow;
      const dtTo = new Date(dtFrom.getTime() + (dto.nDays ?? AVAILABILITY_HORIZON_DAYS) * 86_400_000);
      const [arrSlots, arrActive] = await Promise.all([
        slotRepository.listBetween(deps.db, objCoach.user.id, dtFrom, dtTo),
        bookingRepository.listActiveStartsBetween(deps.db, objCoach.user.id, dtFrom, dtTo),
      ]);
      return {
        objSessionType: objType,
        strCoachTimezone: objCoach.profile.timezone,
        arrSlots: computeBookableSlots(arrSlots, arrActive, objType.durationMinutes, dtNow),
      };
    },

    /** DASHC-05: listado de slots para administración (incluye bloqueados y ocupados). */
    async listForCoach(objActor: Actor | null, dto: { dtFromUtc: Date; dtToUtc: Date }) {
      assertRole(objActor, 'COACH_ADMIN');
      const [arrSlots, arrActive] = await Promise.all([
        slotRepository.listBetween(deps.db, objActor.strUserId, dto.dtFromUtc, dto.dtToUtc),
        bookingRepository.listActiveStartsBetween(deps.db, objActor.strUserId, dto.dtFromUtc, dto.dtToUtc),
      ]);
      const setBookedSlotIds = new Set(arrActive.map((b) => b.slotId).filter(Boolean));
      return arrSlots.map((s) => ({ ...s, bIsBooked: setBookedSlotIds.has(s.id) }));
    },

    /** DASHC-05: agregar horarios a partir de una plantilla semanal en hora local del coach. */
    async addSlots(objActor: Actor | null, dto: SlotTemplateDto) {
      assertRole(objActor, 'COACH_ADMIN');
      if (dto.nSlotMinutes < 30 || dto.nSlotMinutes > 240) throw new ValidationError('Duración de slot inválida.');
      const dtNow = deps.clock.now();
      const arrCandidates = expandSlotTemplate(dto).filter((s) => s.dtStartUtc > dtNow);
      let nCreated = 0;
      for (const objCandidate of arrCandidates) {
        const objRow = await slotRepository.create(deps.db, { strCoachId: objActor.strUserId, ...objCandidate });
        if (objRow) nCreated++;
      }
      return { nCreated, nSkipped: arrCandidates.length - nCreated };
    },

    /** DASHC-05: eliminar un horario (solo si no tiene reserva activa). */
    async removeSlot(objActor: Actor | null, strSlotId: string) {
      assertRole(objActor, 'COACH_ADMIN');
      await deps.db.transaction(async (tx) => {
        const objSlot = await slotRepository.lockById(tx, strSlotId);
        if (!objSlot || objSlot.coachId !== objActor.strUserId) throw new NotFoundError('Horario', strSlotId);
        if (await bookingRepository.hasActiveOverlap(tx, objSlot.coachId, objSlot.startUtc, objSlot.endUtc)) {
          throw new ConflictError('Ese horario tiene una reserva activa; cancélala antes de eliminarlo.');
        }
        await slotRepository.delete(tx, strSlotId);
      });
    },

    /** AG-07: bloqueo / desbloqueo manual por motivos personales o mantenimiento. */
    async setSlotBlocked(objActor: Actor | null, strSlotId: string, bBlocked: boolean, strReason: string | null) {
      assertRole(objActor, 'COACH_ADMIN');
      return deps.db.transaction(async (tx) => {
        const objSlot = await slotRepository.lockById(tx, strSlotId);
        if (!objSlot || objSlot.coachId !== objActor.strUserId) throw new NotFoundError('Horario', strSlotId);
        if (bBlocked && (await bookingRepository.hasActiveOverlap(tx, objSlot.coachId, objSlot.startUtc, objSlot.endUtc))) {
          throw new ConflictError('Ese horario tiene una reserva activa; cancélala antes de bloquearlo.');
        }
        return slotRepository.setStatus(tx, strSlotId, bBlocked ? 'BLOCKED' : 'OPEN', sanitizeOptional(strReason, 140));
      });
    },
  };
}

export type AvailabilityService = ReturnType<typeof createAvailabilityService>;
