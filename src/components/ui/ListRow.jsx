import Icon from "./Icon";
import AptDot from "./AptDot";

/**
 * Riga di lista: [leading | icona] · titolo (con pallino appartamento) · meta ·
 * coda (valore, pill di stato, azioni). Linea sottile sotto, nessuna card.
 *
 * - leading: nodo al posto dell'icona (es. <DateBadge/>)
 * - onClick: rende la riga interattiva (apre un dettaglio). In quel caso non
 *   mettere bottoni in `actions`.
 * - status può essere un array di pill.
 */
export default function ListRow({ icon, leading, title, meta, aptColor, aptLabel, value, status, actions, onClick, ariaLabel }) {
  const hasStatus = Array.isArray(status) ? status.some(Boolean) : !!status;
  const cls = ["ga-row", hasStatus && (actions || value != null) && "ga-row--wrap", onClick && "ga-row--interactive"]
    .filter(Boolean).join(" ");
  const interactive = onClick
    ? {
        role: "button",
        tabIndex: 0,
        "aria-label": ariaLabel,
        onClick,
        onKeyDown: (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(e); }
        },
      }
    : {};

  return (
    <li className={cls} {...interactive}>
      {leading ?? (icon && <span className="ga-row__icon"><Icon name={icon} /></span>)}
      <div className="ga-row__main">
        <div className="ga-row__title">
          {aptColor && <AptDot color={aptColor} label={aptLabel} />}
          <span>{title}</span>
        </div>
        {meta && <div className="ga-row__meta">{meta}</div>}
      </div>
      {(value != null || hasStatus || actions) && (
        <div className="ga-row__trail">
          {hasStatus && <span className="ga-row__pills">{status}</span>}
          {value != null && <span className="ga-row__value">{value}</span>}
          {actions}
        </div>
      )}
    </li>
  );
}
