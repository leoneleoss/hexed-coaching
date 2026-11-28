import type { Metadata } from 'next';
import Link from 'next/link';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { AuthShell } from '@/components/auth/auth-shell';
import { ForgotPasswordForm } from '@/components/auth/auth-forms';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).auth.forgotTitle };
}

export default async function ForgotPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { eLocale, t } = await getPageContext(params);
  return (
    <AuthShell
      title={t.auth.forgotTitle}
      description={t.auth.forgotBody}
      footer={
        <Link href={`/${eLocale}/login`} className="font-semibold text-hex underline-offset-4 hover:underline">
          {t.common.back}
        </Link>
      }
    >
      <ForgotPasswordForm eLocale={eLocale} t={t} />
    </AuthShell>
  );
}
