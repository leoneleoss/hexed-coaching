import type { ReactNode } from 'react';
import { requireActor } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import { resolveLocaleParam } from '@/lib/page-context';
import { CoachNav } from '@/components/coach/coach-nav';
import { Container } from '@/components/ui/primitives';

/** Zona exclusiva COACH_ADMIN (HC-SRS-ATH-06): el proxy filtra y aquí se vuelve a exigir el rol. */
export default async function CoachAdminLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const eLocale = await resolveLocaleParam(params);
  await requireActor(eLocale, 'COACH_ADMIN');
  const t = getDictionary(eLocale);
  const strBase = `/${eLocale}/coach-admin`;
  return (
    <Container className="py-10">
      <CoachNav
        arrItems={[
          { strHref: strBase, strLabel: t.coach.nav.overview, bExact: true },
          { strHref: `${strBase}/sessions`, strLabel: t.coach.nav.sessions },
          { strHref: `${strBase}/students`, strLabel: t.coach.nav.students },
          { strHref: `${strBase}/availability`, strLabel: t.coach.nav.availability },
          { strHref: `${strBase}/revenue`, strLabel: t.coach.nav.revenue },
        ]}
      />
      <div className="pt-8">{children}</div>
    </Container>
  );
}
