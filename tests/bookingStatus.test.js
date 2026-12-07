/**
 * bookingStatus.test.js — stato/pagamenti prenotazione per la UI
 * Run: node --test tests/bookingStatus.test.js
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { bookingStatus, paymentState, paymentBreakdown, bookingIdsToReply, splitBookings, groupByMonth } from "../src/utils/bookingStatus.js";

const TODAY = "2026-07-11";
const b = (id, ci, co, ex = {}) => ({ id, apt: "apt1", guest: id, checkin: ci, checkout: co, price: 800, deposit: 300, depositPaid: false, status: "confirmed", ...ex });

test("etichette di stato", () => {
  assert.equal(bookingStatus(b("a", TODAY, "2026-07-18")).label, "Confermata");
  assert.equal(bookingStatus(b("a", TODAY, "2026-07-18", { status: "pending_payment" })).label, "Opzione");
  assert.equal(bookingStatus({ status: undefined }).key, "confirmed");
  assert.equal(bookingStatus({ status: "strano" }).label, "strano");
});

test("pagamento: caparra da ricevere, saldo da ricevere, caparra ricevuta", () => {
  assert.equal(paymentState(b("a", "2026-07-18", "2026-07-25"), TODAY).key, "deposit_due");
  const bal = paymentState(b("a", "2026-07-18", "2026-07-25", { depositPaid: true }), TODAY);
  assert.equal(bal.key, "balance_due");
  assert.equal(bal.amount, 500);
  assert.equal(paymentState(b("a", "2026-07-04", TODAY, { depositPaid: true }), TODAY).key, "deposit_paid");
  assert.equal(paymentState(b("a", "2026-07-18", "2026-07-25", { deposit: 0 }), TODAY).key, "balance_due");
  assert.equal(paymentState(b("a", "2026-07-18", "2026-07-25", { status: "cancelled" }), TODAY), null);
  assert.equal(paymentState(b("a", "2026-07-04", TODAY, { deposit: 0 }), TODAY), null);
});

test("breakdown importi", () => {
  assert.deepEqual(paymentBreakdown(b("a", TODAY, "2026-07-18", { depositPaid: true })), { price: 800, deposit: 300, depositPaid: true, balancePaid: false, balance: 500 });
  assert.equal(paymentBreakdown(b("a", TODAY, "2026-07-18", { price: "" })).balance, 0);
  assert.equal(paymentBreakdown(b("a", TODAY, "2026-07-18", { balancePaid: true })).balancePaid, true);
});

test("pagamento: saldo segnato come incassato → Saldato", () => {
  // Con balancePaid la prenotazione risulta saldata, non più "da ricevere".
  const paid = paymentState(b("a", "2026-07-18", "2026-07-25", { depositPaid: true, balancePaid: true }), TODAY);
  assert.equal(paid.key, "balance_paid");
  assert.equal(paid.tone, "ok");
  // Senza balancePaid resta "Saldo da ricevere".
  assert.equal(paymentState(b("a", "2026-07-18", "2026-07-25", { depositPaid: true }), TODAY).key, "balance_due");
});

test("da rispondere: solo conversazioni nuove collegate a una prenotazione", () => {
  const ids = bookingIdsToReply([
    { id: "1", source_thread_id: "t1", status: "replied", booking_id: "B1", created_at: "2026-07-01T10:00:00Z" },
    { id: "2", source_thread_id: "t1", status: "new", created_at: "2026-07-02T10:00:00Z" },
    { id: "3", source_thread_id: "t2", status: "replied", booking_id: "B2", created_at: "2026-07-01T10:00:00Z" },
  ]);
  assert.deepEqual([...ids], ["B1"]);
});

test("prossime/passate ordinate e raggruppate per mese", () => {
  const list = [
    b("past", "2026-06-27", "2026-07-04"),
    b("aug", "2026-08-01", "2026-08-08"),
    b("now", "2026-07-10", "2026-07-17"),
    b("jul", "2026-07-18", "2026-07-25", { status: "cancelled" }),
  ];
  const { upcoming, past } = splitBookings(list, TODAY);
  assert.deepEqual(upcoming.map(x => x.id), ["now", "jul", "aug"]);
  assert.deepEqual(past.map(x => x.id), ["past"]);
  const groups = groupByMonth(upcoming);
  assert.deepEqual(groups.map(g => [g.key, g.items.length, g.total]), [["2026-07", 2, 800], ["2026-08", 1, 800]]);
});
