import type { Locale } from '@/domain/enums';
import { ConflictError, DomainError, NotFoundError } from '@/domain/errors';
import { computeRefundAmount } from '@/domain/policy';
import { canTransitionBooking, transitionBooking, transitionPayment } from '@/domain/state-machines';
import { auditRepository } from '@/repositories/audit-repository';
import { paymentRepository, refundRepository } from '@/repositories/payment-repository';
import { bookingRepository } from '@/repositories/scheduling-repository';
import { userRepository } from '@/repositories/user-repository';
import type { NotificationService } from './notification-service';
import { assertRole, type Actor, type ServiceDeps } from './types';

/**
 * Reembolsos (HC-SRS-PAY-07). Flujo en dos fases para no mantener una transacción abierta
 * durante la llamada a la pasarela:
 *  1) tx: Payment SUCCEEDED → REFUND_PENDING + Refund PENDING + auditoría.
 *  2) llamada a la pasarela.
 *  3) tx: Refund SUCCEEDED/FAILED, Payment REFUNDED/REFUND_FAILED, Booking REFUNDED + auditoría.
 */
export function createRefundService(deps: ServiceDeps, notifications: NotificationService) {
  async function refundPayment(strPaymentId: string, strActorId: string | null, strReason: string | null, eActorKind: 'STUDENT' | 'COACH') {
    const dtNow = deps.clock.now();
    const objPrepared = await deps.db.transaction(async (tx) => {
      const objPayment = await paymentRepository.lockById(tx, strPaymentId);
      if (!objPayment) throw new NotFoundError('Pago', strPaymentId);
      if (objPayment.status !== 'SUCCEEDED' && objPayment.status !== 'REFUND_FAILED') {
        throw new DomainError('REFUND_NOT_ALLOWED', 'Este pago no es reembolsable en su estado actual.');
      }
      if (!objPayment.providerPaymentId) throw new DomainError('REFUND_NOT_ALLOWED', 'Falta la referencia del cobro en la pasarela.');
      const curAmount = computeRefundAmount(objPayment.amount, eActorKind);
      const objPending = await paymentRepository.update(tx, objPayment.id, { status: transitionPayment(objPayment.status, 'REFUND_REQUESTED') });
      const objRefund = await refundRepository.create(tx, {
        strPaymentId: objPayment.id,
        curAmount,
        strReason,
        strRequestedBy: strActorId,
      });
      await auditRepository.append(tx, {
        strActorId,
        strEntityType: 'REFUND',
        strEntityId: objRefund.id,
        strAction: 'REFUND_REQUESTED',
        eProvider: objPayment.provider,
        curAmount,
        strCurrency: objPayment.currency,
        objPayload: { paymentId: objPayment.id, bookingId: objPayment.bookingId, reason: strReason },
      }, dtNow);
      return { objPayment: objPending, objRefund };
    });

    const objGateway = deps.payments.get(objPrepared.objPayment.provider);
    let objResult: { strProviderRefundId: string; bIsCompleted: boolean } | null = null;
    let strError: string | null = null;
    try {
      objResult = await objGateway.refund({
        strProviderPaymentId: objPrepared.objPayment.providerPaymentId ?? '',
        curAmount: objPrepared.objRefund.amount,
        strCurrency: objPrepared.objPayment.currency,
        strReason,
      });
    } catch (err) {
      strError = (err as Error).message.slice(0, 300);
    }

    const objFinal = await deps.db.transaction(async (tx) => {
      const objPayment = await paymentRepository.lockById(tx, strPaymentId);
      if (!objPayment) throw new NotFoundError('Pago', strPaymentId);
      const bSucceeded = objResult !== null;
      await refundRepository.update(tx, objPrepared.objRefund.id, {
        status: bSucceeded ? 'SUCCEEDED' : 'FAILED',
        providerRefundId: objResult?.strProviderRefundId ?? null,
        processedAt: deps.clock.now(),
      });
      const objUpdated = await paymentRepository.update(tx, objPayment.id, {
        status: transitionPayment(objPayment.status, bSucceeded ? 'REFUND_SUCCEEDED' : 'REFUND_FAILED'),
      });
      await auditRepository.append(tx, {
        strActorId,
        strEntityType: 'REFUND',
        strEntityId: objPrepared.objRefund.id,
        strAction: bSucceeded ? 'REFUND_SUCCEEDED' : 'REFUND_FAILED',
        eProvider: objPayment.provider,
        curAmount: objPrepared.objRefund.amount,
        strCurrency: objPayment.currency,
        objPayload: { paymentId: objPayment.id, providerRefundId: objResult?.strProviderRefundId ?? null, error: strError },
      }, deps.clock.now());
      if (bSucceeded) {
        const objBooking = await bookingRepository.lockById(tx, objPayment.bookingId);
        if (objBooking && canTransitionBooking(objBooking.status, 'REFUND_SUCCEEDED')) {
          await bookingRepository.update(tx, objBooking.id, { status: transitionBooking(objBooking.status, 'REFUND_SUCCEEDED') });
          await bookingRepository.addEvent(tx, {
            strBookingId: objBooking.id,
            strActorId,
            strEventType: 'REFUND_SUCCEEDED',
            eFromStatus: objBooking.status,
            eToStatus: 'REFUNDED',
            objData: { refundId: objPrepared.objRefund.id },
          });
        }
      }
      return { objPayment: objUpdated, bSucceeded };
    });

    if (!objFinal.bSucceeded) {
      throw new DomainError('PAYMENT_FAILED', `La pasarela rechazó el reembolso${strError ? `: ${strError}` : ''}.`);
    }
    const objBooking = await bookingRepository.findById(deps.db, objFinal.objPayment.bookingId);
    const objStudent = objBooking ? await userRepository.findById(deps.db, objBooking.studentId) : null;
    if (objStudent) {
      const eLocale: Locale = objStudent.locale === 'en' ? 'en' : 'es';
      await notifications.refundProcessed(
        { strTo: objStudent.email, eLocale, strTimezone: objStudent.timezone },
        { curAmount: objPrepared.objRefund.amount, strCurrency: objFinal.objPayment.currency, strProvider: objGateway.strDisplayName },
      );
    }
    return objFinal.objPayment;
  }

  return {
    /** El coach procesa el reembolso de una reserva cancelada conforme a la política. */
    async refundBooking(objActor: Actor | null, strBookingId: string, strReason: string | null) {
      assertRole(objActor, 'COACH_ADMIN');
      const objBooking = await bookingRepository.findById(deps.db, strBookingId);
      if (!objBooking) throw new NotFoundError('Reserva', strBookingId);
      if (objBooking.status !== 'CANCELLED') {
        throw new ConflictError('Solo se reembolsan reservas canceladas conforme a la política.', 'REFUND_NOT_ALLOWED');
      }
      const objPayment = await paymentRepository.findSucceededForBooking(deps.db, strBookingId);
      if (!objPayment) throw new DomainError('REFUND_NOT_ALLOWED', 'La reserva no tiene un pago reembolsable.');
      const eActorKind = objBooking.cancelledBy && objBooking.cancelledBy === objBooking.studentId ? 'STUDENT' : 'COACH';
      return refundPayment(objPayment.id, objActor.strUserId, strReason, eActorKind);
    },

    /** Reembolso automático del sistema (p. ej. pago tardío sobre un horario ya ocupado). */
    async autoRefundPayment(strPaymentId: string, strReason: string) {
      return refundPayment(strPaymentId, null, strReason, 'COACH');
    },
  };
}

export type RefundService = ReturnType<typeof createRefundService>;
