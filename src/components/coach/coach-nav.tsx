'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarRange, LayoutDashboard, ListChecks, Users, Wallet, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Los iconos se eligen aquí (componente cliente): el layout del servidor solo envía la clave. */
const NAV_ICONS: Record<CoachNavIcon, LucideIcon> = {
  overview: LayoutDashboard,
  sessions: ListChecks,
  students: Users,
  availability: CalendarRange,
  revenue: Wallet,
};

export type CoachNavIcon = 'overview' | 'sessions' | 'students' | 'availability' | 'revenue';

export function CoachNav({ arrItems }: { arrItems: { strHref: string; strLabel: string; eIcon: CoachNavIcon; bExact?: boolean }[] }) {
  const strPath = usePathname() ?? '';
  return (
    <nav aria-label="Coach" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {arrItems.map((objItem) => {
          const bActive = objItem.bExact ? strPath === objItem.strHref : strPath.startsWith(objItem.strHref);
          const Icon = NAV_ICONS[objItem.eIcon];
          return (
            <li key={objItem.strHref}>
              <Link
                href={objItem.strHref}
                aria-current={bActive ? 'page' : undefined}
                className={cn(
                  '-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-4 text-[0.9375rem] transition-colors',
                  bActive ? 'border-hex font-semibold text-bone' : 'border-transparent text-mist hover:text-bone',
                )}
              >
                <Icon aria-hidden className={cn('size-4', bActive ? 'text-hex' : '')} strokeWidth={1.75} />
                {objItem.strLabel}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
