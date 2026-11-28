import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Locale } from '@/domain/enums';
import { ConflictError, DomainError } from '@/domain/errors';
import { passwordResetRepository, userRepository } from '@/repositories/user-repository';
import { rateLimitRepository } from '@/repositories/misc-repository';
import { safeTimeZone } from '@/lib/time';
import type { NotificationService } from './notification-service';
import type { ServiceDeps } from './types';

/** Costo de bcrypt (HC-SRS-SEC-02): hash de un solo sentido, nunca texto plano. */
export const BCRYPT_COST = 12;
export const RESET_TOKEN_MINUTES = 30;

const LIMITS = {
  login: { nMax: 10, nWindowSec: 15 * 60 },
  register: { nMax: 5, nWindowSec: 60 * 60 },
  reset: { nMax: 3, nWindowSec: 60 * 60 },
} as const;

export function hashResetToken(strToken: string): string {
  return createHash('sha256').update(strToken).digest('hex');
}

// Hash válido precalculado para igualar el tiempo de respuesta cuando el correo no existe.
const DUMMY_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO5RXsY4C9Mi0E3pYvYw8tJj5Yb0O3bi6';

export function createAuthService(deps: ServiceDeps, notifications: NotificationService, nBcryptCost = BCRYPT_COST) {
  async function enforceLimit(strKind: keyof typeof LIMITS, strKey: string): Promise<void> {
    const objLimit = LIMITS[strKind];
    const nCount = await rateLimitRepository.hit(deps.db, `${strKind}:${strKey}`, objLimit.nWindowSec, deps.clock.now());
    if (nCount > objLimit.nMax) {
      throw new DomainError('RATE_LIMITED', 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.');
    }
  }

  return {
    /** HC-SRS-ATH-01: registro con correo y contraseña (rol STUDENT por defecto). */
    async register(dto: { strEmail: string; strPassword: string; strDisplayName: string; eLocale: Locale; strTimezone: string; strClientKey: string }) {
      await enforceLimit('register', dto.strClientKey);
      const strEmail = dto.strEmail.trim().toLowerCase();
      if (await userRepository.findByEmail(deps.db, strEmail)) {
        throw new ConflictError('Ya existe una cuenta con ese correo.', 'EMAIL_TAKEN');
      }
      const strPasswordHash = await bcrypt.hash(dto.strPassword, nBcryptCost);
      try {
        return await userRepository.create(deps.db, {
          strEmail,
          strPasswordHash,
          strDisplayName: dto.strDisplayName.trim(),
          eRole: 'STUDENT',
          strLocale: dto.eLocale,
          strTimezone: safeTimeZone(dto.strTimezone, 'America/Mexico_City'),
        });
      } catch (err) {
        if (String((err as Error).message).includes('users_email_uq')) {
          throw new ConflictError('Ya existe una cuenta con ese correo.', 'EMAIL_TAKEN');
        }
        throw err;
      }
    },

    /** HC-SRS-ATH-02: inicio de sesión. Mensaje genérico para no revelar si el correo existe. */
    async login(dto: { strEmail: string; strPassword: string; strClientKey: string }) {
      const strEmail = dto.strEmail.trim().toLowerCase();
      await enforceLimit('login', `${dto.strClientKey}:${strEmail}`);
      const objUser = await userRepository.findByEmail(deps.db, strEmail);
      const bIsValid = await bcrypt.compare(dto.strPassword, objUser?.passwordHash ?? DUMMY_HASH);
      if (!objUser || !bIsValid) throw new DomainError('INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.');
      return objUser;
    },

    /** HC-SRS-ATH-05: genera token de un solo uso (se guarda solo su hash) y envía el enlace por correo. */
    async requestPasswordReset(dto: { strEmail: string; eLocale: Locale }): Promise<{ strDebugToken?: string }> {
      const strEmail = dto.strEmail.trim().toLowerCase();
      await enforceLimit('reset', strEmail);
      const objUser = await userRepository.findByEmail(deps.db, strEmail);
      if (!objUser) return {}; // Respuesta idéntica exista o no la cuenta.
      const strToken = randomBytes(32).toString('base64url');
      const dtExpires = new Date(deps.clock.now().getTime() + RESET_TOKEN_MINUTES * 60_000);
      await passwordResetRepository.create(deps.db, objUser.id, hashResetToken(strToken), dtExpires);
      await notifications.passwordReset(
        { strTo: objUser.email, eLocale: dto.eLocale, strTimezone: objUser.timezone },
        { strResetUrl: `${deps.strAppUrl}/${dto.eLocale}/reset-password/${strToken}`, nMinutesValid: RESET_TOKEN_MINUTES },
      );
      return process.env.NODE_ENV === 'test' ? { strDebugToken: strToken } : {};
    },

    async resetPassword(dto: { strToken: string; strNewPassword: string }) {
      const dtNow = deps.clock.now();
      const strNewHash = await bcrypt.hash(dto.strNewPassword, nBcryptCost);
      return deps.db.transaction(async (tx) => {
        const objToken = await passwordResetRepository.findValid(tx, hashResetToken(dto.strToken), dtNow);
        if (!objToken) throw new DomainError('INVALID_TOKEN', 'El enlace no es válido o ya venció.');
        await passwordResetRepository.markUsed(tx, objToken.id, dtNow);
        await userRepository.updatePassword(tx, objToken.userId, strNewHash);
        return { strUserId: objToken.userId };
      });
    },

    async hashPassword(strPassword: string): Promise<string> {
      return bcrypt.hash(strPassword, nBcryptCost);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
