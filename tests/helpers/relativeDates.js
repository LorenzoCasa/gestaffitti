/**
 * relativeDates.js — Date relative per i test (Fase 0)
 *
 * I test non devono usare date fisse (es. estate 2026): scadono e fanno
 * fallire la CI col passare del tempo. Questi helper calcolano date
 * relative a "oggi" con le stesse regole del motore.
 *
 * Tutte le date sono stringhe "YYYY-MM-DD" in UTC.
 */

const pad = (n) => String(n).padStart(2, "0");

export function isoDate(year, month, day) {
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function addDays(iso, days) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Giorno del mese (numero) di una data ISO. */
export function dayOf(iso) {
  return Number(iso.slice(8, 10));
}

/**
 * Stessa regola di inferYear() in agentParser.js / managerAgentCommands.js:
 * un mese senza anno indica l'occorrenza corrente o successiva.
 */
export function inferYearLikeParser(month, now = new Date()) {
  const currentMonth = now.getMonth() + 1;
  return month < currentMonth ? now.getFullYear() + 1 : now.getFullYear();
}

/** Primo anno la cui estate (giugno–settembre) è interamente futura. */
export function futureSummerYear(now = new Date()) {
  return now.getMonth() + 1 < 6 ? now.getFullYear() : now.getFullYear() + 1;
}

/** Primo giorno con weekday (0=dom … 6=sab) a partire da year-month-day. */
export function firstWeekdayOnOrAfter(year, month, day, weekday) {
  const d = new Date(Date.UTC(year, month - 1, day));
  while (d.getUTCDay() !== weekday) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** n-esimo sabato (1-based) del mese. */
export function nthSaturday(year, month, n = 1) {
  return addDays(firstWeekdayOnOrAfter(year, month, 1, 6), 7 * (n - 1));
}

/** Oggi in formato ISO (UTC). */
export function todayIso(now = new Date()) {
  return now.toISOString().slice(0, 10);
}
