import type { Metadata } from 'next';
import Link from 'next/link';
import { requireActor } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { getDictionary } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { PaymentStatusBadge } from '@/components/booking/status-badge';
import { PaymentLogo } from '@/components/payments/payment-logo';
import { LocalTime } from '@/components/ui/local-time';
import { Alert, PageHeader, Panel } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).coach.revenueTitle };
}

const PROVIDER_NAMES = { STRIPE: 'Stripe', MERCADO_PAGO: 'Mercado Pago', PAYPAL: 'PayPal', MOCK: 'Mock' } as const;
const LOGO_CLASS = 'size-4 text-mist';
const RANGES = { '30d': 30, '90d': 90, '365d': 365 } as const;

/** Ingresos por método de pago (HC-SRS-DASHC-06) y bitácora de auditoría (AUD-01). */
export default async function CoachRevenuePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ range?: string }> }) {
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'COACH_ADMIN');
  const { range } = await searchParams;
  const eRange = (range && range in RANGES ? range : '90d') as keyof typeof RANGES;
  const services = await getServices();
  const dtTo = new Date();
  const dtFrom = new Date(dtTo.getTime() - RANGES[eRange] * 86_400_000);
  const [arrRevenue, arrRecent, objAudit] = await Promise.all([
    services.coach.revenueByProvider(objActor, dtFrom, new Date(dtTo.getTime() + 1)),
    services.coach.listRecentPayments(objActor),
    services.coach.getAuditTrail(objActor),
  ]);
  const curMaxNet = Math.max(1, ...arrRevenue.map((r) => r.curNet));
  const objTotals = arrRevenue.reduce((o, r) => ({ curGross: o.curGross + r.curGross, curRefunded: o.curRefunded + r.curRefunded, curNet: o.curNet + r.curNet, nCount: o.nCount + r.nCount }), { curGross: 0, curRefunded: 0, curNet: 0, nCount: 0 });
  const fnMoney = (n: number) => formatMoney(n, 'USD', eLocale);

  return (
    <>
      <PageHeader
        title={t.coach.revenueTitle}
        actions={
          <div role="group" aria-label={t.coach.range} className="inline-flex rounded-lg border border-line p-1">
            {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((e) => (
              <Link key={e} href={`?range=${e}`} aria-current={e === eRange ? 'true' : undefined} className={cn('rounded-md px-3 py-2 text-sm font-semibold', e === eRange ? 'bg-raised text-bone' : 'text-mist hover:text-bone')}>
                {e}
              </Link>
            ))}
          </div>
        }
      />
      <Panel aria-labelledby="rev-title">
        <h2 id="rev-title" className="sr-only">
          {t.coach.revenueTitle}
        </h2>
        {/* Barras de una sola serie (neto), todas etiquetadas; la tabla da el detalle exacto. */}
        <ul className="space-y-4">
          {arrRevenue.map((r) => (
            <li key={r.eProvider} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3" title={`${PROVIDER_NAMES[r.eProvider]}: ${fnMoney(r.curNet)}`}>
              <span className="flex items-center gap-2 font-semibold">
                <PaymentLogo eProvider={r.eProvider} className={LOGO_CLASS} />
                {PROVIDER_NAMES[r.eProvider]}
              </span>
              <span className="h-6 rounded-r-[4px] bg-raised">
                <span className="block h-full rounded-r-[4px] bg-hex" style={{ width: `${(r.curNet / curMaxNet) * 100}%`, minWidth: r.curNet > 0 ? '4px' : 0 }} />
              </span>
              <span className="tabular w-24 text-right font-semibold">{fnMoney(r.curNet)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="text-xs text-mist">
              <tr>
                <th scope="col" className="py-2 font-semibold">&nbsp;</th>
                <th scope="col" className="py-2 text-right font-semibold">{t.coach.count}</th>
                <th scope="col" className="py-2 text-right font-semibold">{t.coach.gross}</th>
                <th scope="col" className="py-2 text-right font-semibold">{t.coach.refunded}</th>
                <th scope="col" className="py-2 text-right font-semibold">{t.coach.net}</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {arrRevenue.map((r) => (
                <tr key={r.eProvider} className="border-t border-line">
                  <th scope="row" className="py-2 font-semibold">
                    <span className="flex items-center gap-2">
                      <PaymentLogo eProvider={r.eProvider} className={LOGO_CLASS} />
                      {PROVIDER_NAMES[r.eProvider]}
                    </span>
                  </th>
                  <td className="py-2 text-right">{r.nCount}</td>
                  <td className="py-2 text-right">{fnMoney(r.curGross)}</td>
                  <td className="py-2 text-right text-mist">{r.curRefunded > 0 ? `−${fnMoney(r.curRefunded)}` : "—"}</td>
                  <td className="py-2 text-right font-semibold">{fnMoney(r.curNet)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-line-strong">
                <th scope="row" className="py-2 font-semibold">Total</th>
                <td className="py-2 text-right">{objTotals.nCount}</td>
                <td className="py-2 text-right">{fnMoney(objTotals.curGross)}</td>
                <td className="py-2 text-right text-mist">{objTotals.curRefunded > 0 ? `−${fnMoney(objTotals.curRefunded)}` : "—"}</td>
                <td className="py-2 text-right font-semibold">{fnMoney(objTotals.curNet)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="mt-8 grid gap-8 xl:grid-cols-2">
        <Panel aria-labelledby="recent-title">
          <h2 id="recent-title" className="mb-4 text-lg font-semibold">{t.coach.recentPayments}</h2>
          <ul className="divide-y divide-line text-sm">
            {arrRecent.map(({ payment, student, sessionType }) => (
              <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-semibold">{student.displayName} <span className="font-normal text-mist">{eLocale === 'en' ? sessionType.nameEn : sessionType.nameEs}</span></p>
                  <p className="text-mist">
                    {PROVIDER_NAMES[payment.provider]}, <LocalTime iso={payment.createdAt.toISOString()} locale={strIntl} fallbackTimeZone={strTimezone} options={{ dateStyle: 'medium' }} />
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular">{fnMoney(payment.amount)}</span>
                  <PaymentStatusBadge eStatus={payment.status} t={t} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel aria-labelledby="audit-title">
          <h2 id="audit-title" className="mb-4 text-lg font-semibold">{t.coach.auditTitle}</h2>
          {objAudit.objIntegrity.bIsValid ? (
            <Alert tone="signal" className="mb-4">{t.coach.auditValid}</Alert>
          ) : (
            <Alert tone="ember" className="mb-4">{t.coach.auditBroken} #{objAudit.objIntegrity.nBrokenAtId}</Alert>
          )}
          <ol className="max-h-[28rem] space-y-2 overflow-y-auto text-xs">
            {objAudit.arrEntries.map((a) => (
              <li key={a.id} className="grid grid-cols-[3rem_1fr_auto] gap-2 border-b border-line pb-2">
                <span className="tabular text-mist">#{a.id}</span>
                <span>
                  <span className="font-semibold">{a.action}</span>
                  <span className="text-mist"> {a.entityType} {a.provider ? PROVIDER_NAMES[a.provider] : ''}</span>
                  <span className="block truncate font-mono text-[0.7rem] text-mist/80" title={a.hash}>{a.hash.slice(0, 16)}…</span>
                </span>
                <span className="tabular text-right">{a.amount !== null ? fnMoney(a.amount) : ''}</span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </>
  );
}
