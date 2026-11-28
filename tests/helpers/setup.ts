// Entorno de pruebas aislado: sin credenciales externas => todas las integraciones usan mocks.
const ARR_EXTERNAL_KEYS = [
  'DATABASE_URL',
  'RIOT_API_KEY',
  'RSO_CLIENT_ID',
  'RSO_CLIENT_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'MERCADOPAGO_ACCESS_TOKEN',
  'MERCADOPAGO_WEBHOOK_SECRET',
  'PAYPAL_CLIENT_ID',
  'PAYPAL_CLIENT_SECRET',
  'PAYPAL_WEBHOOK_ID',
  'RESEND_API_KEY',
  'BLOB_READ_WRITE_TOKEN',
];
for (const strKey of ARR_EXTERNAL_KEYS) delete process.env[strKey];
Object.assign(process.env, {
  NODE_ENV: 'test',
  APP_URL: 'http://localhost:3000',
  AUTH_SECRET: 'test-secret-test-secret-test-secret-0123456789',
});
