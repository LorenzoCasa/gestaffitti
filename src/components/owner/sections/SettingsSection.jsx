import { useState } from "react";
import { supabase } from "../../../supabaseClient";
import { COLOR_PALETTE } from "../../../constants";
import { Section, Empty, Button, ListRow, StatusPill, Sheet, Field, KeyValue, Icon } from "../../ui";

/**
 * Impostazioni ridisegnate nel design system: appartamenti (lista + pannello di
 * modifica), tipologie di spesa (sola lettura) e sicurezza (cambio password).
 * La logica — CRUD appartamenti con soft-delete e controllo prenotazioni,
 * cambio password via Supabase — è invariata.
 */
export default function SettingsSection({ user, realApts, bookings, aptTone, onAddApartment, onUpdateApartment, onDeleteApartment, categories }) {
  // Pannello appartamento: null | { isNew: true } | { id }
  const [aptSheet, setAptSheet] = useState(null);
  const [aptForm, setAptForm] = useState({ id: "", label: "", color: COLOR_PALETTE[0] });

  const [pwOpen, setPwOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ newPw: "", confirm: "" });
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  function openAddApt() { setAptForm({ id: `apt_${Date.now()}`, label: "", color: COLOR_PALETTE[0] }); setAptSheet({ isNew: true }); }
  function openEditApt(apt) { setAptForm({ ...apt }); setAptSheet({ id: apt.id }); }
  function saveApt() {
    if (!aptForm.label.trim()) { alert("Inserisci un nome per l'appartamento."); return; }
    if (aptSheet?.isNew) onAddApartment({ ...aptForm, label: aptForm.label.trim() });
    else onUpdateApartment({ ...aptForm, label: aptForm.label.trim() });
    setAptSheet(null);
  }
  async function deleteApt() {
    const id = aptForm.id;
    if (bookings.some(b => b.apt === id)) { alert("Impossibile eliminare: ci sono prenotazioni associate."); return; }
    const label = realApts.find(a => a.id === id)?.label ?? id;
    if (!window.confirm(`Disattivare l'appartamento "${label}"?\n\nVerrà nascosto dall'app ma resterà nel database (recuperabile).`)) return;
    const result = await onDeleteApartment(id);
    if (result && !result.ok) { alert("Eliminazione non riuscita: " + (result.error?.message ?? "errore sconosciuto")); return; }
    setAptSheet(null);
  }

  function openPw() { setPwForm({ newPw: "", confirm: "" }); setPwError(""); setPwSuccess(false); setShowPw(false); setPwOpen(true); }
  async function handleChangePw() {
    if (!pwForm.newPw || !pwForm.confirm) { setPwError("Compila entrambi i campi"); return; }
    if (pwForm.newPw.length < 8) { setPwError("La password deve essere di almeno 8 caratteri"); return; }
    if (pwForm.newPw !== pwForm.confirm) { setPwError("Le password non coincidono"); return; }
    setPwLoading(true); setPwError("");
    const { error } = await supabase.auth.updateUser({ password: pwForm.newPw });
    setPwLoading(false);
    if (error) { setPwError("Errore: " + error.message); return; }
    setPwSuccess(true);
    setTimeout(() => { setPwOpen(false); setPwSuccess(false); setPwForm({ newPw: "", confirm: "" }); }, 1600);
  }

  const catSource = categories[0]?.id != null ? "Supabase" : "Fallback locale";

  return (
    <>
      {/* ── Appartamenti ─────────────────────────────────────────────────── */}
      <Section
        title="Appartamenti"
        aside={<Button variant="primary" onClick={openAddApt}><Icon name="plus" className="ga-icon ga-icon--sm" />Nuovo</Button>}
      >
        {realApts.length === 0 && <Empty>Nessun appartamento configurato. Aggiungine uno con “Nuovo”.</Empty>}
        <ul className="ga-list">
          {realApts.map(apt => (
            <ListRow
              key={apt.id}
              aptColor={aptTone ? aptTone(apt.id) : apt.color}
              aptLabel={apt.label}
              title={apt.label}
              meta={`${bookings.filter(b => b.apt === apt.id).length} prenotazioni`}
              onClick={() => openEditApt(apt)}
              ariaLabel={`Modifica ${apt.label}`}
            />
          ))}
        </ul>
      </Section>

      {/* ── Tipologie di spesa (sola lettura) ────────────────────────────── */}
      <Section title="Tipologie di spesa" count={`${categories.length} · ${catSource}`}>
        {categories.length === 0 && <Empty>Nessuna categoria caricata.</Empty>}
        <ul className="ga-list">
          {categories.map(c => (
            <ListRow
              key={c.id ?? c.name}
              title={c.name}
              meta={[c.type, c.scope].filter(Boolean).join(" · ") || "classificazione automatica"}
              status={c.affects_profit === true
                ? <StatusPill tone="ok">Incide su P/L</StatusPill>
                : c.affects_profit === false
                  ? <StatusPill>Fuori P/L</StatusPill>
                  : null}
            />
          ))}
        </ul>
      </Section>

      {/* ── Sicurezza ────────────────────────────────────────────────────── */}
      <Section title="Sicurezza">
        <KeyValue label="Account">{user?.email}</KeyValue>
        <div style={{ marginTop: "var(--ga-s-4)" }}>
          <Button onClick={openPw}>Cambia password</Button>
        </div>
      </Section>

      {/* ── Pannello appartamento ────────────────────────────────────────── */}
      {aptSheet && (
        <Sheet
          title={aptSheet.isNew ? "Nuovo appartamento" : "Modifica appartamento"}
          onClose={() => setAptSheet(null)}
          footer={<>
            {!aptSheet.isNew && <Button variant="danger" onClick={deleteApt}>Elimina</Button>}
            <span className="ga-spacer" />
            <Button onClick={() => setAptSheet(null)}>Annulla</Button>
            <Button variant="primary" onClick={saveApt}>Salva</Button>
          </>}
        >
          <Field label="Nome" htmlFor="apt-name">
            <input id="apt-name" className="ga-input" value={aptForm.label} onChange={e => setAptForm({ ...aptForm, label: e.target.value })} placeholder="Es. Appartamento Mare" autoComplete="off" />
          </Field>
          <Field label="Colore">
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--ga-s-2)" }}>
              {COLOR_PALETTE.map(color => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Colore ${color}`}
                  aria-pressed={aptForm.color === color}
                  onClick={() => setAptForm({ ...aptForm, color })}
                  style={{
                    width: 32, height: 32, borderRadius: 8, background: color, cursor: "pointer",
                    border: aptForm.color === color ? "2px solid var(--ga-text)" : "2px solid transparent",
                    boxShadow: aptForm.color === color ? "0 0 0 1px var(--ga-line)" : "none",
                  }}
                />
              ))}
            </div>
          </Field>
        </Sheet>
      )}

      {/* ── Cambio password ──────────────────────────────────────────────── */}
      {pwOpen && (
        <Sheet
          title="Cambia password"
          onClose={() => setPwOpen(false)}
          footer={pwSuccess ? undefined : <>
            <span className="ga-spacer" />
            <Button onClick={() => setPwOpen(false)}>Annulla</Button>
            <Button variant="primary" onClick={handleChangePw} disabled={pwLoading}>{pwLoading ? "Salvataggio…" : "Salva"}</Button>
          </>}
        >
          {pwSuccess ? (
            <p className="ga-empty" style={{ color: "var(--ga-ok)" }}>Password aggiornata.</p>
          ) : (
            <>
              <Field label="Nuova password" htmlFor="pw-new" hint="Almeno 8 caratteri.">
                <input id="pw-new" className="ga-input" type={showPw ? "text" : "password"} value={pwForm.newPw} onChange={e => { setPwForm(f => ({ ...f, newPw: e.target.value })); setPwError(""); }} autoComplete="new-password" />
              </Field>
              <Field label="Conferma password" htmlFor="pw-confirm">
                <input id="pw-confirm" className="ga-input" type={showPw ? "text" : "password"} value={pwForm.confirm} onChange={e => { setPwForm(f => ({ ...f, confirm: e.target.value })); setPwError(""); }} autoComplete="new-password" />
              </Field>
              <label className="ga-check">
                <input type="checkbox" checked={showPw} onChange={() => setShowPw(s => !s)} />
                Mostra password
              </label>
              {pwError && <p className="ga-field__hint" style={{ color: "var(--ga-danger)" }}>{pwError}</p>}
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
