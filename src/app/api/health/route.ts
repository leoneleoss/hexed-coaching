import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getServices } from '@/services/container';

export const dynamic = 'force-dynamic';

/** Health check para monitoreo de disponibilidad (HC-SRS-DISP-01). */
export async function GET() {
  try {
    const services = await getServices();
    await services.deps.db.execute(sql`select 1`);
    return NextResponse.json({ status: 'ok', db: 'up', riot: services.deps.riot.bIsMock ? 'mock' : 'live' });
  } catch {
    return NextResponse.json({ status: 'degraded', db: 'down' }, { status: 503 });
  }
}
