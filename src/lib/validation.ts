import { z } from 'zod';
import { DIVISIONS, LANE_ROLES, LOCALES, PAYMENT_PROVIDERS, SESSION_KINDS, TIERS } from '@/domain/enums';

/** Esquemas Zod de entrada (validación en el borde: server actions y route handlers). */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(strValue: string): boolean {
  return UUID_RE.test(strValue);
}

export const zUuid = z.string().regex(UUID_RE, 'Identificador inválido');
const zEmail = z.string().trim().toLowerCase().email('Correo inválido').max(254);
const zPassword = z
  .string()
  .min(10, 'Mínimo 10 caracteres')
  .max(128)
  .regex(/[A-Za-z]/, 'Incluye al menos una letra')
  .regex(/\d/, 'Incluye al menos un número');
const zLocale = z.enum(LOCALES);
const zEmptyToNull = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === undefined || (typeof v === 'string' && v.trim() === '') ? null : v), schema.nullable());

export const RegisterSchema = z.object({
  strDisplayName: z.string().trim().min(2, 'Mínimo 2 caracteres').max(60),
  strEmail: zEmail,
  strPassword: zPassword,
  strTimezone: z.string().max(64).default('America/Mexico_City'),
  eLocale: zLocale,
});

export const LoginSchema = z.object({
  strEmail: zEmail,
  strPassword: z.string().min(1, 'Requerido').max(128),
  strNext: z.string().max(300).optional(),
});

export const ForgotPasswordSchema = z.object({ strEmail: zEmail, eLocale: zLocale });

export const ResetPasswordSchema = z
  .object({ strToken: z.string().min(20).max(200), strPassword: zPassword, strConfirm: z.string() })
  .refine((v) => v.strPassword === v.strConfirm, { message: 'Las contraseñas no coinciden', path: ['strConfirm'] });

export const ProfileSchema = z.object({
  strDisplayName: z.string().trim().min(2).max(60),
  strAvatarUrl: zEmptyToNull(z.string().url('URL inválida').max(500)),
  strBio: zEmptyToNull(z.string().max(280)),
  strTimezone: z.string().max(64),
  strLocale: zLocale,
});

export const GoalsSchema = z.object({
  eTargetTier: zEmptyToNull(z.enum(TIERS)),
  eTargetDivision: zEmptyToNull(z.enum(DIVISIONS)),
  eMainRole: zEmptyToNull(z.enum(LANE_ROLES)),
});

export const RiotIdSchema = z.object({
  strGameName: z.string().trim().min(3, 'Nombre de invocador inválido').max(16),
  strTagLine: z
    .string()
    .trim()
    .transform((v) => v.replace(/^#/, ''))
    .pipe(z.string().min(2, 'Etiqueta inválida').max(5)),
});

export const CatalogFilterSchema = z.object({
  arrKinds: z.array(z.enum(SESSION_KINDS)).default([]),
  curMinPrice: z.coerce.number().int().nonnegative().optional(),
  curMaxPrice: z.coerce.number().int().nonnegative().optional(),
});

export const CreateBookingSchema = z.object({
  strSessionTypeId: zUuid,
  strSlotId: zUuid,
  strReplayUrl: zEmptyToNull(z.string().url('Enlace inválido').max(500)),
  strStudentNotes: zEmptyToNull(z.string().max(1000)),
});

export const StartCheckoutSchema = z.object({
  strBookingId: zUuid,
  eProvider: z.enum(PAYMENT_PROVIDERS).refine((v) => v !== 'MOCK', 'Pasarela inválida'),
  eLocale: zLocale,
});

export const CancelSchema = z.object({ strBookingId: zUuid, strReason: zEmptyToNull(z.string().max(300)) });
export const RescheduleSchema = z.object({ strBookingId: zUuid, strNewSlotId: zUuid });

export const FeedbackSchema = z.object({
  strBookingId: zUuid,
  strSummary: z.string().trim().min(10, 'Escribe al menos 10 caracteres').max(4000),
  strStrengths: zEmptyToNull(z.string().max(2000)),
  strImprovements: zEmptyToNull(z.string().max(2000)),
  strHomework: zEmptyToNull(z.string().max(2000)),
});

export const SlotTemplateSchema = z.object({
  strStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  strEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  arrWeekdays: z.array(z.coerce.number().int().min(1).max(7)).min(1, 'Elige al menos un día'),
  arrTimes: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1, 'Agrega al menos una hora'),
  nSlotMinutes: z.coerce.number().int().min(30).max(240),
  strTimezone: z.string().max(64),
});

export const BlockSlotSchema = z.object({
  strSlotId: zUuid,
  bBlocked: z.boolean(),
  strReason: zEmptyToNull(z.string().max(140)),
});

/** Convierte errores de Zod en un mapa campo → mensaje para formularios. */
export function fieldErrors(objError: z.ZodError): Record<string, string> {
  const objResult: Record<string, string> = {};
  for (const objIssue of objError.issues) {
    const strKey = objIssue.path.join('.') || '_form';
    if (!objResult[strKey]) objResult[strKey] = objIssue.message;
  }
  return objResult;
}
