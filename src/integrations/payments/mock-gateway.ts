import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { PaymentProvider } from '@/domain/enums';
import { WebhookSignatureError } from '@/domain/errors';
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

export interface MockWebhookBody {
  id: string;
  type: 'payment.succeeded' | 'payment.failed' | 'payment.cancelled';
  paymentId: string;
  checkoutId: string;
  amount: number;
}

export const MOCK_SIGNATURE_HEADER = 'x-hexed-mock-signature';

export function signMockPayload(strRawBody: string, strSecret: string): string {
  return createHmac('sha256', strSecret).update(strRawBody).digest('hex');
}

/**
 * Pasarela simulada para desarrollo local sin credenciales. Imita a una pasarela real
 * (conserva su `eProvider`) y recorre exactamente el mismo flujo: checkout → webhook firmado
 * → confirmación. Está deshabilitada en producción desde el registro.
 */
export class MockGateway implements PaymentGatewayAdapter {
  readonly bIsSandbox = true;
  readonly bIsMock = true;
  readonly strDisplayName: string;

  constructor(
    readonly eProvider: PaymentProvider,
    private readonly strAppUrl: string,
    private readonly strSecret: string,
  ) {
    const objNames: Record<PaymentProvider, string> = {
      STRIPE: 'Stripe',
      MERCADO_PAGO: 'Mercado Pago',
      PAYPAL: 'PayPal',
      MOCK: 'Mock',
    };
    this.strDisplayName = objNames[eProvider];
  }

  async createCheckout(dto: CreateCheckoutDto): Promise<CheckoutSession> {
    const strCheckoutId = `mock_${this.eProvider.toLowerCase()}_${randomUUID()}`;
    const objUrl = new URL(`/${dto.strLocale}/checkout/mock`, this.strAppUrl);
    objUrl.searchParams.set('payment', dto.strPaymentId);
    objUrl.searchParams.set('checkout', strCheckoutId);
    objUrl.searchParams.set('provider', this.eProvider);
    return { strCheckoutId, strCheckoutUrl: objUrl.toString() };
  }

  async verifyAndParseWebhook(dto: WebhookRequestDto): Promise<NormalizedPaymentEvent> {
    const strSignature = dto.objHeaders[MOCK_SIGNATURE_HEADER];
    const strExpected = signMockPayload(dto.strRawBody, this.strSecret);
    if (
      !strSignature ||
      strSignature.length !== strExpected.length ||
      !timingSafeEqual(Buffer.from(strSignature), Buffer.from(strExpected))
    ) {
      throw new WebhookSignatureError(this.eProvider);
    }
    const objBody = JSON.parse(dto.strRawBody) as MockWebhookBody;
    const objTypeMap = {
      'payment.succeeded': 'PAYMENT_SUCCEEDED',
      'payment.failed': 'PAYMENT_FAILED',
      'payment.cancelled': 'PAYMENT_CANCELLED',
    } as const;
    return {
      strEventId: objBody.id,
      strRawType: objBody.type,
      eType: objTypeMap[objBody.type] ?? 'IGNORED',
      strPaymentId: objBody.paymentId,
      strCheckoutId: objBody.checkoutId,
      strProviderPaymentId: `${objBody.checkoutId}_pay`,
      curAmount: objBody.amount,
    };
  }

  async getCheckoutStatus(): Promise<CheckoutStatus> {
    return { eStatus: 'PENDING' };
  }

  async refund(dto: RefundDto): Promise<RefundResult> {
    return { strProviderRefundId: `mock_refund_${dto.strProviderPaymentId}_${randomUUID().slice(0, 8)}`, bIsCompleted: true };
  }
}
