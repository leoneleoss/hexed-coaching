import Link from 'next/link';
import type { Locale } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { logoutAction } from '@/app/actions/auth-actions';
import { Container, buttonClasses } from '@/components/ui/primitives';
import { LanguageSwitcher } from './language-switcher';
import { HexMark } from './hex-mark';

export function SiteHeader({
  eLocale,
  t,
  objActor,
}: {
  eLocale: Locale;
  t: Dictionary;
  objActor: { strName: string; eRole: 'STUDENT' | 'COACH_ADMIN' } | null;
}) {
  const arrLinks = objActor
    ? objActor.eRole === 'COACH_ADMIN'
      ? [
          { href: `/${eLocale}/coach-admin`, label: t.nav.coachAdmin },
          { href: `/${eLocale}/catalog`, label: t.nav.catalog },
        ]
      : [
          { href: `/${eLocale}/dashboard`, label: t.nav.dashboard },
          { href: `/${eLocale}/bookings`, label: t.nav.bookings },
          { href: `/${eLocale}/catalog`, label: t.nav.catalog },
          { href: `/${eLocale}/profile`, label: t.nav.profile },
        ]
    : [
        { href: `/${eLocale}/catalog`, label: t.nav.catalog },
        { href: `/${eLocale}#coach`, label: t.nav.coach },
        { href: `/${eLocale}#reviews`, label: t.nav.reviews },
        { href: `/${eLocale}#contact`, label: t.nav.contact },
      ];

  const nodeAccount = objActor ? (
    <form action={logoutAction}>
      <input type="hidden" name="eLocale" value={eLocale} />
      <button type="submit" className={buttonClasses('ghost', 'px-3')}>
        {t.nav.logout}
      </button>
    </form>
  ) : (
    <>
      <Link href={`/${eLocale}/login`} className={buttonClasses('ghost', 'px-3')}>
        {t.nav.login}
      </Link>
      <Link href={`/${eLocale}/register`} className={buttonClasses('primary', 'px-4')}>
        {t.nav.register}
      </Link>
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-ink/90 backdrop-blur supports-[backdrop-filter]:bg-ink/75">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-hex focus:px-3 focus:py-2 focus:text-on-hex">
        {t.nav.skip}
      </a>
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link href={`/${eLocale}`} className="flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight">
          <HexMark className="size-7" />
          <span>Hexed Coaching</span>
        </Link>

        <nav aria-label="Principal" className="hidden items-center gap-1 md:flex">
          {arrLinks.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-[0.9375rem] text-mist transition-colors hover:bg-raised hover:text-bone">
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <LanguageSwitcher eLocale={eLocale} strLabel={t.nav.language} />
          {nodeAccount}
        </div>

        {/* Menú móvil sin JS: <details> es accesible por teclado y lector de pantalla. */}
        <details className="group relative md:hidden">
          <summary className={buttonClasses('secondary', 'list-none px-3 [&::-webkit-details-marker]:hidden')} aria-label={t.nav.menu}>
            <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          </summary>
          <div className="absolute right-0 top-14 w-64 rounded-xl border border-line bg-surface p-3 shadow-2xl shadow-black/40">
            <nav aria-label="Móvil" className="flex flex-col">
              {arrLinks.map((l) => (
                <Link key={l.href} href={l.href} className="rounded-lg px-3 py-3 text-bone hover:bg-raised">
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <LanguageSwitcher eLocale={eLocale} strLabel={t.nav.language} />
              {nodeAccount}
            </div>
          </div>
        </details>
      </Container>
    </header>
  );
}
