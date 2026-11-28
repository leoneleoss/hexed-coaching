import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Locale, UserRole } from '@/domain/enums';
import type { Actor } from '@/services/types';
import { SESSION_COOKIE, sessionCookieOptions, signSession, verifySession } from './session';

/** Lectura de la sesión actual desde la cookie (Server Components / Server Actions). */
export async function getCurrentActor(): Promise<(Actor & { strName: string }) | null> {
  const objStore = await cookies();
  const objSession = await verifySession(objStore.get(SESSION_COOKIE)?.value);
  return objSession ? { strUserId: objSession.strUserId, eRole: objSession.eRole, strName: objSession.strName } : null;
}

/** Exige sesión (y opcionalmente rol); si no, redirige a login o al inicio. */
export async function requireActor(eLocale: Locale, eRole?: UserRole): Promise<Actor & { strName: string }> {
  const objActor = await getCurrentActor();
  if (!objActor) redirect(`/${eLocale}/login`);
  if (eRole && objActor.eRole !== eRole) redirect(objActor.eRole === 'COACH_ADMIN' ? `/${eLocale}/coach-admin` : `/${eLocale}/dashboard`);
  return objActor;
}

export async function startSession(dto: { strUserId: string; eRole: UserRole; strName: string }): Promise<void> {
  const { strToken, nMaxAgeSeconds } = await signSession(dto);
  (await cookies()).set(SESSION_COOKIE, strToken, sessionCookieOptions(nMaxAgeSeconds));
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Clave de cliente para rate limiting (IP según el proxy de Vercel). */
export async function getClientKey(): Promise<string> {
  const objHeaders = await headers();
  return (objHeaders.get('x-forwarded-for')?.split(',')[0] ?? objHeaders.get('x-real-ip') ?? 'local').trim();
}
