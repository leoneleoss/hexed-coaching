import { NextResponse, type NextRequest } from 'next/server';
import { getEnv } from '@/lib/env';
import { getServices } from '@/services/container';

export const dynamic = 'force-dynamic';

/** Cron (Vercel Cron) que libera horarios retenidos sin pago. Autenticado con CRON_SECRET. */
export async function GET(request: NextRequest) {
  const env = getEnv();
  const strAuth = request.headers.get('authorization');
  if (env.NODE_ENV === 'production' || env.CRON_SECRET) {
    if (!env.CRON_SECRET || strAuth !== `Bearer ${env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
  }
  const services = await getServices();
  const nExpired = await services.bookings.expireHolds();
  return NextResponse.json({ expired: nExpired });
}
