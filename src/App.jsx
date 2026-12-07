import { useState } from "react";
import LoadingScreen from "./components/LoadingScreen";
import LoginScreen from "./components/LoginScreen";
import ResetPasswordScreen from "./components/ResetPasswordScreen";
import CleanerView from "./components/CleanerView";
import OperationsSection from "./components/owner/sections/OperationsSection";
import GuestsSection from "./components/owner/sections/GuestsSection";
import SettingsSection from "./components/owner/sections/SettingsSection";
import BookingsSection from "./components/owner/sections/BookingsSection";
import FinancesSection from "./components/owner/sections/FinancesSection";
import MessaggiSection from "./components/owner/sections/MessaggiSection";
import ManagerAgentSection from "./components/owner/sections/ManagerAgentSection";
import CalendarSection from "./components/owner/sections/CalendarSection";
import BookingSheet from "./components/bookings/BookingSheet";
import TodaySection from "./components/owner/sections/TodaySection";
import AppShell from "./components/shell/AppShell";
import { PageHeader, Segmented, Button, Icon } from "./components/ui";
import useSupabaseData from "./hooks/useSupabaseData";
import useAgentData from "./hooks/useAgentData";
import useTheme from "./design/useTheme";
import { aptTone as resolveAptTone } from "./design/aptTone";
import { groupInboxByThread } from "./utils/groupInboxByThread";
import { bookingIdsToReply } from "./utils/bookingStatus";
import { localIsoDate } from "./utils/todayOverview";

const NAV = [
  { id: "oggi",         label: "Oggi",         icon: "today" },
  { id: "prenotazioni", label: "Prenotazioni", icon: "calendar" },
  { id: "spese",        label: "Spese",        icon: "wallet" },
  { id: "messaggi",     label: "Messaggi",     icon: "message" },
  { id: "impostazioni", label: "Impostazioni", icon: "settings" },
];

// Sotto-viste: tutte le schermate esistenti restano raggiungibili.
const BOOKING_VIEWS = [
  { id: "elenco",     label: "Elenco" },
  { id: "calendario", label: "Calendario" },
  { id: "ospiti",     label: "Ospiti" },
  { id: "operazioni", label: "Pulizie e check-in" },
];
const MESSAGE_VIEWS = [
  { id: "inbox",  label: "In arrivo" },
  { id: "agente", label: "Agente" },
];
const THEMES = [
  { id: "system", label: "Automatico" },
  { id: "light",  label: "Chiaro" },
  { id: "dark",   label: "Scuro" },
];
const FILTERED_SECTIONS = ["oggi", "prenotazioni", "spese"];

// ────────────────────────────────────────────
//  OWNER VIEW
// ────────────────────────────────────────────
function OwnerView({user,bookings,expenses,onAddBooking,onUpdateBooking,onDeleteBooking,onToggleCleaning,onToggleCheckin,onToggleDeposit,onToggleBalance,onAddExpense,onUpdateExpense,onDeleteExpense,onToggleExpensePaid,onLogout,apartments,onAddApartment,onUpdateApartment,onDeleteApartment,categories,inbox,decisions,aptRules,agentLoading,updateInboxStatus,markThreadReplied,markDecisionSent,approveDecision}) {
  // Colori/etichette per le sezioni legacy (stile invariato)
  const aptColor=(id)=>{ if(id==="property") return "#8a7a60"; return apartments.find(a=>a.id===id)?.color||"#c9a96e"; };
  const aptLabel=(id)=>{ if(id==="property") return "Immobile / Comune"; return apartments.find(a=>a.id===id)?.label||id; };
  // Colori del nuovo design (apt1 blu, apt2 arancio)
  const aptTone=(id)=>resolveAptTone(id, apartments);
  const realApts=apartments.filter(a=>a.id!=="all");

  const [theme,setTheme]=useTheme();
  const [activeFilter,setActiveFilter]=useState("all");
  const [section,setSection]=useState("oggi");
  const [bookingView,setBookingView]=useState("elenco");
  const [messageView,setMessageView]=useState("inbox");
  // Pannello prenotazione: null | { id } (dettaglio) | { isNew: true }
  const [sheet,setSheet]=useState(null);

  const threadsToReply=groupInboxByThread(inbox??[]).filter(t=>t.hasNewMessages).length;
  const toReplyIds=bookingIdsToReply(inbox??[]);

  const filtered=(arr)=>activeFilter==="all"?arr:arr.filter(x=>x.apt===activeFilter);
  const filteredBookings=filtered(bookings).sort((a,b)=>a.checkin>b.checkin?1:-1);
  const filteredExpenses=filtered(expenses).sort((a,b)=>a.date>b.date?-1:1);

  const today=new Date().toISOString().split("T")[0]; // legacy: invariato per le sezioni esistenti
  const localToday=localIsoDate();
  const aptIds=activeFilter==="all"?realApts.map(a=>a.id):[activeFilter];

  const navItems=NAV.map(n=>n.id==="messaggi"?{...n,badge:threadsToReply}:n);

  const aptFilter=FILTERED_SECTIONS.includes(section)&&apartments.length>2&&(
    <Segmented
      ariaLabel="Filtra per appartamento"
      value={activeFilter}
      onChange={setActiveFilter}
      options={apartments.map(a=>({id:a.id,label:a.label,dot:a.id==="all"?undefined:aptTone(a.id)}))}
    />
  );

  return (
    <AppShell
      items={navItems}
      active={section}
      onSelect={setSection}
      sidebarFooter={
        <button type="button" className="ga-nav-item" onClick={onLogout}>
          <Icon name="logout" /><span className="ga-nav-item__label">Esci</span>
        </button>
      }
    >
      {realApts.length===0&&(
        <div className="ga-notice">
          <span>Nessun appartamento configurato. Vai in <strong>Impostazioni</strong> per aggiungere il primo.</span>
        </div>
      )}

      {/* OGGI */}
      {section==="oggi"&&(
        <TodaySection
          bookings={filtered(bookings)}
          inbox={inbox??[]}
          agentLoading={agentLoading}
          aptIds={aptIds}
          today={localToday}
          aptTone={aptTone}
          aptLabel={aptLabel}
          onToggleCheckin={onToggleCheckin}
          onToggleCleaning={onToggleCleaning}
          onToggleDeposit={onToggleDeposit}
          onNavigate={setSection}
          headerAside={aptFilter}
        />
      )}

      {/* PRENOTAZIONI (elenco, calendario, ospiti, operazioni) */}
      {section==="prenotazioni"&&(
        <>
          <PageHeader
            title="Prenotazioni"
            aside={<Button variant="primary" onClick={()=>{ if(realApts.length===0){ alert("Nessun appartamento configurato. Aggiungine uno in Impostazioni."); return; } setSheet({isNew:true}); }}><Icon name="plus" className="ga-icon ga-icon--sm"/>Nuova</Button>}
          />
          <div className="ga-toolbar">
            <Segmented ariaLabel="Vista prenotazioni" value={bookingView} onChange={setBookingView} options={BOOKING_VIEWS}/>
            {aptFilter}
          </div>
          {bookingView==="elenco"&&(
            <BookingsSection
              filteredBookings={filtered(bookings)}
              today={localToday}
              aptTone={aptTone}
              aptLabel={aptLabel}
              toReplyIds={toReplyIds}
              onOpen={b=>setSheet({id:b.id})}
            />
          )}
          {bookingView==="calendario"&&(
            <CalendarSection
              bookings={filtered(bookings)}
              realApts={activeFilter==="all"?realApts:realApts.filter(a=>a.id===activeFilter)}
              aptTone={aptTone}
              aptLabel={aptLabel}
              today={localToday}
              toReplyIds={toReplyIds}
              onOpen={b=>setSheet({id:b.id})}
            />
          )}
          {(bookingView==="ospiti"||bookingView==="operazioni")&&(
            <div className="ga-legacy">
              {bookingView==="ospiti"&&(
                <GuestsSection filteredBookings={filteredBookings} aptColor={aptColor} aptLabel={aptLabel}/>
              )}
              {bookingView==="operazioni"&&(
                <OperationsSection
                  filteredBookings={filteredBookings}
                  aptColor={aptColor}
                  aptLabel={aptLabel}
                  onToggleCleaning={onToggleCleaning}
                  onToggleCheckin={onToggleCheckin}
                  today={today}
                />
              )}
            </div>
          )}
        </>
      )}

      {/* Pannello prenotazione (dettaglio, modifica, nuova): sempre sui dati correnti */}
      {sheet&&(()=>{
        const current=sheet.isNew?null:bookings.find(b=>b.id===sheet.id);
        if(!sheet.isNew&&!current) return null;
        return (
          <BookingSheet
            key={sheet.isNew?"new":sheet.id}
            booking={current}
            realApts={realApts}
            today={localToday}
            aptTone={aptTone}
            aptLabel={aptLabel}
            toReply={!!current&&toReplyIds.has(current.id)}
            onClose={()=>setSheet(null)}
            onAddBooking={onAddBooking}
            onUpdateBooking={onUpdateBooking}
            onDeleteBooking={onDeleteBooking}
            onToggleDeposit={onToggleDeposit}
            onToggleBalance={onToggleBalance}
            onOpenMessages={()=>{ setSheet(null); setSection("messaggi"); setMessageView("inbox"); }}
          />
        );
      })()}

      {/* SPESE */}
      {section==="spese"&&(
        <>
          <PageHeader title="Spese" aside={aptFilter}/>
          <FinancesSection
            filteredExpenses={filteredExpenses}
            filteredBookings={filteredBookings}
            realApts={realApts}
            aptTone={aptTone}
            aptLabel={aptLabel}
            onAddExpense={onAddExpense}
            onUpdateExpense={onUpdateExpense}
            onDeleteExpense={onDeleteExpense}
            onToggleExpensePaid={onToggleExpensePaid}
            categories={categories}
          />
        </>
      )}

      {/* MESSAGGI (inbox operativa + agente interno) */}
      {section==="messaggi"&&(
        <>
          <PageHeader title="Messaggi" aside={<Segmented ariaLabel="Vista messaggi" value={messageView} onChange={setMessageView} options={MESSAGE_VIEWS}/>}/>
          <div className="ga-legacy">
            {messageView==="inbox"&&(
              <MessaggiSection user={user} apartments={apartments} bookings={bookings} inbox={inbox??[]} decisions={decisions??[]} aptRules={aptRules??[]} agentLoading={agentLoading} updateInboxStatus={updateInboxStatus} markThreadReplied={markThreadReplied} markDecisionSent={markDecisionSent} approveDecision={approveDecision}/>
            )}
            {messageView==="agente"&&(
              <ManagerAgentSection
                bookings={bookings}
                apartments={apartments}
                inbox={inbox??[]}
                decisions={decisions??[]}
                agentLoading={agentLoading}
                onAddBooking={onAddBooking}
                onUpdateBooking={onUpdateBooking}
              />
            )}
          </div>
        </>
      )}

      {/* IMPOSTAZIONI */}
      {section==="impostazioni"&&(
        <>
          <PageHeader title="Impostazioni" subtitle={user?.email}/>
          <div className="ga-toolbar">
            <Segmented ariaLabel="Tema" value={theme} onChange={setTheme} options={THEMES}/>
            <Button onClick={onLogout}>Esci</Button>
          </div>
          <div className="ga-legacy">
            <SettingsSection
              user={user}
              realApts={realApts}
              bookings={bookings}
              onAddApartment={onAddApartment}
              onUpdateApartment={onUpdateApartment}
              onDeleteApartment={onDeleteApartment}
              categories={categories}
            />
          </div>
        </>
      )}
    </AppShell>
  );
}

// ────────────────────────────────────────────
//  ROOT
// ────────────────────────────────────────────
export default function App() {
  const {
    user, loading, profileError, aptLoadError, needsPasswordReset,
    bookings, expenses, apartments, categories,
    handleLogout,
    addBooking, updateBooking, deleteBooking,
    toggleCleaning, toggleCheckin, toggleDeposit, toggleBalance,
    addExpense, updateExpense, deleteExpense, toggleExpensePaid,
    addApartment, updateApartment, deleteApartment,
  } = useSupabaseData();
  const { inbox, decisions, aptRules, agentLoading, updateInboxStatus, markThreadReplied, markDecisionSent, approveDecision } = useAgentData(user);

  if (loading) return <LoadingScreen />;
  if (needsPasswordReset) return <ResetPasswordScreen />;
  if (!user) return <LoginScreen profileError={profileError} />;
  if (aptLoadError) return (
    <div className="ga-center">
      <h1 className="ga-title">Errore caricamento appartamenti</h1>
      <p className="ga-subtitle">Impossibile leggere la tabella apartments da Supabase.<br/>Verifica la connessione e le policy RLS.</p>
      <Button variant="primary" size="lg" onClick={handleLogout} style={{marginTop:"var(--ga-s-4)"}}>Esci e riprova</Button>
    </div>
  );
  if (user.role === "cleaner") return <CleanerView bookings={bookings} onToggleCleaning={toggleCleaning} onLogout={handleLogout} apartments={apartments} />;

  return (
    <OwnerView
      user={user} bookings={bookings} expenses={expenses}
      onAddBooking={addBooking} onUpdateBooking={updateBooking} onDeleteBooking={deleteBooking}
      onToggleCleaning={toggleCleaning} onToggleCheckin={toggleCheckin} onToggleDeposit={toggleDeposit} onToggleBalance={toggleBalance}
      onAddExpense={addExpense} onUpdateExpense={updateExpense} onDeleteExpense={deleteExpense} onToggleExpensePaid={toggleExpensePaid}
      onLogout={handleLogout}
      apartments={apartments} onAddApartment={addApartment} onUpdateApartment={updateApartment} onDeleteApartment={deleteApartment}
      categories={categories}
      inbox={inbox} decisions={decisions} aptRules={aptRules} agentLoading={agentLoading} updateInboxStatus={updateInboxStatus} markThreadReplied={markThreadReplied} markDecisionSent={markDecisionSent} approveDecision={approveDecision}

    />
  );
}
