import { useState } from "react";
import { CATEGORIES, PAYMENT_TYPES } from "../../constants";
import { formatDate } from "../../utils/dateUtils";
import { fmtEur } from "../../utils/financeUtils";
import { Sheet, Button, StatusPill, Field, KeyValue } from "../ui";

/**
 * Dettaglio + modifica + nuova spesa in un unico pannello, nello stile del
 * nuovo design system (come BookingSheet). La logica — validazioni, soft delete
 * con conferma, creazione rate, toggle pagata — è identica a quella storica di
 * FinancesSection: stesse funzioni dell'hook, stessi messaggi.
 */
export default function ExpenseSheet({
  expense, realApts, aptTone, aptLabel, categories,
  onClose, onAddExpense, onUpdateExpense, onDeleteExpense, onToggleExpensePaid,
}) {
  const isNew = !expense;
  const activeCatNames = (() => {
    const names = categories.filter(c => c.active).map(c => c.name);
    return names.length > 0 ? names : CATEGORIES;
  })();
  const emptyExpense = { apt: realApts[0]?.id || "apt1", date: "", category: activeCatNames[0], notes: "", amount: "", paymentType: "Una tantum", paid: false };

  const [mode, setMode] = useState(isNew ? "edit" : "view");
  const [eForm, setEForm] = useState(isNew ? emptyExpense : { ...expense, paymentType: "Una tantum", notes: expense.notes || "" });
  const [saving, setSaving] = useState(false);
  const set = (patch) => setEForm(f => ({ ...f, ...patch }));
  const money = (n) => `${fmtEur(n)} €`;

  // Soft delete con conferma: la spesa resta nel DB ed è recuperabile.
  async function confirmDelete() {
    const e = expense;
    const ok = window.confirm(
      `Eliminare la spesa "${e.category || e.description || "spesa"}" di ${money(e.amount)} (${aptLabel(e.apt)}, ${formatDate(e.date)})?\n\n` +
      "La spesa verrà archiviata e nascosta, ma resterà recuperabile."
    );
    if (!ok) return;
    const result = await onDeleteExpense(e.id);
    if (!result?.ok) { alert("Eliminazione non riuscita: " + (result?.error?.message ?? "errore sconosciuto")); return; }
    onClose();
  }

  async function save() {
    if (!eForm.date) { alert("Inserisci la data"); return; }
    if (!eForm.amount || Number(eForm.amount) <= 0) { alert("Inserisci un importo valido"); return; }
    setSaving(true);
    const result = isNew ? await onAddExpense(eForm) : await onUpdateExpense(expense.id, eForm);
    setSaving(false);
    if (result && !result.ok) { alert("Errore salvataggio: " + (result.error?.message ?? "errore sconosciuto")); return; }
    if (isNew) onClose(); else setMode("view");
  }

  // ── Dettaglio ────────────────────────────────────────────────────────────
  if (mode === "view") {
    const e = expense;
    return (
      <Sheet
        title={e.category || "Spesa"}
        subtitle={[aptLabel(e.apt), formatDate(e.date)].filter(Boolean).join(" · ")}
        onClose={onClose}
        footer={<>
          <Button variant="danger" onClick={confirmDelete}>Elimina</Button>
          <span className="ga-spacer" />
          <Button onClick={() => onToggleExpensePaid(e.id)}>{e.paid ? "Segna da pagare" : "Segna pagata"}</Button>
          <Button variant="primary" onClick={() => { setEForm({ ...e, paymentType: "Una tantum", notes: e.notes || "" }); setMode("edit"); }}>Modifica</Button>
        </>}
      >
        <div className="ga-pill-row">
          <span className="ga-apt-dot" style={{ background: aptTone(e.apt), alignSelf: "center" }} />
          <StatusPill tone={e.paid ? "ok" : "pending"}>{e.paid ? "Pagata" : "Da pagare"}</StatusPill>
          {e.rate_group && <StatusPill>Rata</StatusPill>}
        </div>

        <div className="ga-lead-number" style={{ color: "var(--ga-danger)" }}>−{fmtEur(e.amount)}<small>€</small></div>

        <KeyValue label="Appartamento">{aptLabel(e.apt)}</KeyValue>
        <KeyValue label="Categoria">{e.category}</KeyValue>
        <KeyValue label="Data">{formatDate(e.date)}</KeyValue>
        <KeyValue label="Stato">{e.paid ? "Pagata" : "Da pagare"}</KeyValue>
        {e.notes && <KeyValue label="Note">{e.notes}</KeyValue>}
      </Sheet>
    );
  }

  // ── Modifica / nuova ─────────────────────────────────────────────────────
  const showRatePreview = eForm.paymentType !== "Una tantum" && Number(eForm.amount) > 0;
  return (
    <Sheet
      title={isNew ? "Nuova spesa" : "Modifica spesa"}
      onClose={onClose}
      footer={<>
        <span className="ga-spacer" />
        <Button onClick={isNew ? onClose : () => { setEForm({ ...expense, paymentType: "Una tantum", notes: expense.notes || "" }); setMode("view"); }}>Annulla</Button>
        <Button variant="primary" onClick={save} disabled={saving}>{saving ? "Salvataggio…" : (showRatePreview && isNew ? "Salva (crea rate)" : "Salva")}</Button>
      </>}
    >
      <Field label="Appartamento" htmlFor="ex-apt">
        <select id="ex-apt" className="ga-input" value={eForm.apt} onChange={e => set({ apt: e.target.value })}>
          <option value="property">Immobile / Comune</option>
          {realApts.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
      </Field>

      <div className="ga-field-row">
        <Field label="Categoria" htmlFor="ex-cat">
          <select id="ex-cat" className="ga-input" value={eForm.category} onChange={e => set({ category: e.target.value })}>
            {activeCatNames.map(c => <option key={c} value={c}>{c}</option>)}
            {!activeCatNames.includes(eForm.category) && eForm.category && <option value={eForm.category}>{eForm.category} (non attiva)</option>}
          </select>
        </Field>
        <Field label="Data riferimento" htmlFor="ex-date">
          <input id="ex-date" className="ga-input" type="date" value={eForm.date} onChange={e => set({ date: e.target.value })} />
        </Field>
      </div>

      <div className="ga-field-row">
        <Field label={eForm.paymentType === "Una tantum" ? "Importo €" : "Importo totale €"} htmlFor="ex-amount">
          <input id="ex-amount" className="ga-input" type="number" inputMode="decimal" value={eForm.amount} onChange={e => set({ amount: e.target.value })} placeholder="0" />
        </Field>
        <Field label="Tipo pagamento" htmlFor="ex-pay">
          <select id="ex-pay" className="ga-input" value={eForm.paymentType} onChange={e => set({ paymentType: e.target.value })}>
            {PAYMENT_TYPES.map(r => <option key={r}>{r}</option>)}
          </select>
        </Field>
      </div>

      {showRatePreview && (
        <div className="ga-field__hint" style={{ marginTop: "calc(-1 * var(--ga-s-2))", marginBottom: "var(--ga-s-4)" }}>
          {eForm.paymentType === "Rata IMU (2 rate)" && <>Crea 2 rate da {money(Math.round(Number(eForm.amount) / 2 * 100) / 100)} · scadenze 16 giu e 30 nov</>}
          {eForm.paymentType === "Rata Condominio (5 rate)" && <>Crea 5 rate da {money(Math.round(Number(eForm.amount) / 5 * 100) / 100)} · feb, apr, giu, set, nov</>}
          {eForm.paymentType === "Mensile" && <>Crea 12 pagamenti da {money(Number(eForm.amount))} · uno per ogni mese dell'anno</>}
        </div>
      )}

      <Field label="Note (opzionale)" htmlFor="ex-notes">
        <input id="ex-notes" className="ga-input" value={eForm.notes} onChange={e => set({ notes: e.target.value })} placeholder="Note aggiuntive…" />
      </Field>

      {!isNew && (
        <label className="ga-check">
          <input type="checkbox" checked={!!eForm.paid} onChange={() => set({ paid: !eForm.paid })} />
          Spesa già pagata
        </label>
      )}
    </Sheet>
  );
}
