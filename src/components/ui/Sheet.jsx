import { useEffect, useRef } from "react";
import IconButton from "./IconButton";

/**
 * Pannello modale: foglio dal basso su telefono, finestra centrata su desktop.
 * Chiusura con Esc, click sullo sfondo o bottone. `footer` resta fisso in basso.
 */
export default function Sheet({ title, subtitle, onClose, footer, children, wide = false }) {
  const panelRef = useRef(null);
  // onClose cambia a ogni render del genitore: lo teniamo in un ref così
  // l'effetto (focus, blocco scroll) gira solo all'apertura.
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  return (
    <div className="ga-sheet-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={panelRef}
        className={wide ? "ga-sheet ga-sheet--wide" : "ga-sheet"}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <header className="ga-sheet__head">
          <div style={{ minWidth: 0 }}>
            <h2 className="ga-sheet__title">{title}</h2>
            {subtitle && <p className="ga-sheet__subtitle">{subtitle}</p>}
          </div>
          <IconButton icon="close" label="Chiudi" onClick={onClose} />
        </header>
        <div className="ga-sheet__body">{children}</div>
        {footer && <footer className="ga-sheet__foot">{footer}</footer>}
      </div>
    </div>
  );
}
