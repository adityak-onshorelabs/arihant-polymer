#!/usr/bin/env node
/*
 * Sample validation (brief section 8): one published grade per polymer / group / subgroup,
 * checked against the exact workbook row it came from, and against the live product page.
 *
 *   BASE=http://localhost:3000 node scripts/qa/validate-samples.mjs
 *
 * Reads the raw cell snapshot (data/workbooks/raw-rows.json), not the build script's own
 * logic, so a mapping mistake in build-catalogue.mjs shows up here as a mismatch.
 * Writes delivery/evidence/sample-validation.md and .json.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = process.env.BASE ?? "http://localhost:3000";
const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));

const raw = read("data/workbooks/raw-rows.json");
const productsFile = read("src/content/products.json");
const products = Array.isArray(productsFile) ? productsFile : productsFile.products;
const WEBSITE = /^Current website/;

// Raw row lookup: workbook name + tab (trimmed) + row number -> cells.
const rows = new Map();
for (const wb of raw.workbooks)
  for (const t of wb.tabs) for (const r of t.rows) rows.set(`${wb.name}|${t.tab.trim()}|${r.row}`, r.cells);

const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const num = (s) => {
  const n = Number(String(s).replace(/[^\d.eE+-]/g, ""));
  return Number.isFinite(n) && String(s).trim() !== "" ? n : null;
};
const cellText = (c) => (c.t === "float" && Number.isInteger(Number(c.v)) ? String(Number(c.v)) : String(c.v).trim());

// One sample per polymer / group / subgroup combination: the first by brand then code.
const combos = new Map();
for (const p of [...products].sort((a, b) => `${a.brand} ${a.code}`.localeCompare(`${b.brand} ${b.code}`))) {
  const src = p.sources.find((s) => !WEBSITE.test(s.file));
  if (!src) continue;
  const key = `${p.polymer} / ${p.groups.join(" + ") || "(no group)"} / ${p.subgroups.join(" + ") || "-"}`;
  if (!combos.has(key)) combos.set(key, { p, src });
}

const results = [];
for (const [combo, { p, src }] of [...combos].sort(([a], [b]) => a.localeCompare(b))) {
  const cells = rows.get(`${src.file}|${src.tab.trim()}|${src.row}`);
  const issues = [];
  if (!cells) issues.push("source row not found in the snapshot");
  const vals = cells ? Object.values(cells).map(cellText) : [];

  // Code: exact text, or the same number for codes the sheet stored as numbers.
  const codeOk = vals.some((v) => norm(v) === norm(p.code) || (num(v) !== null && num(v) === num(p.code) && /^\d+(\.\d+)?$/.test(p.code)));
  if (!codeOk) issues.push(`code ${p.code} not in row`);

  // Brand: the label written in the sheet (before alias), or the canonical brand.
  const brandOk = vals.some((v) => [p.brandLabel, p.brand].some((b) => b && norm(v) === norm(b)));
  if (!brandOk) issues.push(`brand ${p.brandLabel ?? p.brand} not in row`);

  // Property: the published value must come from a cell in the row (or be "not listed").
  const prop = p.property;
  let propNote = "not listed";
  if (prop && prop.sourceText != null && prop.sourceText !== "") {
    const st = String(prop.sourceText).trim();
    const ok = vals.some((v) => norm(v) === norm(st) || (num(v) !== null && num(v) === num(st)));
    propNote = `${prop.kind} ${prop.display}`;
    if (!ok) issues.push(`${prop.kind} source text "${st}" not in row`);
    if (prop.value != null && num(st) !== null && !/[-–]/.test(st) && Math.abs(prop.value - num(st)) > 1e-9)
      issues.push(`${prop.kind} value ${prop.value} differs from cell ${st}`);
  } else if (prop?.display && !/not listed/i.test(prop.display)) {
    propNote = `${prop.kind ?? "property"} ${prop.display}`;
  }

  // Live page: the grade code and the published property show on the product page.
  let page = "not checked";
  try {
    const res = await fetch(`${BASE}/products/${p.slug}`);
    const html = (await res.text()).replace(/<!-- -->/g, "");
    const showsCode = html.includes(p.code.replace(/&/g, "&amp;"));
    const showsProp = !prop?.display || html.includes(prop.display.replace(/&/g, "&amp;"));
    page = res.status === 200 && showsCode && showsProp ? "ok" : `status ${res.status}${showsCode ? "" : ", code missing"}${showsProp ? "" : ", property missing"}`;
    if (page !== "ok") issues.push(`page: ${page}`);
  } catch (e) {
    page = `fetch failed: ${e.message}`;
    issues.push(page);
  }

  results.push({
    combo,
    slug: p.slug,
    brand: p.brand,
    code: p.code,
    property: propNote,
    source: `${src.file}, tab "${src.tab.trim()}", row ${src.row}`,
    sourceRow: cells ? Object.entries(cells).map(([c, v]) => `${c}=${cellText(v)}`).join(" · ") : null,
    groupEvidence: p.groupEvidence ?? [],
    flags: p.flags ?? [],
    page,
    pass: issues.length === 0,
    issues,
  });
}

const passed = results.filter((r) => r.pass).length;
writeFileSync(join(root, "delivery/evidence/sample-validation.json"), JSON.stringify({ base: BASE, checked: results.length, passed, results }, null, 2) + "\n");

const esc = (s) => String(s).replace(/\|/g, "\\|");
const md = [
  "# Sample validation: one grade per polymer group",
  "",
  `One published grade per polymer / group / subgroup (${results.length} combinations), checked against its workbook row in the 7 Dec 2026 snapshot and against its live product page.`,
  "",
  "Checks: the grade code and brand label are in the row; the published MFI, K-value or IV comes from a cell in the row; the product page shows the code and the value.",
  "",
  `**Result: ${passed} of ${results.length} pass.** Generated by \`scripts/qa/validate-samples.mjs\`.`,
  "",
  "| Group | Grade | Published value | Source row | Result |",
  "|---|---|---|---|---|",
  ...results.map((r) => `| ${esc(r.combo)} | [${esc(r.brand)} ${esc(r.code)}](${BASE}/products/${r.slug}) | ${esc(r.property)} | ${esc(r.source)}: ${esc(r.sourceRow ?? "missing")} | ${r.pass ? "Pass" : `**Fail:** ${esc(r.issues.join("; "))}`}${r.flags.includes("value-disputed") ? " (value being confirmed)" : ""} |`),
  "",
].join("\n");
writeFileSync(join(root, "delivery/evidence/sample-validation.md"), md);
console.log(`${passed}/${results.length} pass`);
for (const r of results.filter((x) => !x.pass)) console.log(`FAIL ${r.combo}: ${r.brand} ${r.code}: ${r.issues.join("; ")}\n     row: ${r.sourceRow}`);
