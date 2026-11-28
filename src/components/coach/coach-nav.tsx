'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

export function CoachNav({ arrItems }: { arrItems: { strHref: string; strLabel: string; bExact?: boolean }[] }) {
  const strPath = usePathname() ?? '';
  return (
    <nav aria-label="Coach" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {arrItems.map((objItem) => {
          const bActive = objItem.bExact ? strPath === objItem.strHref : strPath.startsWith(objItem.strHref);
          return (
            <li key={objItem.strHref}>
              <Link
                href={objItem.strHref}
                aria-current={bActive ? 'page' : undefined}
                className={cn(
                  '-mb-px inline-flex min-h-11 items-center border-b-2 px-4 text-[0.9375rem] transition-colors',
                  bActive ? 'border-hex font-semibold text-bone' : 'border-transparent text-mist hover:text-bone',
                )}
              >
                {objItem.strLabel}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
