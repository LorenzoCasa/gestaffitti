/**
 * edgeAuth.test.js — Fase 0: autenticazione chiamanti Edge Functions
 *
 * Testa supabase/functions/_shared/auth.ts in Node (type stripping, Node >= 22.18).
 * Supabase è simulato tramite createClientFn iniettato: nessuna chiamata di rete.
 *
 * Run: node --test tests/edgeAuth.test.js
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  extractBearerToken,
  timingSafeEqual,
  verifyWebhookSecret,
  decodeJwtPayload,
  looksLikeUserAccessToken,
  authenticateOwner,
} from "../supabase/functions/_shared/auth.ts";

// ── Helpers ──────────────────────────────────────────────────────────────────

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}
function fakeJwt(payload) {
  return `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(payload)}.signature`;
}
const ANON_KEY = fakeJwt({ iss: "supabase", role: "anon", ref: "proj" });
const USER_JWT = fakeJwt({ role: "authenticated", sub: "user-owner", exp: 9999999999 });
const CLEANER_JWT = fakeJwt({ role: "authenticated", sub: "user-cleaner", exp: 9999999999 });

function req(authHeader) {
  const headers = new Headers();
  if (authHeader !== undefined) headers.set("Authorization", authHeader);
  return new Request("https://example.test/functions/v1/x", { method: "POST", headers });
}

/** Finto supabase-js: getUser valida solo i token in `validUsers`, profiles da `roles`. */
function fakeCreateClient({ validUsers = {}, roles = {}, calls = [] } = {}) {
  return (url, key, options) => {
    calls.push({ url, key, options });
    return {
      auth: {
        getUser: async (token) => {
          const id = validUsers[token];
          return id
            ? { data: { user: { id } }, error: null }
            : { data: { user: null }, error: { message: "invalid JWT" } };
        },
      },
      from: (table) => {
        assert.equal(table, "profiles");
        let id = null;
        const q = {
          select: () => q,
          eq: (_col, v) => { id = v; return q; },
          maybeSingle: async () => ({
            data: roles[id] ? { role: roles[id] } : null,
            error: null,
          }),
        };
        return q;
      },
    };
  };
}

const ENV = { supabaseUrl: "https://proj.supabase.co", anonKey: ANON_KEY };

// ── extractBearerToken ───────────────────────────────────────────────────────

test("extractBearerToken: header valido", () => {
  assert.equal(extractBearerToken("Bearer abc.def"), "abc.def");
  assert.equal(extractBearerToken("bearer   xyz"), "xyz");
});

test("extractBearerToken: assente o malformato → null", () => {
  assert.equal(extractBearerToken(null), null);
  assert.equal(extractBearerToken(""), null);
  assert.equal(extractBearerToken("Bearer "), null);
  assert.equal(extractBearerToken("Basic abc"), null);
  assert.equal(extractBearerToken("abc"), null);
});

// ── timingSafeEqual / verifyWebhookSecret ────────────────────────────────────

test("timingSafeEqual", () => {
  assert.equal(timingSafeEqual("secret", "secret"), true);
  assert.equal(timingSafeEqual("secret", "secreT"), false);
  assert.equal(timingSafeEqual("secret", "secret2"), false);
  assert.equal(timingSafeEqual("", "x"), false);
});

test("verifyWebhookSecret: secret corretto → ok", () => {
  assert.deepEqual(verifyWebhookSecret("Bearer s3cr3t", "s3cr3t"), { ok: true });
});

test("verifyWebhookSecret: secret errato/assente → 401", () => {
  assert.equal(verifyWebhookSecret("Bearer wrong", "s3cr3t").status, 401);
  assert.equal(verifyWebhookSecret(null, "s3cr3t").status, 401);
  assert.equal(verifyWebhookSecret(`Bearer ${ANON_KEY}`, "s3cr3t").status, 401);
});

test("verifyWebhookSecret: WEBHOOK_SECRET non configurato → 500 (mai aperto)", () => {
  assert.equal(verifyWebhookSecret("Bearer ", "").status, 500);
  assert.equal(verifyWebhookSecret("Bearer x", undefined).status, 500);
});

// ── JWT pre-filter ───────────────────────────────────────────────────────────

test("decodeJwtPayload / looksLikeUserAccessToken", () => {
  assert.equal(decodeJwtPayload(USER_JWT).sub, "user-owner");
  assert.equal(decodeJwtPayload("not-a-jwt"), null);
  assert.equal(looksLikeUserAccessToken(USER_JWT), true);
  assert.equal(looksLikeUserAccessToken(ANON_KEY), false, "la chiave anon non è un utente");
  assert.equal(looksLikeUserAccessToken(null), false);
});

// ── authenticateOwner ────────────────────────────────────────────────────────

test("authenticateOwner: nessun header → 401, Supabase non interrogato", async () => {
  const calls = [];
  const r = await authenticateOwner(req(undefined), { ...ENV, createClientFn: fakeCreateClient({ calls }) });
  assert.deepEqual(r, { ok: false, status: 401, error: "Unauthorized" });
  assert.equal(calls.length, 0);
});

test("authenticateOwner: sola chiave anon → 401 (caso critico dell'audit)", async () => {
  const calls = [];
  const r = await authenticateOwner(req(`Bearer ${ANON_KEY}`), { ...ENV, createClientFn: fakeCreateClient({ calls }) });
  assert.equal(r.ok, false);
  assert.equal(r.status, 401);
  assert.equal(calls.length, 0);
});

test("authenticateOwner: JWT con firma non valida/scaduto → 401", async () => {
  const r = await authenticateOwner(req(`Bearer ${USER_JWT}`), {
    ...ENV, createClientFn: fakeCreateClient({ validUsers: {} }),
  });
  assert.equal(r.status, 401);
});

test("authenticateOwner: utente valido ma ruolo cleaner → 403", async () => {
  const r = await authenticateOwner(req(`Bearer ${CLEANER_JWT}`), {
    ...ENV,
    createClientFn: fakeCreateClient({ validUsers: { [CLEANER_JWT]: "user-cleaner" }, roles: { "user-cleaner": "cleaner" } }),
  });
  assert.equal(r.status, 403);
});

test("authenticateOwner: utente senza profilo → 403", async () => {
  const r = await authenticateOwner(req(`Bearer ${USER_JWT}`), {
    ...ENV,
    createClientFn: fakeCreateClient({ validUsers: { [USER_JWT]: "user-owner" }, roles: {} }),
  });
  assert.equal(r.status, 403);
});

test("authenticateOwner: owner valido → ok con userId; client creato con JWT utente", async () => {
  const calls = [];
  const r = await authenticateOwner(req(`Bearer ${USER_JWT}`), {
    ...ENV,
    createClientFn: fakeCreateClient({ validUsers: { [USER_JWT]: "user-owner" }, roles: { "user-owner": "owner" }, calls }),
  });
  assert.deepEqual(r, { ok: true, userId: "user-owner" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.global.headers.Authorization, `Bearer ${USER_JWT}`);
});

test("authenticateOwner: env mancante → 500", async () => {
  const r = await authenticateOwner(req(`Bearer ${USER_JWT}`), {
    supabaseUrl: undefined, anonKey: ANON_KEY, createClientFn: fakeCreateClient(),
  });
  assert.equal(r.status, 500);
});
