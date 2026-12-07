import Icon from "./Icon";

/** Bottone tondo con sola icona (navigazione mese, chiudi). label obbligatoria per accessibilità. */
export default function IconButton({ icon, label, onClick, className = "" }) {
  return (
    <button type="button" className={`ga-icon-btn ${className}`.trim()} aria-label={label} title={label} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
}
