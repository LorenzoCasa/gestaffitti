/**
 * Colore di un appartamento nel nuovo design.
 * apt1 (Appartamento A) → blu, apt2 (Appartamento B) → arancio, come da
 * mapping reale. Altri appartamenti: colore salvato in DB.
 */
const TONES = { apt1: "var(--ga-apt-a)", apt2: "var(--ga-apt-b)" };

export function aptTone(id, apartments = []) {
  if (TONES[id]) return TONES[id];
  return apartments.find(a => a.id === id)?.color || "var(--ga-muted)";
}
