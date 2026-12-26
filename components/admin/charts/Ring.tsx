const RADIUS = 27;
const AROUND = 2 * Math.PI * RADIUS;

/** A share of the whole as a ring. Decorative: the percentage is always printed beside it. */
export function Ring({ fraction, quiet = false }: { fraction: number | null; quiet?: boolean }) {
  const part = Math.min(1, Math.max(0, fraction ?? 0));
  return (
    <svg className="admin-ring" data-quiet={quiet || undefined} viewBox="0 0 68 68" aria-hidden>
      <circle cx="34" cy="34" r={RADIUS} />
      {part > 0 && <circle cx="34" cy="34" r={RADIUS} strokeDasharray={`${(AROUND * part).toFixed(2)} ${AROUND.toFixed(2)}`} transform="rotate(-90 34 34)" />}
    </svg>
  );
}
