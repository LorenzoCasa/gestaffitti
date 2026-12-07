import Icon from "./Icon";
import AptDot from "./AptDot";

/**
 * Riga di lista: icona · titolo (con pallino appartamento) · meta · coda
 * (valore, pill di stato, azioni). Linea sottile sotto, nessuna card.
 */
export default function ListRow({ icon, title, meta, aptColor, aptLabel, value, status, actions }) {
  return (
    <li className={status && actions ? "ga-row ga-row--wrap" : "ga-row"}>
      {icon && (
        <span className="ga-row__icon"><Icon name={icon} /></span>
      )}
      <div className="ga-row__main">
        <div className="ga-row__title">
          {aptColor && <AptDot color={aptColor} label={aptLabel} />}
          <span>{title}</span>
        </div>
        {meta && <div className="ga-row__meta">{meta}</div>}
      </div>
      {(value != null || status || actions) && (
        <div className="ga-row__trail">
          {value != null && <span className="ga-row__value">{value}</span>}
          {status}
          {actions}
        </div>
      )}
    </li>
  );
}
