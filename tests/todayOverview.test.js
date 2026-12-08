/**
 * todayOverview.test.js — dati della schermata "Oggi"
 * Run: node --test tests/todayOverview.test.js
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTodayOverview, monthOccupancy, localIsoDate, addDays } from "../src/utils/todayOverview.js";

const TODAY = "2026-07-11";
const b = (id, apt, checkin, checkout, extra = {}) => ({ id, apt, guest: id, checkin, checkout, price: 800, deposit: 0, depositPaid: false, cleaning: false, checkinDone: false, status: "confirmed", ...extra });

test("arrivi, partenze, presenti e prossimi arrivi", () => {
  const o = buildTodayOverview({
    today: TODAY, aptIds: ["apt1", "apt2"],
    bookings: [
      b("arr", "apt1", TODAY, "2026-07-18"),
      b("dep", "apt2", "2026-07-04", TODAY),
      b("in", "apt2", "2026-07-10", "2026-07-17"),
      b("next", "apt1", "2026-07-18", "2026-07-25"),
      b("far", "apt1", "2026-08-01", "2026-08-08"),
    ],
  });
  assert.deepEqual(o.arrivals.map(x => x.id), ["arr"]);
  assert.deepEqual(o.departures.map(x => x.id), ["dep"]);
  assert.deepEqual(o.inHouse.map(x => x.id), ["in"]);
  assert.deepEqual(o.upcoming.map(x => x.id), ["next"]);
});

test("blocchi manuali e prenotazioni non bloccanti sono esclusi", () => {
  const o = buildTodayOverview({
    today: TODAY, aptIds: ["apt1"],
    bookings: [
      b("block", "apt1", TODAY, "2026-07-18", { status: "manual_block" }),
      b("cancel", "apt1", TODAY, "2026-07-18", { status: "cancelled" }),
    ],
  });
  assert.equal(o.arrivals.length, 0);
  assert.equal(o.occupancy.nights, 0);
});

test("pulizie: uscite fino a oggi non ancora pulite, finestra di 30 giorni", () => {
  const o = buildTodayOverview({
    today: TODAY, aptIds: ["apt1"],
    bookings: [
      b("todo", "apt1", "2026-07-04", TODAY),
      b("done", "apt1", "2026-06-27", "2026-07-04", { cleaning: true }),
      b("old", "apt1", "2026-05-01", "2026-05-08"),
      b("future", "apt1", TODAY, "2026-07-18"),
    ],
  });
  assert.deepEqual(o.cleanings.map(x => x.id), ["todo"]);
});

test("da incassare: somma caparre non ricevute", () => {
  const o = buildTodayOverview({
    today: TODAY, aptIds: ["apt1"],
    bookings: [
      b("a", "apt1", "2026-08-01", "2026-08-08", { deposit: 300 }),
      b("b", "apt1", "2026-08-08", "2026-08-15", { deposit: "250" }),
      b("paid", "apt1", "2026-08-15", "2026-08-22", { deposit: 300, depositPaid: true }),
      b("zero", "apt1", "2026-08-22", "2026-08-29"),
    ],
  });
  assert.equal(o.toCollect.amount, 550);
  assert.equal(o.toCollect.count, 2);
});

test("messaggi da rispondere = conversazioni con messaggi nuovi", () => {
  const o = buildTodayOverview({
    today: TODAY, aptIds: [],
    inbox: [
      { id: "1", source_thread_id: "t1", status: "new", created_at: "2026-07-10T10:00:00Z" },
      { id: "2", source_thread_id: "t1", status: "new", created_at: "2026-07-10T11:00:00Z" },
      { id: "3", source_thread_id: "t2", status: "replied", created_at: "2026-07-09T10:00:00Z" },
      { id: "4", source_thread_id: null, status: "processing", created_at: "2026-07-08T10:00:00Z" },
    ],
  });
  assert.equal(o.toReply.count, 2);
});

test("occupazione del mese, tagliata ai confini del mese", () => {
  // luglio 2026: 31 giorni × 2 appartamenti = 62 notti
  const occ = monthOccupancy([
    b("x", "apt1", "2026-06-27", "2026-07-04"), // 3 notti in luglio
    b("y", "apt2", "2026-07-25", "2026-08-01"), // 7 notti
    b("z", "apt3", "2026-07-01", "2026-07-08"), // appartamento non considerato
  ], ["apt1", "apt2"], TODAY);
  assert.equal(occ.capacity, 62);
  assert.equal(occ.nights, 10);
  assert.equal(occ.pct, 16);
  assert.equal(monthOccupancy([], [], TODAY).pct, null);
});

test("helper date", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(localIsoDate(new Date(2026, 0, 5)), "2026-01-05");
});
