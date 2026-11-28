import Link from 'next/link';
import type { Locale } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { Container } from '@/components/ui/primitives';
import { HexMark } from './hex-mark';

export function SiteFooter({ eLocale, t }: { eLocale: Locale; t: Dictionary }) {
  return (
    <footer className="mt-24 border-t border-line">
      <Container className="grid gap-8 py-10 text-sm text-mist md:grid-cols-[1fr_2fr]">
        <div>
          <Link href={`/${eLocale}`} className="flex items-center gap-2 font-display text-base font-semibold text-bone">
            <HexMark className="size-6" /> Hexed Coaching
          </Link>
          <p className="mt-3">© {new Date().getFullYear()} Hexed Coaching</p>
        </div>
        <div className="space-y-3 md:max-w-[62ch]">
          <p>{t.footer.payments}</p>
          <p>{t.footer.disclaimer}</p>
        </div>
      </Container>
    </footer>
  );
}
