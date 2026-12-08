import { useState } from "react";
import { PLATFORMS, COMMISSIONS } from "../../constants";
import { formatDate } from "../../utils/dateUtils";
import { bookingStatus, paymentState, paymentBreakdown } from "../../utils/bookingStatus";
import { longDate, nights, plural, eur, eurLabel, dateRange } from "../../design/format";
import { Sheet, Button, StatusPill, Field, KeyValue } from "../ui";
import DateRangePicker from "../shared/DateRangePicker";

/**
 * Dettaglio + modifica + nuova prenotazione in un unico pannello.
 * La logica di salvataggio/eliminazione è quella di BookingsSection (fase 1):
 * stesse funzioni dell'hook, stessi controlli, stessi messaggi.
 */
export default function BookingSheet({
  booking, realApts, today, aptTone, aptLabel, toReply = false,
  onClose, onAddBooking, onUpdateBooking, onDeleteBooking, onToggleDeposit, onToggleBalance, onOpenMessages,
}) {
  const isNew = !booking;
  const emptyBooking = { apt: realApts[0]?.id || "apt1", guest: "", email: "", phone: "", checkin: "", checkout: "", price: "", deposit: "", depositPaid: false, balancePaid: false, platform: "Airbnb", notes: "", cleaning: false, checkinDone: false };
  const [mode, setMode] = useState(isNew ? "edit" : "view");
  const [bForm, setBForm] = useState(isNew ? emptyBooking : { ...booking });
  const [saving, setSaving] = useState(false);

  // Soft delete con conferma: il record resta nel DB ed è recuperabile.
  async function confirmDeleteBooking(b) {
    const ok = window.confirm(
      `Eliminare la prenotazione di ${b.guest || "ospite"} (${aptLabel(b.apt)}, ${formatDate(b.checkin)} → ${formatDate(b.checkout)})?\n\n` +
      "La prenotazione verrà archiviata e liberata dal calendario, ma resterà recuperabile."
    );
    if (!ok) return;
    const result = await onDeleteBooking(b.id);
    if (!result?.ok) { alert("Eliminazione non riuscita: " + (result?.error?.message ?? "errore sconosciuto")); return; }
    onClose();
  }

  async function saveBooking() {
    if (!bForm.guest || !bForm.checkin || !bForm.checkout) {
      alert("Compila nome ospite, check-in e check-out.");
      return;
    }
    const rawDep = bForm.deposit;
    const deposit = (rawDep === "" || rawDep === null || rawDep === undefined)
      ? 0
      : (Number.isFinite(Number(rawDep)) ? Number(rawDep) : 0);
    const data = { ...bForm, price: Number(bForm.price), deposit };
    setSaving(true);
    const result = isNew ? await onAddBooking(data) : await onUpdateBooking(booking.id, data);
    setSaving(false);
    if (result && !result.ok) {
      alert("Errore salvataggio: " + result.error.message);
      return;
    }
    if (isNew) onClose(); else setMode("view");
  }

  // ── Dettaglio ──────────────────────────────────────────────────────────────
  if (mode === "view") {
    const b = booking;
    const status = bookingStatus(b);
    const pay = paymentState(b, today);
    const money = paymentBreakdown(b);
    const n = nights(b.checkin, b.checkout);
    return (
      <Sheet
        title={b.guest || "Ospite senza nome"}
        subtitle={[aptLabel(b.apt), b.platform].filter(Boolean).join(" · ")}
        onClose={onClose}
        footer={<>
          <Button variant="danger" onClick={() => confirmDeleteBooking(b)}>Elimina</Button>
          <span className="ga-spacer" />
          <Button variant="primary" onClick={() => { setBForm({ ...b }); setMode("edit"); }}>Modifica</Button>
        </>}
      >
        <div className="ga-pill-row">
          <span className="ga-apt-dot" style={{ background: aptTone(b.apt), alignSelf: "center" }} />
          {toReply && <StatusPill tone="accent">Da rispondere</StatusPill>}
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          {pay && <StatusPill tone={pay.tone}>{pay.label}</StatusPill>}
          {b.checkinDone && <StatusPill tone="ok">Check-in fatto</StatusPill>}
        </div>

        <div className="ga-lead-number">{eur(money.price)}<small>€ · {plural(n, "notte", "notti")}</small></div>

        <KeyValue label="Check-in">{longDate(b.checkin)}</KeyValue>
        <KeyValue label="Check-out">{longDate(b.checkout)}</KeyValue>
        <KeyValue label="Prezzo a notte">{n ? eurLabel(Math.round(money.price / n)) : "—"}</KeyValue>
        <KeyValue label="Caparra">{money.deposit > 0 ? `${eurLabel(money.deposit)} · ${money.depositPaid ? "ricevuta" : "da ricevere"}` : "—"}</KeyValue>
        <KeyValue label="Saldo">{money.balancePaid ? "Saldato" : (money.balance > 0 ? `${eurLabel(money.balance)} · da ricevere` : "—")}</KeyValue>
        {b.email && <KeyValue label="Email"><a href={`mailto:${b.email}`}>{b.email}</a></KeyValue>}
        {b.phone && <KeyValue label="Telefono"><a href={`tel:${b.phone}`}>{b.phone}</a></KeyValue>}
        {b.notes && <KeyValue label="Note">{b.notes}</KeyValue>}

        {(money.deposit > 0 || money.price > 0) && (
          <div className="ga-pill-row" style={{ marginTop: "var(--ga-s-4)" }}>
            {money.deposit > 0 && (
              <Button variant="quiet" onClick={() => onToggleDeposit(b.id)}>{b.depositPaid ? "Segna caparra da ricevere" : "Segna caparra ricevuta"}</Button>
            )}
            {money.price > 0 && (
              <Button variant="quiet" onClick={() => onToggleBalance(b.id)}>{b.balancePaid ? "Segna saldo da ricevere" : "Segna saldo ricevuto"}</Button>
            )}
          </div>
        )}

        {toReply && onOpenMessages && (
          <div style={{ marginTop: "var(--ga-s-4)" }}>
            <Button variant="quiet" onClick={onOpenMessages}>Apri la conversazione in Messaggi</Button>
          </div>
        )}
      </Sheet>
    );
  }

  // ── Modifica / nuova ───────────────────────────────────────────────────────
  const commPct = COMMISSIONS[bForm.platform] || 0;
  const commAmt = bForm.price ? Math.round(Number(bForm.price) * commPct / 100) : 0;
  const nettoRicevuto = bForm.price ? Math.round(Number(bForm.price) * (1 - commPct / 100)) : 0;
  const set = (patch) => setBForm(f => ({ ...f, ...patch }));

  return (
    <Sheet
      title={isNew ? "Nuova prenotazione" : "Modifica prenotazione"}
      subtitle={!isNew && bForm.checkin && bForm.checkout ? dateRange(bForm.checkin, bForm.checkout) : undefined}
      onClose={onClose}
      footer={<>
        <span className="ga-spacer" />
        <Button onClick={isNew ? onClose : () => { setBForm({ ...booking }); setMode("view"); }}>Annulla</Button>
        <Button variant="primary" onClick={saveBooking} disabled={saving}>{saving ? "Salvataggio…" : "Salva"}</Button>
      </>}
    >
      <Field label="Appartamento" htmlFor="bk-apt">
        <select id="bk-apt" className="ga-input" value={bForm.apt} onChange={e => set({ apt: e.target.value })}>
          {realApts.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
      </Field>
      <Field label="Nome ospite" htmlFor="bk-guest">
        <input id="bk-guest" className="ga-input" value={bForm.guest} onChange={e => set({ guest: e.target.value })} placeholder="Nome e cognome" autoComplete="off" />
      </Field>
      <div className="ga-field-row">
        <Field label="Email" htmlFor="bk-email">
          <input id="bk-email" className="ga-input" value={bForm.email} onChange={e => set({ email: e.target.value })} placeholder="email@esempio.it" type="email" />
        </Field>
        <Field label="Telefono" htmlFor="bk-phone">
          <input id="bk-phone" className="ga-input" value={bForm.phone} onChange={e => set({ phone: e.target.value })} placeholder="3xx xxx xxxx" type="tel" />
        </Field>
      </div>

      <DateRangePicker
        checkin={bForm.checkin}
        checkout={bForm.checkout}
        onChange={(ci, co) => set({ checkin: ci, checkout: co })}
      />

      <Field label="Canale" htmlFor="bk-platform">
        <select id="bk-platform" className="ga-input" value={bForm.platform} onChange={e => set({ platform: e.target.value })}>
          {PLATFORMS.map(p => <option key={p}>{p}</option>)}
        </select>
      </Field>
      <div className="ga-field-row">
        <Field
          label="Totale €"
          htmlFor="bk-price"
          hint={bForm.price && Number(bForm.price) > 0
            ? (commPct > 0
              ? `Commissione ${bForm.platform} ${commPct}%: −${commAmt} € · netto ${nettoRicevuto} €`
              : `Nessuna commissione · netto ${Number(bForm.price)} €`)
            : undefined}
        >
          <input id="bk-price" className="ga-input" type="number" inputMode="decimal" value={bForm.price} onChange={e => set({ price: e.target.value })} placeholder="0" />
        </Field>
        <Field label="Caparra €" htmlFor="bk-deposit">
          <input id="bk-deposit" className="ga-input" type="number" inputMode="decimal" value={bForm.deposit} onChange={e => set({ deposit: e.target.value })} placeholder="0" />
        </Field>
      </div>
      <label className="ga-check">
        <input type="checkbox" checked={!!bForm.depositPaid} onChange={() => set({ depositPaid: !bForm.depositPaid })} />
        Caparra già ricevuta
      </label>
      <label className="ga-check">
        <input type="checkbox" checked={!!bForm.balancePaid} onChange={() => set({ balancePaid: !bForm.balancePaid })} />
        Saldo già ricevuto
      </label>
      <Field label="Note" htmlFor="bk-notes">
        <textarea id="bk-notes" className="ga-input" value={bForm.notes} onChange={e => set({ notes: e.target.value })} placeholder="Note" />
      </Field>
    </Sheet>
  );
}
