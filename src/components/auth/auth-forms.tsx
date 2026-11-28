'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { useBrowserTimeZone } from '@/components/ui/use-browser-time-zone';
import { forgotPasswordAction, loginAction, registerAction, resetPasswordAction } from '@/app/actions/auth-actions';
import type { Locale } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { Field, FormMessage, INITIAL_ACTION_STATE, SubmitButton, TextInput } from '@/components/ui/form';

export function LoginForm({ eLocale, t, strNext }: { eLocale: Locale; t: Dictionary; strNext?: string }) {
  const [objState, fnAction] = useActionState(loginAction, INITIAL_ACTION_STATE);
  return (
    <form action={fnAction} className="space-y-5" noValidate>
      <input type="hidden" name="eLocale" value={eLocale} />
      {strNext ? <input type="hidden" name="strNext" value={strNext} /> : null}
      <FormMessage state={objState} />
      <Field id="strEmail" label={t.auth.email} error={objState.errors?.strEmail}>
        <TextInput id="strEmail" name="strEmail" type="email" autoComplete="email" required error={objState.errors?.strEmail} />
      </Field>
      <Field id="strPassword" label={t.auth.password} error={objState.errors?.strPassword}>
        <TextInput id="strPassword" name="strPassword" type="password" autoComplete="current-password" required error={objState.errors?.strPassword} />
      </Field>
      <div className="flex justify-end">
        <Link href={`/${eLocale}/forgot-password`} className="text-sm text-hex underline-offset-4 hover:underline">
          {t.auth.forgot}
        </Link>
      </div>
      <SubmitButton className="w-full">{t.auth.submitLogin}</SubmitButton>
    </form>
  );
}

export function RegisterForm({ eLocale, t }: { eLocale: Locale; t: Dictionary }) {
  const [objState, fnAction] = useActionState(registerAction, INITIAL_ACTION_STATE);
  const strTz = useBrowserTimeZone('America/Mexico_City');
  return (
    <form action={fnAction} className="space-y-5" noValidate>
      <input type="hidden" name="eLocale" value={eLocale} />
      <input type="hidden" name="strTimezone" value={strTz} />
      <FormMessage state={objState} />
      <Field id="strDisplayName" label={t.auth.displayName} error={objState.errors?.strDisplayName}>
        <TextInput id="strDisplayName" name="strDisplayName" autoComplete="nickname" required maxLength={60} error={objState.errors?.strDisplayName} />
      </Field>
      <Field id="strEmail" label={t.auth.email} error={objState.errors?.strEmail}>
        <TextInput id="strEmail" name="strEmail" type="email" autoComplete="email" required error={objState.errors?.strEmail} />
      </Field>
      <Field id="strPassword" label={t.auth.password} error={objState.errors?.strPassword} hint={t.auth.passwordHint}>
        <TextInput id="strPassword" name="strPassword" type="password" autoComplete="new-password" required minLength={10} error={objState.errors?.strPassword} />
      </Field>
      <SubmitButton className="w-full">{t.auth.submitRegister}</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm({ eLocale, t }: { eLocale: Locale; t: Dictionary }) {
  const [objState, fnAction] = useActionState(forgotPasswordAction, INITIAL_ACTION_STATE);
  return (
    <form action={fnAction} className="space-y-5" noValidate>
      <input type="hidden" name="eLocale" value={eLocale} />
      <FormMessage state={objState} />
      <Field id="strEmail" label={t.auth.email} error={objState.errors?.strEmail}>
        <TextInput id="strEmail" name="strEmail" type="email" autoComplete="email" required error={objState.errors?.strEmail} />
      </Field>
      <SubmitButton className="w-full">{t.auth.forgotSubmit}</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ eLocale, t, strToken }: { eLocale: Locale; t: Dictionary; strToken: string }) {
  const [objState, fnAction] = useActionState(resetPasswordAction, INITIAL_ACTION_STATE);
  if (objState.ok) {
    return (
      <div className="space-y-5">
        <FormMessage state={objState} />
        <Link href={`/${eLocale}/login`} className="font-semibold text-hex underline-offset-4 hover:underline">
          {t.auth.submitLogin}
        </Link>
      </div>
    );
  }
  return (
    <form action={fnAction} className="space-y-5" noValidate>
      <input type="hidden" name="eLocale" value={eLocale} />
      <input type="hidden" name="strToken" value={strToken} />
      <FormMessage state={objState} />
      <Field id="strPassword" label={t.auth.password} error={objState.errors?.strPassword} hint={t.auth.passwordHint}>
        <TextInput id="strPassword" name="strPassword" type="password" autoComplete="new-password" required error={objState.errors?.strPassword} />
      </Field>
      <Field id="strConfirm" label={t.auth.confirmPassword} error={objState.errors?.strConfirm}>
        <TextInput id="strConfirm" name="strConfirm" type="password" autoComplete="new-password" required error={objState.errors?.strConfirm} />
      </Field>
      <SubmitButton className="w-full">{t.auth.resetSubmit}</SubmitButton>
    </form>
  );
}
