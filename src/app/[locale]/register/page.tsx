import type { Metadata } from 'next';
import Link from 'next/link';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { AuthShell } from '@/components/auth/auth-shell';
import { RegisterForm } from '@/components/auth/auth-forms';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).auth.registerTitle };
}

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { eLocale, t } = await getPageContext(params);
  return (
    <AuthShell
      title={t.auth.registerTitle}
      description={t.auth.registerBody}
      footer={
        <>
          {t.auth.haveAccount}{' '}
          <Link href={`/${eLocale}/login`} className="font-semibold text-hex underline-offset-4 hover:underline">
            {t.nav.login}
          </Link>
        </>
      }
    >
      <RegisterForm eLocale={eLocale} t={t} />
    </AuthShell>
  );
}
