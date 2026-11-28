import Link from 'next/link';
import type { Locale } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { Container } from '@/components/ui/primitives';

/** Aviso visible en despliegues de demostración (DEMO_MODE=true): pagos simulados, sin cargos reales. */
export function DemoBanner({ eLocale, t }: { eLocale: Locale; t: Dictionary }) {
  return (
    <div role="note" className="border-b border-line bg-raised text-sm text-bone">
      <Container className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 py-2 text-center">
        <span>{t.demo.banner}</span>
        <Link href={`/${eLocale}/dev/mail`} className="font-semibold text-hex underline-offset-4 hover:underline">
          {t.demo.mailLink}
        </Link>
      </Container>
    </div>
  );
}
