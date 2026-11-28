import { TWITCH_URL } from '@/config/socials';
import type { Dictionary } from '@/lib/i18n';
import { MEDIA } from '@/lib/media';
import { MediaImage } from '@/components/media/media-image';
import { BrandIcon } from '@/components/social/brand-icon';
import { buttonClasses, Container } from '@/components/ui/primitives';

/** Marco 16:9 que se ve bien aunque todavía no exista la imagen. */
function FramePlaceholder({ bLarge = false }: { bLarge?: boolean }) {
  return (
    <span className="flex size-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,color-mix(in_oklab,var(--color-hex)_22%,transparent),transparent_60%)]">
      <BrandIcon eKey="twitch" className={bLarge ? 'size-10 text-hex/70' : 'size-6 text-hex/50'} />
    </span>
  );
}

/** Sección del canal: banner + tres miniaturas en public/img/media/twitch. */
export function TwitchShowcase({ t }: { t: Dictionary }) {
  return (
    <section id="twitch" aria-labelledby="twitch-title" className="scroll-mt-20 py-16 md:py-20">
      <Container className="grid items-center gap-10 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <h2 id="twitch-title" className="flex items-center gap-3 text-3xl font-semibold">
            <BrandIcon eKey="twitch" className="size-7 text-hex" />
            {t.twitch.title}
          </h2>
          <p className="mt-4 max-w-[52ch] text-mist">{t.twitch.body}</p>
          <a href={TWITCH_URL} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'mt-7 gap-2.5 px-5')}>
            <BrandIcon eKey="twitch" className="size-4" />
            {t.twitch.cta}
          </a>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <a
            href={TWITCH_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.twitch.cta}
            className="cut-lg col-span-3 block aspect-video overflow-hidden border border-line bg-surface"
          >
            <MediaImage src={MEDIA.twitchBanner} alt={t.twitch.bannerAlt} className="size-full object-cover" fallback={<FramePlaceholder bLarge />} />
          </a>
          {MEDIA.arrTwitchClips.map((strSrc, nIndex) => (
            <div key={strSrc} className="aspect-video overflow-hidden rounded-lg border border-line bg-surface">
              <MediaImage src={strSrc} alt={`${t.twitch.clipAlt} ${nIndex + 1}`} className="size-full object-cover" fallback={<FramePlaceholder />} />
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
