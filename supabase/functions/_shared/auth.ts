// ═══════════════════════════════════════════════════════════════════════════
//  _shared/auth.ts — Autenticazione/autorizzazione chiamanti Edge Functions
//
//  Due modelli di chiamante:
//
//  1. WEBHOOK (server-to-server: Make → agent-webhook, DB Webhook → llm-reply-generator)
//     Header: Authorization: Bearer <WEBHOOK_SECRET>
//     → verifyWebhookSecret()
//
//  2. UTENTE APP (frontend → manager-agent-brain)
//     Header: Authorization: Bearer <access_token JWT della sessione Supabase>
//     La chiave pubblica anon NON basta: è un JWT valido ma senza utente.
//     → authenticateOwner(): verifica il JWT con Supabase Auth (getUser) e
//       controlla che il profilo abbia role = 'owner'.
//
//  Le funzioni pure (estrazione token, confronto a tempo costante, check
//  claims) sono testate in Node: supabase/functions/_shared/test-auth.mjs
// ═══════════════════════════════════════════════════════════════════════════

/** Estrae il token da "Authorization: Bearer <token>". null se assente/malformato. */
export function extractBearerToken(authHeader: string | null | undefined): string | null {
  if (!authHeader || typeof authHeader !== "string") return null;
  const m = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = m ? m[1].trim() : "";
  return token.length > 0 ? token : null;
}

/** Confronto stringhe a tempo costante (evita timing attack sul secret). */
export function timingSafeEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  // Confronta sempre su max length per non rivelare la lunghezza tramite timing.
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

export type WebhookAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 500; error: string };

/** Verifica il secret statico del webhook. secret vuoto/assente → 500 (misconfiguration). */
export function verifyWebhookSecret(
  authHeader: string | null | undefined,
  secret: string | null | undefined,
): WebhookAuthResult {
  if (!secret) return { ok: false, status: 500, error: "Server misconfiguration" };
  const token = extractBearerToken(authHeader);
  if (!token || !timingSafeEqual(token, secret)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}

/**
 * Decodifica (SENZA verificare la firma) il payload di un JWT.
 * Usato solo come pre-filtro economico: la verifica vera è getUser() lato Auth.
 */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = atob(padded);
    const payload = JSON.parse(json);
    return payload && typeof payload === "object" ? payload : null;
  } catch {
    return null;
  }
}

/**
 * Pre-filtro: il token deve essere un access token di un utente loggato
 * (role "authenticated" + sub presente). La chiave anon ha role "anon" e
 * nessun sub → rifiutata senza nemmeno chiamare Supabase Auth.
 */
export function looksLikeUserAccessToken(token: string | null): boolean {
  if (!token) return false;
  const p = decodeJwtPayload(token);
  if (!p) return false;
  return p.role === "authenticated" && typeof p.sub === "string" && p.sub.length > 0;
}

export type OwnerAuthResult =
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 403 | 500; error: string };

/**
 * Verifica che il chiamante sia un utente autenticato con ruolo 'owner'.
 *
 * - getUser(jwt): Supabase Auth valida firma e scadenza del token.
 * - profiles.role letto con il JWT dell'utente (soggetto a RLS: l'utente
 *   legge solo il proprio profilo, come fa già il frontend).
 *
 * createClientFn è iniettato per non importare supabase-js da esm.sh qui
 * (il modulo resta importabile/testabile in Node).
 */
export async function authenticateOwner(
  req: Request,
  opts: {
    supabaseUrl: string | undefined;
    anonKey: string | undefined;
    // deno-lint-ignore no-explicit-any
    createClientFn: (url: string, key: string, options?: any) => any;
  },
): Promise<OwnerAuthResult> {
  const { supabaseUrl, anonKey, createClientFn } = opts;
  if (!supabaseUrl || !anonKey) {
    return { ok: false, status: 500, error: "Server misconfiguration" };
  }

  const token = extractBearerToken(req.headers.get("Authorization"));
  if (!token || !looksLikeUserAccessToken(token)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const client = createClientFn(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: userData, error: userErr } = await client.auth.getUser(token);
  const userId: string | undefined = userData?.user?.id;
  if (userErr || !userId) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const { data: profile, error: profErr } = await client
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (profErr || !profile || profile.role !== "owner") {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  return { ok: true, userId };
}
