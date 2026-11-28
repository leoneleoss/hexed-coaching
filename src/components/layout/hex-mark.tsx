/** Marca de Hexed Coaching: un sigilo hexagonal propio (no usa activos de Riot). */
export function HexMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M16 2 28.1 9v14L16 30 3.9 23V9z" fill="none" stroke="var(--color-hex)" strokeWidth="2.2" />
      <path d="M16 8.5 22.5 12.25v7.5L16 23.5 9.5 19.75v-7.5z" fill="var(--color-hex)" opacity=".22" />
      <path d="M11.5 11v10M20.5 11v10M11.5 16h9" stroke="var(--color-bone)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
