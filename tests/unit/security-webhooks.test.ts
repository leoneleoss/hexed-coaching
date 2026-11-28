import { createHmac } from 'node:crypto';
import Stripe from 'stripe';
import { describe, expect, it } from 'vitest';
import { verifyMercadoPagoSignature } from '@/integrations/payments/mercadopago-gateway';
import { MockGateway, MOCK_SIGNATURE_HEADER, signMockPayload } from '@/integrations/payments/mock-gateway';
import { StripeGateway } from '@/integrations/payments/stripe-gateway';
import { createPaymentRegistry } from '@/integrations/payments/registry';
import { AUDIT_GENESIS_HASH, computeAuditHash } from '@/repositories/audit-repository';
import { escapeHtml, isSafeHttpUrl, sanitizeText } from '@/lib/sanitize';
import { signSession, verifySession } from '@/lib/session';
import { getEnv } from '@/lib/env';
import { CreateBookingSchema, RegisterSchema, RiotIdSchema } from '@/lib/validation';

describe('Validación de firmas de webhooks', () => {
  it('Stripe: acepta una firma válida y la mapea a PAYMENT_SUCCEEDED', async () => {
    const strSecret = 'whsec_test_secret';
    const objGateway = new StripeGateway('sk_test_dummy', strSecret);
    const strPayload = JSON.stringify({
      id: 'evt_1',
      object: 'event',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_1', object: 'checkout.session', payment_status: 'paid', metadata: { payment_id: 'pay-1' }, payment_intent: 'pi_1', amount_total: 4000 } },
    });
    const strHeader = new Stripe('sk_test_dummy').webhooks.generateTestHeaderString({ payload: strPayload, secret: strSecret });
    const objEvent = await objGateway.verifyAndParseWebhook({ strRawBody: strPayload, objHeaders: { 'stripe-signature': strHeader }, objQuery: {} });
    expect(objEvent).toMatchObject({ eType: 'PAYMENT_SUCCEEDED', strPaymentId: 'pay-1', strProviderPaymentId: 'pi_1', curAmount: 4000 });
  });

  it('Stripe: rechaza un cuerpo alterado', async () => {
    const strSecret = 'whsec_test_secret';
    const objGateway = new StripeGateway('sk_test_dummy', strSecret);
    const strHeader = new Stripe('sk_test_dummy').webhooks.generateTestHeaderString({ payload: '{"id":"evt_1"}', secret: strSecret });
    await expect(
      objGateway.verifyAndParseWebhook({ strRawBody: '{"id":"evt_2"}', objHeaders: { 'stripe-signature': strHeader }, objQuery: {} }),
    ).rejects.toMatchObject({ code: 'WEBHOOK_SIGNATURE_INVALID' });
  });

  it('Mercado Pago: valida x-signature (HMAC-SHA256 del manifest)', () => {
    const strSecret = 'mp-secret';
    const strTs = '1733000000';
    const strManifest = `id:123456;request-id:req-1;ts:${strTs};`;
    const strV1 = createHmac('sha256', strSecret).update(strManifest).digest('hex');
    expect(verifyMercadoPagoSignature(`ts=${strTs},v1=${strV1}`, 'req-1', '123456', strSecret)).toBe(true);
    expect(verifyMercadoPagoSignature(`ts=${strTs},v1=${strV1}`, 'req-1', '999999', strSecret)).toBe(false);
    expect(verifyMercadoPagoSignature(undefined, 'req-1', '123456', strSecret)).toBe(false);
  });

  it('Mock: solo acepta eventos firmados con su secreto', async () => {
    const objGateway = new MockGateway('PAYPAL', 'http://localhost:3000', 'secret');
    const strRaw = JSON.stringify({ id: 'e1', type: 'payment.succeeded', paymentId: 'p', checkoutId: 'c', amount: 100 });
    await expect(objGateway.verifyAndParseWebhook({ strRawBody: strRaw, objHeaders: { [MOCK_SIGNATURE_HEADER]: signMockPayload(strRaw, 'secret') }, objQuery: {} })).resolves.toMatchObject({ eType: 'PAYMENT_SUCCEEDED' });
    await expect(objGateway.verifyAndParseWebhook({ strRawBody: strRaw, objHeaders: { [MOCK_SIGNATURE_HEADER]: signMockPayload(strRaw, 'otro') }, objQuery: {} })).rejects.toMatchObject({ code: 'WEBHOOK_SIGNATURE_INVALID' });
  });

  it('el registro nunca habilita pasarelas mock en producción', () => {
    const objRegistry = createPaymentRegistry({ ...getEnv(), NODE_ENV: 'production' });
    expect(objRegistry.listAvailable()).toHaveLength(0);
    const objDev = createPaymentRegistry({ ...getEnv(), NODE_ENV: 'development' });
    expect(objDev.listAvailable().map((g) => g.eProvider)).toEqual(['PAYPAL', 'MERCADO_PAGO', 'STRIPE']);
  });

  it('solo con DEMO_MODE explícito habilita pasarelas de prueba en producción', () => {
    const objDemo = createPaymentRegistry({ ...getEnv(), NODE_ENV: 'production', DEMO_MODE: true });
    expect(objDemo.listAvailable().map((g) => g.eProvider)).toEqual(['PAYPAL', 'MERCADO_PAGO', 'STRIPE']);
  });
});

describe('Sesión JWT con expiración (HC-SRS-SEC-03)', () => {
  it('firma y verifica; rechaza tokens manipulados', async () => {
    const { strToken, nMaxAgeSeconds } = await signSession({ strUserId: 'u1', eRole: 'STUDENT', strName: 'Ana' });
    const objSession = await verifySession(strToken);
    expect(objSession).toMatchObject({ strUserId: 'u1', eRole: 'STUDENT' });
    expect(objSession!.nExpiresAt - objSession!.nIssuedAt).toBe(nMaxAgeSeconds);
    const [strH, strP, strS] = strToken.split('.');
    const strForged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(strP!, 'base64url').toString()), role: 'COACH_ADMIN' })).toString('base64url');
    expect(await verifySession(`${strH}.${strForged}.${strS}`)).toBeNull();
    expect(await verifySession('basura')).toBeNull();
  });
});

describe('Bitácora encadenada (HC-SRS-AUD-01)', () => {
  it('el hash es determinista y cambia si cambia cualquier dato', () => {
    const dt = new Date('2026-12-01T00:00:00Z');
    const objEntry = { strActorId: null, strEntityType: 'PAYMENT' as const, strEntityId: 'p1', strAction: 'PAYMENT_SUCCEEDED', eProvider: 'PAYPAL' as const, curAmount: 4000, strCurrency: 'USD', objPayload: { b: 1, a: 2 } };
    const strA = computeAuditHash(AUDIT_GENESIS_HASH, dt, objEntry);
    expect(computeAuditHash(AUDIT_GENESIS_HASH, dt, { ...objEntry, objPayload: { a: 2, b: 1 } })).toBe(strA);
    expect(computeAuditHash(AUDIT_GENESIS_HASH, dt, { ...objEntry, curAmount: 4001 })).not.toBe(strA);
  });
});

describe('Validación y sanitización de entradas', () => {
  it('exige contraseña robusta y correo válido al registrarse', () => {
    expect(RegisterSchema.safeParse({ strDisplayName: 'Ana', strEmail: 'ana@x.com', strPassword: 'corta', eLocale: 'es' }).success).toBe(false);
    expect(RegisterSchema.safeParse({ strDisplayName: 'Ana', strEmail: 'no-correo', strPassword: 'Password123', eLocale: 'es' }).success).toBe(false);
    const objOk = RegisterSchema.safeParse({ strDisplayName: ' Ana ', strEmail: 'ANA@X.COM', strPassword: 'Password123', eLocale: 'es' });
    expect(objOk.success && objOk.data.strEmail).toBe('ana@x.com');
  });

  it('normaliza el Riot ID y rechaza UUIDs inválidos en reservas', () => {
    const objRiot = RiotIdSchema.safeParse({ strGameName: 'Hexed', strTagLine: '#LAN' });
    expect(objRiot.success && objRiot.data.strTagLine).toBe('LAN');
    expect(CreateBookingSchema.safeParse({ strSessionTypeId: 'x', strSlotId: 'y' }).success).toBe(false);
  });

  it('limpia HTML y controles; solo acepta URLs http(s)', () => {
    expect(sanitizeText('<script>alert(1)</script>Hola\u0007')).toBe('alert(1)Hola');
    expect(escapeHtml('<b>"x"</b>')).toBe('&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('https://youtu.be/abc')).toBe(true);
  });
});
