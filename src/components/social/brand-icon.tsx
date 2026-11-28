import { siDiscord, siInstagram, siSpotify, siTiktok, siTwitch, siX } from 'simple-icons';
import { cn } from '@/lib/cn';
import type { SocialKey } from '@/config/socials';

/** Logos de marca (Simple Icons, CC0) en monocromo para respetar la paleta del sitio. */
const BRAND_PATHS: Record<SocialKey | 'discord', string> = {
  twitch: siTwitch.path,
  tiktok: siTiktok.path,
  instagram: siInstagram.path,
  x: siX.path,
  spotify: siSpotify.path,
  discord: siDiscord.path,
};

export function BrandIcon({ eKey, className }: { eKey: SocialKey | 'discord'; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn('size-5 shrink-0', className)} fill="currentColor">
      <path d={BRAND_PATHS[eKey]} />
    </svg>
  );
}
