-- ═══════════════════════════════════════════════════════════════════════════
--  Fase 0 — Soft delete per prenotazioni, spese e regole agente
--
--  ⚠️  NON APPLICATA AUTOMATICAMENTE — DA VERIFICARE SUL DB.
--  Va applicata manualmente dal proprietario PRIMA del deploy del frontend
--  di questa PR (il frontend ha un fallback se la colonna manca, ma senza
--  colonna l'eliminazione viene rifiutata con un messaggio d'errore:
--  nessun record viene mai cancellato fisicamente dall'app).
--
--  Principio: nessuna eliminazione fisica dall'app. "Eliminare" significa
--  valorizzare deleted_at; il record resta nel DB ed è recuperabile
--  (deleted_at = NULL). Le viste normali filtrano deleted_at IS NULL.
--  apartments usa già il soft delete esistente (active = false).
--
--  Idempotente: si può rieseguire senza effetti collaterali.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── STEP 1: colonne deleted_at ──────────────────────────────────────────────
ALTER TABLE bookings        ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL;
ALTER TABLE expenses        ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL;
ALTER TABLE agent_apt_rules ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL;

COMMENT ON COLUMN bookings.deleted_at        IS 'Soft delete: valorizzata = eliminata (recuperabile). NULL = attiva.';
COMMENT ON COLUMN expenses.deleted_at        IS 'Soft delete: valorizzata = eliminata (recuperabile). NULL = attiva.';
COMMENT ON COLUMN agent_apt_rules.deleted_at IS 'Soft delete: valorizzata = eliminata (recuperabile). NULL = attiva.';

-- ── STEP 2: indici parziali sulle righe attive ──────────────────────────────
CREATE INDEX IF NOT EXISTS bookings_active_apt_checkin_idx
  ON bookings (apt, checkin) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS expenses_active_date_idx
  ON expenses (date) WHERE deleted_at IS NULL;

-- ── STEP 3 (consigliato): impedire DELETE fisici dal client ─────────────────
-- Le policy RLS M5B sono "FOR ALL" e quindi consentono anche DELETE.
-- Revocare il privilegio DELETE ai ruoli client rende il soft delete
-- obbligatorio anche se qualcuno chiama l'API direttamente.
-- service_role (Edge Functions / dashboard) mantiene DELETE.
-- DA VERIFICARE SUL DB: controllare che nessun flusso esistente (es. Make,
-- script manuali con chiave anon/authenticated) faccia DELETE su queste tabelle.
REVOKE DELETE ON bookings        FROM anon, authenticated;
REVOKE DELETE ON expenses        FROM anon, authenticated;
REVOKE DELETE ON agent_apt_rules FROM anon, authenticated;

-- ── STEP 4 (OPZIONALE, commentato): vincolo anti-sovrapposizione a livello DB ─
-- Il controllo sovrapposizione è già nel frontend (src/utils/bookingValidation.js).
-- Per garantirlo anche lato DB serve un exclusion constraint. Prima di
-- abilitarlo VERIFICARE che i dati esistenti non abbiano sovrapposizioni:
--
--   SELECT a.id, b.id, a.apt, a.checkin, a.checkout, b.checkin, b.checkout
--   FROM bookings a JOIN bookings b
--     ON a.apt = b.apt AND a.id < b.id
--    AND a.deleted_at IS NULL AND b.deleted_at IS NULL
--    AND a.status IN ('confirmed','pending_payment','manual_block')
--    AND b.status IN ('confirmed','pending_payment','manual_block')
--    AND daterange(a.checkin, a.checkout) && daterange(b.checkin, b.checkout);
--
-- Se la query restituisce 0 righe:
--
-- CREATE EXTENSION IF NOT EXISTS btree_gist;
-- ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap
--   EXCLUDE USING gist (apt WITH =, daterange(checkin, checkout) WITH &&)
--   WHERE (deleted_at IS NULL AND status IN ('confirmed','pending_payment','manual_block'));
--
-- ── STEP 5 (OPZIONALE, commentato): date valide a livello DB ────────────────
-- ALTER TABLE bookings ADD CONSTRAINT bookings_checkout_after_checkin
--   CHECK (checkout > checkin) NOT VALID;
-- -- poi, dopo aver verificato i dati: ALTER TABLE bookings VALIDATE CONSTRAINT bookings_checkout_after_checkin;

-- ── VERIFICA POST-MIGRATION (manuale) ───────────────────────────────────────
-- SELECT table_name, column_name FROM information_schema.columns
--  WHERE column_name = 'deleted_at' AND table_schema = 'public';
-- → bookings, expenses, agent_apt_rules
--
-- Recupero di un record eliminato (esempio):
-- UPDATE bookings SET deleted_at = NULL WHERE id = '<id>';
-- Elenco eliminati:
-- SELECT id, apt, guest, checkin, checkout, deleted_at FROM bookings WHERE deleted_at IS NOT NULL;
