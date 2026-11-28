import { DISCORD_USERNAME, SOCIALS } from '@/config/socials';
import type { Dictionary } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { BrandIcon } from './brand-icon';
import { DiscordCopy } from './discord-copy';

/** Fila compacta de iconos (pie de página). */
export function SocialIconRow({ className }: { className?: string }) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-1', className)}>
      {SOCIALS.map((s) => (
        <li key={s.eKey}>
          <a
            href={s.strUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${s.strLabel} (${s.strHandle})`}
            className="flex size-11 items-center justify-center rounded-lg text-mist transition-colors hover:bg-raised hover:text-bone"
          >
            <BrandIcon eKey={s.eKey} />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Lista completa con nombre de usuario (sección de contacto) más Discord. */
export function SocialContactList({ t }: { t: Dictionary }) {
  return (
    <div className="space-y-4">
      <DiscordCopy
        strUsername={DISCORD_USERNAME}
        strCopy={t.contact.discordCopy}
        strCopied={t.contact.discordCopied}
        nodeIcon={<BrandIcon eKey="discord" className="size-6" />}
        className="w-full border-hex/40 bg-hex/8 py-3"
      />
      <ul className="grid gap-2 sm:grid-cols-2">
        {SOCIALS.map((s) => (
          <li key={s.eKey}>
            <a
              href={s.strUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex min-h-11 items-center gap-3 rounded-xl border border-line bg-ink px-4 py-2 transition-colors hover:border-hex/60"
            >
              <BrandIcon eKey={s.eKey} className="text-mist transition-colors group-hover:text-bone" />
              <span className="flex flex-col leading-tight">
                <span className="font-semibold text-bone">{s.strLabel}</span>
                <span className="text-xs text-mist">{s.strHandle}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
