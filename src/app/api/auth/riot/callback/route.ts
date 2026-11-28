import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { exchangeRsoCode } from '@/integrations/riot/riot-sign-on';
import { getCurrentActor } from '@/lib/auth';
import { getEnv } from '@/lib/env';
import { resolveLocale } from '@/lib/i18n';
import { getServices } from '@/services/container';

export const dynamic = 'force-dynamic';

/** Callback de Riot Sign-On: valida `state`, intercambia el código y vincula la cuenta (PUUID). */
export async function GET(request: NextRequest) {
  const env = getEnv();
  const [strExpectedState = '', strLocaleRaw] = (request.cookies.get('hc_rso_state')?.value ?? '').split('.');
  const eLocale = resolveLocale(strLocaleRaw);
  const strState = request.nextUrl.searchParams.get('state') ?? '';
  const strCode = request.nextUrl.searchParams.get('code');
  const fnFail = () => NextResponse.redirect(new URL(`/${eLocale}/profile?riot=error#riot`, request.url));

  const bStateOk =
    strExpectedState.length > 0 &&
    strState.length === strExpectedState.length &&
    timingSafeEqual(Buffer.from(strState), Buffer.from(strExpectedState));
  const objActor = await getCurrentActor();
  if (!bStateOk || !strCode || !objActor || !env.RSO_CLIENT_ID || !env.RSO_CLIENT_SECRET) return fnFail();

  try {
    const objAccount = await exchangeRsoCode(
      { strClientId: env.RSO_CLIENT_ID, strClientSecret: env.RSO_CLIENT_SECRET, strRedirectUri: `${env.APP_URL}/api/auth/riot/callback` },
      strCode,
      env.RIOT_DEFAULT_REGION,
    );
    const services = await getServices();
    await services.profile.saveRiotLink(objActor, { ...objAccount, eLinkedVia: 'RSO' });
  } catch (err) {
    console.error('[rso]', (err as Error).message);
    return fnFail();
  }
  const objResponse = NextResponse.redirect(new URL(`/${eLocale}/profile#riot`, request.url));
  objResponse.cookies.delete('hc_rso_state');
  return objResponse;
}
