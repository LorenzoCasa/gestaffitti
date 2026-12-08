import { buildTodayOverview } from "../../../utils/todayOverview";
import { PageHeader, StatGrid, StatTile, Section, Empty, ListRow, StatusPill, Button } from "../../ui";

const MONTHS_SHORT = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const MONTHS_LONG = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

function shortDate(iso) {
  if (!iso) return "";
  const [, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS_SHORT[Number(m) - 1]}`;
}

function nights(ci, co) {
  return Math.max(0, Math.round((Date.parse(co) - Date.parse(ci)) / 86400000));
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

const eur = (n) => Number(n || 0).toLocaleString("it-IT", { maximumFractionDigits: 0 });

/**
 * Schermata "Oggi": cosa c'è da fare oggi + tre numeri chiave.
 * Tutti i dati arrivano dagli hook esistenti (bookings, inbox); le azioni
 * usano le stesse funzioni già usate da Operazioni e Prenotazioni.
 */
export default function TodaySection({
  bookings, inbox, agentLoading, aptIds, today,
  aptTone, aptLabel,
  onToggleCheckin, onToggleCleaning, onToggleDeposit, onNavigate, headerAside,
}) {
  const o = buildTodayOverview({ bookings, inbox, aptIds, today });

  const [y, m, d] = today.split("-").map(Number);
  const dateLabel = new Date(y, m - 1, d).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });

  const nothingToday = o.arrivals.length === 0 && o.departures.length === 0 && o.cleanings.length === 0;
  const aptProps = (b) => ({ aptColor: aptTone(b.apt), aptLabel: aptLabel(b.apt) });

  return (
    <div>
      <PageHeader title="Oggi" subtitle={dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)} aside={headerAside} />

      <StatGrid>
        <StatTile
          label="Da incassare"
          value={eur(o.toCollect.amount)}
          unit=" €"
          sub={o.toCollect.count === 0 ? "nessuna caparra in attesa" : `${plural(o.toCollect.count, "caparra", "caparre")} in attesa`}
          onClick={() => onNavigate("prenotazioni")}
        />
        <StatTile
          label="Messaggi da rispondere"
          value={agentLoading ? "–" : o.toReply.count}
          sub={agentLoading ? "caricamento" : o.toReply.count === 0 ? "tutto gestito" : plural(o.toReply.count, "conversazione nuova", "conversazioni nuove")}
          onClick={() => onNavigate("messaggi")}
        />
        <StatTile
          label="Occupazione"
          value={o.occupancy.pct ?? "–"}
          unit={o.occupancy.pct != null ? "%" : undefined}
          sub={o.occupancy.capacity
            ? `${MONTHS_LONG[m - 1]} · ${o.occupancy.nights} di ${o.occupancy.capacity} notti`
            : "nessun appartamento"}
        />
      </StatGrid>

      {nothingToday && (
        <Section title="Da fare oggi">
          <Empty>Nessun arrivo, partenza o pulizia in programma oggi.</Empty>
        </Section>
      )}

      {o.arrivals.length > 0 && (
        <Section title="Arrivi" count={o.arrivals.length}>
          <ul className="ga-list">
            {o.arrivals.map(b => (
              <ListRow
                key={b.id}
                icon="arrive"
                title={b.guest}
                meta={`${aptLabel(b.apt)} · ${plural(nights(b.checkin, b.checkout), "notte", "notti")} · fino al ${shortDate(b.checkout)}`}
                {...aptProps(b)}
                status={b.checkinDone
                  ? <StatusPill tone="ok">Check-in fatto</StatusPill>
                  : <StatusPill tone="pending">Da accogliere</StatusPill>}
                actions={b.checkinDone
                  ? <Button variant="quiet" onClick={() => onToggleCheckin(b.id)}>Annulla</Button>
                  : <Button variant="primary" onClick={() => onToggleCheckin(b.id)}>Check-in</Button>}
              />
            ))}
          </ul>
        </Section>
      )}

      {o.departures.length > 0 && (
        <Section title="Partenze" count={o.departures.length}>
          <ul className="ga-list">
            {o.departures.map(b => (
              <ListRow
                key={b.id}
                icon="depart"
                title={b.guest}
                meta={`${aptLabel(b.apt)} · arrivato il ${shortDate(b.checkin)}`}
                {...aptProps(b)}
                status={<StatusPill>Check-out</StatusPill>}
              />
            ))}
          </ul>
        </Section>
      )}

      {o.cleanings.length > 0 && (
        <Section title="Pulizie" count={o.cleanings.length}>
          <ul className="ga-list">
            {o.cleanings.map(b => (
              <ListRow
                key={b.id}
                icon="clean"
                title={aptLabel(b.apt)}
                meta={`dopo ${b.guest} · ${b.checkout === today ? "uscita oggi" : `uscita ${shortDate(b.checkout)}`}`}
                {...aptProps(b)}
                status={<StatusPill tone={b.checkout === today ? "pending" : "danger"}>{b.checkout === today ? "Da fare" : "In ritardo"}</StatusPill>}
                actions={<Button onClick={() => onToggleCleaning(b.id)}>Fatta</Button>}
              />
            ))}
          </ul>
        </Section>
      )}

      {o.inHouse.length > 0 && (
        <Section title="In casa" count={o.inHouse.length}>
          <ul className="ga-list">
            {o.inHouse.map(b => (
              <ListRow
                key={b.id}
                icon="guest"
                title={b.guest}
                meta={`${aptLabel(b.apt)} · fino al ${shortDate(b.checkout)}`}
                {...aptProps(b)}
                status={b.checkinDone ? null : <StatusPill tone="pending">Check-in da segnare</StatusPill>}
              />
            ))}
          </ul>
        </Section>
      )}

      <Section title="Prossimi 7 giorni" count={o.upcoming.length || null}>
        {o.upcoming.length === 0
          ? <Empty>Nessun arrivo nei prossimi 7 giorni.</Empty>
          : (
            <ul className="ga-list">
              {o.upcoming.map(b => (
                <ListRow
                  key={b.id}
                  icon="calendar"
                  title={b.guest}
                  meta={`${aptLabel(b.apt)} · ${shortDate(b.checkin)} – ${shortDate(b.checkout)}${b.platform ? ` · ${b.platform}` : ""}`}
                  {...aptProps(b)}
                  value={`${eur(b.price)} €`}
                />
              ))}
            </ul>
          )}
      </Section>

      {o.pendingDeposits.length > 0 && (
        <Section
          title="Caparre in attesa"
          aside={<Button variant="quiet" onClick={() => onNavigate("prenotazioni")}>Prenotazioni</Button>}
        >
          <ul className="ga-list">
            {o.pendingDeposits.slice(0, 5).map(b => (
              <ListRow
                key={b.id}
                icon="euro"
                title={b.guest}
                meta={`${aptLabel(b.apt)} · arrivo ${shortDate(b.checkin)}`}
                {...aptProps(b)}
                value={`${eur(b.deposit)} €`}
                actions={<Button onClick={() => onToggleDeposit(b.id)}>Ricevuta</Button>}
              />
            ))}
          </ul>
          {o.pendingDeposits.length > 5 && (
            <Empty>e altre {o.pendingDeposits.length - 5} in Prenotazioni.</Empty>
          )}
        </Section>
      )}
    </div>
  );
}
