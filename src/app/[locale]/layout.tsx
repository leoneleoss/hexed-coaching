import type { Metadata, Viewport } from 'next';
import { Chakra_Petch, Public_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { LOCALES } from '@/domain/enums';
import { isDemoMode } from '@/lib/env';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { DemoBanner } from '@/components/layout/demo-banner';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { TimezoneCookieSync } from '@/components/ui/local-time';
import '../globals.css';

const fontDisplay = Chakra_Petch({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-chakra', display: 'swap' });
const fontSans = Public_Sans({ subsets: ['latin'], variable: '--font-public', display: 'swap' });

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const eLocale = await resolveLocaleParam(params);
  const t = getDictionary(eLocale);
  return {
    title: { default: t.meta.title, template: '%s · Hexed Coaching' },
    description: t.meta.description,
    alternates: { languages: { es: '/es', en: '/en' } },
    icons: { icon: '/icon.svg' },
  };
}

export const viewport: Viewport = {
  themeColor: '#120e18',
  width: 'device-width',
  initialScale: 1,
};

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { eLocale, t, objActor } = await getPageContext(params);
  return (
    <html lang={eLocale} className={`${fontDisplay.variable} ${fontSans.variable}`}>
      <body className="flex min-h-dvh flex-col antialiased">
        <TimezoneCookieSync />
        {isDemoMode() ? <DemoBanner eLocale={eLocale} t={t} /> : null}
        <SiteHeader eLocale={eLocale} t={t} objActor={objActor} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter eLocale={eLocale} t={t} />
      </body>
    </html>
  );
}
