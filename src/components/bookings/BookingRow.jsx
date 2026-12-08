import { ListRow, StatusPill, DateBadge } from "../ui";
import { bookingStatus, paymentState } from "../../utils/bookingStatus";
import { dateRange, nights, plural, eurLabel } from "../../design/format";

/**
 * Riga prenotazione riutilizzabile (Prenotazioni, Calendario, giorno, Oggi…):
 * data · ospite con pallino appartamento · periodo/canale · pill · importo.
 */
export default function BookingRow({ booking: b, today, aptTone, aptLabel, toReply = false, onOpen, compactStatus = false }) {
  const status = bookingStatus(b);
  const pay = paymentState(b, today);
  const isPast = !(b.checkout > today);
  const n = nights(b.checkin, b.checkout);

  const pills = [
    toReply && <StatusPill key="r" tone="accent">Da rispondere</StatusPill>,
    !(compactStatus && status.key === "confirmed") && <StatusPill key="s" tone={status.tone}>{status.label}</StatusPill>,
    pay && <StatusPill key="p" tone={pay.tone}>{pay.label}</StatusPill>,
  ].filter(Boolean);

  return (
    <ListRow
      leading={<DateBadge date={b.checkin} muted={isPast} />}
      title={b.guest || "Ospite senza nome"}
      aptColor={aptTone(b.apt)}
      aptLabel={aptLabel(b.apt)}
      meta={[aptLabel(b.apt), dateRange(b.checkin, b.checkout), plural(n, "notte", "notti"), b.platform].filter(Boolean).join(" · ")}
      status={pills}
      value={status.key === "manual_block" ? null : eurLabel(b.price)}
      onClick={onOpen ? () => onOpen(b) : undefined}
      ariaLabel={`Apri prenotazione di ${b.guest || "ospite"}`}
    />
  );
}
