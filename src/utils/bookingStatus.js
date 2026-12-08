/**
 * bookingStatus.js — stato e pagamenti di una prenotazione per la UI.
 *
 * Funzioni pure, nessun I/O, nessun dato inventato: tutto deriva dai campi
 * esistenti di bookings (status, price, deposit, deposit_paid, date) e dal
 * collegamento agent_inbox.booking_id per "da rispondere".
 *
 * Il saldo incassato è tracciato esplicitamente (bookings.balance_paid). Quando
 * è segnato, la prenotazione risulta saldata; altrimenti "Saldo da ricevere" è
 * il totale − caparra ricevuta, finché il soggiorno non è finito.
 */

import { groupInboxByThread } from "./groupInboxByThread.js";

export const STATUS_META = {
  confirmed:       { label: "Confermata",    tone: "neutral" },
  pending_payment: { label: "Opzione",       tone: "pending" },
  draft:           { label: "In trattativa", tone: "neutral" },
  manual_block:    { label: "Blocco",        tone: "neutral" },
  cancelled:       { label: "Annullata",     tone: "danger"  },
};

export function bookingStatus(b) {
  const s = b?.status ?? "confirmed";
  return { key: s, ...(STATUS_META[s] ?? { label: s, tone: "neutral" }) };
}

const money = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Stato pagamento sintetico (una sola pill per riga).
 * @returns {{key:string,label:string,tone:string,amount:number}|null}
 */
export function paymentState(b, today) {
  const status = b?.status ?? "confirmed";
  if (status === "cancelled" || status === "manual_block" || status === "draft") return null;
  const price = money(b.price);
  const deposit = money(b.deposit);

  if (!b.depositPaid && deposit > 0) {
    return { key: "deposit_due", label: "Caparra da ricevere", tone: "pending", amount: deposit };
  }
  const balance = Math.max(0, price - (b.depositPaid ? deposit : 0));
  if (b.balancePaid && price > 0) {
    return { key: "balance_paid", label: "Saldato", tone: "ok", amount: price };
  }
  if (balance > 0 && b.checkout > today) {
    return { key: "balance_due", label: "Saldo da ricevere", tone: "pending", amount: balance };
  }
  if (b.depositPaid && deposit > 0) {
    return { key: "deposit_paid", label: "Caparra ricevuta", tone: "ok", amount: deposit };
  }
  return null;
}

/** Riepilogo importi per il dettaglio prenotazione. */
export function paymentBreakdown(b) {
  const price = money(b.price);
  const deposit = money(b.deposit);
  const received = b.depositPaid ? deposit : 0;
  return { price, deposit, depositPaid: !!b.depositPaid, balancePaid: !!b.balancePaid, balance: Math.max(0, price - received) };
}

/**
 * ID delle prenotazioni collegate (agent_inbox.booking_id) a una conversazione
 * con messaggi ancora da gestire.
 */
export function bookingIdsToReply(inbox = []) {
  const ids = new Set();
  for (const t of groupInboxByThread(inbox)) {
    if (!t.hasNewMessages) continue;
    for (const m of t.messages) if (m.booking_id) ids.add(m.booking_id);
  }
  return ids;
}

/** Prossime (soggiorno non ancora finito, per check-in crescente) e passate (più recenti prima). */
export function splitBookings(bookings, today) {
  const upcoming = bookings.filter(b => b.checkout > today).sort((a, b) => (a.checkin > b.checkin ? 1 : a.checkin < b.checkin ? -1 : 0));
  const past = bookings.filter(b => !(b.checkout > today)).sort((a, b) => (a.checkin < b.checkin ? 1 : a.checkin > b.checkin ? -1 : 0));
  return { upcoming, past };
}

/** Raggruppa per mese di check-in mantenendo l'ordine ricevuto. */
export function groupByMonth(bookings) {
  const groups = [];
  const byKey = new Map();
  for (const b of bookings) {
    const key = (b.checkin ?? "").slice(0, 7);
    if (!byKey.has(key)) {
      const g = { key, items: [], total: 0 };
      byKey.set(key, g);
      groups.push(g);
    }
    const g = byKey.get(key);
    g.items.push(b);
    const s = b.status ?? "confirmed";
    if (s !== "cancelled" && s !== "manual_block") g.total += money(b.price);
  }
  return groups;
}
