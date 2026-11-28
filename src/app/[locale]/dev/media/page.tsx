import { notFound } from 'next/navigation';
import { isDemoMode, isProduction } from '@/lib/env';
import { listMediaSlots } from '@/lib/media';
import { getPageContext } from '@/lib/page-context';
import { MediaImage } from '@/components/media/media-image';
import { Container, PageHeader } from '@/components/ui/primitives';

/** Inventario de public/img/media: muestra cada imagen esperada o "Falta" si aún no existe. */
export default async function DevMediaPage({ params }: { params: Promise<{ locale: string }> }) {
  if (isProduction() && !isDemoMode()) notFound();
  const { t } = await getPageContext(params);
  const arrSlots = listMediaSlots();
  const arrGroups = [...new Set(arrSlots.map((s) => s.strGroup))];
  return (
    <Container className="py-12">
      <PageHeader title={t.media.title} description={t.media.body} />
      <p className="mb-8 text-sm text-mist">{t.media.championsNote}</p>
      <div className="space-y-10">
        {arrGroups.map((strGroup) => (
          <section key={strGroup} aria-labelledby={`media-${strGroup}`}>
            <h2 id={`media-${strGroup}`} className="text-xl font-semibold">
              img/media/{strGroup}
            </h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {arrSlots
                .filter((s) => s.strGroup === strGroup)
                .map((s) => (
                  <li key={s.strSrc} className="flex items-center gap-4 rounded-xl border border-line bg-surface p-3">
                    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-ink">
                      <MediaImage
                        src={s.strSrc}
                        alt=""
                        className="size-full object-contain"
                        fallback={<span className="flex size-full items-center justify-center rounded-lg border border-dashed border-ember/60 text-xs font-semibold text-ember">{t.media.missing}</span>}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-sm text-bone" title={`public${s.strSrc}`}>
                        {s.strSrc.split('/').pop()}
                      </p>
                      <p className="text-xs text-mist">{s.strUse}</p>
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </Container>
  );
}
