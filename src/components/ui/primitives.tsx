import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'cut bg-hex text-on-hex hover:bg-[#c3a3ff] active:bg-hex-deep font-semibold',
  secondary: 'rounded-[10px] border border-line-strong bg-raised text-bone hover:border-hex/70 hover:bg-[#2c2439]',
  ghost: 'rounded-[10px] text-bone hover:bg-raised',
  danger: 'rounded-[10px] border border-ember/50 bg-ember/10 text-ember hover:bg-ember/20',
};

const BASE_BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 px-5 py-2.5 text-[0.9375rem] transition-[background-color,border-color,color] duration-150 disabled:cursor-not-allowed disabled:opacity-55';

export function buttonClasses(eVariant: ButtonVariant = 'primary', strExtra?: string) {
  return cn(BASE_BUTTON, VARIANT_CLASSES[eVariant], strExtra);
}

export function Button({ variant = 'primary', className, ...props }: ComponentProps<'button'> & { variant?: ButtonVariant }) {
  return <button className={buttonClasses(variant, className)} {...props} />;
}

export function LinkButton({ variant = 'primary', className, ...props }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={buttonClasses(variant, className)} {...props} />;
}

export function Panel({
  className,
  children,
  as: Tag = 'section',
  id,
  'aria-labelledby': strLabelledBy,
}: {
  className?: string;
  children: ReactNode;
  as?: 'section' | 'div' | 'article';
  id?: string;
  'aria-labelledby'?: string;
}) {
  return (
    <Tag id={id} aria-labelledby={strLabelledBy} className={cn('rounded-[var(--radius-panel)] border border-line bg-surface p-5 sm:p-6', className)}>
      {children}
    </Tag>
  );
}

type Tone = 'neutral' | 'hex' | 'signal' | 'amber' | 'ember';
const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'border-line-strong text-mist',
  hex: 'border-hex/50 text-hex',
  signal: 'border-signal/45 text-signal',
  amber: 'border-amber/45 text-amber',
  ember: 'border-ember/45 text-ember',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold', TONE_CLASSES[tone], className)}>
      {children}
    </span>
  );
}

export function Alert({ tone = 'neutral', children, className, role }: { tone?: Tone; children: ReactNode; className?: string; role?: 'status' | 'alert' }) {
  const objBg: Record<Tone, string> = {
    neutral: 'bg-raised border-line',
    hex: 'bg-hex/8 border-hex/35',
    signal: 'bg-signal/8 border-signal/35',
    amber: 'bg-amber/8 border-amber/35',
    ember: 'bg-ember/8 border-ember/40',
  };
  return (
    <div role={role ?? (tone === 'ember' ? 'alert' : 'status')} className={cn('rounded-xl border px-4 py-3 text-sm', objBg[tone], className)}>
      {children}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
        {description ? <p className="mt-2 text-mist">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong px-5 py-8 text-center text-mist">
      <p>{children}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function StatTile({ label, value, hint, icon, media }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; media?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-4">
      <p className="flex items-center gap-2 text-sm text-mist">
        {icon}
        {label}
      </p>
      <p className="tabular mt-1 flex items-center gap-2 font-display text-2xl font-semibold">
        {media}
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-mist">{hint}</p> : null}
    </div>
  );
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-6xl px-4 sm:px-6', className)}>{children}</div>;
}
