/**
 * messageReplyGuard.js — Quale risposta si può mostrare/copiare in Messaggi (Fase 0)
 *
 * Il calendario è fonte di verità. Una risposta salvata in agent_decisions
 * (LLM o deterministica) è stata generata nel momento in cui è arrivato il
 * messaggio: se nel frattempo il calendario è cambiato, quel testo può dire
 * "disponibile" quando ora è occupato (o viceversa).
 *
 * Regole:
 *  1. Appartamento non riconosciuto (o non tra quelli dell'owner)
 *     → nessuna risposta, niente da copiare, warning.
 *  2. Contesto non calcolabile → nessuna risposta.
 *  3. Risposta salvata mostrata SOLO se coerente con il calendario attuale:
 *     stesso appartamento, stessa disponibilità, stesso tipo di decisione.
 *     Se non verificabile (snapshot assente) o incoerente → si usa la
 *     risposta deterministica ricalcolata ora sul calendario attuale.
 *
 * Funzione pura: nessun I/O.
 */

export const REPLY_BLOCK_REASONS = {
  apt_unrecognized: "Appartamento non riconosciuto: nessuna risposta generata. Verifica l'annuncio prima di rispondere.",
  context_error:    "Impossibile verificare il calendario per questo messaggio: nessuna risposta generata.",
};

export const REPLY_STALE_REASONS = {
  unverifiable:         "La risposta salvata non è verificabile sul calendario attuale",
  apt_mismatch:         "La risposta salvata riguardava un altro appartamento",
  availability_changed: "La disponibilità sul calendario è cambiata",
  decision_changed:     "La situazione sul calendario è cambiata",
};

/**
 * Motivi per cui la risposta salvata NON è coerente con il contesto attuale.
 * @returns {string[]} chiavi di REPLY_STALE_REASONS (vuoto = coerente)
 */
export function findStoredReplyInconsistencies(agentDecision, context, aptId) {
  const payload = agentDecision?.payload ?? {};
  const snap = payload.context_snapshot;
  if (!snap || typeof snap !== "object") return ["unverifiable"];

  const reasons = [];
  const storedApt = payload.apt_id_resolved ?? null;
  if (storedApt !== aptId) reasons.push("apt_mismatch");

  const currentAvail = context?.availability?.isAvailable;
  if (typeof snap.availability_status !== "boolean" || snap.availability_status !== currentAvail) {
    reasons.push("availability_changed");
  }

  const currentType = context?.decision?.type ?? null;
  if (snap.decision_type && snap.decision_type !== currentType) reasons.push("decision_changed");

  return reasons;
}

/**
 * @param {object} p
 * @param {string}   p.aptId          appartamento risolto per il messaggio
 * @param {object[]} p.realApts       appartamenti dell'owner (senza "all")
 * @param {object}   p.context        output di buildAgentContext (o null se errore)
 * @param {object}   [p.agentDecision] riga agent_decisions per il messaggio
 * @param {string}   [p.templateText] generateGuestReply(context) sul calendario attuale
 * @returns {{
 *   text: string|null,
 *   source: "stored"|"template"|null,
 *   blockedReason: string|null,   // chiave REPLY_BLOCK_REASONS
 *   staleReasons: string[],       // chiavi REPLY_STALE_REASONS (risposta salvata scartata)
 * }}
 */
export function selectSafeReply({ aptId, realApts = [], context, agentDecision = null, templateText = null } = {}) {
  const recognized = !!aptId && realApts.some(a => a.id === aptId);
  if (!recognized) return { text: null, source: null, blockedReason: "apt_unrecognized", staleReasons: [] };
  if (!context) return { text: null, source: null, blockedReason: "context_error", staleReasons: [] };

  const stored = agentDecision?.suggested_text || null;
  if (stored) {
    const staleReasons = findStoredReplyInconsistencies(agentDecision, context, aptId);
    if (staleReasons.length === 0) {
      return { text: stored, source: "stored", blockedReason: null, staleReasons: [] };
    }
    return { text: templateText || null, source: templateText ? "template" : null, blockedReason: null, staleReasons };
  }

  return { text: templateText || null, source: templateText ? "template" : null, blockedReason: null, staleReasons: [] };
}
