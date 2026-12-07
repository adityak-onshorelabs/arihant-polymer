#!/usr/bin/env node
/*
 * Normalize the product register into one dataset the website, the filters and
 * the Ask Arihant assistant all read (brief D01 to D03).
 *
 * Source today: src/content/catalogue.data.json, the 236 listings crawled from
 * arihantpolymer.in. The four client workbooks named in the brief have not been
 * received; when they arrive, scripts/import-workbooks.mjs maps them into the same
 * record shape and this script merges them (see data/catalogue/README.md).
 *
 * Writes:
 *   src/content/products.json          published + held records (site reads published only)
 *   data/catalogue/import-report.json  every source row: imported, merged or held, with reasons
 *   data/catalogue/import-report.md    the same, readable
 *   data/catalogue/exceptions.csv      exception register (brief section 7 + issues found here)
 *   data/catalogue/brand-aliases.json  approved and pending brand aliases
 *   data/catalogue/redirects.json      old product slugs -> canonical replacement
 *
 * Rules (from the brief):
 *   - identity is brand + exact grade (trimmed, case-insensitive); identical codes from
 *     different brands are never merged; suffixes and leading zeroes stay as text
 *   - numeric property values are stored apart from display text, units and conditions;
 *     a missing value is null, never zero
 *   - nothing is guessed: ambiguous values and classifications are flagged, not corrected
 *
 * Run: node scripts/normalize-catalogue.mjs
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "src/content/catalogue.data.json");
const OUT = join(root, "src/content/products.json");
const DATA = join(root, "data/catalogue");
const DATASHEETS = join(root, "public/datasheets");
mkdirSync(DATA, { recursive: true });

const source = JSON.parse(readFileSync(SRC, "utf8"));
const SOURCE_NAME = "arihantpolymer.in crawl (22 Oct 2026)";

/* ------------------------------------------------------------------ brands */

/** Aliases the brief names as approved: RIL/RELIANCE and the Basell, Borouge and Exxon labels. */
const APPROVED_ALIASES = {
  Reliance: ["RIL", "RELIANCE", "Reliance Industries", "Reliance Industries Ltd"],
  LyondellBasell: ["Basell", "LYONDELLBASELL", "Lyondell Basell", "LyondellBasell Industries", "LYB"],
  Borouge: ["BOROUGE", "Borouge PTE", "Borouge Pte Ltd"],
  ExxonMobil: ["Exxon", "EXXON", "Exxon Mobil", "EXXONMOBIL", "ExxonMobil Chemical"],
};
/** Capitalisation fixes only (same name, different case). */
const CASE_FIXES = { Sabic: "SABIC", Tjpapc: "TJPAPC" };
/** Possible aliases seen in the brief's exception list or trade usage. Searchable only after approval. */
const PENDING_ALIASES = [
  { canonical: "Advanced", alias: "Advance Petro", note: "Brief s7: H154X/H154x listed under 'Advanced' and 'Advance petro'. Merge only if identity confirmed." },
  { canonical: "Reliance", alias: "Repol", note: "Reliance's PP trade name, printed on the REPOL bag in Harsh's demo. Confirm before using as a search alias." },
  { canonical: "Reliance", alias: "Relene", note: "Reliance's PE trade name, listed among brands on the old site. Confirm." },
  { canonical: "IOCL", alias: "Propel", note: "IOCL's PP trade name; the old site also lists 'Propel' as a separate producer (1 grade). Confirm." },
  { canonical: "OPaL", alias: "Oplene", note: "OPaL trade name listed on the old site. Confirm." },
  { canonical: "MRPL", alias: "Mangpol", note: "MRPL's PP trade name. HR003 is listed under both 'Mangpol' and 'MRPL' (kept separate until confirmed)." },
];

const aliasToCanonical = new Map();
for (const [canon, list] of Object.entries(APPROVED_ALIASES)) {
  aliasToCanonical.set(canon.toLowerCase(), canon);
  for (const a of list) aliasToCanonical.set(a.toLowerCase(), canon);
}
function canonicalBrand(label) {
  if (!label) return null;
  const t = label.trim();
  return aliasToCanonical.get(t.toLowerCase()) ?? CASE_FIXES[t] ?? t;
}

/* ------------------------------------------------------------- polymers */

/** Client-derived category map (brief section 3). `family` is the legacy site family kept for colours. */
const POLYMERS = ["PP", "HDPE", "LLDPE", "LDPE", "PS", "PVC", "PET", "EVA", "OTHER"];

function polymerOf(g) {
  if (["PP", "HDPE", "LLDPE", "LDPE", "PVC", "PET"].includes(g.family)) return g.family;
  if (g.family === "STYRENICS") return g.type === "ABS" ? "OTHER" : "PS";
  if (g.family === "ENGG") return g.type === "EVA" ? "EVA" : "OTHER";
  return "OTHER";
}

const word = (t, w) => new RegExp(`\\b${w}\\b`, "i").test(t);

/**
 * Groups/subgroups a grade belongs to, with the evidence for each. Process groups come
 * from the listing's process; polymer-type groups from its stated type. Description
 * keywords are used only when nothing else exists, and are flagged for confirmation.
 */
function groupsOf(g, polymer) {
  const groups = [];
  const evidence = [];
  const flags = [];
  const add = (name, why) => {
    if (!groups.includes(name)) {
      groups.push(name);
      evidence.push(`${name}: ${why}`);
    }
  };
  const proc = g.process;
  const named = `${g.listed} ${g.category}`;
  const desc = g.description ?? "";

  if (polymer === "PP") {
    if (g.type === "Homopolymer") add("Homopolymer", "type");
    if (g.type === "Impact copolymer" || g.type === "Copolymer") add("Copolymer", "type");
    if (g.type === "Random copolymer") add("Random", "type");
    if (proc === "Raffia") add("Raffia", "process");
    if (proc === "TQ film") add("TQ Film", "process");
    if (proc === "Thermoforming") add("Thermoforming", "process");
    if (proc === "Extrusion coating" || /lamination/i.test(named)) add("Lamination", "process/listing");
    if (/\b(fibre|fiber|multifilament|staple)\b/i.test(named)) add("Fibre", "listing");
    if (/vistamaxx/i.test(named)) add("Vistamaxx", "listing");
    if (!groups.some((x) => ["Homopolymer", "Copolymer", "Random"].includes(x))) {
      const homo = word(desc, "homopolymer") || word(named, "homopolymer");
      const rand = /random copolymer/i.test(desc) || word(named, "random");
      const co = /(impact|block)\s+copolymer/i.test(desc) || /\bppcp\b/i.test(named);
      const hits = [homo && "Homopolymer", rand && "Random", co && "Copolymer"].filter(Boolean);
      if (hits.length === 1) {
        add(hits[0], "description keyword (to confirm)");
        flags.push("subgroup-inferred");
      } else if (hits.length > 1) flags.push("subgroup-ambiguous");
    }
  } else if (polymer === "HDPE") {
    if (proc === "Blow moulding") add("Blow Moulding", "process");
    if (proc === "Film" || g.type === "HM-HDPE") add("Film / HM Film", "process/type");
    if (proc === "Raffia") add("Raffia", "process");
    if (proc === "Injection moulding") add("Moulding", "process");
    if (proc === "Pipe extrusion") add("Pipe", "process");
    if (proc === "Cable and wire") add("Cable", "process");
    if (/\bmdpe\b/i.test(named + desc)) flags.push("mdpe-label-review");
  } else if (polymer === "LLDPE") {
    if (proc === "Film") add("Film", "process");
    if (proc === "Drip irrigation pipe") add("Drip Irrigation", "process");
    if (proc === "Rotomoulding") add("Rotomoulding", "process");
    if (proc === "Extrusion coating") add("Extrusion Coating / Lamination", "process");
    if (proc === "Injection moulding") add("Moulding", "process");
  } else if (polymer === "LDPE") {
    if (/milk/i.test(named + desc)) add("Milk Pouch", "listing/description");
    if (/heavy duty/i.test(named + desc)) add("Heavy Duty", "listing/description");
    if (proc === "Extrusion coating" || /lamination/i.test(named)) add("Lamination", "process/listing");
    if (proc === "Injection moulding") {
      add("Injection", "process");
      flags.push("ldpe-injection-to-confirm");
    }
    if (proc === "Film" && !groups.length) {
      add("Film", "process (client subgroup Non-slip / Heavy Duty / General Purpose / Milk Pouch to confirm)");
      flags.push("subgroup-unconfirmed");
    }
  } else if (polymer === "PS") {
    if (g.type === "GPPS") add("GPPS", "type");
    if (g.type === "HIPS") add("HIPS", "type");
  } else if (polymer === "PVC") {
    add("Suspension Resin", "family (all supplied PVC is suspension resin with K-value)");
  } else if (polymer === "PET") {
    if (/bottle|csd|container|drinking water/i.test(`${named} ${g.application ?? ""} ${desc}`)) add("Bottle Grade", "listing/description");
  } else if (polymer === "EVA") {
    if (proc === "Film" || /film/i.test(named)) add("Film", "process");
    if (proc === "Injection moulding") add("Moulding", "process");
    if (/hot melt/i.test(named + desc)) add("Hot Melt Adhesive", "listing/description");
  } else {
    if (g.type === "ABS") add("ABS", "type");
    if (g.type === "Polycarbonate") add("Polycarbonate", "type");
    if (g.type === "Additive") add("Additives", "type");
    flags.push("not-in-client-workbooks");
  }
  if (!groups.length) flags.push("subgroup-unassigned");
  return { groups, evidence, flags };
}

/* ------------------------------------------------------------- properties */

const isMfiLabel = (l) => /(melt\s*(flow|mass|index)|melting\s*flow|\bmfi\b|\bmfr\b|mass\s*flow\s*rate|melt\s*index)/i.test(l) && !/melting\s*(point|temp)/i.test(l);
const isMvrLabel = (l) => /melt\s*volume/i.test(l);
const isKLabel = (l) => /\bk[\s-]*value\b/i.test(l);
const isIvLabel = (l) => /\biv\b|intrinsic\s*viscosity/i.test(l);

/** "190 °C / 2.16 kg" from any text that states a test temperature and load. */
function conditionsIn(text) {
  const m = text.match(/(\d{3})\s*(?:°|deg(?:ree)?s?\.?)?\s*c?\s*(?:[/&,]|and)\s*(\d+(?:\.\d+)?)\s*kg/i);
  if (m) return `${m[1]} °C / ${m[2]} kg`;
  const r = text.match(/kg\s*(\d+(?:\.\d+)?)\s*\/\s*c\s*deg\s*(\d{3})/i); // reversed text, e.g. "kg 16.2/C deg 190"
  if (r) return `${r[2]} °C / ${[...r[1]].reverse().join("")} kg`;
  const load = text.match(/\((\d+(?:\.\d+)?)\s*kg\)/i);
  if (load) return `${load[1]} kg`;
  return null;
}

/** Parse "ASTM D1238 gm/10 min 3.4", "(190 DegreeC/21.6 kg) 6.4 g/10 min ISO 1133-1", ">25g/10min". */
function parseValue(raw) {
  let t = ` ${raw} `;
  t = t.replace(/ASTM\s*D\s*-?\s*I?\d{3,4}/gi, " ").replace(/ISO\s*\d{3,5}(?:-\d)?/gi, " ");
  t = t.replace(/\(\s*\d{2,3}\s*(?:°|deg(?:ree)?s?\.?)?\s*c?\s*(?:[/&,]|and)\s*\d+(?:\.\d+)?\s*kg\s*\)/gi, " ");
  t = t.replace(/\b\d{3}\s*(?:°|deg(?:ree)?s?\.?)\s*c?\s*[/&,]\s*\d+(?:\.\d+)?\s*kg/gi, " ");
  t = t.replace(/\(I2\s*\)/gi, " ").replace(/\b10\s*min\b/gi, " min").replace(/g\s*\/\s*10/gi, "g/");
  const range = t.match(/(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)/);
  if (range) return { value: null, min: Number(range[1]), max: Number(range[2]), op: null };
  const m = t.match(/([<>]=?)?\s*(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return { value: Number(m[2]), min: null, max: null, op: m[1] ?? null };
}

function unitIn(raw, kind) {
  if (kind === "IV") return "dl/g";
  if (kind === "K-value") return null;
  if (/dg\s*\/\s*min/i.test(raw)) return "dg/min";
  if (/cm3/i.test(raw)) return "cm³/10 min";
  return "g/10 min";
}

function display(p) {
  if (!p) return null;
  const num = p.value != null ? `${p.op ?? ""}${p.value}` : p.min != null ? `${p.min}–${p.max}` : "";
  return [num, p.unit].filter(Boolean).join(" ");
}

/** Primary property per polymer: MFI, K-value for PVC, IV for PET (brief D03). */
function propertyOf(g, polymer, flags) {
  const kind = polymer === "PVC" ? "K-value" : polymer === "PET" ? "IV" : "MFI";
  const test = kind === "K-value" ? isKLabel : kind === "IV" ? isIvLabel : isMfiLabel;
  const rows = g.specs.filter(([l]) => test(l));
  const candidates = [];
  for (const [label, raw] of rows) {
    const v = parseValue(raw);
    if (!v) {
      flags.push(`${kind.toLowerCase()}-row-without-value`);
      continue;
    }
    candidates.push({
      kind,
      ...v,
      unit: unitIn(raw, kind),
      conditions: kind === "MFI" ? conditionsIn(`${label} ${raw}`) : null,
      sourceLabel: label,
      sourceText: raw,
    });
  }
  if (kind === "MFI" && g.specs.some(([l]) => isMvrLabel(l)) && !candidates.length) flags.push("mvr-only-no-mfi");
  if (kind === "MFI" && candidates.some((c) => c.unit === "dg/min")) flags.push("mfi-unit-dg-min");

  let primary = null;
  if (candidates.length) {
    // Prefer the standard 2.16 kg load; keep the rest (e.g. 21.6 kg HLMI) as extra rows.
    primary = candidates.find((c) => /2\.16/.test(c.conditions ?? "")) ?? candidates.find((c) => c.value != null) ?? candidates[0];
    const distinct = new Set(candidates.filter((c) => c.conditions === primary.conditions).map((c) => display(c)));
    if (distinct.size > 1) flags.push(`${kind.toLowerCase()}-conflicting-rows`);
  } else if (kind === "MFI" && g.mfi && !["1238", "238", "190"].includes(g.mfi)) {
    // Value stated only in the listing text, not in a spec row.
    const n = Number(g.mfi);
    if (Number.isFinite(n)) {
      primary = { kind, value: n, min: null, max: null, op: null, unit: "g/10 min", conditions: null, sourceLabel: "Listing", sourceText: g.mfi };
      flags.push("mfi-from-listing-text");
    }
  }
  if (kind === "MFI" && g.mfi && primary && primary.value != null && Number(g.mfi) !== primary.value) {
    // A number in the listing title ("B650mn 65MFI") that the spec row contradicts is a real conflict,
    // not a parse error: keep the spec value and mark it as being confirmed.
    const inTitle = new RegExp(`\\b${g.mfi.replace(".", "\\.")}\\s*mfi`, "i").test(g.listed);
    flags.push(inTitle ? `mfi-listing-vs-spec:${g.mfi} vs ${primary.value}` : `mfi-corrected-from-site:${g.mfi}->${primary.value}`);
  }
  if (kind === "MFI" && g.specs.some(([l, v]) => /\bindex,?\s*melt\b/i.test(l) || /10min\/g/i.test(v))) flags.push("mirrored-spec-text");
  if (kind === "MFI" && !primary) {
    const mp = g.specs.find(([l, v]) => /melting\s*point/i.test(l) && /^\s*\d+(\.\d+)?\s*$/.test(v) && Number(v) < 60);
    if (mp) flags.push(`melting-point-looks-like-mfi:${mp[1]}`);
  }
  if (primary) {
    primary.display = display(primary);
    // Filters compare MFI at the standard 2.16 kg load only; 21.6 kg (HLMI) and other loads are shown, not compared.
    primary.standardLoad = kind !== "MFI" || !/(21\.6|\b5 kg|\b10(\.0)? kg)/.test(primary.conditions ?? "");
    if (!primary.standardLoad) flags.push("mfi-high-load-only");
  }
  const extra = candidates.filter((c) => c !== primary).map((c) => ({ ...c, display: display(c) }));
  return { property: primary, extra };
}

/* ------------------------------------------------------------- disputes */

/** Values the brief says must be verified before publication (section 7). Kept, but marked. */
const DISPUTES = {
  "hmel|b0155d": "Client sheet (Mixed workbook HDPE A2:C2) lists MFI 35; the current site shows 0.35. Verify value and test conditions.",
  "reliance|mi3530": "Client sheet (Grade List PP CO POLYMER row 4) lists MFI 3.5; the current site shows 3. Verify before choosing a published value.",
};

/* ------------------------------------------------------------- build */

const slugify = (s) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const report = [];
const byKey = new Map();
const held = [];

source.forEach((g, i) => {
  const row = i + 1;
  const src = { file: SOURCE_NAME, tab: g.category, row, slug: g.slug, listed: g.listed };
  const brandLabel = g.producer;
  const brand = canonicalBrand(brandLabel);
  const code = g.code ? g.code.trim() : null;
  const polymer = polymerOf(g);
  const flags = [];

  if (!brand || !code) {
    const reason = !code && !brand ? "no brand and no grade code" : !code ? "no grade code (generic listing)" : "no brand";
    held.push({ slug: g.slug, listed: g.listed, polymer, reason });
    report.push({ ...src, outcome: "held", reason });
    return;
  }

  const key = `${brand.toLowerCase()}|${code.toLowerCase()}`;
  const existing = byKey.get(key);
  if (existing) {
    // Same brand + exact grade: merge into the first occurrence.
    existing.mergedSlugs.push(g.slug);
    existing.sources.push(src);
    const seen = new Set(existing.images.map((x) => x.src));
    for (const im of g.images) if (!seen.has(im.src)) existing.images.push(im);
    const have = new Set(existing.specs.map(([k]) => k.toLowerCase()));
    for (const s of g.specs) if (!have.has(s[0].toLowerCase())) existing.specs.push(s);
    if (!existing.application && g.application) existing.application = g.application;
    if (g.description.length > existing.description.length) existing.description = g.description;
    const again = propertyOf(g, polymer, []);
    if (again.property && existing.property && again.property.display !== existing.property.display && again.property.conditions === existing.property.conditions) {
      existing.flags.push(`merge-property-conflict:${existing.property.display} vs ${again.property.display}`);
    }
    report.push({ ...src, outcome: "merged", into: existing.slug, reason: `same brand + grade as ${existing.slug}` });
    return;
  }

  const { groups, evidence, flags: gflags } = groupsOf(g, polymer);
  flags.push(...gflags);
  const { property, extra } = propertyOf(g, polymer, flags);
  if (!property) flags.push(`${polymer === "PVC" ? "k-value" : polymer === "PET" ? "iv" : "mfi"}-missing`);
  const conflict = flags.find((f) => f.startsWith("mfi-listing-vs-spec"));
  if (conflict && !DISPUTES[key]) {
    const [a, b] = conflict.split(":")[1].split(" vs ");
    DISPUTES[key] = `The listing title says MFI ${a}; the listing's spec table says ${b}. Verify against the producer datasheet.`;
  }
  if (DISPUTES[key]) flags.push("value-disputed");

  const rec = {
    id: `${slugify(brand)}--${slugify(code)}`,
    slug: g.slug,
    code,
    brand,
    brandLabel,
    producer: brand,
    listed: g.listed,
    polymer,
    family: g.family,
    groups,
    groupEvidence: evidence,
    type: g.type,
    process: g.process,
    application: g.application,
    property,
    extraProperties: extra,
    mfi: polymer !== "PVC" && polymer !== "PET" && property ? property.display.replace(/\s*g\/10 min$/, "") : null,
    dispute: DISPUTES[key] ?? null,
    datasheet: { state: "unknown", url: null, note: "No datasheet flag in this source; client datasheet folder pending." },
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
  };
  byKey.set(key, rec);
  report.push({ ...src, outcome: "imported", id: rec.id });
});

/* Possible duplicates the brief's rule does not merge (punctuation/space differences). */
const loose = new Map();
for (const r of byKey.values()) {
  const k = `${r.brand.toLowerCase()}|${r.code.toLowerCase().replace(/[\s-]/g, "")}`;
  loose.set(k, [...(loose.get(k) ?? []), r]);
}
const possibleDupes = [...loose.values()].filter((l) => l.length > 1);
for (const l of possibleDupes) for (const r of l) r.flags.push(`possible-duplicate:${l.filter((x) => x !== r).map((x) => x.code).join(",")}`);

/* Codes shared by different brands stay separate (brief D02); note them for search. */
const byCode = new Map();
for (const r of byKey.values()) byCode.set(r.code.toLowerCase(), [...(byCode.get(r.code.toLowerCase()) ?? []), r]);
const sharedCodes = [...byCode.values()].filter((l) => l.length > 1).map((l) => ({ code: l[0].code, brands: l.map((r) => r.brand), ids: l.map((r) => r.id) }));

/* ------------------------------------------------------------- datasheets */

/**
 * Verified datasheets only: public/datasheets/<brand-slug>/<grade-slug>.pdf that exists
 * and starts with %PDF. The 51 "PROVIDED" flags in the Grade List workbook are not files.
 */
const datasheetMap = [];
if (existsSync(DATASHEETS)) {
  for (const b of readdirSync(DATASHEETS, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const f of readdirSync(join(DATASHEETS, b.name)).filter((f) => f.toLowerCase().endsWith(".pdf"))) {
      const path = join(DATASHEETS, b.name, f);
      const head = readFileSync(path).subarray(0, 5).toString("latin1");
      const id = `${b.name}--${f.replace(/\.pdf$/i, "")}`;
      const rec = [...byKey.values()].find((r) => r.id === id);
      datasheetMap.push({ file: `datasheets/${b.name}/${f}`, id, matched: Boolean(rec), validPdf: head === "%PDF-" });
      if (rec && head === "%PDF-") rec.datasheet = { state: "verified", url: `/datasheets/${b.name}/${f}`, note: null };
    }
  }
}

/* ------------------------------------------------------------- write */

const published = [...byKey.values()];
const redirects = {};
for (const r of published) for (const s of r.mergedSlugs) redirects[s] = { to: `/products/${r.slug}`, reason: "merged duplicate" };
for (const h of held) redirects[h.slug] = { to: `/products?polymer=${h.polymer}`, reason: `held: ${h.reason}` };

writeFileSync(OUT, JSON.stringify({ generated: "scripts/normalize-catalogue.mjs", source: SOURCE_NAME, products: published, held, redirects }, null, 1) + "\n");

const counts = {
  sourceRows: source.length,
  imported: report.filter((r) => r.outcome === "imported").length,
  merged: report.filter((r) => r.outcome === "merged").length,
  held: report.filter((r) => r.outcome === "held").length,
};
counts.balanced = counts.imported + counts.merged + counts.held === counts.sourceRows;
const flagCount = {};
for (const r of published) for (const f of r.flags) {
  const k = f.split(":")[0];
  flagCount[k] = (flagCount[k] ?? 0) + 1;
}
const perPolymer = Object.fromEntries(POLYMERS.map((p) => [p, published.filter((r) => r.polymer === p).length]));
const perGroup = {};
for (const r of published) for (const g of r.groups.length ? r.groups : ["(unassigned)"]) perGroup[`${r.polymer} / ${g}`] = (perGroup[`${r.polymer} / ${g}`] ?? 0) + 1;

writeFileSync(join(DATA, "import-report.json"), JSON.stringify({ counts, perPolymer, perGroup, flagCount, possibleDupes: possibleDupes.map((l) => l.map((r) => r.id)), sharedCodes, datasheetMap, rows: report }, null, 1) + "\n");
writeFileSync(
  join(DATA, "brand-aliases.json"),
  JSON.stringify(
    {
      approved: APPROVED_ALIASES,
      caseFixes: CASE_FIXES,
      pending: PENDING_ALIASES,
      brandsInUse: [...new Set(published.map((r) => r.brand))].sort(),
      originalLabels: Object.fromEntries([...new Set(published.map((r) => r.brand))].sort().map((b) => [b, [...new Set(published.filter((r) => r.brand === b).map((r) => r.brandLabel))]])),
    },
    null,
    1,
  ) + "\n",
);
writeFileSync(join(DATA, "redirects.json"), JSON.stringify(redirects, null, 1) + "\n");

/* Exception register: brief section 7 items (awaiting workbooks) + issues found in this source. */
const csv = [["id", "source", "location", "issue", "action", "owner", "status"]];
const brief7 = [
  ["Mixed workbook", "HDPE B60:B61", "IOCL codes shown as 6.57E+05 and 1.00E+53, stored numerically (656534, 1e53)", "Obtain the exact original codes; do not reformat", "Arbaaz/client", "open: workbook not received"],
  ["Mixed workbook", "HDPE A2:C2", "HMEL B0155D MFI 35 in sheet vs 0.35 on current site", "Verify value and conditions; site keeps 0.35 marked 'being confirmed'", "Arbaaz/client", "open"],
  ["Grade List", "PP CO POLYMER row 4", "MI3530 MFI 3.5 in sheet vs 3 on current site", "Verify; site keeps 3 marked 'being confirmed'", "Arbaaz/client", "open"],
  ["LDPE workbook", "LD MILK POUCH D10", "Lotrene grade reads '(grade cut off)'", "Request complete code; hold from publication", "Arbaaz/client", "open: workbook not received"],
  ["LDPE workbook", "LD GP row 2; HEAVY DUTY row 16; LD GP row 15", "Category-only zero-MFI placeholder; Borouge fb3003 and SABIC HP4023 lack properties/classification", "Ignore placeholder; confirm completion", "Arbaaz/client", "open: workbook not received"],
  ["LDPE workbook", "LD LAMINATION G2:G4", "Side notes: LDPE Injection Reliance 16MA400 and Lotrene MG70", "Confirm and structure. 16MA400 is on the current site (LDPE, injection moulding, MFI 30)", "Arbaaz/client", "open"],
  ["Grade List", "PP RANDOM C60; PP RANDOM 30+ C12", "EP348U vs RP348U (Basell); ten brand/grade pairs repeat across the two Random tabs", "Confirm grade; keep one product with an MFI filter for 30+", "Arbaaz/client", "open: workbook not received"],
  ["Grade List", "PP HOMO rows 34/42 and 39/41", "H200MA repeats; H154X/H154x under 'Advanced' vs 'Advance petro'", "Merge H200MA; merge H154X only if alias confirmed (pending alias listed)", "Niraj / Arbaaz", "open: workbook not received"],
  ["Grade List", "PP CO POLYMER rows 54/66", "Haldia M320 repeats", "Merge into one record", "Niraj", "open: workbook not received"],
  ["Grade List", "PP RANDOM and PP CO POLYMER rows 7/8", "SR20NC and AM010N in both subgroup lists", "Confirm classification or valid multiple associations", "Arbaaz/client", "open"],
  ["Mixed workbook", "HDPE rows 109/111", "Basell 5831 D vs 5831D, MFI 1.25 vs 1.2", "Check identity and precision before merging", "Arbaaz/client", "open: workbook not received"],
  ["Mixed workbook", "ABS; all sources", "ABS headers only; two empty tabs; nine rows blank/N/A MFI; Other/Vietnam brand labels", "Exclude empty categories; no invented specs", "Niraj / Arbaaz", "open"],
  ["Grade List", "DATA SHEET columns", "51 'PROVIDED' flags, no hyperlinks", "Link real files only; track unmatched", "Arbaaz/client", "open: datasheet folder not received"],
];
brief7.forEach((r, i) => csv.push([`S7-${String(i + 1).padStart(2, "0")}`, ...r]));
let n = 0;
const push = (loc, issue, action, owner = "Arbaaz/client", status = "open") => csv.push([`W-${String(++n).padStart(3, "0")}`, SOURCE_NAME, loc, issue, action, owner, status]);
for (const h of held) push(h.slug, `Held: ${h.reason} ('${h.listed}')`, "Supply brand and exact grade, or approve removal. URL redirects to the polymer listing.");
for (const r of published) {
  if (r.mergedSlugs.length) push(r.slug, `Duplicate listing merged: ${[r.slug, ...r.mergedSlugs].join(", ")}`, "None; old URLs redirect to the canonical page", "Niraj", "done");
  for (const f of r.flags) {
    if (f.startsWith("mfi-corrected-from-site")) push(r.slug, `Current site MFI '${f.split(":")[1].split("->")[0]}' was a parse error (test method or temperature); spec row gives ${r.property?.display}${r.property?.conditions ? ` at ${r.property.conditions}` : ""}`, "Published value taken from the listing's own spec row; confirm against datasheet", "Niraj", "corrected from source row");
    else if (f === "value-disputed") push(r.slug, r.dispute, "Shown as 'being confirmed' on the product page");
    else if (f === "mirrored-spec-text") push(r.slug, "Spec row text is mirrored (e.g. 'kg 16.2/C deg 190 Condition, Index Melt' = '18.0 10min/g'); value not read", "Supply the correct MFI");
    else if (f.startsWith("melting-point-looks-like-mfi")) push(r.slug, `'Melting Point' is ${f.split(":")[1]}, which looks like an MFI, not a melting point`, "Confirm MFI; not published as MFI");
    else if (f === "mfi-high-load-only") push(r.slug, `Only a high-load MFI is listed (${r.property?.display} at ${r.property?.conditions}); excluded from standard MFI filters`, "Supply MFI at 2.16 kg if available");
    else if (f.startsWith("possible-duplicate")) push(r.slug, `Possible duplicate of ${f.split(":")[1]} (punctuation/space difference)`, "Confirm identity before merging");
    else if (f.startsWith("merge-property-conflict")) push(r.slug, `Merged listings disagree: ${f.split(":")[1]}`, "Confirm value");
    else if (f === "subgroup-unassigned") push(r.slug, `No subgroup evidence for ${r.polymer} '${r.code}' (type '${r.type}', process '${r.process}')`, "Assign subgroup");
    else if (f === "subgroup-inferred") push(r.slug, `Subgroup '${r.groups.join(", ")}' inferred from description keywords`, "Confirm subgroup");
    else if (f === "subgroup-ambiguous") push(r.slug, "Description mentions more than one PP subgroup", "Assign subgroup");
    else if (f === "subgroup-unconfirmed") push(r.slug, "LDPE film grade: client subgroup (Non-slip, Heavy Duty, General Purpose, Milk Pouch) not stated", "Assign subgroup");
    else if (f === "not-in-client-workbooks") push(r.slug, `${r.type} is not in the four client workbooks`, "Retain, replace or remove (brief s3, existing other products)");
    else if (f === "ldpe-injection-to-confirm") push(r.slug, "LDPE injection grade: brief s7 says injection entries need confirmation", "Confirm");
    else if (f === "mvr-only-no-mfi") push(r.slug, "Only a melt volume rate (cm³/10 min) is listed; it is not an MFI", "Supply MFI or keep as unknown");
    else if (f === "mfi-unit-dg-min") push(r.slug, `MFI listed in dg/min (${r.property?.sourceText})`, "Confirm unit");
    else if (/-row-without-value$/.test(f)) push(r.slug, "Property row present but has no value", "Supply value");
    else if (/conflicting-rows$/.test(f)) push(r.slug, `Spec rows give different values: ${[r.property, ...r.extraProperties].map((p) => p?.display).join(" / ")}`, "Confirm value");
  }
}
for (const s of sharedCodes) push(s.ids.join(" + "), `Grade code ${s.code} is used by different brands: ${s.brands.join(", ")}`, "Kept separate by rule (brief D02)", "Niraj", "by rule");
const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
writeFileSync(join(DATA, "exceptions.csv"), csv.map((r) => r.map(esc).join(",")).join("\n") + "\n");

/* Readable report. */
const md = [];
md.push("# Catalogue import report", "");
md.push(`Generated by \`scripts/normalize-catalogue.mjs\`. Source: ${SOURCE_NAME}, ${source.length} rows.`, "");
md.push("The four client workbooks (578 candidate rows) have **not been received**. This report covers the current website register only. Re-run after `scripts/import-workbooks.mjs` when they arrive.", "");
md.push("## Accounting", "", "| Outcome | Rows |", "|---|---|");
md.push(`| Imported (one product each) | ${counts.imported} |`, `| Merged into an imported product | ${counts.merged} |`, `| Held for clarification | ${counts.held} |`, `| **Total** | **${counts.imported + counts.merged + counts.held}** of ${counts.sourceRows} ${counts.balanced ? "(balances)" : "(DOES NOT BALANCE)"} |`, "");
md.push("## Published products by polymer", "", "| Polymer | Products |", "|---|---|", ...Object.entries(perPolymer).map(([k, v]) => `| ${k} | ${v} |`), "");
md.push("## Groups", "", "| Polymer / group | Products |", "|---|---|", ...Object.entries(perGroup).sort().map(([k, v]) => `| ${k} | ${v} |`), "");
md.push("## Flags on published products", "", "| Flag | Products |", "|---|---|", ...Object.entries(flagCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v} |`), "");
md.push("## Held", "", "| Slug | Listing | Reason |", "|---|---|---|", ...held.map((h) => `| ${h.slug} | ${h.listed} | ${h.reason} |`), "");
md.push("## Merged", "", "| Canonical | Merged slugs |", "|---|---|", ...published.filter((r) => r.mergedSlugs.length).map((r) => `| ${r.slug} | ${r.mergedSlugs.join(", ")} |`), "");
md.push("## Same code, different brands (kept separate)", "", ...(sharedCodes.length ? sharedCodes.map((s) => `- ${s.code}: ${s.brands.join(", ")}`) : ["None."]), "");
md.push("## Datasheets", "", datasheetMap.length ? `${datasheetMap.filter((d) => d.matched && d.validPdf).length} verified of ${datasheetMap.length} files.` : "No datasheet files yet (client folder pending). No download buttons are shown.", "");
writeFileSync(join(DATA, "import-report.md"), md.join("\n") + "\n");

console.log(JSON.stringify({ counts, perPolymer, flagCount, possibleDupes: possibleDupes.length, sharedCodes: sharedCodes.length, exceptions: csv.length - 1 }, null, 1));
