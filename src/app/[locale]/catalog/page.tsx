import type { Metadata } from 'next';
import Link from 'next/link';
import { SESSION_KINDS, type SessionKind } from '@/domain/enums';
import { getDictionary } from '@/lib/i18n';
import { toMinorUnits } from '@/lib/money';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { SessionTypeCard } from '@/components/catalog/session-type-card';
import { Container, EmptyState, PageHeader, buttonClasses } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).catalog.title };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function parseFilters(objSearch: Record<string, string | string[] | undefined>) {
  const arrRaw = objSearch.kind === undefined ? [] : Array.isArray(objSearch.kind) ? objSearch.kind : [objSearch.kind];
  const arrKinds = arrRaw.filter((k): k is SessionKind => (SESSION_KINDS as readonly string[]).includes(k));
  const fnMoney = (v: string | string[] | undefined) => {
    const n = Number(Array.isArray(v) ? v[0] : v);
    return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? n : undefined;
  };
  return { arrKinds, fMin: fnMoney(objSearch.min), fMax: fnMoney(objSearch.max) };
}

/** Catálogo con filtros por tipo y rango de precio (HC-SRS-CAT-01/02). Funciona sin JavaScript (GET). */
export default async function CatalogPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { eLocale, t } = await getPageContext(params);
  const { arrKinds, fMin, fMax } = parseFilters(await searchParams);
  const services = await getServices();
  const { arrSessionTypes, objBounds } = await services.catalog.listCatalog({
    arrKinds,
    curMinPrice: fMin !== undefined ? toMinorUnits(fMin) : undefined,
    curMaxPrice: fMax !== undefined ? toMinorUnits(fMax) : undefined,
  });

  return (
    <Container className="py-12">
      <PageHeader title={t.catalog.title} description={t.catalog.intro} />
      <div className="grid gap-8 lg:grid-cols-[17rem_1fr]">
        <form method="get" className="h-fit space-y-6 rounded-[var(--radius-panel)] border border-line bg-surface p-5 lg:sticky lg:top-24" aria-label={t.catalog.apply}>
          <fieldset>
            <legend className="label">{t.catalog.filterType}</legend>
            <div className="mt-2 space-y-1">
              {SESSION_KINDS.map((eKind) => (
                <label key={eKind} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-raised">
                  <input type="checkbox" name="kind" value={eKind} defaultChecked={arrKinds.includes(eKind)} className="size-4 accent-[var(--color-hex)]" />
                  <span>{t.kinds[eKind]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <div>
              <label htmlFor="min" className="label">
                {t.catalog.filterMin}
              </label>
              <input id="min" name="min" type="number" inputMode="numeric" min={0} step={1} defaultValue={fMin ?? ''} placeholder={String(objBounds.curMin / 100)} className="field" />
            </div>
            <div>
              <label htmlFor="max" className="label">
                {t.catalog.filterMax}
              </label>
              <input id="max" name="max" type="number" inputMode="numeric" min={0} step={1} defaultValue={fMax ?? ''} placeholder={String(objBounds.curMax / 100)} className="field" />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" className={buttonClasses('primary', 'flex-1')}>
              {t.catalog.apply}
            </button>
            <Link href={`/${eLocale}/catalog`} className={buttonClasses('ghost')}>
              {t.catalog.clear}
            </Link>
          </div>
        </form>

        <div>
          <p className="mb-4 text-sm text-mist" aria-live="polite">
            {arrSessionTypes.length} {t.catalog.results}
          </p>
          {arrSessionTypes.length === 0 ? (
            <EmptyState>{t.catalog.empty}</EmptyState>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {arrSessionTypes.map((objType) => (
                <SessionTypeCard key={objType.id} objType={objType} eLocale={eLocale} t={t} />
              ))}
            </div>
          )}
        </div>
      </div>
    </Container>
  );
}
