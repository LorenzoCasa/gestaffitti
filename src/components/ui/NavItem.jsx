import Icon from "./Icon";

/** Voce di navigazione: usata sia nella sidebar (desktop) sia nella tab bar (telefono). */
export default function NavItem({ icon, label, active = false, badge = 0, onClick }) {
  return (
    <button
      type="button"
      className="ga-nav-item"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
    >
      <Icon name={icon} />
      <span className="ga-nav-item__label">{label}</span>
      {badge > 0 && (
        <span className="ga-nav-item__badge" aria-label={`${badge} da gestire`}>
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </button>
  );
}
