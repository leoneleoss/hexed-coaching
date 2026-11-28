import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isDomainError } from '@/domain/errors';
import { requireActor } from '@/lib/auth';
import { getPageContext } from '@/lib/page-context';
import { isUuid } from '@/lib/validation';
import { getServices } from '@/services/container';
import { Alert, buttonClasses, Container, Panel } from '@/components/ui/primitives';

/**
 * Regreso desde la pasarela. Reconciliamos activamente con la pasarela (por si el webhook aún no llega)
 * y mostramos el estado real; el webhook firmado sigue siendo la fuente de verdad.
 */
export default async function CheckoutReturnPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ payment?: string; session_id?: string; token?: string; payment_id?: string }>;
}) {
  const { eLocale, t } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'STUDENT');
  const objSearch = await searchParams;
  if (!objSearch.payment || !isUuid(objSearch.payment)) notFound();
  const services = await getServices();
  // Stripe → session_id, PayPal → token (order id), Mercado Pago → payment_id.
  const strProviderRef = objSearch.session_id ?? objSearch.token ?? objSearch.payment_id;
  let objResult;
  try {
    objResult = await services.payments.reconcileReturn(objActor, objSearch.payment, strProviderRef);
  } catch (err) {
    if (isDomainError(err)) notFound();
    throw err;
  }
  const eStatus = objResult.objBooking?.status;
  const ePayment = objResult.objPayment?.status;
  const bConfirmed = eStatus === 'CONFIRMED';
  const bFailed = ePayment === 'FAILED' || ePayment === 'CANCELLED';

  return (
    <Container className="max-w-lg py-16">
      <Panel>
        <h1 className="text-2xl font-semibold">{t.checkout.returnTitle}</h1>
        <div className="mt-5">
          {bConfirmed ? <Alert tone="signal">{t.checkout.confirmed}</Alert> : bFailed ? <Alert tone="ember">{t.checkout.failed}</Alert> : <Alert tone="amber">{t.checkout.pending}</Alert>}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          {objResult.objBooking ? (
            <Link href={`/${eLocale}/bookings/${objResult.objBooking.id}`} className={buttonClasses('primary')}>
              {t.checkout.goToBooking}
            </Link>
          ) : null}
          {!bConfirmed && !bFailed ? (
            <Link href={`/${eLocale}/checkout/return?payment=${objSearch.payment}`} className={buttonClasses('secondary')}>
              {t.checkout.refresh}
            </Link>
          ) : null}
        </div>
      </Panel>
    </Container>
  );
}
