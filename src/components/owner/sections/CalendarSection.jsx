import { useState } from "react";
import { isBlockingStatus } from "../../../utils/bookingValidation";
import { monthTitle, longDate, plural } from "../../../design/format";
import { Segmented, IconButton, Button, Section, Empty, Sheet, AptDot } from "../../ui";
import BookingRow from "../../bookings/BookingRow";

const WEEKDAYS = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"];
const pad = (n) => String(n).padStart(2, "0");

/**
 * Calendario: vista mensile e vista per appartamento.
 * Stessa logica della versione precedente (navigazione mese, giorni occupati =
 * checkin ≤ giorno < checkout, dettaglio del giorno, prenotazioni del mese).
 * Sulle barre compaiono solo le prenotazioni che bloccano il calendario
 * (confermata, opzione, blocco): quelle annullate restano nella lista sotto.
 */
export default function CalendarSection({ bookings, realApts, aptTone, aptLabel, today, toReplyIds, onOpen }) {
  const [y0, m0] = today.split("-").map(Number);
  const [calYear, setCalYear] = useState(y0);
  const [calMonth, setCalMonth] = useState(m0 - 1);
  const [calView, setCalView] = useState("grid");
  const [dayOpen, setDayOpen] = useState(null);

  function prevMonth() { if (calMonth === 0) { setCalMonth(11); setCalYear(y => y - 1); } else setCalMonth(m => m - 1); }
  function nextMonth() { if (calMonth === 11) { setCalMonth(0); setCalYear(y => y + 1); } else setCalMonth(m => m + 1); }
  function goToday() { setCalYear(y0); setCalMonth(m0 - 1); }

  const mStr = `${calYear}-${pad(calMonth + 1)}`;
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const firstDay = ((new Date(calYear, calMonth, 1).getDay()) + 6) % 7;
  const calDays = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const dStr = (day) => `${mStr}-${pad(day)}`;

  const monthBs = bookings
    .filter(b => b.checkin < `${mStr}-32` && b.checkout > `${mStr}-00`)
    .sort((a, b) => (a.checkin > b.checkin ? 1 : -1));
  const blocking = monthBs.filter(b => isBlockingStatus(b.status));
  const bookingsOn = (d) => blocking.filter(b => b.checkin <= d && b.checkout > d);

  // Una corsia per appartamento: le barre di uno stesso soggiorno restano allineate.
  const laneApts = realApts.filter(a => blocking.some(b => b.apt === a.id));
  const isCurrentMonth = mStr === today.slice(0, 7);

  const dayBookings = dayOpen ? bookingsOn(dayOpen) : [];

  return (
    <div>
      <div className="ga-cal-head">
        <div className="ga-cal-head__month">
          <h2 className="ga-cal-head__title">{monthTitle(mStr)}</h2>
          <IconButton icon="chevronLeft" label="Mese precedente" onClick={prevMonth} />
          <IconButton icon="chevronRight" label="Mese successivo" onClick={nextMonth} />
          {!isCurrentMonth && <Button variant="quiet" onClick={goToday}>Oggi</Button>}
        </div>
        <Segmented
          ariaLabel="Vista calendario"
          value={calView}
          onChange={setCalView}
          options={[{ id: "grid", label: "Mese" }, { id: "gantt", label: "Per appartamento" }]}
        />
      </div>

      {calView === "grid" && (
        <div className="ga-cal">
          <div className="ga-cal__weekdays">{WEEKDAYS.map(w => <div key={w}>{w}</div>)}</div>
          <div className="ga-cal__grid">
            {Array.from({ length: firstDay }).map((_, i) => <div key={"e" + i} className="ga-cal__cell ga-cal__cell--blank" />)}
            {calDays.map(day => {
              const d = dStr(day);
              const weekday = (firstDay + day - 1) % 7; // 0 = lunedì
              const occupied = bookingsOn(d);
              const cls = [
                "ga-cal__cell",
                weekday >= 5 && "ga-cal__cell--weekend",
                d === today && "ga-cal__cell--today",
              ].filter(Boolean).join(" ");
              const label = `${longDate(d)}${occupied.length ? `, ${plural(occupied.length, "prenotazione", "prenotazioni")}` : ", libero"}`;
              return (
                <button key={day} type="button" className={cls} onClick={() => setDayOpen(d)} aria-label={label}>
                  <span className="ga-cal__num">{day}</span>
                  {laneApts.map(apt => {
                    const b = occupied.find(x => x.apt === apt.id);
                    if (!b) return <span key={apt.id} className="ga-cal__lane" />;
                    const start = b.checkin === d || day === 1 || weekday === 0;
                    const end = b.checkout === dStr(day + 1) || day === daysInMonth || weekday === 6;
                    const barCls = [
                      "ga-cal__bar",
                      start && "ga-cal__bar--start",
                      end && "ga-cal__bar--end",
                      b.status === "manual_block" && "ga-cal__bar--block",
                    ].filter(Boolean).join(" ");
                    return (
                      <span key={apt.id} className={barCls} style={{ "--tone": aptTone(b.apt) }}>
                        {start ? (b.status === "manual_block" ? "Blocco" : (b.guest || "").split(" ")[0]) : ""}
                      </span>
                    );
                  })}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {calView === "gantt" && (
        <div className="ga-timeline" style={{ "--days": daysInMonth }}>
          <div className="ga-timeline__inner">
            <div className="ga-timeline__row">
              <div className="ga-timeline__label" style={{ gridColumn: 1 }} />
              {calDays.map(day => {
                const d = dStr(day);
                const weekday = (firstDay + day - 1) % 7;
                const cls = ["ga-timeline__day", weekday >= 5 && "ga-timeline__day--weekend", d === today && "ga-timeline__day--today"].filter(Boolean).join(" ");
                return (
                  <div key={day} className={cls} style={{ gridColumn: day + 1 }}>
                    {WEEKDAYS[weekday].charAt(0)}<b>{day}</b>
                  </div>
                );
              })}
            </div>

            {realApts.map(apt => (
              <div key={apt.id} className="ga-timeline__row">
                <div className="ga-timeline__label" style={{ gridColumn: 1 }}>
                  <AptDot color={aptTone(apt.id)} />
                  <span>{apt.label}</span>
                </div>
                {calDays.map(day => (
                  <button
                    key={day}
                    type="button"
                    className={dStr(day) === today ? "ga-timeline__cell ga-timeline__cell--today" : "ga-timeline__cell"}
                    style={{ gridColumn: day + 1 }}
                    onClick={() => setDayOpen(dStr(day))}
                    aria-label={`${apt.label}, ${longDate(dStr(day))}`}
                  />
                ))}
                {blocking.filter(b => b.apt === apt.id).map(b => {
                  const cutStart = b.checkin < `${mStr}-01`;
                  const cutEnd = b.checkout > dStr(daysInMonth);
                  const from = cutStart ? 1 : Number(b.checkin.slice(8));
                  const to = cutEnd ? daysInMonth + 1 : Number(b.checkout.slice(8));
                  if (to <= from) return null;
                  const cls = [
                    "ga-timeline__bar",
                    cutStart && "ga-timeline__bar--cut-start",
                    cutEnd && "ga-timeline__bar--cut-end",
                    b.status === "manual_block" && "ga-timeline__bar--block",
                  ].filter(Boolean).join(" ");
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={cls}
                      style={{ gridColumn: `${from + 1} / ${to + 1}`, "--tone": aptTone(b.apt) }}
                      onClick={() => onOpen(b)}
                      title={`${b.guest} · ${aptLabel(b.apt)}`}
                    >
                      {b.status === "manual_block" ? "Blocco" : b.guest}
                    </button>
                  );
                })}
              </div>
            ))}
            {realApts.length === 0 && <Empty>Nessun appartamento configurato.</Empty>}
          </div>
        </div>
      )}

      <div className="ga-legend">
        {realApts.map(a => (
          <span key={a.id}><AptDot color={aptTone(a.id)} />{a.label}</span>
        ))}
      </div>

      <Section title="Prenotazioni del mese" count={monthBs.length || null}>
        {monthBs.length === 0
          ? <Empty>Nessuna prenotazione in {monthTitle(mStr).toLowerCase()}.</Empty>
          : (
            <ul className="ga-list">
              {monthBs.map(b => (
                <BookingRow key={b.id} booking={b} today={today} aptTone={aptTone} aptLabel={aptLabel} toReply={toReplyIds?.has(b.id)} onOpen={onOpen} />
              ))}
            </ul>
          )}
      </Section>

      {dayOpen && (
        <Sheet title={longDate(dayOpen)} subtitle={dayBookings.length ? plural(dayBookings.length, "prenotazione", "prenotazioni") : "Nessuna prenotazione"} onClose={() => setDayOpen(null)}>
          {dayBookings.length === 0
            ? <Empty>Giorno libero su tutti gli appartamenti.</Empty>
            : (
              <ul className="ga-list">
                {dayBookings.map(b => (
                  <BookingRow
                    key={b.id}
                    booking={b}
                    today={today}
                    aptTone={aptTone}
                    aptLabel={aptLabel}
                    toReply={toReplyIds?.has(b.id)}
                    onOpen={(bk) => { setDayOpen(null); onOpen(bk); }}
                  />
                ))}
              </ul>
            )}
        </Sheet>
      )}
    </div>
  );
}
