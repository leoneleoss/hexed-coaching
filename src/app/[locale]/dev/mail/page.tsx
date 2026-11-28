import { notFound } from 'next/navigation';
import { emailOutboxRepository } from '@/repositories/misc-repository';
import { userRepository } from '@/repositories/user-repository';
import { requireActor } from '@/lib/auth';
import { isDemoMode, isProduction } from '@/lib/env';
import { getPageContext } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { LocalTime } from '@/components/ui/local-time';
import { Badge, Container, EmptyState, PageHeader } from '@/components/ui/primitives';

/**
 * Buzón local: muestra los correos generados cuando no hay RESEND_API_KEY.
 * En producción solo existe con DEMO_MODE y exige sesión: cada usuario ve únicamente
 * sus propios correos, para que nadie lea enlaces de recuperación de contraseña ajenos.
 */
export default async function DevMailPage({ params }: { params: Promise<{ locale: string }> }) {
  if (isProduction() && !isDemoMode()) notFound();
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  const services = await getServices();
  let arrMails;
  if (isProduction()) {
    const objActor = await requireActor(eLocale);
    const objUser = await userRepository.findById(services.deps.db, objActor.strUserId);
    if (!objUser) notFound();
    arrMails = await emailOutboxRepository.listRecentForRecipient(services.deps.db, objUser.email, 30);
  } else {
    arrMails = await emailOutboxRepository.listRecent(services.deps.db, 30);
  }
  return (
    <Container className="py-12">
      <PageHeader title={t.dev.mailTitle} />
      {arrMails.length === 0 ? <EmptyState>{t.dev.mailEmpty}</EmptyState> : null}
      <div className="space-y-6">
        {arrMails.map((m) => (
          <details key={m.id} className="rounded-xl border border-line bg-surface">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-4">
              <span>
                <span className="font-semibold">{m.subject}</span>
                <span className="block text-sm text-mist">{m.toAddress}</span>
              </span>
              <span className="flex items-center gap-3 text-sm text-mist">
                <Badge tone={m.status === 'SENT' ? 'signal' : m.status === 'FAILED' ? 'ember' : 'amber'}>{m.template}</Badge>
                <LocalTime iso={m.createdAt.toISOString()} locale={strIntl} fallbackTimeZone={strTimezone} />
              </span>
            </summary>
            <iframe title={m.subject} srcDoc={m.html} sandbox="" className="h-96 w-full rounded-b-xl border-t border-line bg-ink" />
          </details>
        ))}
      </div>
    </Container>
  );
}
