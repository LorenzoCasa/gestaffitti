import { useState, useEffect, useCallback } from "react";
import { supabase } from "../supabaseClient";
import { selectActive, softDeleteRow, restoreRow } from "../utils/softDelete";

function fetchAgentTables() {
  return Promise.all([
    supabase.from("agent_inbox")     .select("*").order("created_at", { ascending: false }),
    supabase.from("agent_decisions") .select("*").order("created_at", { ascending: false }),
    selectActive(active => active(supabase.from("agent_apt_rules").select("*")).order("apt_id")),
  ]);
}

export default function useAgentData(user) {
  const [inbox,        setInbox]        = useState([]);
  const [decisions,    setDecisions]    = useState([]);
  const [aptRules,     setAptRules]     = useState([]);
  const [refreshing,   setRefreshing]   = useState(false);
  // user per cui il caricamento iniziale è completato: finché non coincide
  // con l'utente corrente, agentLoading è true (derivato, niente setState
  // sincrono dentro useEffect).
  const [loadedUser,   setLoadedUser]   = useState(null);
  const agentLoading = refreshing || (!!user && loadedUser !== user);

  // ── Load all agent tables ────────────────────────────────────────────────────
  const applyAgentData = useCallback(([{ data: ibData }, { data: dcData }, { data: arData }]) => {
    if (ibData) setInbox(ibData);
    if (dcData) setDecisions(dcData);
    if (arData) setAptRules(arData);
  }, []);

  // Ricarica manuale (API pubblica invariata)
  const loadAgentData = useCallback(async () => {
    if (!user) return;
    setRefreshing(true);
    applyAgentData(await fetchAgentTables());
    setRefreshing(false);
  }, [user, applyAgentData]);

  // Caricamento iniziale / cambio utente
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchAgentTables().then(results => {
      if (cancelled) return;
      applyAgentData(results);
      setLoadedUser(user);
    });
    return () => { cancelled = true; };
  }, [user, applyAgentData]);

  // ── agent_inbox ──────────────────────────────────────────────────────────────

  const addInboxMessage = async (payload) => {
    const { data, error } = await supabase
      .from("agent_inbox").insert(payload).select().single();
    if (error) { console.error("[agent_inbox] insert:", error.message); return null; }
    if (data) setInbox(prev => [data, ...prev]);
    return data;
  };

  const updateInboxStatus = async (id, status) => {
    const updated_at = new Date().toISOString();
    const { error } = await supabase
      .from("agent_inbox")
      .update({ status, updated_at })
      .eq("id", id);
    if (!error)
      setInbox(prev => prev.map(m => m.id === id ? { ...m, status, updated_at } : m));
  };

  // Marks all messages in a thread as replied in a single DB call.
  const markThreadReplied = async (ids) => {
    if (!ids?.length) return;
    const updated_at = new Date().toISOString();
    const { error } = await supabase
      .from("agent_inbox")
      .update({ status: "replied", updated_at })
      .in("id", ids);
    if (!error)
      setInbox(prev => prev.map(m =>
        ids.includes(m.id) ? { ...m, status: "replied", updated_at } : m
      ));
  };

  // ── agent_decisions ──────────────────────────────────────────────────────────

  const addDecision = async (inboxId, decision) => {
    const row = {
      inbox_id:       inboxId,
      decision_type:  decision.type,
      response_text:  decision.responseText  ?? null,
      suggested_text: decision.suggested_text ?? null,
      was_modified:   decision.was_modified   ?? false,
      payload:        decision.payload        ?? null,
      decision_score: decision.decision_score ?? null,
    };
    const { data, error } = await supabase
      .from("agent_decisions").insert(row).select().single();
    if (error) { console.error("[agent_decisions] insert:", error.message); return null; }
    if (data) setDecisions(prev => [data, ...prev]);
    return data;
  };

  // Approves a decision: sets approved_at, stores the final response text
  // and whether the owner modified it before sending.
  // All three fields exist in DB (sprint_a1 + sprint_b1_learning_fields).
  const approveDecision = async (id, { ownerNotes = null, finalText = null, wasModified = false } = {}) => {
    const approved_at = new Date().toISOString();
    const updates = { approved_at, was_modified: wasModified };
    if (ownerNotes !== null) updates.owner_notes = ownerNotes;
    if (finalText  !== null) updates.response_text = finalText;
    const { error } = await supabase
      .from("agent_decisions")
      .update(updates)
      .eq("id", id);
    if (!error)
      setDecisions(prev => prev.map(d =>
        d.id === id ? { ...d, ...updates } : d
      ));
  };

  // Marks the decision as sent (owner clicked "Segna gestito" after copying the reply).
  const markDecisionSent = async (id) => {
    if (!id) return;
    const sent_at = new Date().toISOString();
    const { error } = await supabase
      .from("agent_decisions")
      .update({ sent_at, outcome: "replied", outcome_updated_at: sent_at })
      .eq("id", id);
    if (!error)
      setDecisions(prev => prev.map(d =>
        d.id === id ? { ...d, sent_at, outcome: "replied", outcome_updated_at: sent_at } : d
      ));
  };

  // ── agent_apt_rules ──────────────────────────────────────────────────────────

  const upsertAptRule = async (aptId, source, ruleFields) => {
    const row = {
      apt_id: aptId,
      source,
      ...ruleFields,
      updated_at: new Date().toISOString(),
    };
    const { data: upserted, error } = await supabase
      .from("agent_apt_rules")
      .upsert(row, { onConflict: "apt_id,source" })
      .select()
      .single();
    if (error) { console.error("[agent_apt_rules] upsert:", error.message); return null; }
    // Se la regola (apt_id, source) era stata eliminata (soft delete), la riattiva.
    let data = upserted;
    if (upserted?.deleted_at) {
      const restored = await restoreRow(supabase, "agent_apt_rules", upserted.id);
      if (!restored.ok) { console.error("[agent_apt_rules] restore:", restored.error.message); return null; }
      data = restored.row;
    }
    if (data)
      setAptRules(prev => {
        const exists = prev.some(r => r.apt_id === aptId && r.source === source);
        return exists
          ? prev.map(r => (r.apt_id === aptId && r.source === source) ? data : r)
          : [...prev, data];
      });
    return data;
  };

  // Soft delete (Fase 0): mai DELETE fisico; esito verificato.
  const deleteAptRule = async (id) => {
    const result = await softDeleteRow(supabase, "agent_apt_rules", id);
    if (result.ok) setAptRules(prev => prev.filter(r => r.id !== id));
    return result;
  };

  // ── Public API ───────────────────────────────────────────────────────────────
  return {
    agentLoading,
    inbox,
    decisions,
    aptRules,
    loadAgentData,
    addInboxMessage,
    updateInboxStatus,
    markThreadReplied,
    markDecisionSent,
    addDecision,
    approveDecision,
    upsertAptRule,
    deleteAptRule,
  };
}
