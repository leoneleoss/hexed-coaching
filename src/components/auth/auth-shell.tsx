import type { ReactNode } from 'react';
import { HexMark } from '@/components/layout/hex-mark';

export function AuthShell({ title, description, children, footer }: { title: string; description: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-14 sm:py-20">
      <HexMark className="size-10" />
      <h1 className="mt-6 text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-mist">{description}</p>
      <div className="mt-8 rounded-[var(--radius-panel)] border border-line bg-surface p-6">{children}</div>
      {footer ? <div className="mt-6 text-center text-sm text-mist">{footer}</div> : null}
    </div>
  );
}
