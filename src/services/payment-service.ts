import type { DbExecutor } from '@/db/client';
import type { PaymentRow } from '@/db/schema';
import type { Locale, PaymentProvider } from '@/domain/enums';
import { ConflictError, DomainError, ForbiddenError, NotFoundError, PaymentProviderError } from '@/domain/errors';
import { canTransitionBooking, canTransitionPayment, transitionBooking, transitionPayment } from '@/domain/state-machines';
import type { NormalizedPaymentEvent, WebhookRequestDto } from '@/integrations/payments/payment-gateway';
import { auditRepository } from '@/repositories/audit-repository';
import { paymentRepository, webhookEventRepository } from '@/repositories/payment-repository';
import { bookingRepository, sessionTypeRepository } from '@/repositories/scheduling-repository';
import { userRepository } from '@/repositories/user-repository';
import { isUuid } from '@/lib/validation';
import type { NotificationService } from './notification-service';
import { assertRole, type Actor, type ServiceDeps } from './types';

export interface StartCheckoutDto {
  strBookingId: string;
  eProvider: PaymentProvider;
  eLocale: Locale;
}

type ApplyOutcome =
  | { eKind: 'CONFIRMED'; strPaymentId: string }
  | { eKind: 'NEEDS_REFUND'; strPaymentId: string }
  | { eKind: 'NOOP' };

/**
 * Orquestación de pagos multi-pasarela (HC-SRS-PAY-01..05, AUD-01).
 * Todas las transiciones de Payment/Booking ocurren en una transacción con bloqueo de fila
 * y quedan registradas en la bitácora inmutable.
 */
export function createPaymentService(
  deps: ServiceDeps,
  notifications: NotificationService,
  fnAutoRefund: (strPaymentId: string, strReason: string) => Promise<unknown>,
) {
  async function audit(tx: DbExecutor, objPayment: PaymentRow, strAction: string, strActorId: string | null, objPayload: Record<string, unknown> = {}) {
    await auditRepository.append(
      tx,
      {
        strActorId,
        strEntityType: 'PAYMENT',
        strEntityId: objPayment.id,
        strAction,
        eProvider: objPayment.provider,
        curAmount: objPayment.amount,
        strCurrency: objPayment.currency,
        objPayload: { bookingId: objPayment.bookingId, ...objPayload },
      },
      deps.clock.now(),
    );
  }

  /** Aplica un pago exitoso: Payment → SUCCEEDED y Booking → CONFIRMED (idempotente). */
  async function applySucceeded(objEvent: NormalizedPaymentEvent, eProvider: PaymentProvider): Promise<ApplyOutcome> {
    return deps.db.transaction(async (tx) => {
      const objFound = await findPaymentForEvent(tx, objEvent, eProvider);
      if (!objFound) return { eKind: 'NOOP' } as const;
      const objPayment = await paymentRepository.lockById(tx, objFound.id);
      if (!objPayment || objPayment.status === 'SUCCEEDED' || !canTransitionPayment(objPayment.status, 'SUCCEEDED')) {
        return { eKind: 'NOOP' } as const;
      }
      if (objEvent.curAmount !== undefined && objEvent.curAmount !== objPayment.amount) {
        await audit(tx, objPayment, 'PAYMENT_AMOUNT_MISMATCH', null, { expected: objPayment.amount, received: objEvent.curAmount });
      }
      const objPaid = await paymentRepository.update(tx, objPayment.id, {
        status: transitionPayment(objPayment.status, 'SUCCEEDED'),
        providerPaymentId: objEvent.strProviderPaymentId ?? objPayment.providerPaymentId ?? undefined,
        paidAt: deps.clock.now(),
      });
      await audit(tx, objPaid, 'PAYMENT_SUCCEEDED', null, { eventId: objEvent.strEventId, providerPaymentId: objPaid.providerPaymentId });

      const objBooking = await bookingRepository.lockById(tx, objPayment.bookingId);
      if (!objBooking) return { eKind: 'NOOP' } as const;
      if (canTransitionBooking(objBooking.status, 'PAYMENT_SUCCEEDED')) {
        await bookingRepository.update(tx, objBooking.id, { status: transitionBooking(objBooking.status, 'PAYMENT_SUCCEEDED'), holdExpiresAt: null });
        await bookingRepository.addEvent(tx, {
          strBookingId: objBooking.id,
          strActorId: null,
          strEventType: 'PAYMENT_SUCCEEDED',
          eFromStatus: objBooking.status,
          eToStatus: 'CONFIRMED',
          objData: { paymentId: objPayment.id, provider: eProvider },
        });
        return { eKind: 'CONFIRMED', strPaymentId: objPayment.id } as const;
      }
      // El pago llegó tarde (la retención expiró): si el horario sigue libre se reactiva; si no, se reembolsa.
      if (objBooking.status === 'EXPIRED') {
        const bOverlap = await bookingRepository.hasActiveOverlap(tx, objBooking.coachId, objBooking.scheduledStartUtc, objBooking.scheduledEndUtc, objBooking.id);
        if (!bOverlap && objBooking.scheduledStartUtc > deps.clock.now()) {
          await bookingRepository.update(tx, objBooking.id, { status: 'CONFIRMED', holdExpiresAt: null });
          await bookingRepository.addEvent(tx, {
            strBookingId: objBooking.id,
            strActorId: null,
            strEventType: 'LATE_PAYMENT_REACTIVATED',
            eFromStatus: 'EXPIRED',
            eToStatus: 'CONFIRMED',
            objData: { paymentId: objPayment.id },
          });
          return { eKind: 'CONFIRMED', strPaymentId: objPayment.id } as const;
        }
      }
      return { eKind: 'NEEDS_REFUND', strPaymentId: objPayment.id } as const;
    });
  }

  async function applyFailedOrCancelled(objEvent: NormalizedPaymentEvent, eProvider: PaymentProvider, eTarget: 'FAILED' | 'CANCELLED') {
    await deps.db.transaction(async (tx) => {
      const objFound = await findPaymentForEvent(tx, objEvent, eProvider);
      if (!objFound) return;
      const objPayment = await paymentRepository.lockById(tx, objFound.id);
      if (!objPayment || !canTransitionPayment(objPayment.status, eTarget)) return;
      const objUpdated = await paymentRepository.update(tx, objPayment.id, { status: transitionPayment(objPayment.status, eTarget) });
      await audit(tx, objUpdated, eTarget === 'FAILED' ? 'PAYMENT_FAILED' : 'PAYMENT_CANCELLED', null, { eventId: objEvent.strEventId });
    });
  }

  async function sendConfirmationEmails(strPaymentId: string) {
    const objData = await paymentRepository.findReceiptData(deps.db, strPaymentId);
    if (!objData) return;
    const eLocale: Locale = objData.student.locale === 'en' ? 'en' : 'es';
    const strSessionName = eLocale === 'en' ? objData.sessionType.nameEn : objData.sessionType.nameEs;
    const objGateway = safeGateway(objData.payment.provider);
    await notifications.paymentConfirmedForStudent(
      { strTo: objData.student.email, eLocale, strTimezone: objData.student.timezone },
      {
        strSessionName,
        dtStartUtc: objData.booking.scheduledStartUtc,
        curAmount: objData.payment.amount,
        strCurrency: objData.payment.currency,
        strProvider: objGateway?.strDisplayName ?? objData.payment.provider,
        strPaymentId,
        nReceiptNumber: objData.payment.receiptNumber,
      },
    );
    const objCoach = await userRepository.findById(deps.db, objData.booking.coachId);
    if (objCoach) {
      const eCoachLocale: Locale = objCoach.locale === 'en' ? 'en' : 'es';
      await notifications.bookingCreatedForCoach(
        { strTo: objCoach.email, eLocale: eCoachLocale, strTimezone: objCoach.timezone },
        {
          strStudentName: objData.student.displayName,
          strSessionName: eCoachLocale === 'en' ? objData.sessionType.nameEn : objData.sessionType.nameEs,
          dtStartUtc: objData.booking.scheduledStartUtc,
          strBookingId: objData.booking.id,
        },
      );
    }
  }

  function safeGateway(eProvider: PaymentProvider) {
    try {
      return deps.payments.get(eProvider);
    } catch {
      return null;
    }
  }

  async function handleOutcome(objOutcome: ApplyOutcome) {
    if (objOutcome.eKind === 'CONFIRMED') await sendConfirmationEmails(objOutcome.strPaymentId);
    if (objOutcome.eKind === 'NEEDS_REFUND') {
      await fnAutoRefund(objOutcome.strPaymentId, 'El horario dejó de estar disponible antes de confirmarse el pago.');
    }
  }

  async function processEvent(eProvider: PaymentProvider, objEvent: NormalizedPaymentEvent): Promise<{ bProcessed: boolean }> {
    if (objEvent.eType === 'IGNORED') return { bProcessed: false };
    // Idempotencia: cada evento de la pasarela se procesa una sola vez.
    const bIsNew = await webhookEventRepository.tryRecord(deps.db, eProvider, objEvent.strEventId, objEvent.strRawType);
    if (!bIsNew) return { bProcessed: false };
    switch (objEvent.eType) {
      case 'PAYMENT_SUCCEEDED':
        await handleOutcome(await applySucceeded(objEvent, eProvider));
        break;
      case 'PAYMENT_FAILED':
        await applyFailedOrCancelled(objEvent, eProvider, 'FAILED');
        break;
      case 'PAYMENT_CANCELLED':
        await applyFailedOrCancelled(objEvent, eProvider, 'CANCELLED');
        break;
      default:
        // Los reembolsos se inician desde la plataforma; las notificaciones de reembolso solo se registran.
        await deps.db.transaction(async (tx) => {
          const objFound = await findPaymentForEvent(tx, objEvent, eProvider);
          if (objFound) await audit(tx, objFound, `WEBHOOK_${objEvent.eType}`, null, { eventId: objEvent.strEventId });
        });
    }
    return { bProcessed: true };
  }

  return {
    listAvailableGateways() {
      return deps.payments.listAvailable().map((g) => ({
        eProvider: g.eProvider,
        strDisplayName: g.strDisplayName,
        bIsSandbox: g.bIsSandbox,
        bIsMock: 'bIsMock' in g && g.bIsMock === true,
      }));
    },

    /** PAY-01: el alumno elige pasarela y se crea la orden de cobro en ella. */
    async startCheckout(objActor: Actor | null, dto: StartCheckoutDto): Promise<{ strCheckoutUrl: string; strPaymentId: string }> {
      assertRole(objActor, 'STUDENT');
      const objGateway = deps.payments.get(dto.eProvider);
      const objBooking = await bookingRepository.findById(deps.db, dto.strBookingId);
      if (!objBooking) throw new NotFoundError('Reserva', dto.strBookingId);
      if (objBooking.studentId !== objActor.strUserId) throw new ForbiddenError();
      if (objBooking.status !== 'PENDING_PAYMENT') throw new ConflictError('Esta reserva ya no está pendiente de pago.');
      if (objBooking.holdExpiresAt && objBooking.holdExpiresAt < deps.clock.now()) {
        throw new ConflictError('El tiempo para pagar este horario expiró. Elige el horario de nuevo.', 'SLOT_UNAVAILABLE');
      }
      const objType = await sessionTypeRepository.findById(deps.db, objBooking.sessionTypeId);
      const objStudent = await userRepository.findById(deps.db, objActor.strUserId);
      if (!objType || !objStudent) throw new NotFoundError('Reserva');

      const objPayment = await deps.db.transaction(async (tx) => {
        const objCreated = await paymentRepository.create(tx, {
          strBookingId: objBooking.id,
          eProvider: dto.eProvider,
          curAmount: objType.priceAmount,
          strCurrency: objType.currency,
        });
        await audit(tx, objCreated, 'PAYMENT_CREATED', objActor.strUserId);
        return objCreated;
      });

      const strBase = `${deps.strAppUrl}/${dto.eLocale}`;
      let objCheckout;
      try {
        objCheckout = await objGateway.createCheckout({
          strPaymentId: objPayment.id,
          strBookingId: objBooking.id,
          curAmount: objPayment.amount,
          strCurrency: objPayment.currency,
          strDescription: `Hexed Coaching — ${dto.eLocale === 'en' ? objType.nameEn : objType.nameEs}`,
          strCustomerEmail: objStudent.email,
          strSuccessUrl: `${strBase}/checkout/return?payment=${objPayment.id}&provider=${dto.eProvider}`,
          strCancelUrl: `${strBase}/bookings/${objBooking.id}?checkout=cancelled`,
          strNotificationUrl: `${deps.strAppUrl}/api/webhooks/${dto.eProvider.toLowerCase().replace('_', '-')}`,
          strLocale: dto.eLocale,
        });
      } catch (err) {
        await deps.db.transaction(async (tx) => {
          const objFailed = await paymentRepository.update(tx, objPayment.id, { status: transitionPayment('CREATED', 'FAILED') });
          await audit(tx, objFailed, 'CHECKOUT_FAILED', objActor.strUserId, { error: (err as Error).message.slice(0, 200) });
        });
        if (err instanceof DomainError) throw err;
        throw new PaymentProviderError(dto.eProvider, 'No se pudo iniciar el pago.');
      }

      await deps.db.transaction(async (tx) => {
        const objPending = await paymentRepository.update(tx, objPayment.id, {
          status: transitionPayment('CREATED', 'CHECKOUT_STARTED'),
          providerCheckoutId: objCheckout.strCheckoutId,
        });
        await audit(tx, objPending, 'CHECKOUT_STARTED', objActor.strUserId, { checkoutId: objCheckout.strCheckoutId });
      });
      return { strCheckoutUrl: objCheckout.strCheckoutUrl, strPaymentId: objPayment.id };
    },

    /** Webhook firmado de cualquier pasarela (HC-SRS-SEC: validación de firma + idempotencia). */
    async handleWebhook(eProvider: PaymentProvider, dto: WebhookRequestDto) {
      const objGateway = deps.payments.get(eProvider);
      const objEvent = await objGateway.verifyAndParseWebhook(dto);
      return processEvent(eProvider, objEvent);
    },

    /** Reconciliación activa al volver del checkout (por si el webhook tarda o no llega en local). */
    async reconcileReturn(objActor: Actor | null, strPaymentId: string, strProviderRef?: string) {
      assertRole(objActor, 'STUDENT');
      const objPayment = await paymentRepository.findById(deps.db, strPaymentId);
      if (!objPayment) throw new NotFoundError('Pago', strPaymentId);
      const objBooking = await bookingRepository.findById(deps.db, objPayment.bookingId);
      if (!objBooking || objBooking.studentId !== objActor.strUserId) throw new ForbiddenError();
      if (objPayment.status === 'PENDING' && (objPayment.providerCheckoutId || strProviderRef)) {
        const objGateway = deps.payments.get(objPayment.provider);
        try {
          const objStatus = await objGateway.getCheckoutStatus(strProviderRef ?? objPayment.providerCheckoutId ?? '');
          if (objStatus.eStatus === 'SUCCEEDED') {
            await processEvent(objPayment.provider, {
              strEventId: `reconcile:${objPayment.id}`,
              eType: 'PAYMENT_SUCCEEDED',
              strRawType: 'reconcile.succeeded',
              strPaymentId: objPayment.id,
              strProviderPaymentId: objStatus.strProviderPaymentId,
            });
          }
        } catch {
          // La pasarela no respondió: el webhook terminará de confirmar.
        }
      }
      const objFresh = await paymentRepository.findById(deps.db, strPaymentId);
      const objFreshBooking = await bookingRepository.findById(deps.db, objPayment.bookingId);
      return { objPayment: objFresh, objBooking: objFreshBooking };
    },
  };
}

async function findPaymentForEvent(tx: DbExecutor, objEvent: NormalizedPaymentEvent, eProvider: PaymentProvider) {
  // Validar formato antes de consultar: un uuid inválido abortaría la transacción en Postgres.
  if (objEvent.strPaymentId && isUuid(objEvent.strPaymentId)) {
    const objPayment = await paymentRepository.findById(tx, objEvent.strPaymentId);
    if (objPayment && objPayment.provider === eProvider) return objPayment;
  }
  if (objEvent.strCheckoutId) return paymentRepository.findByCheckout(tx, eProvider, objEvent.strCheckoutId);
  return null;
}

export type PaymentService = ReturnType<typeof createPaymentService>;
