import { createHmac, timingSafeEqual } from 'node:crypto';
import { MercadoPagoConfig, Payment, PaymentRefund, Preference } from 'mercadopago';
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

/**
 * Valida el encabezado `x-signature` de Mercado Pago:
 * manifest = `id:{data.id};request-id:{x-request-id};ts:{ts};` firmado con HMAC-SHA256.
 */
export function verifyMercadoPagoSignature(
  strSignatureHeader: string | undefined,
  strRequestId: string | undefined,
  strDataId: string | undefined,
  strSecret: string,
): boolean {
  if (!strSignatureHeader || !strDataId) return false;
  const objParts = Object.fromEntries(
    strSignatureHeader.split(',').map((strPart) => {
      const [strKey, ...arrRest] = strPart.trim().split('=');
      return [strKey ?? '', arrRest.join('=')];
    }),
  );
  const strTs = objParts.ts;
  const strV1 = objParts.v1;
  if (!strTs || !strV1) return false;
  const strDataIdNormalized = /^[a-z0-9]+$/i.test(strDataId) ? strDataId.toLowerCase() : strDataId;
  let strManifest = `id:${strDataIdNormalized};`;
  if (strRequestId) strManifest += `request-id:${strRequestId};`;
  strManifest += `ts:${strTs};`;
  const strExpected = createHmac('sha256', strSecret).update(strManifest).digest('hex');
  const bufA = Buffer.from(strExpected, 'hex');
  const bufB = Buffer.from(strV1, 'hex');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/** Mercado Pago Checkout Pro (HC-SRS-PAY-03). */
export class MercadoPagoGateway implements PaymentGatewayAdapter {
  readonly eProvider = 'MERCADO_PAGO' as const;
  readonly strDisplayName = 'Mercado Pago';
  readonly bIsSandbox: boolean;
  private readonly objConfig: MercadoPagoConfig;

  constructor(
    strAccessToken: string,
    private readonly strWebhookSecret: string | undefined,
  ) {
    this.objConfig = new MercadoPagoConfig({ accessToken: strAccessToken, options: { timeout: 8000 } });
    this.bIsSandbox = strAccessToken.startsWith('TEST-');
  }

  async createCheckout(dto: CreateCheckoutDto): Promise<CheckoutSession> {
    try {
      const objPreference = await new Preference(this.objConfig).create({
        body: {
          external_reference: dto.strPaymentId,
          items: [
            {
              id: dto.strBookingId,
              title: dto.strDescription,
              quantity: 1,
              unit_price: dto.curAmount / 100,
              currency_id: dto.strCurrency,
            },
          ],
          payer: { email: dto.strCustomerEmail },
          back_urls: { success: dto.strSuccessUrl, failure: dto.strCancelUrl, pending: dto.strSuccessUrl },
          auto_return: 'approved',
          notification_url: dto.strNotificationUrl,
          metadata: { payment_id: dto.strPaymentId, booking_id: dto.strBookingId },
        },
      });
      const strUrl = this.bIsSandbox ? objPreference.sandbox_init_point : objPreference.init_point;
      if (!objPreference.id || !strUrl) throw new Error('Respuesta incompleta de Mercado Pago.');
      return { strCheckoutId: objPreference.id, strCheckoutUrl: strUrl };
    } catch (err) {
      throw new PaymentProviderError('MERCADO_PAGO', `No se pudo iniciar el pago con Mercado Pago: ${(err as Error).message}`);
    }
  }

  async verifyAndParseWebhook(dto: WebhookRequestDto): Promise<NormalizedPaymentEvent> {
    let objBody: { id?: string | number; type?: string; action?: string; data?: { id?: string | number } } = {};
    try {
      objBody = JSON.parse(dto.strRawBody || '{}');
    } catch {
      objBody = {};
    }
    const strDataId = dto.objQuery['data.id'] ?? (objBody.data?.id !== undefined ? String(objBody.data.id) : undefined);
    if (
      !this.strWebhookSecret ||
      !verifyMercadoPagoSignature(dto.objHeaders['x-signature'], dto.objHeaders['x-request-id'], strDataId, this.strWebhookSecret)
    ) {
      throw new WebhookSignatureError('MERCADO_PAGO');
    }
    const strType = objBody.type ?? dto.objQuery.type ?? 'unknown';
    const strEventId = `${strType}:${strDataId}:${objBody.action ?? ''}`;
    if (strType !== 'payment' || !strDataId) return { strEventId, strRawType: strType, eType: 'IGNORED' };

    // La notificación solo trae el id: se consulta el pago para conocer su estado real.
    const objPayment = await new Payment(this.objConfig).get({ id: strDataId });
    const strStatus = objPayment.status ?? 'unknown';
    const objCommon = {
      strEventId: `${strEventId}:${strStatus}`,
      strRawType: `payment.${strStatus}`,
      strPaymentId: objPayment.external_reference ?? undefined,
      strProviderPaymentId: String(objPayment.id ?? strDataId),
      curAmount: objPayment.transaction_amount ? Math.round(objPayment.transaction_amount * 100) : undefined,
    };
    switch (strStatus) {
      case 'approved':
        return { ...objCommon, eType: 'PAYMENT_SUCCEEDED' };
      case 'rejected':
        return { ...objCommon, eType: 'PAYMENT_FAILED' };
      case 'cancelled':
        return { ...objCommon, eType: 'PAYMENT_CANCELLED' };
      case 'refunded':
        return { ...objCommon, eType: 'REFUND_SUCCEEDED' };
      default:
        return { ...objCommon, eType: 'IGNORED' };
    }
  }

  async getCheckoutStatus(strProviderPaymentIdOrPreference: string): Promise<CheckoutStatus> {
    try {
      const objPayment = await new Payment(this.objConfig).get({ id: strProviderPaymentIdOrPreference });
      if (objPayment.status === 'approved') return { eStatus: 'SUCCEEDED', strProviderPaymentId: String(objPayment.id) };
      if (objPayment.status === 'rejected') return { eStatus: 'FAILED' };
      if (objPayment.status === 'cancelled') return { eStatus: 'CANCELLED' };
    } catch {
      // Un id de preferencia no es consultable como pago: el webhook resolverá el estado.
    }
    return { eStatus: 'PENDING' };
  }

  async refund(dto: RefundDto): Promise<RefundResult> {
    try {
      const objRefund = await new PaymentRefund(this.objConfig).create({
        payment_id: dto.strProviderPaymentId,
        body: { amount: dto.curAmount / 100 },
      });
      return { strProviderRefundId: String(objRefund.id), bIsCompleted: objRefund.status === 'approved' };
    } catch (err) {
      throw new PaymentProviderError('MERCADO_PAGO', `Reembolso rechazado por Mercado Pago: ${(err as Error).message}`);
    }
  }
}
