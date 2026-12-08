import { NavItem } from "../ui";

/**
 * Shell responsive unica:
 *  - desktop: barra laterale sinistra
 *  - telefono (≤ 760px): barra schede in basso
 * Le due barre usano gli stessi NavItem; il CSS decide quale mostrare.
 */
export default function AppShell({ items, active, onSelect, sidebarFooter, children }) {
  const nav = items.map(it => (
    <NavItem
      key={it.id}
      icon={it.icon}
      label={it.label}
      badge={it.badge}
      active={active === it.id}
      onClick={() => onSelect(it.id)}
    />
  ));

  return (
    <div className="ga-shell">
      <aside className="ga-sidebar" aria-label="Navigazione principale">
        <div className="ga-brand">GestAffitti <span>affitti brevi</span></div>
        <nav className="ga-sidebar__nav">{nav}</nav>
        {sidebarFooter && <div className="ga-sidebar__foot">{sidebarFooter}</div>}
      </aside>

      <main className="ga-main">
        <div className="ga-main__inner">{children}</div>
      </main>

      <nav className="ga-tabbar" aria-label="Navigazione principale">{nav}</nav>
    </div>
  );
}
