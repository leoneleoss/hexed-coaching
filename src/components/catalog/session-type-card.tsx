import type { SessionTypeRow } from '@/db/schema';
import type { Locale } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { LinkButton } from '@/components/ui/primitives';

/** Glifo propio por tipo de sesión (SVG, sin emojis). */
function KindGlyph({ eKind }: { eKind: SessionTypeRow['kind'] }) {
  const objPaths: Record<SessionTypeRow['kind'], string> = {
    VOD_REVIEW: 'M5 6h14v12H5z M10 9.5v5l4.5-2.5z',
    LIVE_COACHING: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8z M5 20c1.2-3.4 4-5 7-5s5.8 1.6 7 5',
    RANK_CLIMB_PLAN: 'M4 19h4v-4h4v-4h4V7h4',
  };
  return (
    <svg viewBox="0 0 24 24" className="size-6 text-hex" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={objPaths[eKind]} />
    </svg>
  );
}

export function SessionTypeCard({ objType, eLocale, t, bShowCta = true }: { objType: SessionTypeRow; eLocale: Locale; t: Dictionary; bShowCta?: boolean }) {
  const strName = eLocale === 'en' ? objType.nameEn : objType.nameEs;
  const strDescription = eLocale === 'en' ? objType.descriptionEn : objType.descriptionEs;
  return (
    <article className="flex h-full flex-col rounded-[var(--radius-panel)] border border-line bg-surface p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-ink">
          <KindGlyph eKind={objType.kind} />
        </span>
        <span className="text-sm text-mist">{t.kinds[objType.kind]}</span>
      </div>
      <h3 className="mt-5 text-xl font-semibold">{strName}</h3>
      <p className="mt-2 flex-1 text-[0.9375rem] text-mist">{strDescription}</p>
      <dl className="mt-6 flex items-end justify-between gap-4 border-t border-line pt-4">
        <div>
          <dt className="sr-only">{t.booking.price}</dt>
          <dd className="tabular font-display text-3xl font-semibold">{formatMoney(objType.priceAmount, objType.currency, eLocale)}</dd>
        </div>
        <div className="text-right text-sm text-mist">
          <dt className="sr-only">{t.booking.duration}</dt>
          <dd className="tabular">
            {objType.sessionsIncluded > 1 ? `${objType.sessionsIncluded} ${t.common.sessions} × ` : ''}
            {objType.durationMinutes} {t.common.minutes}
          </dd>
        </div>
      </dl>
      {bShowCta ? (
        <LinkButton href={`/${eLocale}/bookings/new?type=${objType.id}`} className="mt-5 w-full">
          {t.catalog.book}
        </LinkButton>
      ) : null}
    </article>
  );
}
