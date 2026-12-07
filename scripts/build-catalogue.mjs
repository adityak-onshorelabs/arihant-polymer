#!/usr/bin/env node
/*
 * Build the product catalogue the website, its filters and Ask Arihant read (brief D01-D03).
 *
 * Sources
 *   1. The four client workbooks (data/workbooks/raw-rows.json, made by
 *      scripts/extract-workbooks.py): the product records. 578 candidate rows.
 *   2. The current website register (src/content/catalogue.data.json, 236 listings crawled
 *      from arihantpolymer.in): photos, spec tables, descriptions, pack/MOQ/delivery and
 *      the URLs buyers already use. It enriches workbook products and, where a listing is
 *      not in the workbooks, is kept as a website-only product for Arbaaz to reconcile.
 *
 * Rules (brief)
 *   - Each tab is mapped on its own; headers are read per block, never assumed by position.
 *   - Every record keeps workbook, tab and row. Every candidate row ends imported, merged
 *     or held; the totals are reconciled, not assumed.
 *   - Identity is brand + exact grade (trimmed, case-insensitive) after approved brand
 *     aliases. Identical codes from different brands stay separate. Codes stay text.
 *   - Numeric MFI / K-value / IV are stored apart from display text, units and conditions.
 *     Missing is null, never zero. Disputed values are marked, never silently corrected.
 *   - "PROVIDED" is a flag, not a file: a datasheet link is published only for a verified PDF.
 *
 * Writes src/content/products.json and data/catalogue/* (import report, exceptions,
 * brand aliases, redirects). Run: node scripts/build-catalogue.mjs
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = JSON.parse(readFileSync(join(root, "data/workbooks/raw-rows.json"), "utf8"));
const SITE = JSON.parse(readFileSync(join(root, "src/content/catalogue.data.json"), "utf8"));
const OUT = join(root, "src/content/products.json");
const DATA = join(root, "data/catalogue");
const DATASHEETS = join(root, "public/datasheets");
mkdirSync(DATA, { recursive: true });

const SITE_SOURCE = "Current website (arihantpolymer.in crawl, 22 Oct 2026)";

/* ================================================================== brands */

/** Aliases the brief approves: RIL/RELIANCE and the various Basell, Borouge and Exxon labels. */
const APPROVED = {
  Reliance: ["RIL", "RELIANCE", "Reliance Industries"],
  LyondellBasell: ["Basell", "BASELL", "BASEL", "Lyondel basel", "LyondellBasell", "Lyondell Basell"],
  Borouge: ["BOROUGE", "borouge", "BOROGUE"],
  ExxonMobil: ["Exxon", "EXXON", "ExxonMobil", "Exxon Mobil"],
};
/** Spelling/capitalisation standardisation (same name). Listed in the alias report for review. */
const STANDARDISED = {
  OPaL: ["Opal", "OPAL"],
  Haldia: ["HALDIA", "HPL Haldia"],
  IOCL: ["IOCL (Paradip)"],
  Luban: ["LUBAN"],
  Lotte: ["LOTTE"],
  SABIC: ["Sabic"],
  Supreme: ["SUPREME"],
  Polimaxx: ["POLIMAXX"],
  Tabriz: ["TABRIZ"],
  Vercell: ["VERCELL"],
  Wankai: ["WANKAI"],
  Billion: ["BILLION"],
  Indorama: ["INDORAMA"],
  Innoplus: ["INNOPLUS"],
  Sumilon: ["SUMILON"],
  Oriental: ["ORIENTAL"],
  Sibur: ["SIBUR"],
  PetroChina: ["PETROCHINA"],
  "Shandong PetroChina": ["SHANDONG PETROCHINA"],
  Plaslene: ["PLASLENE"],
  "Star Resin": ["STAR RESIN"],
  Titan: ["TITAN"],
  Advanced: ["ADVANCED"],
  "Advance Petro": ["ADVANCE PETRO", "Advance petro"],
  Advance: ["ADVANCE"],
  TJPAPC: ["Tjpapc"],
};
/** Possible aliases NOT applied (brief: merge only if identity is confirmed). */
const PENDING = [
  { labels: ["Advanced", "Advance", "Advance Petro"], note: "Brief s7: H154X under 'Advanced' and H154x under 'Advance petro'. Kept as separate brands until Arihant confirms they are one producer." },
  { labels: ["Jinneng", "JENNENG"], note: "Same producer spelt two ways (PP HOMO 'Jinneng' HP500N-JINNENG; PP Raffia 'JENNENG' HP550J)? Confirm spelling." },
  { labels: ["MRPL", "Mangpol"], note: "Mangpol is MRPL's PP trade name on the old website (HR003 under both)." },
  { labels: ["HP", "HPCL"], note: "LLDPE/HDPE 'HP' and PP HOMO 'HPCL': same producer? Confirm." },
  { labels: ["BPC", "BPC (Iran)"], note: "HDPE lists 'BPC' and 'BPC (Iran)'. Confirm." },
  { labels: ["PetroChina", "Shandong PetroChina"], note: "Raffia 'PETROCHINA' and Lamination 'SHANDONG PETROCHINA'. Confirm." },
  { labels: ["Reliance", "Repol", "Relene"], note: "Reliance trade names (REPOL bag in Harsh's demo). Search aliases only after approval." },
];
/** Labels that are not a brand: held for clarification (brief s7: Other/Vietnam labels). */
const NOT_A_BRAND = new Set(["other", "vietnam"]);

const brandMap = new Map();
for (const [canon, list] of [...Object.entries(APPROVED), ...Object.entries(STANDARDISED)]) {
  brandMap.set(canon.toLowerCase(), canon);
  for (const l of list) brandMap.set(l.toLowerCase().trim(), canon);
}
const approvedOf = new Map(Object.entries(APPROVED).flatMap(([c, l]) => l.map((x) => [x.toLowerCase(), c])));
const aliasUse = new Map(); // canonical -> Set(original labels)
function canonBrand(label) {
  const t = String(label ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const c = brandMap.get(t.toLowerCase()) ?? t;
  if (!aliasUse.has(c)) aliasUse.set(c, new Set());
  aliasUse.get(c).add(t);
  return c;
}

/* ================================================================== helpers */

const slugify = (s) =>
  String(s)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const loose = (s) => String(s).toLowerCase().replace(/[\s\-_/.]+/g, "");
const num = (s) => (s == null || s === "" || !Number.isFinite(Number(s)) ? null : Number(s));

/** A grade code from a cell, as text. Numbers a spreadsheet created are flagged; scientific ones are held. */
function gradeFromCell(c) {
  if (!c) return { code: null };
  if (c.t === "str") {
    const code = c.v.trim();
    if (/grade cut off/i.test(code)) return { code: null, hold: `incomplete grade code '${code}'` };
    const flags = [];
    if (c.link) flags.push(`auto-linked-code:${c.link}`);
    if (/\(.*\)|-(baroda|jinneng|lotrene)\b|^ril-/i.test(code)) flags.push("code-has-annotation");
    return { code, flags };
  }
  if (c.t === "float" || c.t === "int") {
    if (c.fmt && /E\+/i.test(c.fmt)) return { code: null, hold: `grade stored as a number in scientific format (${c.v}, shown ${c.fmt}); exact code unknown` };
    const n = Number(c.v);
    if (Number.isInteger(n) && n < 1e7) return { code: String(n), flags: ["numeric-cell-code"] };
    return { code: null, hold: `grade stored as a number (${c.v}); exact code unknown` };
  }
  return { code: String(c.v).trim() };
}

/** MFI from a cell: 2.5 (number) or "1.8 MFI" (text). */
function mfiFromCell(c) {
  if (!c) return null;
  const n = c.t === "str" ? num((c.v.match(/(\d+(?:\.\d+)?)/) ?? [])[1]) : num(c.v);
  if (n == null) return null;
  return { kind: "MFI", value: n, min: null, max: null, op: null, unit: "g/10 min", conditions: null, display: `${n} g/10 min`, sourceLabel: "Workbook MFI", sourceText: c.v, standardLoad: true };
}
function kFromCell(c) {
  if (!c) return null;
  const m = c.v.match(/(\d+(?:\.\d+)?)\s*(?:-|–)\s*(\d+(?:\.\d+)?)/);
  if (m) return { kind: "K-value", value: null, min: Number(m[1]), max: Number(m[2]), op: null, unit: null, conditions: null, display: `${m[1]}–${m[2]}`, sourceLabel: "Workbook K-Value", sourceText: c.v };
  const v = num((c.v.match(/(\d+(?:\.\d+)?)/) ?? [])[1]);
  return v == null ? null : { kind: "K-value", value: v, min: null, max: null, op: null, unit: null, conditions: null, display: String(v), sourceLabel: "Workbook K-Value", sourceText: c.v };
}
function ivFromCell(c) {
  const v = c ? num(c.t === "str" ? (c.v.match(/(\d+(?:\.\d+)?)/) ?? [])[1] : c.v) : null;
  return v == null ? null : { kind: "IV", value: v, min: null, max: null, op: null, unit: "dl/g", conditions: null, display: `${v} dl/g`, sourceLabel: "Workbook IV", sourceText: c.v };
}

/* ================================================================== workbook tabs */

/**
 * Per-tab mapping. Header text decides the columns of each block (tabs repeat headers
 * mid-sheet). `group` gives the client group; `sub` reads a column into group/subgroup.
 */
const LLDPE_APP = {
  "slip film": ["Film", "Slip"],
  "film (slip)": ["Film", "Slip"],
  "non-slip film": ["Film", "Non-slip"],
  "performance slip film": ["Film", "Performance Slip"],
  "performance film": ["Film", "Performance"],
  "heavy duty film": ["Film", "Heavy Duty"],
  "hexene film": ["Film", "Hexene"],
  "octene film": ["Film", "Octene"],
  "drip irrigation": ["Drip Irrigation", null],
  rotomoulding: ["Rotomoulding", null],
  "extrusion coating": ["Extrusion Coating / Lamination", "Extrusion Coating"],
  lamination: ["Extrusion Coating / Lamination", "Lamination"],
  "high flow moulding": ["Moulding", "High Flow"],
  "medium flow moulding": ["Moulding", "Medium Flow"],
  "injection moulding": ["Moulding", "Injection"],
};
const HDPE_APP = {
  "gp blow moulding": [["Blow Moulding", "GP"]],
  "blow moulding": [["Blow Moulding", null]],
  "medium blow moulding": [["Blow Moulding", "Medium"]],
  "large blow moulding": [["Blow Moulding", "Large"]],
  "large / medium blow moulding": [["Blow Moulding", "Large"], ["Blow Moulding", "Medium"]],
  "hm film": [["Film / HM Film", "HM Film"]],
  film: [["Film / HM Film", "Film"]],
  raffia: [["Raffia", null]],
  "high flow moulding": [["Moulding", "High Flow"]],
  "injection moulding": [["Moulding", "Injection"]],
  moulding: [["Moulding", null]],
  "pe100 pipe": [["Pipe", "PE100"]],
  "pe80 pipe": [["Pipe", "PE80"]],
  "pe63 pipe": [["Pipe", "PE63"]],
  pipe: [["Pipe", null]],
  "pipe, blowing and extrusion": [["Pipe", null], ["Blow Moulding", null]],
  cable: [["Cable", null]],
};
const EVA_APP = { moulding: "Moulding", film: "Film", "hot melt adhesive": "Hot Melt Adhesive", "eva 28% va": "28% VA" };

const TABS = {
  "ldpe/ldpe non slip": { polymer: "LDPE", group: "Non-slip" },
  "ldpe/LDPE HEAVY DUTY": { polymer: "LDPE", group: "Heavy Duty" },
  "ldpe/LD GP": { polymer: "LDPE", group: "General Purpose" },
  "ldpe/LD MILK POUCH": { polymer: "LDPE", group: "Milk Pouch" },
  "ldpe/LD LAMINATION": { polymer: "LDPE", group: "Lamination", sideNotes: "G" },
  "mixed/GPPS": { polymer: "PS", group: "GPPS" },
  "mixed/HIPS": { polymer: "PS", group: "HIPS" },
  "mixed/EVA": { polymer: "EVA", app: "eva" },
  "mixed/PVC": { polymer: "PVC", group: "Suspension Resin", prop: "K-value" },
  "mixed/PET": { polymer: "PET", group: "Bottle Grade", prop: "IV" },
  "mixed/LLDPE": { polymer: "LLDPE", app: "lldpe" },
  "mixed/HDPE": { polymer: "HDPE", app: "hdpe" },
  "mixed/ABS": { polymer: "OTHER", group: "ABS" },
  "raffia/PP Raffia": { polymer: "PP", group: "Raffia" },
  "gradelist/PP RANDOM": { polymer: "PP", group: "Random" },
  "gradelist/PP HOMO": { polymer: "PP", group: "Homopolymer" },
  "gradelist/PP RANDOM 30+": { polymer: "PP", group: "Random", segment: "Random 30+" },
  "gradelist/PPTQ": { polymer: "PP", group: "TQ Film" },
  "gradelist/PP LAMINATION": { polymer: "PP", group: "Lamination" },
  "gradelist/PP FIBRE": { polymer: "PP", group: "Fibre" },
  "gradelist/VISTAMAXX": { polymer: "PP", group: "Vistamaxx" },
  "gradelist/PP THERMOFORMING": { polymer: "PP", group: "Thermoforming" },
  "gradelist/PP CO POLYMER": { polymer: "PP", group: "Copolymer" },
};

/** Which column holds what, from a header row. PP HOMO's first block says Column 1/2/3 (= brand, grade, MFI by its data). */
function readHeader(cells) {
  const cols = {};
  for (const [col, c] of Object.entries(cells)) {
    const h = String(c.v).trim().toLowerCase();
    if (["brand", "brand name", "company", "column 1"].includes(h)) cols.brand = col;
    else if (["grade", "grade name", "column 2"].includes(h)) cols.grade = col;
    else if (["mfi", "column 3"].includes(h)) cols.mfi = col;
    else if (h === "k-value") cols.k = col;
    else if (h === "iv") cols.iv = col;
    else if (h === "application") cols.app = col;
    else if (h === "data sheet") cols.ds = col;
    else if (h === "group") cols.groupCol = col;
    else if (h === "type") cols.typeCol = col;
  }
  return cols.brand && cols.grade ? cols : null;
}
const isHeaderRow = (cells) => Object.values(cells).some((c) => /^(brand|brand name|company|column 1|grade name)$/i.test(String(c.v).trim()));

const candidates = []; // one per product row (the 578)
const tabReport = [];
const sideNoteRecords = [];

for (const book of RAW.workbooks) {
  for (const t of book.tabs) {
    const key = `${book.key}/${t.tab.trim()}`;
    const cfg = TABS[key];
    const rep = { workbook: book.name, tab: t.tab.trim(), nonEmptyRows: t.rows.length, headerRows: 0, emptyOrPlaceholder: 0, candidates: 0 };
    tabReport.push(rep);
    if (!cfg) {
      rep.note = t.rows.length ? "unmapped tab" : "empty tab";
      continue;
    }
    let cols = null;
    for (const r of t.rows) {
      if (isHeaderRow(r.cells)) {
        cols = readHeader(r.cells) ?? cols;
        rep.headerRows++;
        continue;
      }
      if (cfg.sideNotes && r.cells[cfg.sideNotes]) sideNoteRecords.push({ workbook: book.name, tab: t.tab.trim(), cell: `${cfg.sideNotes}${r.row}`, text: r.cells[cfg.sideNotes].v });
      const brandCell = cols && r.cells[cols.brand];
      const gradeCell = cols && r.cells[cols.grade];
      if (!brandCell || !gradeCell) {
        rep.emptyOrPlaceholder++;
        continue;
      }
      rep.candidates++;
      candidates.push({ book, tab: t.tab.trim(), row: r.row, cfg, cols, cells: r.cells, brandLabel: String(brandCell.v).trim(), gradeCell });
    }
  }
}

/* ================================================================== website register */

/** Website listings, parsed as before (property from the listing's own spec rows). */
const isMfiLabel = (l) => /(melt\s*(flow|mass|index)|melting\s*flow|\bmfi\b|\bmfr\b|mass\s*flow\s*rate|melt\s*index)/i.test(l) && !/melting\s*(point|temp)/i.test(l);
function conditionsIn(text) {
  const m = text.match(/(\d{3})\s*(?:°|º|o|deg(?:ree)?s?\.?)?\s*c?\s*(?:[/&,]|and)\s*(\d+(?:\.\d+)?)\s*kg/i);
  return m ? `${m[1]} °C / ${m[2]} kg` : null;
}
function siteProperty(g, polymer) {
  const kind = polymer === "PVC" ? "K-value" : polymer === "PET" ? "IV" : "MFI";
  const test = kind === "K-value" ? (l) => /\bk[\s-]*value\b/i.test(l) : kind === "IV" ? (l) => /\biv\b|intrinsic/i.test(l) : isMfiLabel;
  for (const [label, raw] of g.specs.filter(([l]) => test(l))) {
    let t = ` ${raw} `.replace(/ASTM\s*D\s*-?\s*I?\d{3,4}/gi, " ").replace(/ISO\s*\d{3,5}(?:-\d)?/gi, " ");
    t = t.replace(/\(\s*\d{2,3}\s*(?:°|º|o|deg(?:ree)?s?\.?)?\s*c?\s*(?:[/&,]|and)\s*\d+(?:\.\d+)?\s*kg\s*\)/gi, " ").replace(/\b\d{3}\s*(?:°|º|o|deg(?:ree)?s?\.?)\s*c?\s*[/&,]\s*\d+(?:\.\d+)?\s*kg/gi, " ").replace(/\(I2\s*\)/gi, " ").replace(/\b10\s*min\b/gi, " min").replace(/g\s*\/\s*10/gi, "g/");
    const range = t.match(/(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)/);
    const m = t.match(/([<>]=?)?\s*(\d+(?:\.\d+)?)/);
    if (!range && !m) continue;
    const conditions = kind === "MFI" ? conditionsIn(`${label} ${raw}`) : null;
    const base = { kind, op: null, unit: kind === "IV" ? "dl/g" : kind === "K-value" ? null : /dg\s*\/\s*min/i.test(raw) ? "dg/min" : "g/10 min", conditions, sourceLabel: `Website spec: ${label}`, sourceText: raw };
    const p = range ? { ...base, value: null, min: Number(range[1]), max: Number(range[2]) } : { ...base, value: Number(m[2]), min: null, max: null, op: m[1] ?? null };
    p.display = [p.value != null ? `${p.op ?? ""}${p.value}` : `${p.min}–${p.max}`, p.unit].filter(Boolean).join(" ");
    p.standardLoad = kind !== "MFI" || !/(21\.6|\b5 kg|\b10(\.0)? kg)/.test(conditions ?? "");
    return p;
  }
  return null;
}
function sitePolymer(g) {
  if (["PP", "HDPE", "LLDPE", "LDPE", "PVC", "PET"].includes(g.family)) return g.family;
  if (g.family === "STYRENICS") return g.type === "ABS" ? "OTHER" : "PS";
  if (g.family === "ENGG") return g.type === "EVA" ? "EVA" : "OTHER";
  return "OTHER";
}
/** Groups for website-only listings: from the listing's stated type and process only. */
function siteGroups(g, polymer) {
  const out = [];
  const add = (x) => !out.includes(x) && out.push(x);
  const p = g.process;
  if (polymer === "PP") {
    if (g.type === "Homopolymer") add("Homopolymer");
    if (g.type === "Impact copolymer" || g.type === "Copolymer") add("Copolymer");
    if (g.type === "Random copolymer") add("Random");
    if (p === "Raffia") add("Raffia");
    if (p === "TQ film") add("TQ Film");
    if (p === "Thermoforming") add("Thermoforming");
  } else if (polymer === "HDPE") {
    if (p === "Blow moulding") add("Blow Moulding");
    if (p === "Film" || g.type === "HM-HDPE") add("Film / HM Film");
    if (p === "Raffia") add("Raffia");
    if (p === "Injection moulding") add("Moulding");
    if (p === "Pipe extrusion") add("Pipe");
    if (p === "Cable and wire") add("Cable");
  } else if (polymer === "LLDPE") {
    if (p === "Film") add("Film");
    if (p === "Drip irrigation pipe") add("Drip Irrigation");
    if (p === "Rotomoulding") add("Rotomoulding");
    if (p === "Extrusion coating") add("Extrusion Coating / Lamination");
    if (p === "Injection moulding") add("Moulding");
  } else if (polymer === "LDPE") {
    if (p === "Extrusion coating") add("Lamination");
    if (p === "Injection moulding") add("Injection");
  } else if (polymer === "PS") {
    if (g.type === "GPPS") add("GPPS");
    if (g.type === "HIPS") add("HIPS");
  } else if (polymer === "PVC") add("Suspension Resin");
  else if (polymer === "PET") add("Bottle Grade");
  else if (polymer === "OTHER") {
    if (g.type === "ABS") add("ABS");
    if (g.type === "Polycarbonate") add("Polycarbonate");
    if (g.type === "Additive") add("Additives");
  }
  return out;
}

/** Index website listings by canonical brand + loose code, for enrichment. */
const siteIndex = new Map();
const siteUsed = new Set();
for (const g of SITE) {
  if (!g.producer || !g.code) continue;
  const k = `${canonBrand(g.producer).toLowerCase()}|${loose(g.code)}`;
  siteIndex.set(k, [...(siteIndex.get(k) ?? []), g]);
}

/* ================================================================== build products */

/** Process only where the group itself names one (Raffia, Pipe, Blow Moulding...). LDPE film types,
    bottle grade and hot melt do not state a process, so none is inferred. */
const PROCESS_BY_GROUP = {
  Raffia: "Raffia",
  "TQ Film": "TQ film",
  Lamination: "Extrusion coating",
  "Extrusion Coating / Lamination": "Extrusion coating",
  Fibre: "Fibre",
  Thermoforming: "Thermoforming",
  "Blow Moulding": "Blow moulding",
  "Film / HM Film": "Film",
  Film: "Film",
  Pipe: "Pipe extrusion",
  Cable: "Cable and wire",
  Moulding: "Injection moulding",
  Rotomoulding: "Rotomoulding",
  "Drip Irrigation": "Drip irrigation pipe",
};
const FAMILY_OF = { PP: "PP", HDPE: "HDPE", LLDPE: "LLDPE", LDPE: "LDPE", PS: "STYRENICS", PVC: "PVC", PET: "PET", EVA: "ENGG", OTHER: "ENGG" };
const TYPE_LABEL = { PP: "Polypropylene", HDPE: "HDPE", LLDPE: "LLDPE", LDPE: "LDPE", PS: "Polystyrene", PVC: "PVC resin", PET: "PET resin", EVA: "EVA", OTHER: "Other" };

const report = []; // one line per candidate row and per website listing
const held = [];
const byKey = new Map();
const rawPairs = new Map(); // exact-label identity (trim + case), as the brief counted

for (const c of candidates) {
  const src = { file: c.book.name, tab: c.tab, row: c.row };
  const where = `${c.book.name} / ${c.tab} row ${c.row}`;
  const g = gradeFromCell(c.gradeCell);
  rawPairs.set(`${c.brandLabel.toLowerCase()}|${String(c.gradeCell.v).trim().toLowerCase()}`, (rawPairs.get(`${c.brandLabel.toLowerCase()}|${String(c.gradeCell.v).trim().toLowerCase()}`) ?? 0) + 1);

  if (NOT_A_BRAND.has(c.brandLabel.toLowerCase())) {
    const reason = `brand label '${c.brandLabel}' is not a brand`;
    held.push({ slug: null, listed: `${c.brandLabel} ${g.code ?? c.gradeCell.v}`, polymer: c.cfg.polymer, reason, source: src });
    report.push({ ...src, outcome: "held", reason });
    continue;
  }
  if (!g.code) {
    held.push({ slug: null, listed: `${c.brandLabel} ${c.gradeCell.v}`, polymer: c.cfg.polymer, reason: g.hold, source: src });
    report.push({ ...src, outcome: "held", reason: g.hold });
    continue;
  }
  const brand = canonBrand(c.brandLabel);
  const flags = [...(g.flags ?? [])];
  if (approvedOf.has(c.brandLabel.toLowerCase()) && c.brandLabel !== brand) flags.push(`approved-alias:${c.brandLabel}`);
  if (/^(BASEL|BOROGUE|Lyondel basel)$/.test(c.brandLabel)) flags.push(`brand-misspelt:${c.brandLabel}`);

  // Property
  const cfg = c.cfg;
  let property = null;
  if (cfg.prop === "K-value") property = kFromCell(c.cells[c.cols.k]);
  else if (cfg.prop === "IV") property = ivFromCell(c.cells[c.cols.iv]);
  else property = mfiFromCell(c.cells[c.cols.mfi]);
  if (property && property.kind === "MFI" && property.value === 0) {
    property = null;
    flags.push("mfi-zero-treated-as-missing");
  }

  // Groups / subgroups
  const groups = [];
  const subgroups = [];
  const evidence = [];
  const add = (gname, sub, why) => {
    if (gname && !groups.includes(gname)) groups.push(gname);
    if (sub && !subgroups.includes(sub)) subgroups.push(sub);
    evidence.push(`${gname}${sub ? ` / ${sub}` : ""}: ${why}`);
  };
  if (cfg.group) add(cfg.group, null, `tab '${c.tab}'${cfg.segment ? ` (MFI segment '${cfg.segment}', not a group)` : ""}`);
  const groupColText = c.cols.groupCol ? String(c.cells[c.cols.groupCol]?.v ?? "").trim() : "";
  if (cfg.polymer === "LDPE" && /non\s*slip/i.test(groupColText) && cfg.group !== "Non-slip") add("Non-slip", null, `GROUP column '${groupColText}'`);
  const app = c.cols.app ? String(c.cells[c.cols.app]?.v ?? "").trim() : "";
  if (cfg.app === "lldpe") {
    const m = LLDPE_APP[app.toLowerCase()];
    if (m) add(m[0], m[1], `Application '${app}'`);
    else flags.push(`application-unmapped:${app}`);
  } else if (cfg.app === "hdpe") {
    const m = HDPE_APP[app.toLowerCase()];
    if (m) m.forEach(([gname, sub]) => add(gname, sub, `Application '${app}'`));
    else if (/^mdpe$/i.test(app)) flags.push("mdpe-label-review");
    else flags.push(`application-unmapped:${app}`);
    if (/pipe, blowing/i.test(app)) flags.push("multiple-uses-in-one-label");
  } else if (cfg.app === "eva") {
    const m = EVA_APP[app.toLowerCase()];
    if (m) add(m, null, `Application '${app}'`);
    // Brief section 3: keep EVA composition distinct from MFI. In the 28% VA rows the MFI
    // column reads 27 to 28, the VA content itself, so it may be VA % entered as MFI.
    if (m === "28% VA" && property?.kind === "MFI" && property.value >= 25 && property.value <= 30) flags.push(`mfi-may-be-va:${property.value}`);
  }
  if (!groups.length) flags.push("subgroup-unassigned");
  const datasheetRaw = c.cols.ds ? String(c.cells[c.cols.ds]?.v ?? "").trim() : "";

  const key = `${brand.toLowerCase()}|${g.code.toLowerCase()}`;
  const existing = byKey.get(key);
  if (existing) {
    existing.sources.push(src);
    for (const x of groups) if (!existing.groups.includes(x)) {
      existing.groups.push(x);
      existing.flags.push(`multiple-groups:${existing.groups.join(" + ")}`);
    }
    for (const x of subgroups) if (!existing.subgroups.includes(x)) existing.subgroups.push(x);
    existing.groupEvidence.push(...evidence);
    if (property && existing.property && property.display !== existing.property.display) existing.flags.push(`workbook-values-differ:${existing.property.display} vs ${property.display} (${where})`);
    if (!existing.property && property) existing.property = property;
    if (datasheetRaw && existing.datasheetRaw !== datasheetRaw) existing.datasheetRaw = existing.datasheetRaw || datasheetRaw;
    report.push({ ...src, outcome: "merged", into: existing.id, reason: `same brand + grade as ${existing.sources[0].tab} row ${existing.sources[0].row}` });
    continue;
  }
  const rec = {
    id: `${slugify(brand)}--${slugify(g.code)}`,
    slug: null,
    code: g.code,
    brand,
    brandLabel: c.brandLabel,
    producer: brand,
    listed: `${brand} ${g.code}`,
    polymer: cfg.polymer,
    family: FAMILY_OF[cfg.polymer],
    groups,
    subgroups,
    groupEvidence: evidence,
    type: groups[0] && ["Homopolymer", "Copolymer", "Random", "GPPS", "HIPS"].includes(groups[0]) ? (groups[0] === "Random" ? "Random copolymer" : groups[0]) : TYPE_LABEL[cfg.polymer],
    process: groups.map((x) => PROCESS_BY_GROUP[x]).find(Boolean) ?? "Not stated",
    application: app || null,
    property,
    extraProperties: [],
    mfi: null,
    dispute: null,
    datasheetRaw,
    datasheet: null,
    category: groups[0] ? `${cfg.polymer} ${groups[0]}` : cfg.polymer,
    moq: null,
    packing: null,
    delivery: null,
    color: null,
    specs: [],
    description: "",
    images: [],
    status: "published",
    flags,
    mergedSlugs: [],
    sources: [src],
    origin: "workbook",
  };
  byKey.set(key, rec);
  report.push({ ...src, outcome: "imported", id: rec.id });
}

/* Side notes outside the main table (brief s7: LDPE injection entries). Held, not counted in the 578. */
const sideHeld = [];
{
  const notes = sideNoteRecords.map((n) => n.text.trim());
  if (notes.some((t) => /LDPE INJ/i.test(t))) {
    for (const n of sideNoteRecords.filter((x) => !/LDPE INJ/i.test(x.text))) {
      sideHeld.push({ slug: null, listed: `LDPE injection: ${n.text}`, polymer: "LDPE", reason: `side note outside the main table (${n.tab} ${n.cell}); needs a complete record`, source: { file: n.workbook, tab: n.tab, row: Number(n.cell.slice(1)) } });
    }
  }
}

/* ================================================================== website enrichment */

const usedSlugs = new Set();
const disputes = [];
for (const rec of byKey.values()) {
  const matches = siteIndex.get(`${rec.brand.toLowerCase()}|${loose(rec.code)}`) ?? [];
  if (matches.length) {
    const [first, ...rest] = matches;
    for (const m of matches) siteUsed.add(m.slug);
    rec.slug = first.slug;
    rec.mergedSlugs = rest.map((m) => m.slug);
    rec.listed = first.listed;
    rec.origin = "workbook+website";
    const seen = new Set();
    for (const m of matches) {
      for (const im of m.images) {
        if (seen.has(im.src)) continue;
        seen.add(im.src);
        rec.images.push(im);
      }
      const have = new Set(rec.specs.map(([k]) => k.toLowerCase()));
      for (const s of m.specs) if (!have.has(s[0].toLowerCase())) rec.specs.push(s);
      if (m.description.length > rec.description.length) rec.description = m.description;
    }
    rec.moq = first.moq;
    rec.packing = first.packing;
    rec.delivery = first.delivery;
    rec.color = first.color;
    if (rec.process === "Not stated" && first.process !== "General purpose") rec.process = first.process;
    if (!rec.application && first.application && first.application !== "Plastic Industry") rec.application = first.application;
    rec.sources.push(...matches.map((m) => ({ file: SITE_SOURCE, tab: m.category, row: SITE.indexOf(m) + 1, slug: m.slug })));
    if (first.code !== rec.code) rec.flags.push(`website-code-written:${first.code}`);
    // Compare the workbook value with the website listing's spec row.
    const sp = siteProperty(first, rec.polymer);
    if (sp && rec.property && sp.kind === rec.property.kind && sp.value != null && rec.property.value != null && sp.value !== rec.property.value && sp.standardLoad !== false) {
      rec.dispute = `Arihant's workbook says ${rec.property.kind} ${rec.property.display}; the earlier website listing said ${sp.display}${sp.conditions ? ` at ${sp.conditions}` : ""}. Being confirmed.`;
      rec.flags.push("value-disputed");
      disputes.push({ id: rec.id, workbook: rec.property.display, website: sp.display });
    }
    if (sp && rec.property && sp.conditions && sp.display === rec.property.display) rec.property.conditions = sp.conditions;
    if (!rec.property && sp) {
      rec.property = { ...sp, sourceLabel: `${sp.sourceLabel} (not in workbook)` };
      rec.flags.push("property-from-website-only");
    }
  } else {
    let s = `${slugify(rec.code)}-${slugify(rec.brand)}`;
    while (usedSlugs.has(s) || SITE.some((x) => x.slug === s)) s += "-2";
    rec.slug = s;
  }
  usedSlugs.add(rec.slug);
}

/* Website listings not in the workbooks: kept (URLs keep working), flagged for Arbaaz. */
for (const [i, g] of SITE.entries()) {
  if (siteUsed.has(g.slug)) {
    report.push({ file: SITE_SOURCE, tab: g.category, row: i + 1, slug: g.slug, outcome: "merged", reason: "matches a workbook product" });
    continue;
  }
  const src = { file: SITE_SOURCE, tab: g.category, row: i + 1, slug: g.slug };
  const polymer = sitePolymer(g);
  if (!g.producer || !g.code) {
    const reason = !g.code && !g.producer ? "no brand and no grade code" : !g.code ? "no grade code (generic listing)" : "no brand";
    held.push({ slug: g.slug, listed: g.listed, polymer, reason, source: src });
    report.push({ ...src, outcome: "held", reason });
    continue;
  }
  const brand = canonBrand(g.producer);
  const key = `${brand.toLowerCase()}|${g.code.toLowerCase()}`;
  const ex = byKey.get(key);
  if (ex) {
    ex.mergedSlugs.push(g.slug);
    ex.sources.push(src);
    report.push({ ...src, outcome: "merged", into: ex.id, reason: "duplicate website listing" });
    continue;
  }
  const groups = siteGroups(g, polymer);
  const property = siteProperty(g, polymer);
  const flags = ["website-only"];
  if (polymer === "OTHER") flags.push("not-in-client-workbooks");
  if (!groups.length) flags.push("subgroup-unassigned");
  const rec = {
    id: `${slugify(brand)}--${slugify(g.code)}`,
    slug: g.slug,
    code: g.code.trim(),
    brand,
    brandLabel: g.producer,
    producer: brand,
    listed: g.listed,
    polymer,
    family: g.family,
    groups,
    subgroups: [],
    groupEvidence: groups.map((x) => `${x}: website listing type/process`),
    type: g.type,
    process: g.process,
    application: g.application && g.application !== "Plastic Industry" ? g.application : null,
    property,
    extraProperties: [],
    mfi: null,
    dispute: null,
    datasheetRaw: "",
    datasheet: null,
    category: g.category,
    moq: g.moq,
    packing: g.packing,
    delivery: g.delivery,
    color: g.color,
    specs: g.specs,
    description: g.description,
    images: g.images,
    status: "published",
    flags,
    mergedSlugs: [],
    sources: [src],
    origin: "website-only",
  };
  byKey.set(key, rec);
  usedSlugs.add(rec.slug);
  report.push({ ...src, outcome: "imported", id: rec.id, reason: "website-only (not in workbooks)" });
}

/* ================================================================== datasheets + finishing */

const datasheetMap = [];
const verified = new Map();
if (existsSync(DATASHEETS)) {
  for (const b of readdirSync(DATASHEETS, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const f of readdirSync(join(DATASHEETS, b.name)).filter((x) => x.toLowerCase().endsWith(".pdf"))) {
      const head = readFileSync(join(DATASHEETS, b.name, f)).subarray(0, 5).toString("latin1");
      const id = `${b.name}--${f.replace(/\.pdf$/i, "")}`;
      const ok = head === "%PDF-";
      datasheetMap.push({ file: `datasheets/${b.name}/${f}`, id, matched: false, validPdf: ok });
      if (ok) verified.set(id, `/datasheets/${b.name}/${f}`);
    }
  }
}

const products = [...byKey.values()];
for (const p of products) {
  const url = verified.get(p.id);
  if (url) {
    p.datasheet = { state: "verified", url, note: null };
    datasheetMap.find((d) => d.id === p.id).matched = true;
  } else if (/^provided$/i.test(p.datasheetRaw)) p.datasheet = { state: "provided-flag", url: null, note: "Marked PROVIDED in the Grade List; file not received yet." };
  else if (/^n\/?a$/i.test(p.datasheetRaw)) p.datasheet = { state: "na", url: null, note: "Marked N/A in the Grade List." };
  else p.datasheet = { state: "unknown", url: null, note: null };
  delete p.datasheetRaw;
  const vaFlag = p.flags.find((f) => f.startsWith("mfi-may-be-va:"));
  if (vaFlag && !p.dispute) {
    p.dispute = `The sheet's MFI column reads ${p.property.display} for this 28% VA grade, the same number as its VA content. Being confirmed whether it is the MFI or the VA %.`;
  }
  if (p.property) {
    if (p.property.standardLoad == null) p.property.standardLoad = true;
    // Disputed values are shown with a note but left out of MFI filters until confirmed.
    if (p.dispute) p.property.standardLoad = false;
  }
  p.mfi = p.property && p.property.kind === "MFI" ? p.property.display.replace(/\s*g\/10 min$/, "") : null;
  if (!p.property) p.flags.push(`${p.polymer === "PVC" ? "k-value" : p.polymer === "PET" ? "iv" : "mfi"}-missing`);
}

/* Website-only listings that look like a workbook product written differently (J/HD prefixes,
   suffixes, another brand label). Not merged: the brief says ambiguous identities stay flagged. */
const wbProducts = [...byKey.values()].filter((p) => p.origin !== "website-only");
for (const p of byKey.values()) {
  if (p.origin !== "website-only") continue;
  const c = loose(p.code);
  const near = wbProducts.filter((q) => {
    const k = loose(q.code);
    if (k === c) return q.brand !== p.brand;
    return q.brand === p.brand && Math.min(k.length, c.length) >= 4 && (k.includes(c) || c.includes(k));
  });
  if (near.length) p.flags.push(`possible-match:${near.map((q) => `${q.brand} ${q.code}`).join(", ")}`);
}

/* Possible duplicates the identity rule does not merge (space/hyphen/case-of-suffix variants). */
const looseGroups = new Map();
for (const p of products) {
  const k = `${p.brand.toLowerCase()}|${loose(p.code)}`;
  looseGroups.set(k, [...(looseGroups.get(k) ?? []), p]);
}
const possibleDupes = [...looseGroups.values()].filter((l) => l.length > 1);
for (const l of possibleDupes) for (const p of l) p.flags.push(`possible-duplicate:${l.filter((x) => x !== p).map((x) => x.code).join(",")}`);
// Same grade under brands that may be one producer (pending aliases), e.g. H154X / H154x.
const pendingSets = PENDING.map((x) => new Set(x.labels.map((l) => canonBrand(l))));
const byLooseCode = new Map();
for (const p of products) byLooseCode.set(loose(p.code), [...(byLooseCode.get(loose(p.code)) ?? []), p]);
const crossBrand = [];
for (const list of byLooseCode.values()) {
  if (list.length < 2) continue;
  const brands = [...new Set(list.map((p) => p.brand))];
  if (brands.length < 2) continue;
  const pending = pendingSets.some((s) => brands.filter((b) => s.has(b)).length >= 2);
  crossBrand.push({ code: list[0].code, brands, ids: list.map((p) => p.id), pendingAlias: pending });
  if (pending) for (const p of list) p.flags.push(`possible-duplicate-pending-alias:${brands.join(" / ")}`);
}

/* ================================================================== redirects, counts, files */

const redirects = {};
for (const p of products) for (const s of p.mergedSlugs) redirects[s] = { to: `/products/${p.slug}`, reason: "merged duplicate" };
for (const h of held) if (h.slug) redirects[h.slug] = { to: `/products?polymer=${h.polymer}`, reason: `held: ${h.reason}` };

const wbRows = report.filter((r) => r.file !== SITE_SOURCE);
const siteRows = report.filter((r) => r.file === SITE_SOURCE);
const tally = (rows) => ({
  rows: rows.length,
  imported: rows.filter((r) => r.outcome === "imported").length,
  merged: rows.filter((r) => r.outcome === "merged").length,
  held: rows.filter((r) => r.outcome === "held").length,
});
const counts = {
  workbookCandidateRows: candidates.length,
  workbook: tally(wbRows),
  distinctExactLabelPairs: rawPairs.size,
  repeatedExactLabelOccurrences: [...rawPairs.values()].reduce((a, v) => a + v - 1, 0),
  website: tally(siteRows),
  publishedProducts: products.length,
  fromWorkbooks: products.filter((p) => p.origin !== "website-only").length,
  withWebsiteListing: products.filter((p) => p.origin === "workbook+website").length,
  websiteOnly: products.filter((p) => p.origin === "website-only").length,
  heldWorkbookRows: held.filter((h) => h.source.file !== SITE_SOURCE).length,
  heldWebsiteListings: held.filter((h) => h.source.file === SITE_SOURCE).length,
  sideNotesHeld: sideHeld.length,
};
counts.workbookBalanced = counts.workbook.imported + counts.workbook.merged + counts.workbook.held === counts.workbookCandidateRows;
counts.websiteBalanced = counts.website.imported + counts.website.merged + counts.website.held === SITE.length;

const POLY = ["PP", "HDPE", "LLDPE", "LDPE", "PS", "PVC", "PET", "EVA", "OTHER"];
const perPolymer = Object.fromEntries(POLY.map((x) => [x, products.filter((p) => p.polymer === x).length]));
const perGroup = {};
for (const p of products) for (const g of p.groups.length ? p.groups : ["(unassigned)"]) perGroup[`${p.polymer} / ${g}`] = (perGroup[`${p.polymer} / ${g}`] ?? 0) + 1;
const flagCount = {};
for (const p of products) for (const f of p.flags) flagCount[f.split(":")[0]] = (flagCount[f.split(":")[0]] ?? 0) + 1;
const datasheetStates = Object.fromEntries(["verified", "provided-flag", "na", "unknown"].map((s) => [s, products.filter((p) => p.datasheet.state === s).length]));

writeFileSync(OUT, JSON.stringify({ generated: "scripts/build-catalogue.mjs", sources: ["Client workbooks (data/workbooks/raw-rows.json)", SITE_SOURCE], products, held: [...held, ...sideHeld], redirects }, null, 1) + "\n");
writeFileSync(join(DATA, "redirects.json"), JSON.stringify(redirects, null, 1) + "\n");
writeFileSync(join(DATA, "import-report.json"), JSON.stringify({ counts, tabs: tabReport, perPolymer, perGroup, flagCount, datasheetStates, disputes, possibleDupes: possibleDupes.map((l) => l.map((p) => p.id)), crossBrand, datasheetMap, rows: report }, null, 1) + "\n");
writeFileSync(
  join(DATA, "brand-aliases.json"),
  JSON.stringify(
    {
      approved: APPROVED,
      standardised: STANDARDISED,
      pending: PENDING,
      notABrand: [...NOT_A_BRAND],
      labelsSeen: Object.fromEntries([...aliasUse.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([c, s]) => [c, [...s].sort()])),
    },
    null,
    1,
  ) + "\n",
);

/* ---------------- exception register ---------------- */
const csv = [["id", "source", "location", "issue", "action", "owner", "status"]];
let n = 0;
const push = (source, loc, issue, action, owner = "Arbaaz/client", status = "open") => csv.push([`X-${String(++n).padStart(3, "0")}`, source, loc, issue, action, owner, status]);
const srcOf = (p) => p.sources.filter((s) => s.file !== SITE_SOURCE).map((s) => `${s.file} / ${s.tab} r${s.row}`).join("; ") || p.sources.map((s) => `${s.file} (${s.slug})`).join("; ");

// Brief section 7, each checked against the workbooks.
const find = (brand, code) => products.find((p) => p.brand === brand && p.code.toLowerCase() === code.toLowerCase());
const s7 = [];
s7.push(["Mixed workbook HDPE B60:B61", `IOCL codes stored as numbers in scientific format (656534, 1e53). Held: ${held.filter((h) => /scientific/.test(h.reason)).length} rows`, "Obtain the exact original codes", "open"]);
const b0155d = find("HMEL", "B0155D");
s7.push(["Mixed workbook HDPE A2:C2", `HMEL B0155D: workbook MFI ${b0155d?.property?.display ?? "?"}; website listing 0.35. ${b0155d?.dispute ? "Marked 'being confirmed', excluded from MFI filters" : ""}`, "Verify value and test conditions", "open"]);
const mi = find("Reliance", "MI3530");
s7.push(["Grade List PP CO POLYMER row 4", `MI3530: workbook ${mi?.property?.display ?? "?"}; website 3. ${mi?.dispute ? "Marked 'being confirmed'" : ""}`, "Verify before choosing", "open"]);
s7.push(["LDPE LD MILK POUCH D10", "Lotrene '(grade cut off)'. Held", "Request the complete code", "open"]);
const fb = find("Borouge", "fb3003");
const hp = find("SABIC", "HP4023");
s7.push(["LDPE LD GP row 2; HEAVY DUTY row 16; LD GP row 15", `Category-only row (MFI 0) skipped. Borouge fb3003 ${fb ? "published, MFI not listed" : "not found"}; SABIC HP4023 ${hp ? "published, MFI not listed" : "not found"}`, "Supply MFI for both", "open"]);
s7.push(["LDPE LD LAMINATION G2:G4", `Side notes 'LDPE INJ': ${sideHeld.map((h) => h.listed.replace("LDPE injection: ", "")).join(", ")}. Held (not counted in the 578). Reliance 16MA400 also exists on the website`, "Confirm and supply complete records", "open"]);
const ep = find("LyondellBasell", "EP348U");
const rp = find("LyondellBasell", "RP348U");
s7.push(["Grade List PP RANDOM C60; PP RANDOM 30+ C12", `EP348U (Random, MFI ${ep?.property?.display ?? "?"}) and RP348U (Random 30+, MFI ${rp?.property?.display ?? "?"}) both published separately; ten other pairs repeat across the two Random tabs and are merged`, "Confirm the intended Basell grade", "open"]);
s7.push(["Grade List PP HOMO rows 34/42 and 39/41", `H200MA repeat merged. H154X (Advanced) and H154x (Advance Petro) kept separate: brand alias pending`, "Confirm Advanced = Advance Petro", "open"]);
s7.push(["Grade List PP CO POLYMER rows 54/66", "Haldia M320 repeat merged into one record", "None", "done"]);
const sr = find("Reliance", "SR20NC");
const am = find("Reliance", "AM010N");
s7.push(["Grade List PP RANDOM / PP CO POLYMER rows 7/8", `SR20NC (${sr?.groups.join(" + ")}), AM010N (${am?.groups.join(" + ")}): kept in both groups`, "Confirm both associations are valid", "open"]);
const b58a = find("LyondellBasell", "5831 D");
const b58b = find("LyondellBasell", "5831D");
s7.push(["Mixed workbook HDPE rows 109/111", `5831 D (${b58a?.property?.display ?? "?"}) and 5831D (${b58b?.property?.display ?? "?"}) kept separate, flagged as possible duplicates`, "Check identity and precision", "open"]);
s7.push(["Mixed workbook ABS; all sources", `ABS tab has headers only (no products). ${held.filter((h) => /not a brand/.test(h.reason)).length} rows held for 'Other'/'Vietnam' brand labels. ${products.filter((p) => p.origin !== "website-only" && !p.property).length} workbook products have no property value`, "Supply brands and values", "open"]);
const providedCells = RAW.workbooks.flatMap((b) => b.tabs.flatMap((t) => t.rows.flatMap((r) => Object.values(r.cells)))).filter((c) => /^provided$/i.test(String(c.v).trim())).length;
s7.push(["Grade List DATA SHEET columns", `${providedCells} PROVIDED flags in the sheets: ${datasheetStates["provided-flag"]} on published products, ${providedCells - datasheetStates["provided-flag"]} on the held Vietnam NSJ105G row. No files received, so no download buttons`, "Send the datasheet PDFs", "open"]);
s7.forEach(([loc, issue, action, status], i) => csv.push([`S7-${String(i + 1).padStart(2, "0")}`, "Brief section 7", loc, issue, action, "Arbaaz/client", status]));

for (const h of [...held, ...sideHeld]) push(h.source.file, h.source.slug ?? `${h.source.tab} row ${h.source.row}`, `Held: ${h.reason} ('${h.listed}')`, h.slug ? "Supply brand and grade or approve removal; URL redirects to the polymer listing" : "Supply the exact record");
for (const p of products) {
  const loc = `${p.id} (${srcOf(p)})`;
  for (const f of p.flags) {
    const [k, v] = [f.split(":")[0], f.split(":").slice(1).join(":")];
    if (k === "value-disputed") push("Workbook vs website", loc, p.dispute, "Shown as 'being confirmed'; not used in MFI filters");
    else if (k === "workbook-values-differ") push("Workbooks", loc, `Repeated row with a different value: ${v}`, "Confirm the value");
    else if (k === "mfi-may-be-va") push("Workbooks", loc, `28% VA grade with MFI ${v} in the MFI column: may be the VA content, not the MFI (brief section 3: keep composition distinct from MFI)`, "Confirm the MFI; shown as 'being confirmed', not used in MFI filters");
    else if (k === "multiple-groups") push("Workbooks", loc, `In more than one group: ${v}`, "Confirm both associations", "Arbaaz/client", "kept in both");
    else if (k === "possible-duplicate") push("Workbooks", loc, `Possible duplicate of ${v} (space/hyphen difference)`, "Confirm identity before merging");
    else if (k === "possible-duplicate-pending-alias") push("Workbooks", loc, `Same code under ${v} (pending brand alias)`, "Confirm the brand alias");
    else if (k === "numeric-cell-code") push("Workbooks", loc, `Grade stored as a number in the sheet; published as '${p.code}'`, "Confirm no leading zero or suffix was lost", "Arbaaz/client", "published");
    else if (k === "auto-linked-code") push("Workbooks", loc, `Grade '${p.code}' was turned into a web link (${v}) by the spreadsheet`, "Remove the link in the sheet", "Arbaaz/client", "published as text");
    else if (k === "brand-misspelt") push("Workbooks", loc, `Brand written '${v}'`, "Read as an approved Basell/Borouge label", "Niraj", "standardised");
    else if (k === "mdpe-label-review") push("Workbooks", loc, "Application 'MDPE' in the HDPE tab", "Confirm group (brief: review the MDPE label)");
    else if (k === "application-unmapped") push("Workbooks", loc, `Application '${v}' not in the client category map`, "Assign a group");
    else if (k === "subgroup-unassigned") push(p.origin === "website-only" ? SITE_SOURCE : "Workbooks", loc, "No group", "Assign a group");
    else if (k === "website-only") push(SITE_SOURCE, loc, `On the current website but not in the client workbooks (${p.brand} ${p.code})`, "Retain, replace or remove (brief s3)", "Arbaaz", "kept for now");
    else if (k === "possible-match") push(SITE_SOURCE, loc, `Website listing ${p.brand} ${p.code} may be the workbook's ${v}`, "Confirm: same grade (merge and redirect) or different", "Arbaaz/client", "kept separate");
    else if (/-missing$/.test(k) && p.origin !== "website-only") push("Workbooks", loc, `${k.replace("-missing", "").toUpperCase()} not listed`, "Supply the value", "Arbaaz/client", "shown as 'not listed'");
    else if (k === "property-from-website-only") push("Website", loc, `Value '${p.property?.display}' comes from the website listing; the workbook has none`, "Confirm the value");
  }
}
for (const c of crossBrand.filter((x) => !x.pendingAlias)) push("Workbooks", c.ids.join(" + "), `Grade code ${c.code} under different brands: ${c.brands.join(", ")}`, "Kept separate by rule (brief D02)", "Niraj", "by rule");
const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
writeFileSync(join(DATA, "exceptions.csv"), csv.map((r) => r.map(esc).join(",")).join("\n") + "\n");

/* ---------------- readable report ---------------- */
const md = [];
md.push("# Catalogue import report", "", `Built by \`scripts/build-catalogue.mjs\` from the four client workbooks (snapshot ${RAW.extracted}) and the current website register.`, "");
md.push("## Workbook accounting", "", "| | Rows |", "|---|---|");
md.push(`| Candidate product rows (brand and grade present; repeated headers, blank and category-only rows excluded) | **${counts.workbookCandidateRows}** |`);
md.push(`| Imported as a product | ${counts.workbook.imported} |`, `| Merged into another row (same brand + grade) | ${counts.workbook.merged} |`, `| Held for clarification | ${counts.workbook.held} |`);
md.push(`| Balance | ${counts.workbookBalanced ? "imported + merged + held = candidates" : "DOES NOT BALANCE"} |`, "");
md.push(`Exact-label identity (trim + case, before brand aliases), as the brief counted: ${counts.distinctExactLabelPairs} distinct pairs, ${counts.repeatedExactLabelOccurrences} repeated occurrences. Side notes held outside the table: ${counts.sideNotesHeld}.`, "");
md.push("### Per tab", "", "| Workbook | Tab | Non-empty rows | Header rows | Empty / placeholder | Candidates |", "|---|---|---|---|---|---|");
for (const t of tabReport) md.push(`| ${t.workbook} | ${t.tab} | ${t.nonEmptyRows} | ${t.headerRows} | ${t.emptyOrPlaceholder} | ${t.candidates}${t.note ? ` (${t.note})` : ""} |`);
md.push("", "## Website register", "", `| | Listings |`, "|---|---|", `| Matched to a workbook product (photos, specs, URL kept) | ${siteRows.filter((r) => r.reason === "matches a workbook product").length} |`, `| Website-only, kept for Arbaaz to reconcile | ${counts.websiteOnly} |`, `| Duplicate website listings merged | ${siteRows.filter((r) => r.reason === "duplicate website listing").length} |`, `| Held (no brand or no grade code) | ${counts.heldWebsiteListings} |`, `| Total | ${SITE.length} ${counts.websiteBalanced ? "(balances)" : "(DOES NOT BALANCE)"} |`, "");
md.push("## Published catalogue", "", `${counts.publishedProducts} products: ${counts.fromWorkbooks} from the workbooks (${counts.withWebsiteListing} with a website listing), ${counts.websiteOnly} website-only.`, "");
md.push("| Polymer | Products |", "|---|---|", ...Object.entries(perPolymer).map(([k, v]) => `| ${k} | ${v} |`), "");
md.push("| Polymer / group | Products |", "|---|---|", ...Object.entries(perGroup).sort().map(([k, v]) => `| ${k} | ${v} |`), "");
md.push("## Datasheets", "", `Verified PDFs: ${datasheetStates.verified}. PROVIDED flags (no file yet): ${datasheetStates["provided-flag"]}. N/A: ${datasheetStates.na}. Unknown: ${datasheetStates.unknown}.`, "");
md.push("## Disputed values (workbook vs website)", "", "| Product | Workbook | Website |", "|---|---|---|", ...disputes.map((d) => `| ${d.id} | ${d.workbook} | ${d.website} |`), "");
md.push("## Held", "", "| Source | Location | Listing | Reason |", "|---|---|---|---|", ...[...held, ...sideHeld].map((h) => `| ${h.source.file} | ${h.source.slug ?? `${h.source.tab} r${h.source.row}`} | ${h.listed} | ${h.reason} |`), "");
md.push("## Flags", "", "| Flag | Products |", "|---|---|", ...Object.entries(flagCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v} |`), "");
writeFileSync(join(DATA, "import-report.md"), md.join("\n") + "\n");

console.log(JSON.stringify({ counts, perPolymer, datasheetStates, disputes: disputes.length, exceptions: csv.length - 1 }, null, 1));
