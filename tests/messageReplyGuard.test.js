/**
 * messageReplyGuard.test.js — Fase 0: Messaggi non mostra testo che
 * contraddice il calendario o riferito a un appartamento non riconosciuto.
 *
 * Usa il motore reale (buildAgentContext + generateGuestReply) con date
 * RELATIVE all'anno corrente (nessuna data fissa che scade).
 *
 * Run: node --test tests/messageReplyGuard.test.js
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { selectSafeReply, findStoredReplyInconsistencies } from "../src/utils/messageReplyGuard.js";
import { buildAgentContext } from "../src/utils/buildAgentContext.js";
import { generateGuestReply } from "../src/utils/generateGuestReply.js";

// Primo sabato di luglio dell'anno prossimo (sempre futuro, sempre sabato-sabato).
function firstSaturdayOfJulyNextYear() {
  const y = new Date().getUTCFullYear() + 1;
  const d = new Date(Date.UTC(y, 6, 1));
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}
const iso = (d) => d.toISOString().slice(0, 10);
const sat = firstSaturdayOfJulyNextYear();
const CHECKIN = iso(sat);
const CHECKOUT = iso(new Date(sat.getTime() + 7 * 86400000));

const apartments = [
  { id: "apt1", label: "Appartamento A" },
  { id: "apt2", label: "Appartamento B" },
];

function ctx(bookings, aptId = "apt1") {
  return buildAgentContext({
    rawText: `Buongiorno, disponibilità dal ${CHECKIN} al ${CHECKOUT} per 2 persone?`,
    rawMetadata: {},
    formData: { aptId, source: "subito", checkin: CHECKIN, checkout: CHECKOUT, guests: 2 },
    apartments,
    bookings,
    aptRules: [],
  });
}

function decisionFrom(context, text, aptId = "apt1") {
  return {
    id: "d1",
    inbox_id: "i1",
    suggested_text: text,
    payload: {
      llm_failed: false,
      apt_id_resolved: aptId,
      context_snapshot: {
        decision_type: context.decision.type,
        availability_status: context.availability.isAvailable,
      },
    },
  };
}

const busy = [{ id: "b1", apt: "apt1", checkin: CHECKIN, checkout: CHECKOUT, status: "confirmed" }];

test("appartamento non riconosciuto → nessun testo (né salvato né template)", () => {
  const c = ctx([], "");
  const r = selectSafeReply({
    aptId: "", realApts: apartments, context: c,
    agentDecision: { suggested_text: "È disponibile!", payload: {} },
    templateText: "qualcosa",
  });
  assert.equal(r.text, null);
  assert.equal(r.blockedReason, "apt_unrecognized");
});

test("apt_id di un altro owner (non tra i propri appartamenti) → bloccato", () => {
  const r = selectSafeReply({ aptId: "apt9", realApts: apartments, context: ctx([]), templateText: "x" });
  assert.equal(r.blockedReason, "apt_unrecognized");
  assert.equal(r.text, null);
});

test("contesto non calcolabile → bloccato", () => {
  const r = selectSafeReply({ aptId: "apt1", realApts: apartments, context: null, templateText: "x" });
  assert.equal(r.blockedReason, "context_error");
});

test("risposta salvata coerente col calendario → mostrata", () => {
  const c = ctx([]);
  const r = selectSafeReply({
    aptId: "apt1", realApts: apartments, context: c,
    agentDecision: decisionFrom(c, "Testo LLM: disponibile"),
    templateText: generateGuestReply(c),
  });
  assert.equal(r.source, "stored");
  assert.equal(r.text, "Testo LLM: disponibile");
});

test("CRITICO: salvata 'disponibile', ora il calendario è occupato → testo salvato NASCOSTO", () => {
  const atArrival = ctx([]);                  // al momento del messaggio: libero
  assert.equal(atArrival.availability.isAvailable, true);
  const now = ctx(busy);                      // oggi: occupato
  assert.equal(now.availability.isAvailable, false);

  const stored = decisionFrom(atArrival, "Ottima notizia, l'appartamento è disponibile!");
  const template = generateGuestReply(now);
  const r = selectSafeReply({ aptId: "apt1", realApts: apartments, context: now, agentDecision: stored, templateText: template });

  assert.notEqual(r.text, stored.suggested_text);
  assert.equal(r.source, "template");
  assert.equal(r.text, template);
  assert.ok(r.staleReasons.includes("availability_changed"));
});

test("risposta salvata per un altro appartamento → scartata", () => {
  const c = ctx([]);
  const r = selectSafeReply({
    aptId: "apt1", realApts: apartments, context: c,
    agentDecision: decisionFrom(c, "Testo per apt2", "apt2"),
    templateText: "T",
  });
  assert.equal(r.text, "T");
  assert.ok(r.staleReasons.includes("apt_mismatch"));
});

test("risposta salvata senza snapshot (non verificabile) → template", () => {
  const c = ctx([]);
  const r = selectSafeReply({
    aptId: "apt1", realApts: apartments, context: c,
    agentDecision: { suggested_text: "vecchio testo", payload: {} },
    templateText: "T",
  });
  assert.equal(r.text, "T");
  assert.deepEqual(findStoredReplyInconsistencies({ payload: {} }, c, "apt1"), ["unverifiable"]);
});

test("nessuna risposta salvata → template sul calendario attuale", () => {
  const c = ctx(busy);
  const t = generateGuestReply(c);
  const r = selectSafeReply({ aptId: "apt1", realApts: apartments, context: c, templateText: t });
  assert.equal(r.source, "template");
  assert.equal(r.text, t);
});
