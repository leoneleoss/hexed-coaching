import { NextResponse, type NextRequest } from 'next/server';
import { buildRsoAuthorizeUrl, createRsoState } from '@/integrations/riot/riot-sign-on';
import { getCurrentActor } from '@/lib/auth';
import { getEnv } from '@/lib/env';
import { resolveLocale } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/** Inicio de Riot Sign-On (HC-SRS-ATH-03). Protegido contra CSRF con `state` en cookie httpOnly. */
export async function GET(request: NextRequest) {
  const eLocale = resolveLocale(request.nextUrl.searchParams.get('locale'));
  const env = getEnv();
  const objActor = await getCurrentActor();
  if (!objActor) return NextResponse.redirect(new URL(`/${eLocale}/login`, request.url));
  if (!env.RSO_CLIENT_ID || !env.RSO_CLIENT_SECRET) {
    return NextResponse.redirect(new URL(`/${eLocale}/profile?riot=error#riot`, request.url));
  }
  const strState = createRsoState();
  const objResponse = NextResponse.redirect(
    buildRsoAuthorizeUrl(
      { strClientId: env.RSO_CLIENT_ID, strClientSecret: env.RSO_CLIENT_SECRET, strRedirectUri: `${env.APP_URL}/api/auth/riot/callback` },
      strState,
    ),
  );
  objResponse.cookies.set('hc_rso_state', `${strState}.${eLocale}`, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth/riot',
    maxAge: 600,
  });
  return objResponse;
}
