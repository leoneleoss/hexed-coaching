import { NextResponse, type NextRequest } from 'next/server';
import { isDomainError } from '@/domain/errors';
import { getCurrentActor } from '@/lib/auth';
import { resolveLocale } from '@/lib/i18n';
import { isUuid } from '@/lib/validation';
import { getServices } from '@/services/container';

export const dynamic = 'force-dynamic';

/** Comprobante PDF descargable (HC-SRS-PAY-06). Solo el alumno dueño o el coach. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ paymentId: string }> }) {
  const { paymentId: strPaymentId } = await params;
  if (!isUuid(strPaymentId)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const eLocale = resolveLocale(request.nextUrl.searchParams.get('locale'));
  const objActor = await getCurrentActor();
  if (!objActor) return NextResponse.redirect(new URL(`/${eLocale}/login?next=/api/receipts/${strPaymentId}`, request.url));
  try {
    const services = await getServices();
    const { bufPdf, strFileName } = await services.receipts.generateReceiptPdf(objActor, strPaymentId, eLocale);
    return new NextResponse(Buffer.from(bufPdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${strFileName}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    if (isDomainError(err)) {
      const nStatus = err.code === 'FORBIDDEN' ? 403 : err.code === 'NOT_FOUND' ? 404 : 400;
      return NextResponse.json({ error: err.code }, { status: nStatus });
    }
    throw err;
  }
}
