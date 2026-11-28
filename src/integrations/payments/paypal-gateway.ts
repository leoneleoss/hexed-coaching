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

interface PayPalLink {
  href: string;
  rel: string;
}

/** PayPal Orders v2 vía REST (HC-SRS-PAY-04). */
export class PayPalGateway implements PaymentGatewayAdapter {
  readonly eProvider = 'PAYPAL' as const;
  readonly strDisplayName = 'PayPal';
  readonly bIsSandbox: boolean;
  private readonly strBaseUrl: string;
  private objToken: { strValue: string; nExpiresAtMs: number } | null = null;

  constructor(
    private readonly strClientId: string,
    private readonly strClientSecret: string,
    private readonly strWebhookId: string | undefined,
    eEnv: 'sandbox' | 'live',
    private readonly fnFetch: typeof fetch = fetch,
  ) {
    this.bIsSandbox = eEnv === 'sandbox';
    this.strBaseUrl = this.bIsSandbox ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
  }

  private async getAccessToken(): Promise<string> {
    if (this.objToken && this.objToken.nExpiresAtMs > Date.now() + 60_000) return this.objToken.strValue;
    const strBasic = Buffer.from(`${this.strClientId}:${this.strClientSecret}`).toString('base64');
    const objRes = await this.fnFetch(`${this.strBaseUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${strBasic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (!objRes.ok) throw new PaymentProviderError('PAYPAL', `PayPal OAuth falló (${objRes.status}).`);
    const objJson = (await objRes.json()) as { access_token: string; expires_in: number };
    this.objToken = { strValue: objJson.access_token, nExpiresAtMs: Date.now() + objJson.expires_in * 1000 };
    return objJson.access_token;
  }

  private async request<T>(strPath: string, objInit: RequestInit & { strIdempotencyKey?: string } = {}): Promise<T> {
    const strToken = await this.getAccessToken();
    const objRes = await this.fnFetch(`${this.strBaseUrl}${strPath}`, {
      ...objInit,
      headers: {
        Authorization: `Bearer ${strToken}`,
        'Content-Type': 'application/json',
        ...(objInit.strIdempotencyKey ? { 'PayPal-Request-Id': objInit.strIdempotencyKey } : {}),
        ...(objInit.headers ?? {}),
      },
    });
    if (!objRes.ok) {
      const strBody = await objRes.text();
      throw new PaymentProviderError('PAYPAL', `PayPal respondió ${objRes.status}: ${strBody.slice(0, 200)}`);
    }
    return (await objRes.json()) as T;
  }

  async createCheckout(dto: CreateCheckoutDto): Promise<CheckoutSession> {
    const objOrder = await this.request<{ id: string; links: PayPalLink[] }>('/v2/checkout/orders', {
      method: 'POST',
      strIdempotencyKey: dto.strPaymentId,
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: dto.strBookingId,
            custom_id: dto.strPaymentId,
            description: dto.strDescription.slice(0, 127),
            amount: { currency_code: dto.strCurrency, value: (dto.curAmount / 100).toFixed(2) },
          },
        ],
        payment_source: {
          paypal: {
            experience_context: {
              brand_name: 'Hexed Coaching',
              user_action: 'PAY_NOW',
              locale: dto.strLocale === 'en' ? 'en-US' : 'es-MX',
              return_url: dto.strSuccessUrl,
              cancel_url: dto.strCancelUrl,
            },
          },
        },
      }),
    });
    const strApprove = objOrder.links.find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
    if (!strApprove) throw new PaymentProviderError('PAYPAL', 'PayPal no devolvió enlace de aprobación.');
    return { strCheckoutId: objOrder.id, strCheckoutUrl: strApprove };
  }

  /** Captura la orden aprobada (se invoca al volver del checkout). */
  async getCheckoutStatus(strOrderId: string): Promise<CheckoutStatus> {
    const objOrder = await this.request<{ status: string; purchase_units?: { payments?: { captures?: { id: string; status: string }[] } }[] }>(
      `/v2/checkout/orders/${encodeURIComponent(strOrderId)}`,
      { method: 'GET' },
    );
    if (objOrder.status === 'APPROVED') {
      const objCaptured = await this.request<{ status: string; purchase_units: { payments: { captures: { id: string; status: string }[] } }[] }>(
        `/v2/checkout/orders/${encodeURIComponent(strOrderId)}/capture`,
        { method: 'POST', strIdempotencyKey: `capture-${strOrderId}` },
      );
      const objCapture = objCaptured.purchase_units[0]?.payments.captures[0];
      return objCapture?.status === 'COMPLETED'
        ? { eStatus: 'SUCCEEDED', strProviderPaymentId: objCapture.id }
        : { eStatus: 'PENDING' };
    }
    if (objOrder.status === 'COMPLETED') {
      const strCaptureId = objOrder.purchase_units?.[0]?.payments?.captures?.[0]?.id;
      return { eStatus: 'SUCCEEDED', strProviderPaymentId: strCaptureId };
    }
    if (objOrder.status === 'VOIDED') return { eStatus: 'CANCELLED' };
    return { eStatus: 'PENDING' };
  }

  async verifyAndParseWebhook(dto: WebhookRequestDto): Promise<NormalizedPaymentEvent> {
    if (!this.strWebhookId) throw new WebhookSignatureError('PAYPAL');
    let objEvent: {
      id: string;
      event_type: string;
      resource?: { id?: string; custom_id?: string; status?: string; amount?: { value?: string }; supplementary_data?: { related_ids?: { order_id?: string } } };
    };
    try {
      objEvent = JSON.parse(dto.strRawBody);
    } catch {
      throw new WebhookSignatureError('PAYPAL');
    }
    const objVerification = await this.request<{ verification_status: string }>('/v1/notifications/verify-webhook-signature', {
      method: 'POST',
      body: JSON.stringify({
        auth_algo: dto.objHeaders['paypal-auth-algo'],
        cert_url: dto.objHeaders['paypal-cert-url'],
        transmission_id: dto.objHeaders['paypal-transmission-id'],
        transmission_sig: dto.objHeaders['paypal-transmission-sig'],
        transmission_time: dto.objHeaders['paypal-transmission-time'],
        webhook_id: this.strWebhookId,
        webhook_event: objEvent,
      }),
    });
    if (objVerification.verification_status !== 'SUCCESS') throw new WebhookSignatureError('PAYPAL');

    const objBase = { strEventId: objEvent.id, strRawType: objEvent.event_type };
    const objResource = objEvent.resource ?? {};
    const curAmount = objResource.amount?.value ? Math.round(Number(objResource.amount.value) * 100) : undefined;
    switch (objEvent.event_type) {
      case 'PAYMENT.CAPTURE.COMPLETED':
        return {
          ...objBase,
          eType: 'PAYMENT_SUCCEEDED',
          strPaymentId: objResource.custom_id,
          strCheckoutId: objResource.supplementary_data?.related_ids?.order_id,
          strProviderPaymentId: objResource.id,
          curAmount,
        };
      case 'PAYMENT.CAPTURE.DENIED':
        return { ...objBase, eType: 'PAYMENT_FAILED', strPaymentId: objResource.custom_id };
      case 'PAYMENT.CAPTURE.REFUNDED':
        return { ...objBase, eType: 'REFUND_SUCCEEDED', strPaymentId: objResource.custom_id, curAmount };
      default:
        return { ...objBase, eType: 'IGNORED' };
    }
  }

  async refund(dto: RefundDto): Promise<RefundResult> {
    const objRefund = await this.request<{ id: string; status: string }>(
      `/v2/payments/captures/${encodeURIComponent(dto.strProviderPaymentId)}/refund`,
      {
        method: 'POST',
        strIdempotencyKey: `refund-${dto.strProviderPaymentId}-${dto.curAmount}`,
        body: JSON.stringify({
          amount: { value: (dto.curAmount / 100).toFixed(2), currency_code: dto.strCurrency },
          note_to_payer: dto.strReason?.slice(0, 255) ?? undefined,
        }),
      },
    );
    return { strProviderRefundId: objRefund.id, bIsCompleted: objRefund.status === 'COMPLETED' };
  }
}
