/**
 * bookingValidation.test.js — Fase 0: date valide e sovrapposizioni
 * Run: node --test tests/bookingValidation.test.js
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  isValidIsoDate,
  validateBookingDates,
  findOverlappingBookings,
  validateBookingForSave,
} from "../src/utils/bookingValidation.js";

const existing = [
  { id: "b1", apt: "apt1", guest: "Rossi",   checkin: "2030-07-06", checkout: "2030-07-13", status: "confirmed" },
  { id: "b2", apt: "apt1", guest: "Bianchi", checkin: "2030-07-20", checkout: "2030-07-27", status: "cancelled" },
  { id: "b3", apt: "apt2", guest: "Verdi",   checkin: "2030-07-06", checkout: "2030-07-13", status: "confirmed" },
  { id: "b4", apt: "apt1", guest: "Neri",    checkin: "2030-08-03", checkout: "2030-08-10", status: "confirmed", deleted_at: "2030-01-01T00:00:00Z" },
  { id: "b5", apt: "apt1", guest: "Gialli",  checkin: "2030-08-17", checkout: "2030-08-24", status: "manual_block" },
];

test("isValidIsoDate", () => {
  assert.equal(isValidIsoDate("2030-07-06"), true);
  assert.equal(isValidIsoDate("2030-02-30"), false);
  assert.equal(isValidIsoDate("06/07/2030"), false);
  assert.equal(isValidIsoDate(""), false);
  assert.equal(isValidIsoDate(undefined), false);
});

test("validateBookingDates: checkout deve essere dopo checkin", () => {
  assert.equal(validateBookingDates({ checkin: "2030-07-06", checkout: "2030-07-13" }).ok, true);
  assert.equal(validateBookingDates({ checkin: "2030-07-13", checkout: "2030-07-06" }).ok, false);
  assert.equal(validateBookingDates({ checkin: "2030-07-06", checkout: "2030-07-06" }).ok, false);
  assert.equal(validateBookingDates({ checkin: "2030-07-06" }).ok, false);
  assert.equal(validateBookingDates({ checkin: "2030-02-30", checkout: "2030-03-05" }).ok, false);
  assert.equal(validateBookingDates({ checkin: "2030-01-01", checkout: "2031-06-01" }).ok, false, "soggiorno > 366 notti");
});

test("overlap: stesso apt, date sovrapposte → conflitto", () => {
  const c = findOverlappingBookings({ apt: "apt1", checkin: "2030-07-10", checkout: "2030-07-17", status: "confirmed" }, existing);
  assert.deepEqual(c.map(b => b.id), ["b1"]);
});

test("overlap: sabato-sabato contigui NON sono sovrapposti", () => {
  assert.equal(findOverlappingBookings({ apt: "apt1", checkin: "2030-07-13", checkout: "2030-07-20" }, existing).length, 0);
  assert.equal(findOverlappingBookings({ apt: "apt1", checkin: "2030-06-29", checkout: "2030-07-06" }, existing).length, 0);
});

test("overlap: altro appartamento, cancellate ed eliminate (soft delete) ignorate", () => {
  assert.equal(findOverlappingBookings({ apt: "apt2", checkin: "2030-07-20", checkout: "2030-07-27" }, existing).length, 0);
  assert.equal(findOverlappingBookings({ apt: "apt1", checkin: "2030-07-20", checkout: "2030-07-27" }, existing).length, 0, "b2 cancelled");
  assert.equal(findOverlappingBookings({ apt: "apt1", checkin: "2030-08-03", checkout: "2030-08-10" }, existing).length, 0, "b4 deleted_at");
});

test("overlap: manual_block blocca il calendario", () => {
  assert.equal(findOverlappingBookings({ apt: "apt1", checkin: "2030-08-20", checkout: "2030-08-27" }, existing).length, 1);
});

test("overlap: modifica della stessa prenotazione esclusa (excludeId)", () => {
  assert.equal(findOverlappingBookings({ apt: "apt1", checkin: "2030-07-06", checkout: "2030-07-14" }, existing, "b1").length, 0);
});

test("overlap: prenotazione candidata cancelled/draft non viene bloccata", () => {
  assert.equal(findOverlappingBookings({ apt: "apt1", checkin: "2030-07-06", checkout: "2030-07-13", status: "cancelled" }, existing).length, 0);
});

test("overlap: contenimento totale", () => {
  assert.equal(findOverlappingBookings({ apt: "apt1", checkin: "2030-07-01", checkout: "2030-07-31" }, existing).length, 1);
  assert.equal(findOverlappingBookings({ apt: "apt1", checkin: "2030-07-08", checkout: "2030-07-09" }, existing).length, 1);
});

test("validateBookingForSave: messaggio leggibile con l'ospite in conflitto", () => {
  const r = validateBookingForSave({ apt: "apt1", checkin: "2030-07-10", checkout: "2030-07-17", status: "confirmed" }, existing);
  assert.equal(r.ok, false);
  assert.match(r.error, /Rossi/);
  assert.match(r.error, /2030-07-06 → 2030-07-13/);
  assert.equal(validateBookingForSave({ apt: "apt1", checkin: "2030-09-07", checkout: "2030-09-14" }, existing).ok, true);
  assert.equal(validateBookingForSave({ checkin: "2030-09-07", checkout: "2030-09-14" }, existing).ok, false, "apt obbligatorio");
});
