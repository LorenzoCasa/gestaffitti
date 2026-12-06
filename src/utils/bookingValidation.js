/**
 * bookingValidation.js — Validazione inserimento/modifica prenotazioni (Fase 0)
 *
 * Funzioni pure: nessun I/O. Il calendario è fonte di verità: una nuova
 * prenotazione non può sovrapporsi a una prenotazione che blocca il calendario
 * sullo stesso appartamento.
 *
 * Convenzione date: "YYYY-MM-DD", intervallo [checkin, checkout).
 * Il giorno di checkout di una prenotazione può essere il checkin della
 * successiva (cambio sabato-sabato): NON è sovrapposizione.
 */

import { BOOKING_BLOCKING_STATUSES } from "./agentAvailability.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_STAY_NIGHTS = 366;

/** true se s è una data di calendario reale in formato YYYY-MM-DD. */
export function isValidIsoDate(s) {
  if (typeof s !== "string" || !ISO_DATE_RE.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function nightsBetween(checkin, checkout) {
  return Math.round((Date.parse(checkout + "T00:00:00Z") - Date.parse(checkin + "T00:00:00Z")) / 86400000);
}

/**
 * Valida le date di una prenotazione.
 * @returns {{ok: true} | {ok: false, error: string}}
 */
export function validateBookingDates({ checkin, checkout } = {}) {
  if (!checkin || !checkout) return { ok: false, error: "Check-in e check-out sono obbligatori." };
  if (!isValidIsoDate(checkin)) return { ok: false, error: `Data di check-in non valida: ${checkin}` };
  if (!isValidIsoDate(checkout)) return { ok: false, error: `Data di check-out non valida: ${checkout}` };
  const nights = nightsBetween(checkin, checkout);
  if (nights <= 0) return { ok: false, error: "Il check-out deve essere successivo al check-in." };
  if (nights > MAX_STAY_NIGHTS) return { ok: false, error: `Soggiorno troppo lungo (${nights} notti): verifica le date.` };
  return { ok: true };
}

/** true se lo stato blocca il calendario (confirmed, pending_payment, manual_block). */
export function isBlockingStatus(status) {
  return BOOKING_BLOCKING_STATUSES.has(status ?? "confirmed");
}

/** true se [aIn, aOut) e [bIn, bOut) si sovrappongono. */
export function rangesOverlap(aIn, aOut, bIn, bOut) {
  return aIn < bOut && bIn < aOut;
}

/**
 * Prenotazioni esistenti in conflitto con quella candidata.
 * Ignora: altri appartamenti, la prenotazione stessa (excludeId),
 * prenotazioni non bloccanti (cancelled/draft) ed eliminate (deleted_at).
 */
export function findOverlappingBookings(candidate, bookings = [], excludeId = null) {
  if (!candidate?.apt || !isBlockingStatus(candidate.status)) return [];
  return bookings.filter(b =>
    b &&
    b.id !== excludeId &&
    b.apt === candidate.apt &&
    !b.deleted_at &&
    isBlockingStatus(b.status) &&
    rangesOverlap(candidate.checkin, candidate.checkout, b.checkin, b.checkout)
  );
}

/**
 * Validazione completa prima di salvare.
 * @returns {{ok: true} | {ok: false, error: string, conflicts?: object[]}}
 */
export function validateBookingForSave(candidate, bookings = [], excludeId = null) {
  if (!candidate?.apt) return { ok: false, error: "Appartamento obbligatorio." };
  const dates = validateBookingDates(candidate);
  if (!dates.ok) return dates;
  const conflicts = findOverlappingBookings(candidate, bookings, excludeId);
  if (conflicts.length > 0) {
    const list = conflicts
      .map(b => `• ${b.guest || "Ospite"}: ${b.checkin} → ${b.checkout}`)
      .join("\n");
    return {
      ok: false,
      error: `Date sovrapposte a ${conflicts.length === 1 ? "una prenotazione esistente" : conflicts.length + " prenotazioni esistenti"} sullo stesso appartamento:\n${list}`,
      conflicts,
    };
  }
  return { ok: true };
}
