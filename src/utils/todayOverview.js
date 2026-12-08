/**
 * todayOverview.js — dati della schermata "Oggi".
 *
 * Funzioni pure, nessun I/O: ricevono i dati già caricati dagli hook
 * esistenti (useSupabaseData / useAgentData) e calcolano cosa c'è da fare
 * oggi e le tre statistiche in alto. Nessun dato inventato.
 *
 * Convenzione date: "YYYY-MM-DD", soggiorno = [checkin, checkout).
 */

import { isBlockingStatus } from "./bookingValidation.js";
import { groupInboxByThread } from "./groupInboxByThread.js";

const DAY_MS = 86400000;

/** Data locale (fuso del dispositivo) in formato YYYY-MM-DD. */
export function localIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(iso, days) {
  const t = Date.parse(iso + "T00:00:00Z") + days * DAY_MS;
  return new Date(t).toISOString().slice(0, 10);
}

function nightsBetween(a, b) {
  return Math.max(0, Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY_MS));
}

/** Prenotazione con un ospite reale (esclude blocchi manuali e stati non bloccanti). */
export function isGuestBooking(b) {
  const status = b?.status ?? "confirmed";
  return isBlockingStatus(status) && status !== "manual_block";
}

const byCheckin = (a, b) => (a.checkin > b.checkin ? 1 : a.checkin < b.checkin ? -1 : 0);
const byCheckout = (a, b) => (a.checkout > b.checkout ? 1 : a.checkout < b.checkout ? -1 : 0);

/**
 * Occupazione del mese di `today`: notti occupate da ospiti / notti disponibili.
 * @returns {{ pct: number|null, nights: number, capacity: number, monthStart: string }}
 */
export function monthOccupancy(bookings, aptIds, today) {
  const [y, m] = today.split("-").map(Number);
  const monthStart = `${y}-${String(m).padStart(2, "0")}-01`;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthEnd = addDays(monthStart, daysInMonth); // esclusivo
  const capacity = daysInMonth * aptIds.length;
  if (capacity === 0) return { pct: null, nights: 0, capacity: 0, monthStart };

  const ids = new Set(aptIds);
  let nights = 0;
  for (const b of bookings) {
    if (!ids.has(b.apt) || !isGuestBooking(b) || !b.checkin || !b.checkout) continue;
    const from = b.checkin > monthStart ? b.checkin : monthStart;
    const to = b.checkout < monthEnd ? b.checkout : monthEnd;
    if (to > from) nights += nightsBetween(from, to);
  }
  nights = Math.min(nights, capacity);
  return { pct: Math.round((nights / capacity) * 100), nights, capacity, monthStart };
}

/**
 * @param {object}   p
 * @param {Array}    p.bookings   prenotazioni (già filtrate per appartamento se serve)
 * @param {Array}    p.inbox      righe agent_inbox
 * @param {string[]} p.aptIds     appartamenti considerati per l'occupazione
 * @param {string}   p.today      YYYY-MM-DD
 * @param {number}  [p.upcomingDays=7]
 * @param {number}  [p.cleaningLookbackDays=30]  pulizie arretrate mostrate in Oggi
 */
export function buildTodayOverview({ bookings = [], inbox = [], aptIds = [], today, upcomingDays = 7, cleaningLookbackDays = 30 }) {
  const guestBookings = bookings.filter(isGuestBooking);

  const arrivals   = guestBookings.filter(b => b.checkin === today).sort(byCheckin);
  const departures = guestBookings.filter(b => b.checkout === today).sort(byCheckout);
  const inHouse    = guestBookings.filter(b => b.checkin < today && b.checkout > today).sort(byCheckout);

  const cleaningFrom = addDays(today, -cleaningLookbackDays);
  const cleanings = guestBookings
    .filter(b => !b.cleaning && b.checkout <= today && b.checkout >= cleaningFrom)
    .sort(byCheckout);

  const upcomingTo = addDays(today, upcomingDays);
  const upcoming = guestBookings
    .filter(b => b.checkin > today && b.checkin <= upcomingTo)
    .sort(byCheckin);

  const pendingDeposits = guestBookings
    .filter(b => !b.depositPaid && Number(b.deposit) > 0)
    .sort(byCheckin);
  const toCollect = {
    amount: pendingDeposits.reduce((s, b) => s + Number(b.deposit), 0),
    count: pendingDeposits.length,
  };

  const threadsToReply = groupInboxByThread(inbox).filter(t => t.hasNewMessages);

  return {
    today,
    arrivals,
    departures,
    inHouse,
    cleanings,
    upcoming,
    pendingDeposits,
    toCollect,
    toReply: { count: threadsToReply.length, threads: threadsToReply },
    occupancy: monthOccupancy(bookings, aptIds, today),
  };
}
