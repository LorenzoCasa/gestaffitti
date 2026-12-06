/**
 * edgeFunctionGuards.test.js — Fase 0: guard statici sulle Edge Functions
 *
 * Legge il sorgente di ogni supabase/functions/<nome>/index.ts e verifica
 * invarianti di sicurezza che non devono MAI regredire:
 *
 *   G1  ogni Edge Function autentica il chiamante (webhook secret o owner JWT)
 *   G2  l'autenticazione avviene PRIMA di leggere il body / chiamare Anthropic / il DB
 *   G3  nessuna funzione confronta il secret con === / !== (usare _shared/auth.ts)
 *   G4  le funzioni con service_role che leggono dati multi-tenant filtrano per owner
 *   H13-EDGE  nessun dato identificativo dell'host (città, nome, UUID owner,
 *       location) è hardcoded nelle Edge Functions: deve stare solo in
 *       _shared/hostConfig.ts (estensione del guard H13 di test-hostConfig.mjs)
 *
 * Una nuova Edge Function senza auth fa fallire questo test (e quindi la CI).
 *
 * Run: node --test tests/edgeFunctionGuards.test.js
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const FN_DIR = path.join(ROOT, "supabase", "functions");

const functions = fs.readdirSync(FN_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith("_"))
  .map((d) => ({ name: d.name, file: path.join(FN_DIR, d.name, "index.ts") }))
  .filter((f) => fs.existsSync(f.file))
  .map((f) => ({ ...f, src: fs.readFileSync(f.file, "utf8") }));

/** Rimuove i commenti (// e /* *\/) per non contare testo documentale. */
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

/** Corpo del handler principale (da Deno.serve( / serve( in poi). */
function handlerBody(src) {
  const code = stripComments(src);
  const idx = code.search(/\b(?:Deno\.)?serve\s*\(/);
  return idx >= 0 ? code.slice(idx) : "";
}

const AUTH_CALL = /\b(verifyWebhookSecret|authenticateOwner)\s*\(/;

test("ci sono Edge Functions da verificare", () => {
  assert.ok(functions.length >= 3, `trovate solo ${functions.length} funzioni`);
});

for (const fn of functions) {
  test(`G1 ${fn.name}: autentica il chiamante tramite _shared/auth.ts`, () => {
    const body = handlerBody(fn.src);
    assert.ok(body, "handler serve() non trovato");
    assert.match(fn.src, /from\s+["']\.\.\/_shared\/auth\.ts["']/, "manca import da _shared/auth.ts");
    assert.match(body, AUTH_CALL, "il handler non chiama verifyWebhookSecret/authenticateOwner");
  });

  test(`G2 ${fn.name}: auth prima di body, DB e Anthropic`, () => {
    const body = handlerBody(fn.src);
    const authIdx = body.search(AUTH_CALL);
    assert.ok(authIdx >= 0);
    const sensitive = [
      ["lettura body", /req\.(json|text|formData|arrayBuffer)\s*\(/],
      ["chiamata Anthropic", /\bcallAnthrop\w*\s*\(/],
      ["query DB", /\.from\(\s*["']/],
      ["createClient service_role", /createClient\(\s*supabaseUrl\s*,\s*serviceRoleKey/],
    ];
    for (const [label, re] of sensitive) {
      const i = body.search(re);
      if (i >= 0) assert.ok(authIdx < i, `${label} avviene prima dell'autenticazione`);
    }
  });

  test(`G3 ${fn.name}: nessun confronto diretto del secret`, () => {
    const code = stripComments(fn.src);
    assert.doesNotMatch(code, /token\s*[!=]==\s*webhookSecret|webhookSecret\s*[!=]==\s*token/);
  });

  test(`H13-EDGE ${fn.name}: nessun dato host hardcoded (solo via EDGE_HOST_IDENTITY)`, () => {
    const code = stripComments(fn.src);
    const forbidden = [
      /Senigallia/i,
      /Spiaggia di Velluto/i,
      /Casavecchia/i,
      /\bMarche\b/,
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, // UUID owner
    ];
    for (const re of forbidden) {
      assert.doesNotMatch(code, re, `trovato ${re} hardcoded in ${fn.name}/index.ts`);
    }
  });
}

test("G4 llm-reply-generator: letture multi-tenant filtrate per owner", () => {
  const fn = functions.find((f) => f.name === "llm-reply-generator");
  assert.ok(fn, "llm-reply-generator non trovata");
  const code = stripComments(fn.src);
  // apartments → solo dell'owner del messaggio
  assert.match(code, /from\(\s*["']apartments["']\s*\)[\s\S]{0,120}\.eq\(\s*["']owner_id["']\s*,\s*ownerId\s*\)/);
  // bookings → solo appartamenti dell'owner
  assert.match(code, /from\(\s*["']bookings["']\s*\)[\s\S]{0,120}\.in\(\s*["']apt["']\s*,\s*aptIds\s*\)/);
  // agent_apt_rules → solo appartamenti dell'owner
  assert.match(code, /from\(\s*["']agent_apt_rules["']\s*\)[\s\S]{0,60}\.in\(\s*["']apt_id["']\s*,\s*ownerAptIds\s*\)/);
  // owner_id letto dal DB (agent_inbox), non dal payload
  assert.match(code, /from\(\s*["']agent_inbox["']\s*\)\s*\.select\(\s*["']owner_id["']\s*\)/);
  // nessuna lettura non filtrata
  assert.doesNotMatch(code, /from\(\s*["']bookings["']\s*\)\.select\([^)]*\)\s*,/, "lettura bookings senza filtro owner");
  assert.doesNotMatch(code, /from\(\s*["']agent_apt_rules["']\s*\)\.select\(\s*["']\*["']\s*\)\s*,/, "lettura regole senza filtro owner");
});

test("H13-EDGE _shared/hostConfig.ts è l'unico punto con l'identità host", () => {
  const shared = fs.readFileSync(path.join(FN_DIR, "_shared", "hostConfig.ts"), "utf8");
  assert.match(shared, /EDGE_HOST_IDENTITY/);
  assert.match(shared, /ownerUUID/);
});
