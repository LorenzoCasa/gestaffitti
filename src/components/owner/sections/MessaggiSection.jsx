import { useState } from "react";
import { stripHtml, looksLikeHtml, extractSubitoLink, extractGuestName } from "../../../utils/stripHtml";
import { resolveListingFromTitle, extractListingTitle } from "../../../utils/agentListingResolver";
import { buildAgentContext } from "../../../utils/buildAgentContext";
import { generateGuestReply } from "../../../utils/generateGuestReply";
import { groupInboxByThread } from "../../../utils/groupInboxByThread";
import { selectSafeReply, REPLY_BLOCK_REASONS, REPLY_STALE_REASONS } from "../../../utils/messageReplyGuard";
import { Segmented, Empty, Button, StatusPill, AptDot } from "../../ui";

const STATUS_LABELS = {
  new: "Nuova", processing: "In analisi", replied: "Gestita",
  booked: "Prenotata", rejected: "Rifiutata", ignored: "Ignorata",
};
const STATUS_TONE = {
  new: "accent", processing: "neutral", replied: "ok",
  booked: "ok", rejected: "danger", ignored: "neutral",
};
const SOURCE_LABELS = {
  subito: "Subito", email: "Email", whatsapp: "WhatsApp",
  airbnb: "Airbnb", booking: "Booking", altro: "Altro",
};
const DECISION_LABELS = {
  available: "Disponibile", unavailable: "Non disponibile", has_alternatives: "Alternative",
  outside_rules: "Fuori regola", full_month: "Mese intero", needs_info: "Info mancanti",
  price_negotiation: "Negoziazione", manual_review: "Revisione",
};
const DECISION_TONE = {
  available: "ok", unavailable: "danger", has_alternatives: "accent",
  outside_rules: "pending", full_month: "accent", needs_info: "neutral",
  price_negotiation: "accent", manual_review: "neutral",
};

function fmtDatetime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("it-IT", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}
function fmtShortDate(iso) {
  if (!iso) return null;
  const months = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
  const [, m, d] = iso.split("-");
  return parseInt(d) + " " + months[parseInt(m) - 1];
}

function HistoryMessageRow({ msg }) {
  const [expanded, setExpanded] = useState(false);
  const cleanText = looksLikeHtml(msg.raw_text) ? stripHtml(msg.raw_text) : (msg.raw_text ?? "");
  const preview = cleanText.length > 100 ? cleanText.slice(0, 100) + "…" : cleanText;
  return (
    <div className="ga-history__msg">
      <div className="ga-history__msg-head">
        <StatusPill tone={STATUS_TONE[msg.status] ?? "neutral"}>{STATUS_LABELS[msg.status] ?? msg.status}</StatusPill>
        <span className="ga-card__time">{fmtDatetime(msg.created_at)}</span>
      </div>
      <div
        className="ga-history__text"
        style={{ cursor: cleanText.length > 100 ? "pointer" : "default" }}
        onClick={() => cleanText.length > 100 && setExpanded(e => !e)}
      >
        {expanded ? cleanText : preview}
      </div>
    </div>
  );
}

function ConversationCard({ thread, apartments, bookings, aptRules, decisions, aptTone, onMarkDone, onApprove }) {
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localText, setLocalText] = useState(null);

  const { latestMessage: item, isThread, messageCount, messages, allIds } = thread;
  const realApts = apartments.filter(a => a.id !== "all");
  const cleanText = looksLikeHtml(item.raw_text) ? stripHtml(item.raw_text) : (item.raw_text ?? "");

  const guestName = extractGuestName(item.raw_metadata, cleanText) ?? thread.parsed_guest_name ?? null;
  const displayName = guestName ?? "Cliente Subito";

  const candidateTitle = extractListingTitle(item.raw_metadata);
  const aptId = resolveListingFromTitle(candidateTitle, realApts) ?? item.apt_id ?? item.parsed_apt_id ?? "";
  const aptRecognized = !!aptId && realApts.some(a => a.id === aptId);

  let context = null;
  try {
    context = buildAgentContext({
      rawText: cleanText,
      rawMetadata: item.raw_metadata ?? {},
      formData: {
        aptId,
        source: item.source ?? "subito",
        checkin: item.parsed_checkin ?? "",
        checkout: item.parsed_checkout ?? "",
        guests: item.parsed_guests ?? null,
      },
      apartments: realApts,
      bookings,
      aptRules,
    });
  } catch (e) {
    console.error("[ConversationCard] buildAgentContext:", e);
  }

  const templateText = context && aptRecognized ? generateGuestReply(context) : null;
  const agentDecision = decisions?.find(d => d.inbox_id === item.id);
  const safeReply = selectSafeReply({ aptId, realApts, context, agentDecision, templateText });
  const isLlmGenerated = safeReply.source === "stored" && !agentDecision?.payload?.llm_failed;
  const responseText = safeReply.text;
  const displayText = safeReply.blockedReason ? null : (localText ?? responseText);
  const wasModified = localText !== null && localText !== responseText;
  const isApproved = !!agentDecision?.approved_at;

  const subitoLink = [...messages].reverse().reduce((found, msg) => {
    if (found) return found;
    const t = looksLikeHtml(msg.raw_text) ? stripHtml(msg.raw_text) : (msg.raw_text ?? "");
    return extractSubitoLink(msg.raw_metadata, t);
  }, null);

  const apt = realApts.find(a => a.id === aptId);
  const isActive = thread.hasNewMessages;
  const decisionType = context?.decision?.type;
  const avail = context?.availability;
  const pricing = context?.pricing;
  const checkin = context?.inquiry.checkin ?? item.parsed_checkin;
  const checkout = context?.inquiry.checkout ?? item.parsed_checkout;
  const guests = context?.inquiry.guests ?? item.parsed_guests;
  const periodText = checkin && checkout
    ? fmtShortDate(checkin) + " → " + fmtShortDate(checkout)
    : checkin ? "dal " + fmtShortDate(checkin) : null;

  function handleCopy() {
    if (!displayText) return;
    navigator.clipboard.writeText(displayText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }).catch(() => {});
  }
  async function handleApprove() {
    if (!agentDecision?.id || !onApprove) return;
    await onApprove(agentDecision.id, { finalText: displayText, wasModified });
  }

  const historyMessages = messages.slice(0, -1);

  return (
    <div className={isActive ? "ga-card ga-card--accent" : "ga-card"}>
      <div className="ga-card__head">
        <div className="ga-pill-row" style={{ marginBottom: 0 }}>
          <StatusPill>{SOURCE_LABELS[item.source] ?? item.source}</StatusPill>
          <StatusPill tone={STATUS_TONE[item.status] ?? "neutral"}>{STATUS_LABELS[item.status] ?? item.status}</StatusPill>
          {decisionType && <StatusPill tone={DECISION_TONE[decisionType] ?? "neutral"}>{DECISION_LABELS[decisionType] ?? decisionType}</StatusPill>}
          {isThread && <StatusPill>{messageCount} messaggi</StatusPill>}
        </div>
        <span className="ga-card__time">{fmtDatetime(item.created_at)}</span>
      </div>

      <div className="ga-card__title">{displayName}</div>

      <div className="ga-card__meta">
        {apt
          ? <span><AptDot color={aptTone(apt.id)} label={apt.label} />{apt.label}</span>
          : <span style={{ color: "var(--ga-danger)" }}>Appartamento non riconosciuto</span>}
        {periodText && <span>{periodText}</span>}
        {guests && <span>{guests} ospiti</span>}
        {aptRecognized && avail && checkin && (
          <span style={{ color: avail.isAvailable ? "var(--ga-ok)" : "var(--ga-danger)", fontWeight: "var(--ga-w-medium)" }}>
            {avail.isAvailable ? "Libero" : "Occupato"}
          </span>
        )}
        {aptRecognized && pricing?.totalPrice != null && checkin && !context?.stayRules?.isFullMonth && (
          <span style={{ color: "var(--ga-text)" }}>{pricing.totalPrice} €</span>
        )}
      </div>

      {safeReply.blockedReason && (
        <p className="ga-field__hint" style={{ color: "var(--ga-danger)", marginTop: 0 }}>{REPLY_BLOCK_REASONS[safeReply.blockedReason]}</p>
      )}
      {!safeReply.blockedReason && safeReply.staleReasons.length > 0 && agentDecision?.suggested_text && (
        <p className="ga-field__hint" style={{ color: "var(--ga-pending)", marginTop: 0 }}>
          {REPLY_STALE_REASONS[safeReply.staleReasons[0]]}: la risposta salvata è stata nascosta{responseText ? " e ricalcolata sul calendario attuale." : "."}
        </p>
      )}

      {responseText && (
        <div style={{ marginBottom: "var(--ga-s-3)" }}>
          <span className="ga-reply-label">
            {isLlmGenerated ? "Risposta Claude" : `Risposta suggerita${isThread ? " (ultimo messaggio)" : ""}`}
            {isApproved && " · approvata"}
            {wasModified && !isApproved && " · modificata"}
          </span>
          <textarea
            className="ga-input"
            value={displayText ?? ""}
            onChange={e => setLocalText(e.target.value)}
            rows={Math.min(12, (displayText ?? "").split("\n").length + 2)}
          />
        </div>
      )}

      <div className="ga-card__actions">
        {agentDecision?.id && !isApproved && displayText && (
          <Button variant="primary" onClick={handleApprove}>Approva risposta</Button>
        )}
        {displayText
          ? <Button onClick={handleCopy}>{copied ? "Copiato" : "Copia risposta"}</Button>
          : <span className="ga-card__time">Risposta non disponibile</span>}
        {subitoLink
          ? <a className="ga-btn" href={subitoLink} target="_blank" rel="noopener noreferrer">Apri Subito</a>
          : <span className="ga-card__time">Link Subito non disponibile</span>}
        {isActive && (
          <Button onClick={() => onMarkDone(allIds, agentDecision?.id ?? null)} style={{ marginLeft: "auto" }}>
            {isThread ? "Segna trattativa gestita" : "Segna gestito"}
          </Button>
        )}
      </div>

      {cleanText && (
        <>
          <button type="button" className="ga-disclosure" onClick={() => setShowHistory(h => !h)}>
            {showHistory ? "Nascondi" : isThread ? `Storico conversazione (${messageCount} messaggi)` : "Messaggio ricevuto"}
          </button>
          {showHistory && (
            <div className="ga-history">
              {isThread && historyMessages.length > 0 && historyMessages.map(msg => <HistoryMessageRow key={msg.id} msg={msg} />)}
              <div className="ga-history__text" style={{ background: "var(--ga-surface-2)", borderRadius: "var(--ga-radius-sm)", padding: "var(--ga-s-3)" }}>
                {isThread && <div className="ga-reply-label" style={{ marginBottom: 4 }}>Ultimo messaggio</div>}
                {cleanText}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function MessaggiSection({ apartments, bookings, inbox, decisions, aptRules, agentLoading, aptTone, updateInboxStatus, markThreadReplied, markDecisionSent, approveDecision }) {
  const [tab, setTab] = useState("nuovi");

  const threads = groupInboxByThread(inbox ?? []);
  const nuovi = threads.filter(t => t.hasNewMessages);
  const gestiti = threads.filter(t => !t.hasNewMessages);
  const displayed = tab === "nuovi" ? nuovi : gestiti;

  async function handleMarkDone(ids, decisionId) {
    if (markThreadReplied) await markThreadReplied(ids);
    else for (const id of ids) await updateInboxStatus(id, "replied");
    if (decisionId && markDecisionSent) await markDecisionSent(decisionId);
  }
  async function handleApprove(id, { finalText, wasModified }) {
    if (approveDecision) await approveDecision(id, { finalText, wasModified });
  }

  return (
    <div>
      <div className="ga-toolbar">
        <Segmented
          ariaLabel="Filtro messaggi"
          value={tab}
          onChange={setTab}
          options={[
            { id: "nuovi", label: `Nuovi · ${nuovi.length}` },
            { id: "gestiti", label: `Già gestiti · ${gestiti.length}` },
          ]}
        />
      </div>

      {agentLoading && <Empty>Caricamento messaggi…</Empty>}

      {!agentLoading && displayed.length === 0 && (
        <Empty>{tab === "nuovi" ? "Nessun messaggio nuovo." : "Nessun messaggio gestito."}</Empty>
      )}

      {displayed.map(thread => (
        <ConversationCard
          key={thread.threadId}
          thread={thread}
          apartments={apartments}
          bookings={bookings ?? []}
          aptRules={aptRules}
          decisions={decisions ?? []}
          aptTone={aptTone}
          onMarkDone={handleMarkDone}
          onApprove={handleApprove}
        />
      ))}
    </div>
  );
}
