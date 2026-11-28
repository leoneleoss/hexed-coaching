import { SignJWT, jwtVerify } from 'jose';
import type { UserRole } from '@/domain/enums';
import { getAuthSecret, getEnv } from './env';

/**
 * Sesiones con JWT firmado (HS256) en cookie httpOnly con expiración definida (HC-SRS-SEC-03).
 * Este módulo no depende de next/headers para poder usarse también en el proxy.
 */
export const SESSION_COOKIE = 'hc_session';
export const ROTATE_AFTER_SECONDS = 24 * 3600;

export interface SessionPayload {
  strUserId: string;
  eRole: UserRole;
  strName: string;
  nIssuedAt: number;
  nExpiresAt: number;
}

export async function signSession(dto: { strUserId: string; eRole: UserRole; strName: string }): Promise<{ strToken: string; nMaxAgeSeconds: number }> {
  const nMaxAgeSeconds = getEnv().SESSION_TTL_HOURS * 3600;
  const strToken = await new SignJWT({ role: dto.eRole, name: dto.strName })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(dto.strUserId)
    .setIssuedAt()
    .setIssuer('hexed-coaching')
    .setAudience('hexed-coaching-web')
    .setExpirationTime(`${nMaxAgeSeconds}s`)
    .sign(getAuthSecret());
  return { strToken, nMaxAgeSeconds };
}

export async function verifySession(strToken: string | undefined): Promise<SessionPayload | null> {
  if (!strToken) return null;
  try {
    const { payload } = await jwtVerify(strToken, getAuthSecret(), {
      algorithms: ['HS256'],
      issuer: 'hexed-coaching',
      audience: 'hexed-coaching-web',
    });
    if (!payload.sub || (payload.role !== 'STUDENT' && payload.role !== 'COACH_ADMIN')) return null;
    return {
      strUserId: payload.sub,
      eRole: payload.role,
      strName: typeof payload.name === 'string' ? payload.name : '',
      nIssuedAt: payload.iat ?? 0,
      nExpiresAt: payload.exp ?? 0,
    };
  } catch {
    return null;
  }
}

export function sessionCookieOptions(nMaxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: getEnv().NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: nMaxAgeSeconds,
  };
}
