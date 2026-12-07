// Formattazione condivisa (date brevi, importi) per le schermate ridisegnate.
export const MONTHS_SHORT = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
export const MONTHS_LONG = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** "7 dic" */
export function shortDate(iso) {
  if (!iso) return "";
  const [, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS_SHORT[Number(m) - 1]}`;
}

/** "7 – 14 dic" oppure "28 nov – 5 dic" */
export function dateRange(ci, co) {
  if (!ci || !co) return shortDate(ci || co);
  if (ci.slice(0, 7) === co.slice(0, 7)) return `${Number(ci.slice(8))} – ${shortDate(co)}`;
  return `${shortDate(ci)} – ${shortDate(co)}`;
}

/** "Dicembre 2026" da "2026-12" o "2026-12-07" */
export function monthTitle(iso) {
  if (!iso) return "";
  const [y, m] = iso.split("-");
  return `${cap(MONTHS_LONG[Number(m) - 1])} ${y}`;
}

/** "lunedì 7 dicembre 2026" */
export function longDate(iso, { year = true } = {}) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return cap(new Date(y, m - 1, d).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) }));
}

export function nights(ci, co) {
  if (!ci || !co) return 0;
  return Math.max(0, Math.round((Date.parse(co) - Date.parse(ci)) / 86400000));
}

export function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "1.250" (senza simbolo; il simbolo € segue il numero) */
export const eur = (n) => Number(n || 0).toLocaleString("it-IT", { maximumFractionDigits: 0 });
export const eurLabel = (n) => `${eur(n)} €`;
