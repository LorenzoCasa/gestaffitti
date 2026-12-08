import { useState, useEffect } from "react";
import { supabase } from "../supabaseClient";
import { APT_ALL, CATEGORIES_FALLBACK } from "../constants";
import { dbToBooking, bookingToDb } from "../utils/bookingUtils";
import { selectActive, softDeleteRow, restoreRow, selectDeleted } from "../utils/softDelete";
import { validateBookingForSave } from "../utils/bookingValidation";

export default function useSupabaseData() {
  const [user, setUser] = useState(null);
  const [profileError, setProfileError] = useState(false);
  const [aptLoadError, setAptLoadError] = useState(false);
  const [needsPasswordReset, setNeedsPasswordReset] = useState(false);
  const [bookings, setBookings] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [apartments, setApartments] = useState([]);
  const [categories, setCategories] = useState(CATEGORIES_FALLBACK);
  const [loading, setLoading] = useState(true);

  async function handleSession(session) {
    setProfileError(false);
    console.log("[handleSession] uid:", session.user.id, "email:", session.user.email);
    try {
      const { data: profile, error } = await supabase.from("profiles").select("role").eq("id", session.user.id).single();
      console.log("[handleSession] profile:", profile, "error:", error);
      if (error || !profile) {
        console.error("[auth] Profilo non trovato per", session.user.id, error?.message);
        setProfileError(true);
        return;
      }
      setUser({ id: session.user.id, email: session.user.email, role: profile.role });
      const [{ data: bData }, { data: eData }, { data: aptData, error: aptErr }, { data: catData }] = await Promise.all([
        // Soft delete: solo righe attive (deleted_at IS NULL)
        selectActive(active => active(supabase.from("bookings").select("*")).order("checkin")),
        selectActive(active => active(supabase.from("expenses").select("*")).order("date", { ascending: false })),
        supabase.from("apartments").select("*").eq("active", true).order("label"),
        supabase.from("expense_categories").select("*").eq("active", true).order("sort_order"),
      ]);
      if (bData) setBookings(bData.map(dbToBooking));
      if (eData) setExpenses(eData);
      if (aptErr) {
        console.error("[apartments] Errore caricamento:", aptErr.message);
        setAptLoadError(true);
      } else {
        setAptLoadError(false);
        setApartments(aptData?.length ? [APT_ALL, ...aptData] : [APT_ALL]);
      }
      if (catData?.length) setCategories(catData);
    } catch (err) {
      console.error("[handleSession] Errore inatteso:", err);
      setProfileError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let isMounted = true;

    // Inizializzazione esplicita al mount: non dipende da INITIAL_SESSION.
    // getSession() legge subito da localStorage, non soffre del problema
    // React Strict Mode (doppio mount) né di ritardi nel token refresh.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!isMounted) return;
      // Se l'URL contiene type=recovery, aspetta l'evento PASSWORD_RECOVERY da onAuthStateChange
      if (window.location.hash.includes("type=recovery")) return;
      if (session) handleSession(session);
      else setLoading(false);
    });

    // Ascolta solo i cambiamenti successivi (login / logout / recovery)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      console.log("[auth] evento:", event, "user:", session?.user?.email || "none");
      if (event === "SIGNED_IN" && session) {
        setLoading(true);
        handleSession(session);
      } else if (event === "PASSWORD_RECOVERY" && session) {
        setNeedsPasswordReset(true);
        setLoading(false);
      } else if (event === "USER_UPDATED" && session) {
        setNeedsPasswordReset(false);
        setLoading(true);
        handleSession(session);
      } else if (event === "SIGNED_OUT") {
        setUser(null); setProfileError(false); setAptLoadError(false); setNeedsPasswordReset(false);
        setBookings([]); setExpenses([]); setApartments([]); setCategories(CATEGORIES_FALLBACK);
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const expensesWithMeta = expenses.map(e => ({ ...e, paid: e.paid || false, notes: e.notes || "", rate_group: e.rate_group || null }));

  // ── Apartments ──────────────────────────────
  const addApartment = async (apt) => {
    const { data, error } = await supabase.from("apartments").insert({ id: apt.id, label: apt.label, color: apt.color, active: true, owner_id: user?.id }).select().single();
    if (error) { alert("Errore salvataggio appartamento: " + error.message); return; }
    if (data) setApartments(prev => [...prev, data]);
  };
  const updateApartment = async (apt) => {
    const { error } = await supabase.from("apartments").update({ label: apt.label, color: apt.color }).eq("id", apt.id);
    if (!error) setApartments(prev => prev.map(a => a.id === apt.id ? apt : a));
  };
  const deleteApartment = async (id) => {
    // Soft-delete: imposta active=false invece di eliminare, per preservare lo storico.
    // Esito verificato: RLS può far "riuscire" un update su 0 righe.
    const { data, error } = await supabase.from("apartments").update({ active: false }).eq("id", id).select("id");
    if (error) return { ok: false, error: { message: error.message } };
    if (!Array.isArray(data) || data.length !== 1) return { ok: false, error: { message: "Appartamento non trovato o permessi insufficienti." } };
    setApartments(prev => prev.filter(a => a.id !== id));
    return { ok: true };
  };

  // ── Bookings ─────────────────────────────────
  const addBooking = async (formData) => {
    const row = bookingToDb(formData);
    const check = validateBookingForSave(row, bookings);
    if (!check.ok) return { ok: false, error: { message: check.error } };
    const { data, error } = await supabase.from("bookings").insert(row).select().single();
    if (error) return { ok: false, error };
    if (data) setBookings(bs => [...bs, dbToBooking(data)]);
    return { ok: true };
  };
  const updateBooking = async (id, formData) => {
    const row = bookingToDb(formData);
    // Valida date/sovrapposizioni solo se cambiano apt, date o stato: le
    // modifiche operative (caparra, check-in, note) su dati storici non
    // devono essere bloccate.
    const prev = bookings.find(b => b.id === id);
    const calendarChanged = !prev || prev.apt !== row.apt || prev.checkin !== row.checkin ||
      prev.checkout !== row.checkout || (prev.status ?? "confirmed") !== row.status;
    if (calendarChanged) {
      const check = validateBookingForSave(row, bookings, id);
      if (!check.ok) return { ok: false, error: { message: check.error } };
    }
    const { error } = await supabase.from("bookings").update(row).eq("id", id);
    if (error) return { ok: false, error };
    setBookings(bs => bs.map(b => b.id === id ? { ...formData, id, price: Number(formData.price), deposit: Number(formData.deposit) || 0, status: formData.status ?? "confirmed" } : b));
    return { ok: true };
  };
  // Soft delete: il record resta nel DB (deleted_at) ed è recuperabile.
  // Lo stato locale viene aggiornato SOLO se il DB conferma l'eliminazione.
  const deleteBooking = async (id) => {
    const result = await softDeleteRow(supabase, "bookings", id);
    if (result.ok) setBookings(bs => bs.filter(b => b.id !== id));
    return result;
  };
  const restoreBooking = async (id) => {
    const result = await restoreRow(supabase, "bookings", id);
    if (result.ok) setBookings(bs => [...bs.filter(b => b.id !== id), dbToBooking(result.row)]);
    return result;
  };
  const listDeletedBookings = () => selectDeleted(supabase, "bookings");
  const toggleCleaning = async (id) => {
    const b = bookings.find(x => x.id === id); const newVal = !b.cleaning;
    setBookings(bs => bs.map(x => x.id === id ? { ...x, cleaning: newVal } : x));
    await supabase.from("bookings").update({ cleaning: newVal }).eq("id", id);
  };
  const toggleCheckin = async (id) => {
    const b = bookings.find(x => x.id === id); const newVal = !b.checkinDone;
    setBookings(bs => bs.map(x => x.id === id ? { ...x, checkinDone: newVal } : x));
    await supabase.from("bookings").update({ checkin_done: newVal }).eq("id", id);
  };
  const toggleDeposit = async (id) => {
    const b = bookings.find(x => x.id === id); const newVal = !b.depositPaid;
    setBookings(bs => bs.map(x => x.id === id ? { ...x, depositPaid: newVal } : x));
    await supabase.from("bookings").update({ deposit_paid: newVal }).eq("id", id);
  };
  const toggleBalance = async (id) => {
    const b = bookings.find(x => x.id === id); const newVal = !b.balancePaid;
    setBookings(bs => bs.map(x => x.id === id ? { ...x, balancePaid: newVal } : x));
    await supabase.from("bookings").update({ balance_paid: newVal }).eq("id", id);
  };

  // ── Expenses ─────────────────────────────────
  const buildExpRow = (apt, date, category, notes, amount, rateGroup = null) => ({
    apt, date, category, description: category, notes: notes || "", amount: Number(amount), paid: false,
    ...(rateGroup ? { rate_group: rateGroup } : {}),
  });
  const addExpense = async (formData) => {
    const { paymentType, id: _id, ...rest } = formData;
    const year = rest.date ? rest.date.split("-")[0] : String(new Date().getFullYear());
    let rows = [];
    if (paymentType === "Rata IMU (2 rate)") {
      const rg = `imu_${Date.now()}`; const half = Math.round(Number(rest.amount) / 2 * 100) / 100;
      rows = [buildExpRow(rest.apt, `${year}-06-16`, rest.category, rest.notes, half, rg),
              buildExpRow(rest.apt, `${year}-11-30`, rest.category, rest.notes, half, rg)];
    } else if (paymentType === "Rata Condominio (5 rate)") {
      const rg = `cond_${Date.now()}`; const fifth = Math.round(Number(rest.amount) / 5 * 100) / 100;
      ["02", "04", "06", "09", "11"].forEach(m => rows.push(buildExpRow(rest.apt, `${year}-${m}-15`, rest.category, rest.notes, fifth, rg)));
    } else if (paymentType === "Mensile") {
      const rg = `mens_${Date.now()}`;
      Array.from({ length: 12 }, (_, i) => rows.push(buildExpRow(rest.apt, `${year}-${String(i + 1).padStart(2, "0")}-01`, rest.category, rest.notes, rest.amount, rg)));
    } else {
      rows = [buildExpRow(rest.apt, rest.date, rest.category, rest.notes, rest.amount)];
    }
    console.log("[addExpense] rows:", rows);
    const newExp = [];
    for (const row of rows) {
      const { data, error } = await supabase.from("expenses").insert(row).select().single();
      if (error) { console.error("[addExpense] Errore:", error); alert("Errore: " + error.message); return; }
      if (data) newExp.push(data);
    }
    setExpenses(es => [...es, ...newExp]);
  };
  const updateExpense = async (id, formData) => {
    const { paymentType, id: _id, ...rest } = formData;
    const row = { apt: rest.apt, date: rest.date, category: rest.category, description: rest.category, notes: rest.notes || "", amount: Number(rest.amount), paid: rest.paid || false };
    console.log("[updateExpense] id:", id, "row:", row);
    const { error } = await supabase.from("expenses").update(row).eq("id", id);
    if (error) { console.error("[updateExpense] Errore:", error); alert("Errore: " + error.message); return; }
    setExpenses(es => es.map(e => e.id === id ? { ...row, id } : e));
  };
  const toggleExpensePaid = async (id) => {
    const e = expenses.find(x => x.id === id); if (!e) return;
    const newVal = !(e.paid || false);
    setExpenses(es => es.map(x => x.id === id ? { ...x, paid: newVal } : x));
    await supabase.from("expenses").update({ paid: newVal }).eq("id", id);
  };
  // Soft delete: il record resta nel DB (deleted_at) ed è recuperabile.
  const deleteExpense = async (id) => {
    const result = await softDeleteRow(supabase, "expenses", id);
    if (result.ok) setExpenses(es => es.filter(e => e.id !== id));
    return result;
  };
  const restoreExpense = async (id) => {
    const result = await restoreRow(supabase, "expenses", id);
    if (result.ok) setExpenses(es => [...es.filter(e => e.id !== id), result.row]);
    return result;
  };
  const listDeletedExpenses = () => selectDeleted(supabase, "expenses");

  const handleLogout = async () => { await supabase.auth.signOut(); };

  return {
    user, loading, profileError, aptLoadError, needsPasswordReset,
    bookings, expenses: expensesWithMeta, apartments, categories,
    handleLogout,
    addBooking, updateBooking, deleteBooking, restoreBooking, listDeletedBookings,
    toggleCleaning, toggleCheckin, toggleDeposit, toggleBalance,
    addExpense, updateExpense, deleteExpense, restoreExpense, listDeletedExpenses, toggleExpensePaid,
    addApartment, updateApartment, deleteApartment,
  };
}
