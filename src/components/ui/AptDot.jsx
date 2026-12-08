/** Pallino colore appartamento. color: valore CSS (es. var(--ga-apt-a)). */
export default function AptDot({ color, label }) {
  return (
    <span
      className="ga-apt-dot"
      style={{ background: color }}
      title={label}
      aria-label={label}
      role={label ? "img" : undefined}
    />
  );
}
