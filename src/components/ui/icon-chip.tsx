import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Contenedor de icono con el mismo corte hexagonal del logo y los botones primarios.
 * Es el único "marco" de iconos del sitio, para que todos se lean como una familia.
 */
export function IconChip({ Icon, className, tone = 'hex' }: { Icon: LucideIcon; className?: string; tone?: 'hex' | 'muted' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'cut inline-flex size-10 shrink-0 items-center justify-center border',
        tone === 'hex' ? 'border-hex/40 bg-hex/10 text-hex' : 'border-line bg-ink text-mist',
        className,
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} />
    </span>
  );
}
