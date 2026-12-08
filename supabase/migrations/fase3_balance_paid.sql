-- Fase 3 — Saldo ricevuto
-- Aggiunge il tracciamento esplicito del saldo incassato su una prenotazione.
-- Finora "Saldo da ricevere" era dedotto (prezzo − caparra ricevuta); questa
-- colonna lo rende uno stato reale, come deposit_paid per la caparra.
--
-- Additiva e sicura: colonna nuova con DEFAULT false, NOT NULL.
-- - L'app in produzione (che fa select * e ignora la colonna) non è toccata.
-- - Gli insert esistenti non impostano balance_paid → vale il DEFAULT false.
-- - Gli update esistenti non includono balance_paid → il valore resta invariato.

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS balance_paid boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN bookings.balance_paid IS
  'Saldo (prezzo meno caparra) effettivamente incassato. Default false.';
