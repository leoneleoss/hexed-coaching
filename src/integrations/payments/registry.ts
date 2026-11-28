import { createHash } from 'node:crypto';
import type { PaymentProvider } from '@/domain/enums';
import { PaymentProviderError } from '@/domain/errors';
import { getEnv, type AppEnv } from '@/lib/env';
import { MercadoPagoGateway } from './mercadopago-gateway';
import { MockGateway } from './mock-gateway';
import type { PaymentGatewayAdapter } from './payment-gateway';
import { PayPalGateway } from './paypal-gateway';
import { StripeGateway } from './stripe-gateway';

export type CheckoutProvider = Exclude<PaymentProvider, 'MOCK'>;
export const CHECKOUT_PROVIDERS: readonly CheckoutProvider[] = ['PAYPAL', 'MERCADO_PAGO', 'STRIPE'];

export interface PaymentGatewayRegistry {
  get(eProvider: PaymentProvider): PaymentGatewayAdapter;
  listAvailable(): PaymentGatewayAdapter[];
}

/** Secreto derivado para firmar webhooks del mock (no reutiliza AUTH_SECRET directamente). */
export function getMockWebhookSecret(env: AppEnv = getEnv()): string {
  return createHash('sha256')
    .update(`mock-webhook:${env.AUTH_SECRET ?? 'dev-only-insecure-secret'}`)
    .digest('hex');
}

/**
 * Construye las pasarelas disponibles según credenciales. Orden: PayPal primero
 * (pasarela principal según la mitigación de riesgos del SRS), luego Mercado Pago y Stripe.
 */
export function createPaymentRegistry(env: AppEnv = getEnv()): PaymentGatewayRegistry {
  // En producción solo se permite el mock si el despliegue es una demostración explícita.
  const bAllowMock = env.NODE_ENV !== 'production' || env.DEMO_MODE;
  const strMockSecret = getMockWebhookSecret(env);
  const mapGateways = new Map<PaymentProvider, PaymentGatewayAdapter>();

  const fnRegister = (eProvider: CheckoutProvider, objReal: PaymentGatewayAdapter | null) => {
    if (objReal) mapGateways.set(eProvider, objReal);
    else if (bAllowMock) mapGateways.set(eProvider, new MockGateway(eProvider, env.APP_URL, strMockSecret));
  };

  fnRegister(
    'PAYPAL',
    env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET
      ? new PayPalGateway(env.PAYPAL_CLIENT_ID, env.PAYPAL_CLIENT_SECRET, env.PAYPAL_WEBHOOK_ID, env.PAYPAL_ENV)
      : null,
  );
  fnRegister(
    'MERCADO_PAGO',
    env.MERCADOPAGO_ACCESS_TOKEN ? new MercadoPagoGateway(env.MERCADOPAGO_ACCESS_TOKEN, env.MERCADOPAGO_WEBHOOK_SECRET) : null,
  );
  fnRegister('STRIPE', env.STRIPE_SECRET_KEY ? new StripeGateway(env.STRIPE_SECRET_KEY, env.STRIPE_WEBHOOK_SECRET) : null);

  return {
    get(eProvider) {
      const objGateway = mapGateways.get(eProvider);
      if (!objGateway) throw new PaymentProviderError(eProvider, `La pasarela ${eProvider} no está disponible.`);
      return objGateway;
    },
    listAvailable() {
      return CHECKOUT_PROVIDERS.map((e) => mapGateways.get(e)).filter((g): g is PaymentGatewayAdapter => Boolean(g));
    },
  };
}

export function isMockGateway(objGateway: PaymentGatewayAdapter): objGateway is MockGateway {
  return objGateway instanceof MockGateway;
}
