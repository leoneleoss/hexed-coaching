import { notFound } from 'next/navigation';
import { PaymentLogo } from '@/components/payments/payment-logo';
import { isMockGateway } from '@/integrations/payments/registry';
import { paymentRepository } from '@/repositories/payment-repository';
import { mockCheckoutDecisionAction } from '@/app/actions/booking-actions';
import { requireActor } from '@/lib/auth';
import { formatMoney } from '@/lib/money';
import { getPageContext } from '@/lib/page-context';
import { isUuid } from '@/lib/validation';
import { getServices } from '@/services/container';
import { Alert, buttonClasses, Container, Panel } from '@/components/ui/primitives';

/** Checkout simulado: solo existe cuando la pasarela no tiene credenciales (nunca en producción). */
export default async function MockCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ payment?: string; provider?: string }>;
}) {
  const { eLocale, t } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'STUDENT');
  const { payment: strPaymentId } = await searchParams;
  if (!strPaymentId || !isUuid(strPaymentId)) notFound();
  const services = await getServices();
  const objData = await paymentRepository.findReceiptData(services.deps.db, strPaymentId);
  if (!objData || objData.booking.studentId !== objActor.strUserId) notFound();
  const objGateway = services.deps.payments.get(objData.payment.provider);
  if (!isMockGateway(objGateway)) notFound();

  return (
    <Container className="max-w-lg py-16">
      <Panel>
        <h1 className="flex items-center gap-3 text-2xl font-semibold">
          <PaymentLogo eProvider={objData.payment.provider} className="size-6 text-hex" />
          {t.checkout.mockTitle}: {objGateway.strDisplayName}
        </h1>
        <Alert tone="amber" className="mt-4">
          {t.checkout.mockBody}
        </Alert>
        <dl className="mt-6 flex items-baseline justify-between border-y border-line py-4">
          <dt className="text-mist">{eLocale === 'en' ? objData.sessionType.nameEn : objData.sessionType.nameEs}</dt>
          <dd className="tabular font-display text-2xl font-semibold">{formatMoney(objData.payment.amount, objData.payment.currency, eLocale)}</dd>
        </dl>
        <form action={mockCheckoutDecisionAction} className="mt-6 flex flex-wrap gap-3">
          <input type="hidden" name="eLocale" value={eLocale} />
          <input type="hidden" name="strPaymentId" value={objData.payment.id} />
          <button type="submit" name="eDecision" value="approve" className={buttonClasses('primary', 'flex-1')}>
            {t.checkout.mockApprove}
          </button>
          <button type="submit" name="eDecision" value="reject" className={buttonClasses('danger', 'flex-1')}>
            {t.checkout.mockReject}
          </button>
        </form>
      </Panel>
    </Container>
  );
}
