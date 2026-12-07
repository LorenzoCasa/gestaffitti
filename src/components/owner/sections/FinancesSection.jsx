import { useState } from "react";
import { getPeriodBounds, getPeriodLabel, formatDate } from "../../../utils/dateUtils";
import { fmtEur, calcOperationalMetrics, calcFiscalMetrics, calcFinalMetrics } from "../../../utils/financeUtils";
import { Section, Empty, Segmented, Button, IconButton, StatTile, StatGrid, StatusPill, ListRow, KeyValue, Field, Icon } from "../../ui";
import ExpenseSheet from "../../finances/ExpenseSheet";

/** Importo con segno e colore semantico. tone: "ok" | "danger" | "pending". */
function Money({ value, tone, sign }) {
  const color = tone ? `var(--ga-${tone})` : undefined;
  return <span style={color ? { color } : undefined}>{sign || ""}{fmtEur(Math.abs(value))} €</span>;
}

/**
 * Spese — conto economico, simulazione fiscale, risultato finale e registro
 * spese, ridisegnati nel design system (fase 3). Tutta la logica finanziaria
 * (calcOperationalMetrics / calcFiscalMetrics / calcFinalMetrics), i filtri per
 * periodo, gli override fiscali e il CRUD spese restano invariati.
 */
export default function FinancesSection({ filteredExpenses, filteredBookings, realApts, aptTone, aptLabel, onAddExpense, onUpdateExpense, onDeleteExpense, onToggleExpensePaid, categories }) {
  const now = new Date();
  const [finTab, setFinTab] = useState("mensile");
  const [finMonth, setFinMonth] = useState(now.getMonth());
  const [finQuarter, setFinQuarter] = useState(Math.floor(now.getMonth() / 3));
  const [finYear, setFinYear] = useState(now.getFullYear());

  // ── Simulazione fiscale (stato in localStorage, invariato) ─────────────────
  const [showTax, setShowTax] = useState(() => localStorage.getItem("gestaffitti_showTax") === "true");
  function toggleTax() { setShowTax(v => { const next = !v; localStorage.setItem("gestaffitti_showTax", String(next)); return next; }); }
  const [taxMode, setTaxMode] = useState(() => localStorage.getItem("gestaffitti_taxMode") || "21");
  const [customRate, setCustomRate] = useState(() => localStorage.getItem("gestaffitti_customRate") || "");
  function changeTaxMode(m) { setTaxMode(m); localStorage.setItem("gestaffitti_taxMode", m); }
  function changeCustomRate(v) { setCustomRate(v); localStorage.setItem("gestaffitti_customRate", v); }
  const [taxOverrides, setTaxOverrides] = useState(() => { try { return JSON.parse(localStorage.getItem("gestaffitti_taxOverrides") || "{}"); } catch { return {}; } });
  function toggleTaxOverride(id, defaultIncluded) {
    setTaxOverrides(prev => {
      const current = id in prev ? prev[id] : defaultIncluded;
      const next = { ...prev, [id]: !current };
      localStorage.setItem("gestaffitti_taxOverrides", JSON.stringify(next));
      return next;
    });
  }

  // Pannello spesa: null | { isNew: true } | { id }
  const [sheet, setSheet] = useState(null);

  function prevPeriod() {
    if (finTab === "mensile") { if (finMonth === 0) { setFinMonth(11); setFinYear(y => y - 1); } else setFinMonth(m => m - 1); }
    else if (finTab === "trimestrale") { if (finQuarter === 0) { setFinQuarter(3); setFinYear(y => y - 1); } else setFinQuarter(q => q - 1); }
    else setFinYear(y => y - 1);
  }
  function nextPeriod() {
    if (finTab === "mensile") { if (finMonth === 11) { setFinMonth(0); setFinYear(y => y + 1); } else setFinMonth(m => m + 1); }
    else if (finTab === "trimestrale") { if (finQuarter === 3) { setFinQuarter(0); setFinYear(y => y + 1); } else setFinQuarter(q => q + 1); }
    else setFinYear(y => y + 1);
  }

  // ── Periodo + motore finanziario (invariati) ───────────────────────────────
  const [periodStart, periodEnd] = getPeriodBounds(finTab, finMonth, finQuarter, finYear);
  const periodBookings = filteredBookings.filter(b => b.checkin >= periodStart && b.checkin <= periodEnd);
  const periodExpenses = filteredExpenses.filter(e => e.date >= periodStart && e.date <= periodEnd);

  const operational = calcOperationalMetrics(periodBookings, periodExpenses, categories);
  const fiscal      = calcFiscalMetrics(periodBookings, periodExpenses, { taxMode, customRate, taxOverrides }, categories);
  const final       = calcFinalMetrics(operational, fiscal, showTax);

  const costiTotali     = operational.variableTotal + operational.fixedTotal;
  const paidPeriodExp   = periodExpenses.filter(e => e.paid).reduce((s, e) => s + Number(e.amount), 0);
  const unpaidPeriodExp = periodExpenses.filter(e => !e.paid).reduce((s, e) => s + Number(e.amount), 0);

  const TAX_INCLUDED_PLATFORMS = ["Airbnb", "Booking"];
  const isBookingIncluded = (b) => (b.id in taxOverrides ? taxOverrides[b.id] : TAX_INCLUDED_PLATFORMS.includes(b.platform));

  function openNew() {
    if (realApts.length === 0) { alert("Nessun appartamento configurato. Aggiungine uno in Impostazioni."); return; }
    setSheet({ isNew: true });
  }

  const marginTone = operational.operationalMargin >= 0 ? "ok" : "danger";
  const finalTone  = final.finalNet >= 0 ? "ok" : "danger";

  return (
    <>
      {/* ── Periodo ──────────────────────────────────────────────────────── */}
      <div className="ga-cal-head">
        <div className="ga-cal-head__month">
          <IconButton icon="chevronLeft" label="Periodo precedente" onClick={prevPeriod} />
          <h2 className="ga-cal-head__title">{getPeriodLabel(finTab, finMonth, finQuarter, finYear)}</h2>
          <IconButton icon="chevronRight" label="Periodo successivo" onClick={nextPeriod} />
        </div>
        <Segmented
          ariaLabel="Tipo periodo"
          value={finTab}
          onChange={setFinTab}
          options={[
            { id: "mensile", label: "Mensile" },
            { id: "trimestrale", label: "Trimestrale" },
            { id: "annuale", label: "Annuale" },
          ]}
        />
      </div>

      {/* ── Riepilogo ────────────────────────────────────────────────────── */}
      <StatGrid>
        <StatTile label="Ricavi netti" value={fmtEur(operational.netRevenue)} unit="€" />
        <StatTile
          label="Margine operativo"
          value={`${operational.operationalMargin < 0 ? "−" : ""}${fmtEur(Math.abs(operational.operationalMargin))}`}
          unit="€"
          sub={operational.netRevenue > 0 ? `${operational.operationalMarginPct}% sui ricavi netti` : undefined}
        />
        {showTax
          ? <StatTile label="Utile netto stimato" value={`${final.finalNet < 0 ? "−" : ""}${fmtEur(Math.abs(final.finalNet))}`} unit="€" sub="dopo tasse e fiscali" />
          : <StatTile label="Costi del periodo" value={fmtEur(costiTotali)} unit="€" sub={`${periodBookings.length} prenotaz.`} />}
      </StatGrid>

      {/* ── Conto economico operativo ────────────────────────────────────── */}
      <Section title="Conto economico" count={`${periodBookings.length} prenotaz.`}>
        <KeyValue label="Incassi lordi"><Money value={operational.grossRevenue} tone="ok" sign="+" /></KeyValue>
        {operational.platformCommissions > 0 && (
          <KeyValue label="Commissioni piattaforme"><Money value={operational.platformCommissions} tone="danger" sign="−" /></KeyValue>
        )}
        <KeyValue label="Ricavi netti" strong><Money value={operational.netRevenue} tone="ok" /></KeyValue>
        <KeyValue label="Margine operativo" strong>
          <Money value={operational.operationalMargin} tone={marginTone} sign={operational.operationalMargin < 0 ? "−" : ""} />
        </KeyValue>
      </Section>

      {/* ── Costi variabili ──────────────────────────────────────────────── */}
      <Section title="Costi variabili" count={`${fmtEur(operational.variableTotal)} €`}>
        {operational.variableByCategory.length === 0 && <Empty>Nessun costo variabile nel periodo.</Empty>}
        {operational.variableByCategory.map(({ cat, amt }) => (
          <KeyValue key={cat} label={cat}><Money value={amt} tone="danger" sign="−" /></KeyValue>
        ))}
      </Section>

      {/* ── Costi fissi strutturali ──────────────────────────────────────── */}
      <Section title="Costi fissi" count={`${fmtEur(operational.fixedTotal)} €`}>
        {operational.fixedByCategory.length === 0 && <Empty>Nessun costo fisso nel periodo.</Empty>}
        {operational.fixedByCategory.map(({ cat, amt }) => (
          <KeyValue key={cat} label={cat}><Money value={amt} tone="danger" sign="−" /></KeyValue>
        ))}
      </Section>

      {/* ── Simulazione fiscale ──────────────────────────────────────────── */}
      <Section
        title="Simulazione fiscale"
        aside={<Button variant="quiet" onClick={toggleTax}>{showTax ? "Nascondi" : "Mostra"}</Button>}
      >
        {showTax && (
          <>
            <div className="ga-toolbar" style={{ marginTop: "var(--ga-s-4)" }}>
              <Segmented
                ariaLabel="Aliquota cedolare secca"
                value={taxMode}
                onChange={changeTaxMode}
                options={[
                  { id: "21", label: "21%" },
                  { id: "26", label: "26%" },
                  { id: "custom", label: "Personalizzata" },
                ]}
              />
            </div>
            {taxMode === "custom" && (
              <Field label="Aliquota personalizzata (%)" htmlFor="tax-rate">
                <input id="tax-rate" className="ga-input" type="number" min="0" max="100" step="0.1" value={customRate} onChange={e => changeCustomRate(e.target.value)} placeholder="Es. 23" />
              </Field>
            )}

            {/* Prenotazioni del periodo: incluse/escluse dalla cedolare */}
            <div className="ga-section__head" style={{ marginTop: "var(--ga-s-5)" }}>
              <h3 className="ga-section__title">Prenotazioni nel periodo</h3>
              <span className="ga-section__count">tocca per includere/escludere</span>
            </div>
            {periodBookings.length === 0 && <Empty>Nessuna prenotazione nel periodo.</Empty>}
            <ul className="ga-list">
              {periodBookings.map(b => {
                const included = isBookingIncluded(b);
                const overridden = b.id in taxOverrides;
                const platformDefault = TAX_INCLUDED_PLATFORMS.includes(b.platform);
                return (
                  <ListRow
                    key={b.id}
                    title={b.guest || "Ospite"}
                    meta={`${b.platform} · ${fmtEur(b.price)} €`}
                    status={[
                      <StatusPill key="s" tone={included ? "accent" : "neutral"}>{included ? "Incluso" : "Escluso"}</StatusPill>,
                      overridden && <StatusPill key="o">modif.</StatusPill>,
                    ].filter(Boolean)}
                    onClick={() => toggleTaxOverride(b.id, platformDefault)}
                    ariaLabel={`${b.guest || "Ospite"}: ${included ? "incluso" : "escluso"} dalla cedolare, tocca per cambiare`}
                  />
                );
              })}
            </ul>

            {/* Cedolare secca */}
            <div className="ga-section__head" style={{ marginTop: "var(--ga-s-5)" }}>
              <h3 className="ga-section__title">Cedolare secca</h3>
            </div>
            <KeyValue label="Incassi totali periodo"><Money value={operational.grossRevenue} /></KeyValue>
            <KeyValue label="Soggetti a cedolare"><Money value={fiscal.taxableRevenue} tone="accent" /></KeyValue>
            <KeyValue label="Esclusi"><Money value={fiscal.excludedRevenue} tone="pending" /></KeyValue>
            <KeyValue label={`Imposta stimata (${fiscal.effectiveRate}%)`}><Money value={fiscal.estimatedTax} tone="danger" sign="−" /></KeyValue>
            {fiscal.withheldTax > 0 && (
              <KeyValue label="Ritenuta già trattenuta (Airbnb)"><Money value={fiscal.withheldTax} tone="pending" sign="−" /></KeyValue>
            )}
            <KeyValue label="Residuo da versare" strong>
              <Money value={fiscal.taxDueEstimate} tone={fiscal.taxDueEstimate > 0 ? "danger" : "ok"} sign={fiscal.taxDueEstimate > 0 ? "−" : ""} />
            </KeyValue>

            {/* Imposte patrimoniali — IMU / TARI */}
            {fiscal.fiscalExpensesTotal > 0 && (
              <>
                <div className="ga-section__head" style={{ marginTop: "var(--ga-s-5)" }}>
                  <h3 className="ga-section__title">Imposte patrimoniali</h3>
                </div>
                {fiscal.fiscalExpensesByCategory.map(({ cat, amt }) => (
                  <KeyValue key={cat} label={cat}><Money value={amt} tone="danger" sign="−" /></KeyValue>
                ))}
                <KeyValue label="Totale patrimoniali" strong><Money value={fiscal.fiscalExpensesTotal} tone="danger" sign="−" /></KeyValue>
                <div className="ga-legend">
                  {fiscal.fiscalExpensesPaid > 0 && <span>Pagate: {fmtEur(fiscal.fiscalExpensesPaid)} €</span>}
                  {fiscal.fiscalExpensesUnpaid > 0 && <span>Da pagare: {fmtEur(fiscal.fiscalExpensesUnpaid)} €</span>}
                </div>
              </>
            )}

            <p className="ga-field__hint" style={{ marginTop: "var(--ga-s-4)" }}>
              Questa simulazione è uno strumento gestionale personale. Non sostituisce una consulenza fiscale professionale né una dichiarazione ufficiale.
            </p>
          </>
        )}
      </Section>

      {/* ── Risultato finale ─────────────────────────────────────────────── */}
      <Section title="Risultato finale">
        {showTax && (fiscal.taxDueEstimate > 0 || final.fiscalCosts > 0) && (
          <KeyValue label="Margine operativo">
            <Money value={operational.operationalMargin} tone={marginTone} sign={operational.operationalMargin < 0 ? "−" : ""} />
          </KeyValue>
        )}
        {showTax && fiscal.taxDueEstimate > 0 && (
          <KeyValue label={`Residuo cedolare (${fiscal.effectiveRate}%)`}><Money value={fiscal.taxDueEstimate} tone="danger" sign="−" /></KeyValue>
        )}
        {showTax && final.fiscalCosts > 0 && (
          <KeyValue label="IMU + TARI"><Money value={final.fiscalCosts} tone="danger" sign="−" /></KeyValue>
        )}
        <KeyValue label={showTax ? "Utile netto stimato" : "Margine operativo"} strong>
          <Money value={final.finalNet} tone={finalTone} sign={final.finalNet < 0 ? "−" : ""} />
        </KeyValue>
        {(paidPeriodExp > 0 || unpaidPeriodExp > 0) && (
          <>
            <KeyValue label="Spese pagate"><Money value={paidPeriodExp} tone="ok" /></KeyValue>
            <KeyValue label="Spese da pagare"><Money value={unpaidPeriodExp} tone="pending" /></KeyValue>
          </>
        )}
      </Section>

      {/* ── Registro spese ───────────────────────────────────────────────── */}
      <Section
        title="Registro spese"
        aside={<Button variant="primary" onClick={openNew}><Icon name="plus" className="ga-icon ga-icon--sm" />Nuova</Button>}
      >
        {filteredExpenses.length === 0 && <Empty>Nessuna spesa registrata.</Empty>}
        <ul className="ga-list">
          {filteredExpenses.map(e => (
            <ListRow
              key={e.id}
              aptColor={aptTone(e.apt)}
              aptLabel={aptLabel(e.apt)}
              title={e.category}
              meta={`${aptLabel(e.apt)} · ${formatDate(e.date)}${e.notes ? ` · ${e.notes}` : ""}`}
              status={[
                e.paid
                  ? <StatusPill key="p" tone="ok">Pagata</StatusPill>
                  : <StatusPill key="p" tone="pending">Da pagare</StatusPill>,
                e.rate_group && <StatusPill key="r">Rata</StatusPill>,
              ].filter(Boolean)}
              value={<span style={{ color: "var(--ga-danger)" }}>−{fmtEur(e.amount)} €</span>}
              onClick={() => setSheet({ id: e.id })}
              ariaLabel={`Spesa ${e.category}, ${fmtEur(e.amount)} €, ${aptLabel(e.apt)}`}
            />
          ))}
        </ul>
      </Section>

      {/* ── Pannello spesa (dettaglio / modifica / nuova) ────────────────── */}
      {sheet && (() => {
        const current = sheet.isNew ? null : filteredExpenses.find(e => e.id === sheet.id);
        if (!sheet.isNew && !current) return null;
        return (
          <ExpenseSheet
            key={sheet.isNew ? "new" : sheet.id}
            expense={current}
            realApts={realApts}
            aptTone={aptTone}
            aptLabel={aptLabel}
            categories={categories}
            onClose={() => setSheet(null)}
            onAddExpense={onAddExpense}
            onUpdateExpense={onUpdateExpense}
            onDeleteExpense={onDeleteExpense}
            onToggleExpensePaid={onToggleExpensePaid}
          />
        );
      })()}
    </>
  );
}
