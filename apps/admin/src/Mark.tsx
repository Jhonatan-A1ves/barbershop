/** Símbolo do BARBERSHOP: o mesmo pente do cartão de fidelidade. */
export const Mark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 60 42" className={className} aria-hidden fill="var(--c-gold)">
    <path d="M5 1h50a5 5 0 0 1 5 5v6H0V6a5 5 0 0 1 5-5Z" />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <path key={i} opacity={i < 4 ? 1 : i === 4 ? 0.5 : 0.25} d={`M${i * 10.8} 12h6v26a3 3 0 0 1-6 0Z`} />
    ))}
  </svg>
);
