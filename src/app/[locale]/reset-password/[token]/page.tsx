import type { Metadata } from 'next';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { AuthShell } from '@/components/auth/auth-shell';
import { ResetPasswordForm } from '@/components/auth/auth-forms';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).auth.resetTitle, robots: { index: false } };
}

export default async function ResetPasswordPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { eLocale, t } = await getPageContext(params);
  const { token } = await params;
  return (
    <AuthShell title={t.auth.resetTitle} description={t.auth.passwordHint}>
      <ResetPasswordForm eLocale={eLocale} t={t} strToken={token} />
    </AuthShell>
  );
}
