/** Sezione con titolo e linea sottile; children tipicamente una <ul className="ga-list">. */
export default function Section({ title, count, aside, children }) {
  return (
    <section className="ga-section">
      <div className="ga-section__head">
        <h2 className="ga-section__title">{title}</h2>
        {aside ?? (count != null && <span className="ga-section__count">{count}</span>)}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }) {
  return <p className="ga-empty">{children}</p>;
}
