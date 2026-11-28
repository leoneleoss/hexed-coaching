'use server';

import { redirect } from 'next/navigation';
import type { ActionState } from '@/components/ui/form';
import { endSession, getClientKey, startSession } from '@/lib/auth';
import { getDictionary, resolveLocale } from '@/lib/i18n';
import { describeError } from '@/lib/page-context';
import { fieldErrors, ForgotPasswordSchema, LoginSchema, RegisterSchema, ResetPasswordSchema } from '@/lib/validation';
import { getServices } from '@/services/container';

/** Solo se permiten redirecciones internas tras el login (evita open redirect). */
function safeNext(strNext: string | undefined, strFallback: string): string {
  return strNext && strNext.startsWith('/') && !strNext.startsWith('//') ? strNext : strFallback;
}

export async function loginAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = LoginSchema.safeParse({
    strEmail: objForm.get('strEmail'),
    strPassword: objForm.get('strPassword'),
    strNext: objForm.get('strNext') || undefined,
  });
  if (!objParsed.success) return { ok: false, errors: fieldErrors(objParsed.error), message: t.errors.VALIDATION };
  let strDestination: string;
  try {
    const services = await getServices();
    const objUser = await services.auth.login({ ...objParsed.data, strClientKey: await getClientKey() });
    await startSession({ strUserId: objUser.id, eRole: objUser.role, strName: objUser.displayName });
    strDestination = safeNext(objParsed.data.strNext, `/${eLocale}/${objUser.role === 'COACH_ADMIN' ? 'coach-admin' : 'dashboard'}`);
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  redirect(strDestination);
}

export async function registerAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = RegisterSchema.safeParse({
    strDisplayName: objForm.get('strDisplayName'),
    strEmail: objForm.get('strEmail'),
    strPassword: objForm.get('strPassword'),
    strTimezone: objForm.get('strTimezone') || undefined,
    eLocale,
  });
  if (!objParsed.success) return { ok: false, errors: fieldErrors(objParsed.error), message: t.errors.VALIDATION };
  try {
    const services = await getServices();
    const objUser = await services.auth.register({ ...objParsed.data, strClientKey: await getClientKey() });
    await startSession({ strUserId: objUser.id, eRole: objUser.role, strName: objUser.displayName });
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  redirect(`/${eLocale}/profile?welcome=1`);
}

export async function logoutAction(objForm: FormData): Promise<void> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  await endSession();
  redirect(`/${eLocale}`);
}

export async function forgotPasswordAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = ForgotPasswordSchema.safeParse({ strEmail: objForm.get('strEmail'), eLocale });
  if (!objParsed.success) return { ok: false, errors: fieldErrors(objParsed.error) };
  try {
    const services = await getServices();
    await services.auth.requestPasswordReset(objParsed.data);
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  return { ok: true, message: t.auth.forgotSent };
}

export async function resetPasswordAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = ResetPasswordSchema.safeParse({
    strToken: objForm.get('strToken'),
    strPassword: objForm.get('strPassword'),
    strConfirm: objForm.get('strConfirm'),
  });
  if (!objParsed.success) return { ok: false, errors: fieldErrors(objParsed.error), message: t.errors.VALIDATION };
  try {
    const services = await getServices();
    await services.auth.resetPassword({ strToken: objParsed.data.strToken, strNewPassword: objParsed.data.strPassword });
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  return { ok: true, message: t.auth.resetDone };
}
