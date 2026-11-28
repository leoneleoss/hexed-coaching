import type { PaymentProvider } from '@/domain/enums';

/**
 * Contrato común de pasarelas de pago (mitigación de riesgo "Incidencias en la
 * integración de pagos"): los casos de uso dependen solo de esta interfaz.
 * Nunca se manejan datos de tarjeta: el cobro ocurre en la página de la pasarela (HC-SRS-SEC-01).
 */
export interface CreateCheckoutDto {
  strPaymentId: string;
  strBookingId: string;
  curAmount: number;
  strCurrency: string;
  strDescription: string;
  strCustomerEmail: string;
  strSuccessUrl: string;
  strCancelUrl: string;
  strNotificationUrl: string;
  strLocale: string;
}

export interface CheckoutSession {
  strCheckoutId: string;
  strCheckoutUrl: string;
}

export type NormalizedEventType =
  | 'PAYMENT_SUCCEEDED'
  | 'PAYMENT_FAILED'
  | 'PAYMENT_CANCELLED'
  | 'REFUND_SUCCEEDED'
  | 'REFUND_FAILED'
  | 'IGNORED';

export interface NormalizedPaymentEvent {
  strEventId: string;
  eType: NormalizedEventType;
  strRawType: string;
  /** Nuestro id interno de Payment si la pasarela lo devuelve (metadata/external_reference). */
  strPaymentId?: string;
  strCheckoutId?: string;
  strProviderPaymentId?: string;
  curAmount?: number;
}

export interface WebhookRequestDto {
  strRawBody: string;
  objHeaders: Record<string, string>;
  objQuery: Record<string, string>;
}

export interface RefundDto {
  strProviderPaymentId: string;
  curAmount: number;
  strCurrency: string;
  strReason: string | null;
}

export interface RefundResult {
  strProviderRefundId: string;
  bIsCompleted: boolean;
}

export interface CheckoutStatus {
  eStatus: 'SUCCEEDED' | 'PENDING' | 'FAILED' | 'CANCELLED';
  strProviderPaymentId?: string;
}

export interface PaymentGatewayAdapter {
  readonly eProvider: PaymentProvider;
  readonly strDisplayName: string;
  readonly bIsSandbox: boolean;
  createCheckout(dto: CreateCheckoutDto): Promise<CheckoutSession>;
  /** Verifica la firma y traduce el evento al formato común. Lanza WebhookSignatureError si es inválido. */
  verifyAndParseWebhook(dto: WebhookRequestDto): Promise<NormalizedPaymentEvent>;
  /** Consulta activa del estado (reconciliación al regresar del checkout). */
  getCheckoutStatus(strCheckoutId: string): Promise<CheckoutStatus>;
  refund(dto: RefundDto): Promise<RefundResult>;
}
