'use client';

import { useFormStatus } from 'react-dom';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Alert, buttonClasses } from './primitives';

export interface ActionState {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
  data?: Record<string, unknown>;
}

export const INITIAL_ACTION_STATE: ActionState = { ok: false };

export function SubmitButton({
  children,
  pendingLabel,
  variant = 'primary',
  className,
  ...props
}: ComponentProps<'button'> & { pendingLabel?: string; variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || props.disabled} aria-busy={pending} className={buttonClasses(variant, className)} {...props}>
      {pending ? (
        <>
          <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          {pendingLabel ?? children}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function Field({
  id,
  label,
  error,
  hint,
  children,
  className,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-ember">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput({ error, className, id, ...props }: ComponentProps<'input'> & { error?: string }) {
  return (
    <input
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      className={cn('field', className)}
      {...props}
    />
  );
}

export function SelectInput({ error, className, id, children, ...props }: ComponentProps<'select'> & { error?: string }) {
  return (
    <select id={id} aria-invalid={error ? true : undefined} className={cn('field cursor-pointer', className)} {...props}>
      {children}
    </select>
  );
}

export function TextArea({ error, className, id, ...props }: ComponentProps<'textarea'> & { error?: string }) {
  return (
    <textarea
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      className={cn('field min-h-28 resize-y', className)}
      {...props}
    />
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return <Alert tone={state.ok ? 'signal' : 'ember'}>{state.message}</Alert>;
}
