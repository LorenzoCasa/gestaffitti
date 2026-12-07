import { useState } from "react";
import { splitBookings, groupByMonth } from "../../../utils/bookingStatus";
import { monthTitle, plural, eurLabel } from "../../../design/format";
import { Segmented, Section, Empty } from "../../ui";
import BookingRow from "../../bookings/BookingRow";

/**
 * Elenco prenotazioni: prossime (in corso + future, per data) e passate,
 * raggruppate per mese. Toccando una riga si apre il dettaglio (BookingSheet,
 * gestito dal contenitore).
 */
export default function BookingsSection({ filteredBookings, today, aptTone, aptLabel, toReplyIds, onOpen }) {
  const [tab, setTab] = useState("prossime");
  const { upcoming, past } = splitBookings(filteredBookings, today);
  const list = tab === "prossime" ? upcoming : past;
  const groups = groupByMonth(list);

  return (
    <div>
      <div className="ga-toolbar">
        <Segmented
          ariaLabel="Periodo"
          value={tab}
          onChange={setTab}
          options={[
            { id: "prossime", label: `Prossime · ${upcoming.length}` },
            { id: "passate", label: `Passate · ${past.length}` },
          ]}
        />
      </div>

      {groups.length === 0 && (
        <Empty>{tab === "prossime" ? "Nessuna prenotazione in arrivo." : "Nessuna prenotazione passata."}</Empty>
      )}

      {groups.map((g, i) => (
        <div key={g.key} style={i === 0 ? { marginTop: "calc(-1 * var(--ga-s-5))" } : undefined}>
          <Section
            title={monthTitle(g.key)}
            count={`${plural(g.items.length, "prenotazione", "prenotazioni")}${g.total ? ` · ${eurLabel(g.total)}` : ""}`}
          >
            <ul className="ga-list">
              {g.items.map(b => (
                <BookingRow
                  key={b.id}
                  booking={b}
                  today={today}
                  aptTone={aptTone}
                  aptLabel={aptLabel}
                  toReply={toReplyIds?.has(b.id)}
                  onOpen={onOpen}
                />
              ))}
            </ul>
          </Section>
        </div>
      ))}
    </div>
  );
}
