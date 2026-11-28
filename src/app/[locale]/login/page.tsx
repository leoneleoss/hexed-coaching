import type { Metadata } from 'next';
import Link from 'next/link';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { AuthShell } from '@/components/auth/auth-shell';
import { LoginForm } from '@/components/auth/auth-forms';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).auth.loginTitle };
}

export default async function LoginPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string }> }) {
  const { eLocale, t } = await getPageContext(params);
  const { next: strNext } = await searchParams;
  return (
    <AuthShell
      title={t.auth.loginTitle}
      description={t.auth.loginBody}
      footer={
        <>
          {t.auth.noAccount}{' '}
          <Link href={`/${eLocale}/register`} className="font-semibold text-hex underline-offset-4 hover:underline">
            {t.nav.register}
          </Link>
        </>
      }
    >
      <LoginForm eLocale={eLocale} t={t} strNext={strNext} />
    </AuthShell>
  );
}
