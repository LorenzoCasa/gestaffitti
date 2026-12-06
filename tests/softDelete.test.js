/**
 * softDelete.test.js — Fase 0: soft delete verificato, mai DELETE fisico
 * Run: node --test tests/softDelete.test.js
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  isMissingDeletedAtColumn,
  selectActive,
  softDeleteRow,
  restoreRow,
  selectDeleted,
} from "../src/utils/softDelete.js";

/**
 * Finto client supabase in memoria. Supporta: from().select/update/delete,
 * eq, is, not, order, select dopo update. hasColumn=false simula migration
 * non applicata (errore 42703 se la query tocca deleted_at).
 */
function fakeSupabase(rows, { hasColumn = true, ops = [] } = {}) {
  return {
    from(table) {
      const st = { table, filters: [], update: null, del: false, touchesCol: false };
      const q = {
        select() { return q; },
        update(values) { st.update = values; if ("deleted_at" in values) st.touchesCol = true; return q; },
        delete() { st.del = true; return q; },
        eq(col, v) { st.filters.push(r => r[col] === v); return q; },
        is(col, v) { if (col === "deleted_at") st.touchesCol = true; st.filters.push(r => (r[col] ?? null) === v); return q; },
        not(col, op, v) { if (col === "deleted_at") st.touchesCol = true; st.filters.push(r => (r[col] ?? null) !== v); return q; },
        order() { return q; },
        then(resolve, reject) {
          ops.push({ table, update: st.update, del: st.del });
          if (st.touchesCol && !hasColumn) {
            return Promise.resolve({ data: null, error: { code: "42703", message: "column bookings.deleted_at does not exist" } }).then(resolve, reject);
          }
          const matched = rows.filter(r => st.filters.every(f => f(r)));
          if (st.del) { for (const m of matched) rows.splice(rows.indexOf(m), 1); }
          if (st.update) { for (const m of matched) Object.assign(m, st.update); }
          return Promise.resolve({ data: matched.map(m => ({ ...m })), error: null }).then(resolve, reject);
        },
      };
      return q;
    },
  };
}

test("isMissingDeletedAtColumn", () => {
  assert.equal(isMissingDeletedAtColumn({ code: "42703", message: "x" }), true);
  assert.equal(isMissingDeletedAtColumn({ message: "Could not find the 'deleted_at' column of 'bookings' in the schema cache" }), true);
  assert.equal(isMissingDeletedAtColumn({ code: "42501", message: "permission denied" }), false);
  assert.equal(isMissingDeletedAtColumn(null), false);
});

test("softDeleteRow: marca deleted_at e il record RESTA nel DB", async () => {
  const rows = [{ id: "b1", deleted_at: null }, { id: "b2", deleted_at: null }];
  const ops = [];
  const r = await softDeleteRow(fakeSupabase(rows, { ops }), "bookings", "b1", new Date("2030-01-02T03:04:05Z"));
  assert.equal(r.ok, true);
  assert.equal(rows.length, 2, "nessuna cancellazione fisica");
  assert.equal(rows[0].deleted_at, "2030-01-02T03:04:05.000Z");
  assert.ok(ops.every(o => !o.del), "nessuna operazione DELETE");
});

test("softDeleteRow: 0 righe aggiornate (RLS / già eliminato) → errore, non successo silenzioso", async () => {
  const rows = [{ id: "b1", deleted_at: "2030-01-01T00:00:00Z" }];
  const r = await softDeleteRow(fakeSupabase(rows), "bookings", "b1");
  assert.equal(r.ok, false);
  const r2 = await softDeleteRow(fakeSupabase([]), "bookings", "missing");
  assert.equal(r2.ok, false);
});

test("softDeleteRow: migration mancante → errore chiaro e nessun DELETE fisico di ripiego", async () => {
  const rows = [{ id: "b1" }];
  const ops = [];
  const r = await softDeleteRow(fakeSupabase(rows, { hasColumn: false, ops }), "bookings", "b1");
  assert.equal(r.ok, false);
  assert.match(r.error.message, /migration/);
  assert.equal(rows.length, 1);
  assert.ok(ops.every(o => !o.del));
});

test("restoreRow: deleted_at → null", async () => {
  const rows = [{ id: "b1", deleted_at: "2030-01-01T00:00:00Z" }];
  const r = await restoreRow(fakeSupabase(rows), "bookings", "b1");
  assert.equal(r.ok, true);
  assert.equal(rows[0].deleted_at, null);
  assert.equal(r.row.id, "b1");
  assert.equal((await restoreRow(fakeSupabase(rows), "bookings", "b1")).ok, false, "già attivo");
});

test("selectActive: esclude le righe eliminate", async () => {
  const sb = fakeSupabase([{ id: "a", deleted_at: null }, { id: "b", deleted_at: "2030-01-01" }]);
  const { data } = await selectActive(f => f(sb.from("bookings").select("*")).order("checkin"));
  assert.deepEqual(data.map(r => r.id), ["a"]);
});

test("selectActive: senza colonna ripiega sulla query non filtrata", async () => {
  const sb = fakeSupabase([{ id: "a" }, { id: "b" }], { hasColumn: false });
  const { data, error } = await selectActive(f => f(sb.from("bookings").select("*")));
  assert.equal(error, null);
  assert.equal(data.length, 2);
});

test("selectDeleted: elenca solo eliminati; [] se migration mancante", async () => {
  const sb = fakeSupabase([{ id: "a", deleted_at: null }, { id: "b", deleted_at: "2030-01-01" }]);
  assert.deepEqual((await selectDeleted(sb, "bookings")).data.map(r => r.id), ["b"]);
  assert.deepEqual((await selectDeleted(fakeSupabase([{ id: "a" }], { hasColumn: false }), "bookings")).data, []);
});

test("guard: nessun .delete() fisico nel codice applicativo (src/)", () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
  const offenders = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(jsx?|mjs|tsx?)$/.test(e.name) && !e.name.startsWith("test-")) {
        const src = fs.readFileSync(p, "utf8");
        if (/\.delete\(\s*\)/.test(src)) offenders.push(path.relative(root, p));
      }
    }
  };
  walk(root);
  assert.deepEqual(offenders, [], `DELETE fisico trovato in: ${offenders.join(", ")}`);
});
