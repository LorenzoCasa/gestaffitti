/**
 * softDelete.js — Soft delete per tabelle Supabase (Fase 0)
 *
 * Principio: l'app NON cancella mai fisicamente un record.
 * "Eliminare" = impostare deleted_at; il record resta nel DB ed è recuperabile.
 * Le viste normali leggono solo le righe con deleted_at IS NULL.
 *
 * Migration: supabase/migrations/fase0_soft_delete.sql (da applicare manualmente).
 * Se la colonna deleted_at non esiste ancora:
 *   - le letture ripiegano sulla query senza filtro (nessuna riga può essere
 *     soft-deleted senza colonna, quindi il risultato è corretto);
 *   - le eliminazioni vengono RIFIUTATE con un messaggio chiaro
 *     (mai fallback su DELETE fisico).
 *
 * Nessuna dipendenza: riceve il client supabase dal chiamante (testabile con fake).
 */

export const SOFT_DELETE_COLUMN = "deleted_at";

/** true se l'errore PostgREST indica che la colonna deleted_at non esiste. */
export function isMissingDeletedAtColumn(error) {
  if (!error) return false;
  if (error.code === "42703") return true; // undefined_column
  const msg = String(error.message ?? "");
  return msg.includes(SOFT_DELETE_COLUMN) && /does not exist|could not find|schema cache/i.test(msg);
}

/**
 * Esegue una SELECT limitata alle righe attive.
 * buildQuery(applyActiveFilter) deve restituire la query; applyActiveFilter(q)
 * aggiunge il filtro deleted_at IS NULL.
 *
 *   selectActive(f => f(supabase.from("bookings").select("*")).order("checkin"))
 */
export async function selectActive(buildQuery) {
  const res = await buildQuery((q) => q.is(SOFT_DELETE_COLUMN, null));
  if (res?.error && isMissingDeletedAtColumn(res.error)) {
    console.warn(`[softDelete] colonna ${SOFT_DELETE_COLUMN} assente: migration fase0_soft_delete non applicata — lettura senza filtro`);
    return await buildQuery((q) => q);
  }
  return res;
}

const MIGRATION_MISSING_MSG =
  "Eliminazione non disponibile: il database non è ancora aggiornato (migration soft delete mancante). Nessun dato è stato modificato.";

/**
 * Marca un record come eliminato e VERIFICA che l'aggiornamento sia avvenuto
 * (RLS può far "riuscire" un update su 0 righe senza errore).
 * @returns {Promise<{ok: true, deletedAt: string} | {ok: false, error: {message: string}}>}
 */
export async function softDeleteRow(supabase, table, id, now = new Date()) {
  if (!id) return { ok: false, error: { message: "ID mancante" } };
  const deletedAt = now.toISOString();
  const { data, error } = await supabase
    .from(table)
    .update({ [SOFT_DELETE_COLUMN]: deletedAt })
    .eq("id", id)
    .is(SOFT_DELETE_COLUMN, null)
    .select("id");
  if (error) {
    if (isMissingDeletedAtColumn(error)) return { ok: false, error: { message: MIGRATION_MISSING_MSG } };
    return { ok: false, error: { message: error.message ?? "Errore sconosciuto" } };
  }
  if (!Array.isArray(data) || data.length !== 1) {
    return { ok: false, error: { message: "Il record non è stato eliminato (non trovato, già eliminato o permessi insufficienti)." } };
  }
  return { ok: true, deletedAt };
}

/**
 * Recupera un record eliminato (deleted_at → NULL) e verifica l'esito.
 * @returns {Promise<{ok: true, row: object} | {ok: false, error: {message: string}}>}
 */
export async function restoreRow(supabase, table, id) {
  if (!id) return { ok: false, error: { message: "ID mancante" } };
  const { data, error } = await supabase
    .from(table)
    .update({ [SOFT_DELETE_COLUMN]: null })
    .eq("id", id)
    .not(SOFT_DELETE_COLUMN, "is", null)
    .select();
  if (error) {
    if (isMissingDeletedAtColumn(error)) return { ok: false, error: { message: MIGRATION_MISSING_MSG } };
    return { ok: false, error: { message: error.message ?? "Errore sconosciuto" } };
  }
  if (!Array.isArray(data) || data.length !== 1) {
    return { ok: false, error: { message: "Il record non è stato recuperato (non trovato o non eliminato)." } };
  }
  return { ok: true, row: data[0] };
}

/** Righe eliminate (per recupero). Lista vuota se la migration non è applicata. */
export async function selectDeleted(supabase, table, columns = "*") {
  const res = await supabase
    .from(table)
    .select(columns)
    .not(SOFT_DELETE_COLUMN, "is", null)
    .order(SOFT_DELETE_COLUMN, { ascending: false });
  if (res.error && isMissingDeletedAtColumn(res.error)) return { data: [], error: null };
  return res;
}
