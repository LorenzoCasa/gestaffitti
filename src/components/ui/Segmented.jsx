/** Controllo segmentato (sotto-viste, filtro appartamento). options: [{id,label,dot?}] */
export default function Segmented({ options, value, onChange, ariaLabel }) {
  return (
    <div className="ga-segmented" role="group" aria-label={ariaLabel}>
      {options.map(o => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
        >
          {o.dot && <span className="ga-apt-dot" style={{ background: o.dot }} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
