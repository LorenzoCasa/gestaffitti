import { useState } from "react";
import { MONTHS_LONG } from "../../constants";
import { nightCount } from "../../utils/dateUtils";
import { IconButton } from "../ui";

const IT_MONTHS = [
  "gennaio","febbraio","marzo","aprile","maggio","giugno",
  "luglio","agosto","settembre","ottobre","novembre","dicembre",
];

function fmtLong(isoDate) {
  if (!isoDate) return "—";
  const [, m, d] = isoDate.split("-");
  return `${parseInt(d, 10)} ${IT_MONTHS[parseInt(m, 10) - 1]}`;
}

// Selettore check-in / check-out. Logica invariata, nuovo stile (design system).
export default function DateRangePicker({ checkin, checkout, onChange }) {
  const today    = new Date();
  const todayStr = today.toISOString().split("T")[0];

  const initYear  = checkin ? parseInt(checkin.slice(0, 4))     : today.getFullYear();
  const initMonth = checkin ? parseInt(checkin.slice(5, 7)) - 1 : today.getMonth();

  const [calYear,  setCalYear]  = useState(initYear);
  const [calMonth, setCalMonth] = useState(initMonth);

  function prevMonth() {
    if (calMonth === 0) { setCalMonth(11); setCalYear(y => y - 1); }
    else setCalMonth(m => m - 1);
  }
  function nextMonth() {
    if (calMonth === 11) { setCalMonth(0); setCalYear(y => y + 1); }
    else setCalMonth(m => m + 1);
  }

  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const firstDay    = ((new Date(calYear, calMonth, 1).getDay()) + 6) % 7;

  function handleDayClick(dateStr) {
    if (!checkin || (checkin && checkout)) {
      onChange(dateStr, "");
    } else {
      if (dateStr <= checkin) {
        onChange(dateStr, "");
      } else {
        onChange(checkin, dateStr);
      }
    }
  }

  const nights = checkin && checkout ? nightCount(checkin, checkout) : 0;
  const valueCls = (v) => v ? "ga-range__value" : "ga-range__value ga-range__value--empty";

  return (
    <div className="ga-range">
      <div className="ga-range__summary">
        <div><div className="ga-range__label">Check-in</div><div className={valueCls(checkin)}>{fmtLong(checkin)}</div></div>
        <div><div className="ga-range__label">Check-out</div><div className={valueCls(checkout)}>{fmtLong(checkout)}</div></div>
        <div><div className="ga-range__label">Notti</div><div className={valueCls(nights > 0)}>{nights > 0 ? nights : "—"}</div></div>
      </div>

      {(!checkin || !checkout) && (
        <p className="ga-range__hint">{!checkin ? "Seleziona il check-in sul calendario." : "Ora seleziona il check-out."}</p>
      )}

      <div className="ga-range__nav">
        <IconButton icon="chevronLeft" label="Mese precedente" onClick={prevMonth} />
        <span>{MONTHS_LONG[calMonth]} {calYear}</span>
        <IconButton icon="chevronRight" label="Mese successivo" onClick={nextMonth} />
      </div>

      <div className="ga-range__grid">
        {["L","M","M","G","V","S","D"].map((d, i) => (
          <div key={i} className="ga-range__wd">{d}</div>
        ))}
        {Array.from({ length: firstDay }).map((_, i) => <div key={"e" + i} />)}
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
          const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const isStart = dateStr === checkin;
          const isEnd   = dateStr === checkout;
          const isIn    = !!(checkin && checkout && dateStr > checkin && dateStr < checkout);
          const cls = [
            "ga-range__day",
            dateStr === todayStr && "ga-range__day--today",
            isIn && "ga-range__day--in",
            isStart && "ga-range__day--start",
            isStart && !checkout && "ga-range__day--end",
            isEnd && "ga-range__day--end",
          ].filter(Boolean).join(" ");
          return (
            <button key={day} type="button" className={cls} onClick={() => handleDayClick(dateStr)} aria-pressed={isStart || isEnd}>
              <span>{day}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
