import { NextResponse, type NextRequest } from 'next/server';
import type { PaymentProvider } from '@/domain/enums';
import { isDomainError } from '@/domain/errors';
import { getServices } from '@/services/container';

export const dynamic = 'force-dynamic';

const PROVIDER_BY_SLUG: Record<string, Exclude<PaymentProvider, 'MOCK'>> = {
  stripe: 'STRIPE',
  'mercado-pago': 'MERCADO_PAGO',
  mercadopago: 'MERCADO_PAGO',
  paypal: 'PAYPAL',
};

/**
 * Webhooks de pasarelas. Se lee el cuerpo crudo (necesario para validar firmas),
 * se verifica la firma en el adaptador y el procesamiento es idempotente.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider: strSlug } = await params;
  const eProvider = PROVIDER_BY_SLUG[strSlug];
  if (!eProvider) return NextResponse.json({ error: 'unknown_provider' }, { status: 404 });

  const strRawBody = await request.text();
  const objHeaders: Record<string, string> = {};
  request.headers.forEach((strValue, strKey) => {
    objHeaders[strKey.toLowerCase()] = strValue;
  });
  const objQuery = Object.fromEntries(request.nextUrl.searchParams.entries());

  try {
    const services = await getServices();
    const objResult = await services.payments.handleWebhook(eProvider, { strRawBody, objHeaders, objQuery });
    return NextResponse.json({ received: true, processed: objResult.bProcessed });
  } catch (err) {
    if (isDomainError(err) && err.code === 'WEBHOOK_SIGNATURE_INVALID') {
      return NextResponse.json({ error: 'invalid_signature' }, { status: 400 });
    }
    if (isDomainError(err) && err.code === 'PAYMENT_PROVIDER_UNAVAILABLE') {
      return NextResponse.json({ error: 'provider_disabled' }, { status: 404 });
    }
    console.error('[webhook]', eProvider, err);
    // 500 => la pasarela reintentará la entrega.
    return NextResponse.json({ error: 'processing_failed' }, { status: 500 });
  }
}
