import { dateRange } from "../../../design/format";
import { Section, Empty, ListRow } from "../../ui";

/**
 * Anagrafica ospiti: una riga per prenotazione (nome, appartamento, contatto),
 * ridisegnata nel design system. Toccando una riga si apre il dettaglio
 * prenotazione (stessi dati: email, telefono, note).
 */
export default function GuestsSection({ filteredBookings, aptTone, aptLabel, onOpen }) {
  const list = [...filteredBookings].sort((a, b) => (a.checkin < b.checkin ? 1 : -1));
  return (
    <Section title="Ospiti" count={list.length}>
      {list.length === 0 && <Empty>Nessun ospite.</Empty>}
      <ul className="ga-list">
        {list.map(b => (
          <ListRow
            key={b.id}
            aptColor={aptTone(b.apt)}
            aptLabel={aptLabel(b.apt)}
            title={b.guest || "Ospite senza nome"}
            meta={`${aptLabel(b.apt)} · ${b.email || b.phone || "nessun contatto"}`}
            value={dateRange(b.checkin, b.checkout)}
            onClick={onOpen ? () => onOpen(b) : undefined}
            ariaLabel={`Ospite ${b.guest || ""}, ${aptLabel(b.apt)}`}
          />
        ))}
      </ul>
    </Section>
  );
}
