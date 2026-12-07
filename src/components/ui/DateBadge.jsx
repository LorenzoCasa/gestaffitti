import { MONTHS_SHORT } from "../../design/format";

/** Data compatta per l'inizio di una riga: giorno grande leggero + mese. */
export default function DateBadge({ date, muted = false }) {
  if (!date) return <span className="ga-date-badge" />;
  const [, m, d] = date.split("-");
  return (
    <span className={muted ? "ga-date-badge ga-date-badge--muted" : "ga-date-badge"}>
      <span className="ga-date-badge__day">{Number(d)}</span>
      <span className="ga-date-badge__month">{MONTHS_SHORT[Number(m) - 1]}</span>
    </span>
  );
}
