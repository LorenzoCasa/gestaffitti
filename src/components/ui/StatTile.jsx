/**
 * Statistica: etichetta + numero grande leggero (peso 300) + sottotitolo.
 * Va dentro un contenitore .ga-stats (linee sottili tra le tile).
 * Con onClick diventa un bottone (es. "vai ai messaggi").
 */
export default function StatTile({ label, value, unit, sub, onClick }) {
  const content = (
    <>
      <div className="ga-stat__label">{label}</div>
      <div className="ga-stat__value">
        {value}
        {unit && <span className="ga-stat__unit">{unit}</span>}
      </div>
      {sub && <div className="ga-stat__sub">{sub}</div>}
    </>
  );
  if (onClick) {
    return <button type="button" className="ga-stat" onClick={onClick}>{content}</button>;
  }
  return <div className="ga-stat">{content}</div>;
}

export function StatGrid({ children }) {
  return <div className="ga-stats">{children}</div>;
}
