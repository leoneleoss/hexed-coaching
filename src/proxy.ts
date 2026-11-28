import { NextResponse, type NextRequest } from 'next/server';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/domain/enums';
import { ROTATE_AFTER_SECONDS, SESSION_COOKIE, sessionCookieOptions, signSession, verifySession } from '@/lib/session';

/**
 * Proxy (antes "middleware" en Next < 16):
 *  - Redirige rutas sin prefijo de idioma a /es o /en (HC-SRS-USE-02).
 *  - Protege rutas por rol (HC-SRS-ATH-06). Los casos de uso vuelven a validar el rol.
 *  - Rota el JWT de sesión cuando tiene más de 24 h (HC-SRS-SEC-03).
 */
const STUDENT_PREFIXES = ['/dashboard', '/profile', '/bookings', '/checkout'];
const COACH_PREFIX = '/coach-admin';
const GUEST_ONLY = ['/login', '/register', '/forgot-password'];

function pickLocale(request: NextRequest): Locale {
  const strCookie = request.cookies.get('hc_locale')?.value;
  if (strCookie && (LOCALES as readonly string[]).includes(strCookie)) return strCookie as Locale;
  const strAccept = request.headers.get('accept-language')?.toLowerCase() ?? '';
  return strAccept.startsWith('en') ? 'en' : DEFAULT_LOCALE;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const strFirst = pathname.split('/')[1] ?? '';
  if (!(LOCALES as readonly string[]).includes(strFirst)) {
    const objUrl = request.nextUrl.clone();
    objUrl.pathname = `/${pickLocale(request)}${pathname === '/' ? '' : pathname}`;
    return NextResponse.redirect(objUrl);
  }
  const eLocale = strFirst as Locale;
  const strRest = pathname.slice(eLocale.length + 1) || '/';
  const objSession = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

  const bNeedsStudent = STUDENT_PREFIXES.some((p) => strRest === p || strRest.startsWith(`${p}/`));
  const bNeedsCoach = strRest === COACH_PREFIX || strRest.startsWith(`${COACH_PREFIX}/`);

  if ((bNeedsStudent || bNeedsCoach) && !objSession) {
    const objUrl = new URL(`/${eLocale}/login`, request.url);
    objUrl.searchParams.set('next', pathname + request.nextUrl.search);
    return NextResponse.redirect(objUrl);
  }
  if (objSession && bNeedsCoach && objSession.eRole !== 'COACH_ADMIN') {
    return NextResponse.redirect(new URL(`/${eLocale}/dashboard`, request.url));
  }
  if (objSession && GUEST_ONLY.includes(strRest)) {
    return NextResponse.redirect(new URL(`/${eLocale}/${objSession.eRole === 'COACH_ADMIN' ? 'coach-admin' : 'dashboard'}`, request.url));
  }

  const objResponse = NextResponse.next();
  objResponse.cookies.set('hc_locale', eLocale, { path: '/', maxAge: 365 * 86400, sameSite: 'lax' });
  if (objSession && Date.now() / 1000 - objSession.nIssuedAt > ROTATE_AFTER_SECONDS) {
    const { strToken, nMaxAgeSeconds } = await signSession({
      strUserId: objSession.strUserId,
      eRole: objSession.eRole,
      strName: objSession.strName,
    });
    objResponse.cookies.set(SESSION_COOKIE, strToken, sessionCookieOptions(nMaxAgeSeconds));
  }
  return objResponse;
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|icon.svg|robots.txt|.*\\.(?:png|jpe?g|gif|avif|svg|webp|ico|txt|md)$).*)'],
};
