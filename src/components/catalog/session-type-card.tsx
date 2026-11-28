import { Clapperboard, Headset, TrendingUp, type LucideIcon } from 'lucide-react';
import type { SessionTypeRow } from '@/db/schema';
import type { Locale } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { IconChip } from '@/components/ui/icon-chip';
import { LinkButton } from '@/components/ui/primitives';

/** Un icono por tipo de sesión, de la misma familia que el resto del sitio. */
const KIND_ICONS: Record<SessionTypeRow['kind'], LucideIcon> = {
  VOD_REVIEW: Clapperboard,
  LIVE_COACHING: Headset,
  RANK_CLIMB_PLAN: TrendingUp,
};

export function SessionTypeCard({ objType, eLocale, t, bShowCta = true }: { objType: SessionTypeRow; eLocale: Locale; t: Dictionary; bShowCta?: boolean }) {
  const strName = eLocale === 'en' ? objType.nameEn : objType.nameEs;
  const strDescription = eLocale === 'en' ? objType.descriptionEn : objType.descriptionEs;
  return (
    <article className="flex h-full flex-col rounded-[var(--radius-panel)] border border-line bg-surface p-6">
      <IconChip Icon={KIND_ICONS[objType.kind]} />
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
