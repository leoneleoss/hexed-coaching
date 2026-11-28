import Link from 'next/link';
import type { Tier } from '@/domain/enums';
import { userRepository } from '@/repositories/user-repository';
import { getPageContext } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { RankLadder } from '@/components/landing/rank-ladder';
import { SessionTypeCard } from '@/components/catalog/session-type-card';
import { Container, LinkButton } from '@/components/ui/primitives';

const CHANNEL_LABELS: Record<string, string> = { twitch: 'Twitch', youtube: 'YouTube', x: 'X', tiktok: 'TikTok' };

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { eLocale, t, objActor } = await getPageContext(params);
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
      {/* Hero */}
      <section className="border-b border-line">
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

      {/* Cómo funciona: es un proceso real, por eso va numerado */}
      <section aria-labelledby="how-title" className="py-16 md:py-20">
        <Container>
          <h2 id="how-title" className="text-3xl font-semibold">
            {t.landing.howTitle}
          </h2>
          <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {t.landing.how.map((objStep, nIndex) => (
              <li key={objStep.title} className="border-l-2 border-hex/60 pl-5">
                <span className="tabular font-display text-sm font-semibold text-hex">{nIndex + 1}</span>
                <h3 className="mt-1 text-lg font-semibold">{objStep.title}</h3>
                <p className="mt-2 text-[0.9375rem] text-mist">{objStep.body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Perfil público del coach (HC-SRS-LAN-01) */}
      {objCoach && objProfile ? (
        <section id="coach" aria-labelledby="coach-title" className="scroll-mt-20 border-y border-line bg-surface py-16 md:py-20">
          <Container className="grid gap-12 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <h2 id="coach-title" className="text-3xl font-semibold">
                {t.landing.coachTitle}: {objProfile.handle}
              </h2>
              <p className="mt-3 text-lg text-hex">{eLocale === 'en' ? objProfile.headlineEn : objProfile.headlineEs}</p>
              <p className="mt-5 max-w-[62ch] whitespace-pre-line text-mist">{eLocale === 'en' ? objProfile.bioEn : objProfile.bioEs}</p>
            </div>
            <dl className="grid grid-cols-2 gap-px self-start overflow-hidden rounded-[var(--radius-panel)] border border-line bg-line">
              <div className="bg-ink p-5">
                <dt className="text-sm text-mist">{t.landing.coachYears}</dt>
                <dd className="tabular mt-1 font-display text-4xl font-bold">{objProfile.yearsChallenger}+</dd>
              </div>
              <div className="bg-ink p-5">
                <dt className="text-sm text-mist">{t.landing.coachPeak}</dt>
                <dd className="tabular mt-1 font-display text-4xl font-bold">{objProfile.peakLp ?? '—'}</dd>
              </div>
              <div className="bg-ink p-5">
                <dt className="text-sm text-mist">{t.landing.coachRoles}</dt>
                <dd className="mt-1 font-semibold">
                  {objProfile.mainRoles.map((r) => t.roles[r as keyof typeof t.roles] ?? r).join(', ')}
                </dd>
              </div>
              <div className="bg-ink p-5">
                <dt className="text-sm text-mist">{t.landing.coachChannels}</dt>
                <dd className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                  {Object.entries(objProfile.channels).map(([strKey, strUrl]) =>
                    strUrl ? (
                      <a key={strKey} href={strUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-hex underline-offset-4 hover:underline">
                        {CHANNEL_LABELS[strKey] ?? strKey}
                      </a>
                    ) : null,
                  )}
                </dd>
              </div>
            </dl>
          </Container>
        </section>
      ) : null}

      {/* Catálogo resumido (HC-SRS-CAT-01) */}
      <section aria-labelledby="sessions-title" className="py-16 md:py-20">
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
            <p className="mt-2 text-mist">
              <span className="tabular font-semibold text-bone">{objTestimonials.objStats.fAverage.toFixed(1)} / 5</span> {t.landing.reviewsAverage}{' '}
              {objTestimonials.objStats.nCount} {t.landing.reviewsCount}
            </p>
          ) : null}
          {objTestimonials.arrReviews.length === 0 ? (
            <p className="mt-8 text-mist">{t.landing.reviewsEmpty}</p>
          ) : (
            <ul className="mt-10 columns-1 gap-5 md:columns-2 lg:columns-3">
              {objTestimonials.arrReviews.map(({ review, studentName }) => (
                <li key={review.id} className="mb-5 break-inside-avoid rounded-[var(--radius-panel)] border border-line bg-surface p-6">
                  <p className="text-sm text-amber" aria-label={`${review.rating} / 5`}>
                    {'★'.repeat(review.rating)}
                    <span className="text-line-strong">{'★'.repeat(5 - review.rating)}</span>
                  </p>
                  <blockquote className="mt-3 text-bone">{review.body}</blockquote>
                  <p className="mt-4 text-sm text-mist">
                    <span className="font-semibold text-bone">{studentName}</span>
                    {review.rankBefore && review.rankAfter ? ` (${review.rankBefore} → ${review.rankAfter})` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Container>
      </section>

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
