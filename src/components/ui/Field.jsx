/** Campo modulo: etichetta + controllo (.ga-input) + suggerimento opzionale. */
export default function Field({ label, hint, children, htmlFor }) {
  return (
    <div className="ga-field">
      <label className="ga-field__label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <div className="ga-field__hint">{hint}</div>}
    </div>
  );
}

/** Riga chiave/valore con linea sottile (dettagli, riepiloghi importi). */
export function KeyValue({ label, children, strong = false }) {
  return (
    <div className={strong ? "ga-kv ga-kv--strong" : "ga-kv"}>
      <span className="ga-kv__label">{label}</span>
      <span className="ga-kv__value">{children}</span>
    </div>
  );
}
