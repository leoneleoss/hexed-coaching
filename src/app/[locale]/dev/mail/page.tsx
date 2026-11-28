import { notFound } from 'next/navigation';
import { emailOutboxRepository } from '@/repositories/misc-repository';
import { isProduction } from '@/lib/env';
import { getPageContext } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { LocalTime } from '@/components/ui/local-time';
import { Badge, Container, EmptyState, PageHeader } from '@/components/ui/primitives';

/** Buzón local: muestra los correos generados cuando no hay RESEND_API_KEY. Nunca en producción. */
export default async function DevMailPage({ params }: { params: Promise<{ locale: string }> }) {
  if (isProduction()) notFound();
  const { t, strTimezone, strIntl } = await getPageContext(params);
  const services = await getServices();
  const arrMails = await emailOutboxRepository.listRecent(services.deps.db, 30);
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
