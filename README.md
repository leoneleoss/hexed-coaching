# Hexed Coaching

Plataforma web para ofrecer, agendar, pagar y dar seguimiento a sesiones de coaching de League of Legends con un coach Challenger. Implementa el SRS de `ProyectoFinal_D15_Cortes_Perez_Leobardo_Leonel.pdf`.

**Stack:** Next.js 16 (App Router, `proxy.ts`), React 19, TypeScript estricto, Tailwind CSS v4, Drizzle ORM sobre PostgreSQL (PGlite en local, Neon/Vercel Postgres en producción), Zod, JWT (`jose`), bcrypt, Luxon, pdf-lib, Stripe / Mercado Pago / PayPal, Resend, Vercel Blob, Vitest.

## Arranque local

Requisitos: Node.js 20.9+ (probado con Node 26). No necesitas Docker ni PostgreSQL: en local se usa **PGlite** (Postgres real en WASM) guardado en `./.pglite`.

```powershell
npm install
```

```powershell
Copy-Item .env.example .env.local
```

```powershell
npm run db:migrate
```

```powershell
npm run db:seed
```

```powershell
npm run dev
```

Abre http://localhost:3000 (redirige a `/es` o `/en`).

> PGlite admite un solo proceso a la vez: ejecuta `db:migrate` / `db:seed` con el servidor detenido. `npm run db:reset` borra la base local.

### Cuentas de prueba (solo desarrollo, creadas por el seed)

| Rol | Correo | Contraseña |
|---|---|---|
| Coach (`COACH_ADMIN`) | `coach@hexedcoaching.test` | `HexedDemo2026` |
| Alumno (`STUDENT`) | `alumno@hexedcoaching.test` | `HexedDemo2026` |

La contraseña se cambia con `SEED_PASSWORD`. El seed se niega a correr en producción.

### Sin credenciales externas

| Integración | Sin credenciales | Con credenciales |
|---|---|---|
| Pagos | Pasarela sandbox local por proveedor (`/checkout/mock`), mismo flujo de webhook firmado. **Deshabilitada en producción.** | Stripe Checkout, Mercado Pago Checkout Pro, PayPal Orders v2 |
| Riot Games API | Fuente simulada determinista (etiquetada en la UI) | Riot API con caché, rate limit y reintentos |
| Riot Sign-On | Vinculación por Riot ID → PUUID | OAuth RSO (requiere app aprobada por Riot) |
| Correo | Buzón local en `/es/dev/mail` | Resend |
| Replays | Disco local `./.uploads` | Vercel Blob (subida directa desde el navegador) |

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (config de Next + typescript-eslint) |
| `npm test` | Vitest: unitarias + integración sobre PGlite en memoria |
| `npm run db:generate` | Genera migraciones desde `src/db/schema.ts` |
| `npm run db:migrate` / `db:seed` / `db:reset` | Base de datos |

## Arquitectura

```
src/
  app/                 Presentación: páginas por idioma, Server Actions, route handlers (webhooks, PDF, RSO, cron)
  components/          UI (sin lógica de negocio)
  services/            Casos de uso (auth, perfil, catálogo, disponibilidad, reservas, pagos, reembolsos, comprobantes, dashboard, notificaciones)
  repositories/        Acceso a datos con Drizzle
  domain/              Enums, errores tipados, máquinas de estado, política de 24 h, rangos
  integrations/        Adaptadores: payments/ (Stripe, Mercado Pago, PayPal, mock), riot/, email/, storage/
  db/                  Esquema, cliente (PGlite | Neon), seed
  lib/                 env (Zod), sesión JWT, i18n, validación, sanitización, tiempo, dinero
  proxy.ts             Idioma + control de acceso por rol + rotación de sesión
drizzle/               Migraciones SQL (incluye trigger que bloquea UPDATE/DELETE en audit_log)
tests/                 unit/ e integration/
```

Reglas: las Server Actions y route handlers solo validan (Zod), resuelven la sesión y llaman a un servicio. Los servicios reciben dependencias inyectadas (`createServices(deps)`), lo que permite probarlos con reloj falso, pasarelas mock y BD en memoria. Se usa notación húngara en DTOs, contratos y variables de dominio (`strUserId`, `curPriceAmount`, `dtScheduledStartUtc`, `bIsSlotAvailable`, `arrRecentMatches`). Todas las fechas se guardan como `timestamptz` en UTC y se presentan en la zona horaria del navegador.

### Máquinas de estado

**Booking:** `PENDING_PAYMENT → CONFIRMED | EXPIRED`; `CONFIRMED → CONFIRMED (reprogramar) | CANCELLED | COMPLETED | NO_SHOW`; `CANCELLED → REFUNDED`.
**Payment:** `CREATED → PENDING → SUCCEEDED | FAILED | CANCELLED`; `SUCCEEDED → REFUND_PENDING → REFUNDED | REFUND_FAILED (→ reintento)`.

### Política de cancelación (supuesto: el SRS la deja "por definir")

Definida en `src/domain/policy.ts`: el alumno cancela o reprograma con **≥ 24 h** de antelación (el borde exacto de 24:00:00 se permite) y recibe 100 % de reembolso, que el coach procesa desde su panel. El coach puede cancelar en cualquier momento con reembolso total. El horario se retiene 15 minutos mientras se paga; las retenciones vencidas se liberan por cron y también de forma perezosa al consultar disponibilidad o reservar.

## Trazabilidad de requerimientos

| ID | Implementación | Pruebas |
|---|---|---|
| ATH-01/02 | `auth-service`, `/register`, `/login` | `auth-profile-coach.test.ts` |
| ATH-03/04 | `profile-service` (Riot ID / RSO), `/api/auth/riot/*` | `auth-profile-coach.test.ts` |
| ATH-05 | Token de un solo uso (hash SHA-256, 30 min) + correo | `auth-profile-coach.test.ts` |
| ATH-06 | `proxy.ts` + `assertRole` en cada caso de uso | `auth-profile-coach.test.ts` (RBAC) |
| PR-01..05 | `/profile`, `/dashboard`, `riot-stats-service` | `auth-profile-coach.test.ts` |
| CAT-01/02, LAN-01/02 | `/`, `/catalog` (filtros GET) | `auth-profile-coach.test.ts` (seed) |
| AG-01, AG-06 | `availability-service`, `SlotPicker` (zona del navegador) | `availability-timezone.test.ts` |
| AG-02..05 | `booking-service`, `/bookings/*` | `booking-payment-flow.test.ts` |
| AG-07, DASHC-05 | `/coach-admin/availability` | `auth-profile-coach.test.ts` |
| PAY-01..04 | `PaymentGatewayAdapter` + adaptadores + `/api/webhooks/[provider]` | `booking-payment-flow.test.ts`, `security-webhooks.test.ts` |
| PAY-05, NOT-01/02 | `notification-service` (outbox + EmailSender) | ambas suites de integración |
| PAY-06 | `receipt-service` (PDF), `/api/receipts/[id]` | `booking-payment-flow.test.ts` |
| PAY-07 | `refund-service` | `booking-payment-flow.test.ts` |
| DASHC-01..04, 06 | `/coach-admin/*`, `coach-dashboard-service` | ambas suites de integración |
| SEC-01 | Nunca se reciben ni guardan datos de tarjeta (checkout alojado por la pasarela) | — |
| SEC-02/03 | bcrypt cost 12; JWT HS256 con expiración y rotación | `security-webhooks.test.ts` |
| PERF-01, TRUST-01 | Caché persistente, timeout 2.5 s, rate limit, datos *stale* y botón Reintentar | `riot-resilience.test.ts` |
| USE-01/02 | Diseño responsivo, ES/EN con rutas `/[locale]` | verificación manual en navegador |
| AUD-01 | `audit_log` encadenado por hash + trigger inmutable | `booking-payment-flow.test.ts` |
| CHECK-01 | Sin logos ni activos de Riot; aviso legal en el pie | — |

## Despliegue en Vercel

1. Crea una base Postgres (Neon o Vercel Postgres) y define `DATABASE_URL`.
2. Define `AUTH_SECRET` (≥ 32 caracteres), `APP_URL` y las credenciales de las integraciones que uses (ver `.env.example`).
3. `vercel.json` ejecuta `db:migrate` antes del build y programa `/api/cron/expire-holds` una vez al día (límite del plan Hobby). Define `CRON_SECRET`.
4. Configura los webhooks en cada pasarela apuntando a:
   - Stripe: `https://<dominio>/api/webhooks/stripe` (evento `checkout.session.completed`, `checkout.session.async_payment_*`, `checkout.session.expired`)
   - Mercado Pago: `https://<dominio>/api/webhooks/mercado-pago` (tópico `payment`, con clave secreta)
   - PayPal: `https://<dominio>/api/webhooks/paypal` (`PAYMENT.CAPTURE.COMPLETED`, `.DENIED`, `.REFUNDED`)

Hexed Coaching no está respaldado por Riot Games y no refleja sus opiniones. League of Legends y Riot Games son marcas registradas de Riot Games, Inc.
