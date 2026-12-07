/** Pill di stato. tone: "neutral" | "ok" | "pending" | "accent" | "danger". */
export default function StatusPill({ tone = "neutral", children }) {
  const cls = tone === "neutral" ? "ga-pill" : `ga-pill ga-pill--${tone}`;
  return <span className={cls}>{children}</span>;
}
