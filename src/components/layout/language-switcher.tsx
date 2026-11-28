'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LOCALES, type Locale } from '@/domain/enums';
import { cn } from '@/lib/cn';

export function LanguageSwitcher({ eLocale, strLabel }: { eLocale: Locale; strLabel: string }) {
  const strPath = usePathname() ?? `/${eLocale}`;
  return (
    <div role="group" aria-label={strLabel} className="flex rounded-lg border border-line p-0.5">
      {LOCALES.map((eTarget) => {
        const strHref = strPath.replace(/^\/(es|en)(?=\/|$)/, `/${eTarget}`);
        const bActive = eTarget === eLocale;
        return (
          <Link
            key={eTarget}
            href={strHref}
            hrefLang={eTarget}
            aria-current={bActive ? 'true' : undefined}
            className={cn(
              'min-w-10 rounded-md px-2 py-1.5 text-center text-sm font-semibold uppercase transition-colors',
              bActive ? 'bg-raised text-bone' : 'text-mist hover:text-bone',
            )}
          >
            {eTarget}
          </Link>
        );
      })}
    </div>
  );
}
