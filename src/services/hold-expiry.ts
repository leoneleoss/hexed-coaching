import type { DbExecutor } from '@/db/client';
import { isDomainError } from '@/domain/errors';
import { canTransitionPayment, transitionBooking, transitionPayment } from '@/domain/state-machines';
import { auditRepository } from '@/repositories/audit-repository';
import { paymentRepository } from '@/repositories/payment-repository';
import { bookingRepository } from '@/repositories/scheduling-repository';
import type { ServiceDeps } from './types';

/** Marca como canceladas las órdenes de pago abiertas de una reserva que ya no se cobrará. */
export async function cancelOpenPayments(tx: DbExecutor, strBookingId: string) {
  const arrPayments = await paymentRepository.listByBooking(tx, strBookingId);
  for (const objPayment of arrPayments) {
    if ((objPayment.status === 'CREATED' || objPayment.status === 'PENDING') && canTransitionPayment(objPayment.status, 'CANCELLED')) {
      await paymentRepository.update(tx, objPayment.id, { status: transitionPayment(objPayment.status, 'CANCELLED') });
      await auditRepository.append(tx, {
        strActorId: null,
        strEntityType: 'PAYMENT',
        strEntityId: objPayment.id,
        strAction: 'PAYMENT_CANCELLED',
        eProvider: objPayment.provider,
        curAmount: objPayment.amount,
        strCurrency: objPayment.currency,
        objPayload: { bookingId: strBookingId, reason: 'booking_released' },
      });
    }
  }
}

/**
 * Libera las retenciones de pago vencidas. Se ejecuta desde el cron y, de forma perezosa,
 * antes de consultar disponibilidad o reservar, para no depender de la frecuencia del cron
 * (en el plan Hobby de Vercel el cron solo corre una vez al día).
 */
export async function expireStaleHolds(deps: ServiceDeps): Promise<number> {
  const arrExpired = await bookingRepository.listExpiredHolds(deps.db, deps.clock.now());
  let nExpired = 0;
  for (const { id } of arrExpired) {
    try {
      await deps.db.transaction(async (tx) => {
        const objBooking = await bookingRepository.lockById(tx, id);
        if (!objBooking || objBooking.status !== 'PENDING_PAYMENT') return;
        const eTo = transitionBooking(objBooking.status, 'HOLD_EXPIRED');
        await bookingRepository.update(tx, id, { status: eTo });
        await bookingRepository.addEvent(tx, { strBookingId: id, strActorId: null, strEventType: 'HOLD_EXPIRED', eFromStatus: objBooking.status, eToStatus: eTo });
        await cancelOpenPayments(tx, id);
        nExpired++;
      });
    } catch (err) {
      if (!isDomainError(err)) throw err;
    }
  }
  return nExpired;
}
