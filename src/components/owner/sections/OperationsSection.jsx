import { dateRange } from "../../../design/format";
import { Section, Empty, ListRow, Button, StatusPill } from "../../ui";

/**
 * Pulizie e check-in, ridisegnati nel design system: arrivi in attesa, clienti
 * già entrati e pulizie post check-out, ognuno con un'azione per segnare lo
 * stato. Logica (filtri, toggle) invariata.
 */
export default function OperationsSection({ filteredBookings, aptTone, aptLabel, onToggleCleaning, onToggleCheckin, today }) {
  const todayStr = today || new Date().toISOString().split("T")[0];
  const active = filteredBookings.filter(b => b.checkout > todayStr);
  const pendingCheckin = active.filter(b => !b.checkinDone);
  const checkedIn = active.filter(b => b.checkinDone);
  const pendingCleaning = filteredBookings.filter(b => !b.cleaning && b.checkout <= todayStr);

  const meta = (b) => `${aptLabel(b.apt)} · ${dateRange(b.checkin, b.checkout)}`;

  if (filteredBookings.length === 0) return <Empty>Nessuna prenotazione.</Empty>;

  return (
    <>
      <Section title="Arrivi in attesa" count={pendingCheckin.length}>
        {pendingCheckin.length === 0 && <Empty>Nessun arrivo in attesa.</Empty>}
        <ul className="ga-list">
          {pendingCheckin.map(b => (
            <ListRow
              key={b.id}
              aptColor={aptTone(b.apt)}
              aptLabel={aptLabel(b.apt)}
              title={b.guest || "Ospite"}
              meta={meta(b)}
              actions={<Button variant="quiet" onClick={() => onToggleCheckin(b.id)}>Segna check-in</Button>}
            />
          ))}
        </ul>
      </Section>

      {checkedIn.length > 0 && (
        <Section title="Clienti già entrati" count={checkedIn.length}>
          <ul className="ga-list">
            {checkedIn.map(b => (
              <ListRow
                key={b.id}
                aptColor={aptTone(b.apt)}
                aptLabel={aptLabel(b.apt)}
                title={b.guest || "Ospite"}
                meta={meta(b)}
                status={<StatusPill tone="ok">Check-in fatto</StatusPill>}
                actions={<Button variant="quiet" onClick={() => onToggleCheckin(b.id)}>Annulla</Button>}
              />
            ))}
          </ul>
        </Section>
      )}

      {pendingCleaning.length > 0 && (
        <Section title="Pulizie post check-out" count={pendingCleaning.length}>
          <ul className="ga-list">
            {pendingCleaning.map(b => (
              <ListRow
                key={b.id}
                aptColor={aptTone(b.apt)}
                aptLabel={aptLabel(b.apt)}
                title={b.guest || "Ospite"}
                meta={meta(b)}
                actions={<Button variant="quiet" onClick={() => onToggleCleaning(b.id)}>Segna pulita</Button>}
              />
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
