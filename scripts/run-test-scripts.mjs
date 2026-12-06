/**
 * run-test-scripts.mjs — Esegue TUTTI gli script di test standalone (Fase 0)
 *
 * Scopre automaticamente:
 *   src/utils/test-*.mjs
 *   supabase/functions/<nome>/test-*.mjs
 * e li esegue uno per uno con Node. Esce con codice 1 se anche uno solo
 * fallisce (o se non ne trova nessuno). Uno script nuovo che segue la
 * convenzione test-*.mjs entra in CI senza toccare la configurazione.
 *
 * Include il guard H13 (src/utils/test-hostConfig.mjs).
 *
 * Run: npm run test:scripts
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function findScripts(dir, recursive) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && recursive) out.push(...findScripts(p, recursive));
    else if (e.isFile() && /^test-.*\.mjs$/.test(e.name)) out.push(p);
  }
  return out;
}

const scripts = [
  ...findScripts(path.join(ROOT, "src", "utils"), false),
  ...findScripts(path.join(ROOT, "supabase", "functions"), true),
].sort();

if (scripts.length === 0) {
  console.error("Nessuno script di test trovato.");
  process.exit(1);
}

const failed = [];
for (const script of scripts) {
  const rel = path.relative(ROOT, script);
  const res = spawnSync(process.execPath, [script], { cwd: ROOT, encoding: "utf8" });
  if (res.status === 0) {
    console.log(`✓ ${rel}`);
  } else {
    failed.push(rel);
    console.log(`✗ ${rel} (exit ${res.status ?? res.signal})`);
    console.log((res.stdout ?? "") + (res.stderr ?? ""));
  }
}

console.log(`\n${scripts.length - failed.length}/${scripts.length} script passati`);
if (failed.length > 0) {
  console.error(`Falliti: ${failed.join(", ")}`);
  process.exit(1);
}
