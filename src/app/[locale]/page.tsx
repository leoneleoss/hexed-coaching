import Link from 'next/link';
import { CalendarClock, CreditCard, Crown, Library, NotebookPen, Swords, TrendingUp, UserRound } from 'lucide-react';
import type { Tier } from '@/domain/enums';
import { userRepository } from '@/repositories/user-repository';
import { getPageContext } from '@/lib/page-context';
import { isProduction } from '@/lib/env';
import { MEDIA, PROOF_SHOTS, normalizeRole } from '@/lib/media';
import { tierFromLabel } from '@/lib/rank-label';
import { getServices } from '@/services/container';
import { RankLadder } from '@/components/landing/rank-ladder';
import { TwitchShowcase } from '@/components/landing/twitch-showcase';
import { ContactSection } from '@/components/landing/contact-section';
import { SessionTypeCard } from '@/components/catalog/session-type-card';
import { MediaImage } from '@/components/media/media-image';
import { ChampionIcon, RankEmblem, RoleIcon } from '@/components/media/game-icons';
import { ProofGallery } from '@/components/landing/proof-gallery';
import { PaymentLogoRow } from '@/components/payments/payment-logo';
import { IconChip } from '@/components/ui/icon-chip';
import { Container, LinkButton } from '@/components/ui/primitives';
import { StarRating } from '@/components/ui/star-rating';

/** Un icono por paso del proceso, en el mismo orden que t.landing.how. */
const HOW_ICONS = [Swords, CalendarClock, CreditCard, NotebookPen];
/** El paso de pago muestra los logos de las pasarelas en lugar de nombrarlas en el texto. */
const PAYMENT_STEP_INDEX = 2;
/** Iconos de los logros del coach, en el orden de t.landing.coachHighlights. */
const HIGHLIGHT_ICONS = [Swords, Library];

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { eLocale, t, objActor, strIntl } = await getPageContext(params);
  const services = await getServices();
  const [objCatalog, objCoach, objTestimonials] = await Promise.all([
    services.catalog.listCatalog(),
    services.catalog.getCoachPublicProfile(),
    services.catalog.listTestimonials(6),
  ]);
  let eStudentTier: Tier = 'GOLD';
  if (objActor?.eRole === 'STUDENT') {
    const objProfile = await userRepository.getStudentProfile(services.deps.db, objActor.strUserId);
    if (objProfile?.currentTier) eStudentTier = objProfile.currentTier;
  }
  const objProfile = objCoach?.profile;

  return (
    <>
      {/* Hero: el arte de campeón (backgrounds/hero.jpg) se funde hacia el texto para no restarle legibilidad. */}
      <section className="relative isolate overflow-hidden border-b border-line">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <MediaImage
            src={MEDIA.heroBackground}
            alt=""
            loading="eager"
            className="size-full object-cover object-right opacity-25 [mask-image:linear-gradient(to_left,black_25%,transparent_90%)] lg:opacity-45"
          />
        </div>
        <Container className="grid items-center gap-12 py-14 md:py-20 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <h1 className="max-w-[16ch] text-[2.6rem] font-bold leading-[1.04] sm:text-6xl">{t.landing.heroTitle}</h1>
            <p className="mt-6 max-w-[54ch] text-lg text-mist">{t.landing.heroBody}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <LinkButton href={`/${eLocale}/catalog`} className="px-6 text-base">
                {t.landing.heroCta}
              </LinkButton>
              <LinkButton href={`/${eLocale}#coach`} variant="secondary" className="px-6 text-base">
                {t.landing.heroSecondary}
              </LinkButton>
            </div>
          </div>
          <RankLadder t={t} eStudentTier={eStudentTier} />
        </Container>
      </section>

      {/* Cómo funciona: es un proceso real, por eso conserva el número de paso. */}
      <section aria-labelledby="how-title" className="py-16 md:py-20">
        <Container>
          <h2 id="how-title" className="text-3xl font-semibold">
            {t.landing.howTitle}
          </h2>
          <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {t.landing.how.map((objStep, nIndex) => {
              const Icon = HOW_ICONS[nIndex] ?? Swords;
              return (
                <li key={objStep.title}>
                  <div className="flex items-center gap-3">
                    <IconChip Icon={Icon} />
                    <span className="tabular font-display text-sm font-semibold text-mist">{nIndex + 1}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">{objStep.title}</h3>
                  <p className="mt-2 text-[0.9375rem] text-mist">{objStep.body}</p>
                  {nIndex === PAYMENT_STEP_INDEX ? <PaymentLogoRow className="mt-3" /> : null}
                </li>
              );
            })}
          </ol>
        </Container>
      </section>

      {/* Perfil público del coach (HC-SRS-LAN-01) */}
      {objCoach && objProfile ? (
        <section id="coach" aria-labelledby="coach-title" className="relative isolate scroll-mt-20 overflow-hidden border-y border-line bg-surface py-16 md:py-20">
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            <MediaImage src={MEDIA.coachBackground} alt="" className="size-full object-cover opacity-15 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
          </div>
          <Container>
            <div className="grid gap-12 lg:grid-cols-[1.15fr_1fr]">
              <div>
                <div className="flex items-center gap-5">
                  <div className="cut-lg size-24 shrink-0 overflow-hidden border border-hex/40 bg-ink sm:size-28">
                    <MediaImage
                      src={MEDIA.coachAvatar}
                      alt={t.landing.coachAvatarAlt}
                      className="size-full object-cover"
                      fallback={
                        <span className="flex size-full items-center justify-center text-hex/70">
                          <UserRound aria-hidden className="size-10" strokeWidth={1.5} />
                        </span>
                      }
                    />
                  </div>
                  <div>
                    <h2 id="coach-title" className="text-3xl font-semibold">
                      {t.landing.coachTitle}: {objProfile.handle}
                    </h2>
                    <p className="mt-2 text-lg text-hex">{eLocale === 'en' ? objProfile.headlineEn : objProfile.headlineEs}</p>
                  </div>
                </div>
                <p className="mt-6 max-w-[62ch] whitespace-pre-line text-mist">{eLocale === 'en' ? objProfile.bioEn : objProfile.bioEs}</p>
                <ul className="mt-6 space-y-3">
                  {t.landing.coachHighlights.map((strHighlight, nIndex) => {
                    const Icon = HIGHLIGHT_ICONS[nIndex] ?? Swords;
                    return (
                      <li key={strHighlight} className="flex items-center gap-3 text-bone">
                        <IconChip Icon={Icon} className="size-9" />
                        {strHighlight}
                      </li>
                    );
                  })}
                </ul>
              </div>

              <dl className="grid grid-cols-2 gap-px self-start overflow-hidden rounded-[var(--radius-panel)] border border-line bg-line">
                <div className="bg-ink p-4 sm:p-5">
                  <dt className="flex items-center gap-2 text-sm text-mist">
                    <Crown aria-hidden className="size-4 text-hex" strokeWidth={1.75} />
                    {t.landing.coachSince}
                  </dt>
                  <dd className="mt-1 whitespace-nowrap font-display text-2xl font-bold sm:text-3xl">
                    {objProfile.challengerSinceSeason ? t.landing.coachSinceValue.replace('{n}', String(objProfile.challengerSinceSeason)) : `${objProfile.yearsChallenger}+`}
                  </dd>
                </div>
                <div className="bg-ink p-4 sm:p-5">
                  <dt className="flex items-center gap-2 text-sm text-mist">
                    <TrendingUp aria-hidden className="size-4 text-hex" strokeWidth={1.75} />
                    {t.landing.coachPeak}
                  </dt>
                  <dd className="mt-1 flex items-center gap-2">
                    <RankEmblem eTier="CHALLENGER" strLabel={t.tiers.CHALLENGER} size="md" className="size-7 sm:size-9" />
                    <span className="tabular whitespace-nowrap font-display text-2xl font-bold sm:text-3xl">{objProfile.peakLp ? `${objProfile.peakLp.toLocaleString(strIntl)} LP` : '—'}</span>
                  </dd>
                  {objProfile.peakLadderRank ? <dd className="mt-1 text-sm text-mist">{t.landing.coachLadderRank.replace('{n}', String(objProfile.peakLadderRank))}</dd> : null}
                </div>
                <div className="bg-ink p-4 sm:p-5">
                  <dt className="text-sm text-mist">{t.landing.coachRoles}</dt>
                  <dd className="mt-2 space-y-2">
                    {[
                      ...objProfile.mainRoles.map((strRole) => ({ strRole, strKind: t.landing.coachRoleMain })),
                      ...objProfile.secondaryRoles.map((strRole) => ({ strRole, strKind: t.landing.coachRoleSecondary })),
                    ].map(({ strRole, strKind }) => {
                      const eRole = normalizeRole(strRole);
                      return (
                        <span key={strRole} className="flex items-center gap-2.5">
                          {eRole ? <RoleIcon eRole={eRole} strLabel="" /> : null}
                          <span className="flex flex-col leading-tight">
                            <span className="font-semibold">{eRole ? t.roles[eRole] : strRole}</span>
                            <span className="text-xs text-mist">{strKind}</span>
                          </span>
                        </span>
                      );
                    })}
                  </dd>
                </div>
                <div className="bg-ink p-4 sm:p-5">
                  <dt className="text-sm text-mist">{t.landing.coachSignature}</dt>
                  {objProfile.signatureChampion ? (
                    <dd className="mt-2 flex items-center gap-3">
                      <ChampionIcon strChampion={objProfile.signatureChampion} size="lg" className="cut size-11 sm:size-14" />
                      <span className="flex flex-col leading-tight">
                        <span className="font-display text-xl font-semibold">{objProfile.signatureChampion}</span>
                        <span className="text-xs text-mist">{t.landing.coachSignatureHint}</span>
                      </span>
                    </dd>
                  ) : (
                    <dd className="mt-2">—</dd>
                  )}
                </div>
              </dl>
            </div>

            <ProofGallery
              arrItems={PROOF_SHOTS.map((o) => ({ strSrc: o.strSrc, strCaption: eLocale === 'en' ? o.strCaptionEn : o.strCaptionEs }))}
              strTitle={t.landing.proofTitle}
              strBody={t.landing.proofBody}
              bShowPlaceholders={!isProduction()}
            />
          </Container>
        </section>
      ) : null}

      <TwitchShowcase t={t} />

      {/* Catálogo resumido (HC-SRS-CAT-01) */}
      <section aria-labelledby="sessions-title" className="border-t border-line py-16 md:py-20">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="sessions-title" className="text-3xl font-semibold">
                {t.landing.sessionsTitle}
              </h2>
              <p className="mt-2 text-mist">{t.landing.sessionsBody}</p>
            </div>
            <Link href={`/${eLocale}/catalog`} className="font-semibold text-hex underline-offset-4 hover:underline">
              {t.common.viewAll}
            </Link>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {objCatalog.arrSessionTypes.map((objType) => (
              <SessionTypeCard key={objType.id} objType={objType} eLocale={eLocale} t={t} />
            ))}
          </div>
        </Container>
      </section>

      {/* Testimonios (HC-SRS-LAN-02) */}
      <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-20 border-t border-line py-16 md:py-20">
        <Container>
          <h2 id="reviews-title" className="text-3xl font-semibold">
            {t.landing.reviewsTitle}
          </h2>
          {objTestimonials.objStats.nCount > 0 ? (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-mist">
              <StarRating nRating={Math.round(objTestimonials.objStats.fAverage)} />
              <span className="tabular font-semibold text-bone">{objTestimonials.objStats.fAverage.toFixed(1)} / 5</span> {t.landing.reviewsAverage}{' '}
              {objTestimonials.objStats.nCount} {t.landing.reviewsCount}
            </p>
          ) : null}
          {objTestimonials.arrReviews.length === 0 ? (
            <p className="mt-8 text-mist">{t.landing.reviewsEmpty}</p>
          ) : (
            <ul className="mt-10 columns-1 gap-5 md:columns-2 lg:columns-3">
              {objTestimonials.arrReviews.map(({ review, studentName }) => {
                const eBefore = tierFromLabel(review.rankBefore);
                const eAfter = tierFromLabel(review.rankAfter);
                return (
                  <li key={review.id} className="mb-5 break-inside-avoid rounded-[var(--radius-panel)] border border-line bg-surface p-6">
                    <StarRating nRating={review.rating} />
                    <blockquote className="mt-3 text-bone">{review.body}</blockquote>
                    <p className="mt-4 text-sm font-semibold text-bone">{studentName}</p>
                    {review.rankBefore && review.rankAfter ? (
                      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-mist">
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          {eBefore ? <RankEmblem eTier={eBefore} strLabel="" size="sm" /> : null}
                          {review.rankBefore}
                        </span>
                        <span aria-hidden className="text-line-strong">→</span>
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-bone">
                          {eAfter ? <RankEmblem eTier={eAfter} strLabel="" size="sm" /> : null}
                          {review.rankAfter}
                        </span>
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Container>
      </section>

      <ContactSection t={t} />

      {!objActor ? (
        <section className="pb-4">
          <Container>
            <div className="cut-lg flex flex-col items-start justify-between gap-6 border border-hex/40 bg-hex/8 p-8 md:flex-row md:items-center md:p-10">
              <div>
                <h2 className="text-2xl font-semibold sm:text-3xl">{t.landing.ctaTitle}</h2>
                <p className="mt-2 text-mist">{t.landing.ctaBody}</p>
              </div>
              <LinkButton href={`/${eLocale}/register`} className="px-7 text-base">
                {t.landing.ctaButton}
              </LinkButton>
            </div>
          </Container>
        </section>
      ) : null}
    </>
  );
}
