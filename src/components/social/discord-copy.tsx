'use client';

import { Check, Copy } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Discord no tiene URL pública por nombre de usuario: se ofrece copiarlo. */
export function DiscordCopy({ strUsername, strCopy, strCopied, nodeIcon, className }: { strUsername: string; strCopy: string; strCopied: string; nodeIcon: ReactNode; className?: string }) {
  const [bCopied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(strUsername);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={cn('group inline-flex min-h-11 items-center gap-3 rounded-xl border border-line bg-ink px-4 py-2 text-left transition-colors hover:border-hex/60', className)}
    >
      <span className="text-mist transition-colors group-hover:text-bone">{nodeIcon}</span>
      <span className="flex flex-col leading-tight">
        <span className="font-semibold text-bone">{strUsername}</span>
        <span className="text-xs text-mist" aria-live="polite">
          {bCopied ? strCopied : strCopy}
        </span>
      </span>
      {bCopied ? <Check aria-hidden className="ml-auto size-4 text-signal" /> : <Copy aria-hidden className="ml-auto size-4 text-mist group-hover:text-bone" />}
    </button>
  );
}
