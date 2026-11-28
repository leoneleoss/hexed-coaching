import Stripe from 'stripe';
import { PaymentProviderError, WebhookSignatureError } from '@/domain/errors';
import type {
  CheckoutSession,
  CheckoutStatus,
  CreateCheckoutDto,
  NormalizedPaymentEvent,
  PaymentGatewayAdapter,
  RefundDto,
  RefundResult,
  WebhookRequestDto,
} from './payment-gateway';

/** Stripe Checkout (HC-SRS-PAY-02). */
export class StripeGateway implements PaymentGatewayAdapter {
  readonly eProvider = 'STRIPE' as const;
  readonly strDisplayName = 'Stripe';
  readonly bIsSandbox: boolean;
  private readonly objClient: Stripe;

  constructor(
    strSecretKey: string,
    private readonly strWebhookSecret: string | undefined,
  ) {
    this.objClient = new Stripe(strSecretKey);
    this.bIsSandbox = strSecretKey.startsWith('sk_test_');
  }

  async createCheckout(dto: CreateCheckoutDto): Promise<CheckoutSession> {
    try {
      const objSession = await this.objClient.checkout.sessions.create({
        mode: 'payment',
        customer_email: dto.strCustomerEmail,
        client_reference_id: dto.strPaymentId,
        locale: dto.strLocale === 'en' ? 'en' : 'es',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: dto.strCurrency.toLowerCase(),
              unit_amount: dto.curAmount,
              product_data: { name: dto.strDescription },
            },
          },
        ],
        metadata: { payment_id: dto.strPaymentId, booking_id: dto.strBookingId },
        payment_intent_data: { metadata: { payment_id: dto.strPaymentId, booking_id: dto.strBookingId } },
        success_url: `${dto.strSuccessUrl}${dto.strSuccessUrl.includes('?') ? '&' : '?'}session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: dto.strCancelUrl,
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      });
      if (!objSession.url) throw new Error('Stripe no devolvió URL de checkout.');
      return { strCheckoutId: objSession.id, strCheckoutUrl: objSession.url };
    } catch (err) {
      throw new PaymentProviderError('STRIPE', `No se pudo iniciar el pago con Stripe: ${(err as Error).message}`);
    }
  }

  async verifyAndParseWebhook(dto: WebhookRequestDto): Promise<NormalizedPaymentEvent> {
    const strSignature = dto.objHeaders['stripe-signature'];
    if (!this.strWebhookSecret || !strSignature) throw new WebhookSignatureError('STRIPE');
    let objEvent: Stripe.Event;
    try {
      objEvent = this.objClient.webhooks.constructEvent(dto.strRawBody, strSignature, this.strWebhookSecret);
    } catch {
      throw new WebhookSignatureError('STRIPE');
    }
    return mapStripeEvent(objEvent);
  }

  async getCheckoutStatus(strCheckoutId: string): Promise<CheckoutStatus> {
    const objSession = await this.objClient.checkout.sessions.retrieve(strCheckoutId);
    const strPaymentIntent =
      typeof objSession.payment_intent === 'string' ? objSession.payment_intent : objSession.payment_intent?.id;
    if (objSession.payment_status === 'paid') return { eStatus: 'SUCCEEDED', strProviderPaymentId: strPaymentIntent };
    if (objSession.status === 'expired') return { eStatus: 'CANCELLED' };
    return { eStatus: 'PENDING' };
  }

  async refund(dto: RefundDto): Promise<RefundResult> {
    try {
      const objRefund = await this.objClient.refunds.create({
        payment_intent: dto.strProviderPaymentId,
        amount: dto.curAmount,
        reason: 'requested_by_customer',
      });
      return { strProviderRefundId: objRefund.id, bIsCompleted: objRefund.status === 'succeeded' };
    } catch (err) {
      throw new PaymentProviderError('STRIPE', `Reembolso rechazado por Stripe: ${(err as Error).message}`);
    }
  }
}

export function mapStripeEvent(objEvent: Stripe.Event): NormalizedPaymentEvent {
  const objBase = { strEventId: objEvent.id, strRawType: objEvent.type };
  switch (objEvent.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const objSession = objEvent.data.object;
      if (objSession.payment_status !== 'paid') return { ...objBase, eType: 'IGNORED' };
      return {
        ...objBase,
        eType: 'PAYMENT_SUCCEEDED',
        strPaymentId: objSession.metadata?.payment_id ?? objSession.client_reference_id ?? undefined,
        strCheckoutId: objSession.id,
        strProviderPaymentId:
          typeof objSession.payment_intent === 'string' ? objSession.payment_intent : objSession.payment_intent?.id,
        curAmount: objSession.amount_total ?? undefined,
      };
    }
    case 'checkout.session.async_payment_failed':
      return { ...objBase, eType: 'PAYMENT_FAILED', strCheckoutId: objEvent.data.object.id, strPaymentId: objEvent.data.object.metadata?.payment_id };
    case 'checkout.session.expired':
      return { ...objBase, eType: 'PAYMENT_CANCELLED', strCheckoutId: objEvent.data.object.id, strPaymentId: objEvent.data.object.metadata?.payment_id };
    default:
      return { ...objBase, eType: 'IGNORED' };
  }
}
