export default function PageHeader({ title, subtitle, aside }) {
  return (
    <header className="ga-page-header">
      <div>
        <h1 className="ga-title">{title}</h1>
        {subtitle && <p className="ga-subtitle">{subtitle}</p>}
      </div>
      {aside}
    </header>
  );
}
