/*
 * Ask Arihant (brief A01, A02): answers questions from the published catalogue only.
 * No language model: the question is parsed for grade codes, brands, polymers, groups,
 * MFI/K-value/IV and processes, then matched against the same dataset the catalogue
 * shows. Every named grade therefore exists, and every answer says why it matched.
 *
 * What it will not do: invent grades, prices or stock, or claim a grade suits a finished
 * product (crates, buckets...) without explicit application evidence. Then it says so
 * and offers an enquiry that carries the question.
 *
 * The user's text is only ever matched against data; it is never executed or used as
 * instructions, and there are no secrets in this path.
 */

import {
  MFI_BANDS,
  MFI_BANDS_APPROVED,
  brandAliases,
  filtersToQuery,
  inBand,
  mfiValue,
  polymerById,
  propertyName,
  type Filters,
  type Polymer,
  type Product,
} from "@/content/product-logic";

export type AskKind = "answer" | "no-match" | "no-evidence" | "incomplete" | "unsupported" | "clarify";

export interface AskMatch {
  code: string;
  brand: string;
  polymer: string;
  groups: string[];
  property: string | null;
  url: string;
  datasheetUrl: string | null;
  why: string;
}

export interface AskAnswer {
  kind: AskKind;
  text: string;
  matches: AskMatch[];
  total: number;
  /** Link to the same result set in the catalogue, when there is one. */
  browse?: { label: string; href: string };
  /** Enquiry that carries the question (and the grade, if one was found). */
  handoff: { label: string; href: string };
  /** Follow-up questions the assistant can answer. */
  suggestions?: string[];
}

export const SUGGESTED_QUESTIONS = ["MI3530", "Reliance raffia grades", "PP homopolymer with MFI around 12", "PET bottle grade", "Which grade for crates?", "HDPE pipe grades"];

const POLYMER_WORDS: [RegExp, Polymer][] = [
  [/\b(pp|polypropylene|ppcp|pphp)\b/i, "PP"],
  [/\b(hdpe|hd|hmhdpe|hm-hdpe|high density)\b/i, "HDPE"],
  [/\b(lldpe|linear low)\b/i, "LLDPE"],
  [/\b(ldpe|ld|low density)\b/i, "LDPE"],
  [/\b(ps|polystyrene|gpps|hips)\b/i, "PS"],
  [/\b(pvc|k[\s-]?value)\b/i, "PVC"],
  [/\b(pet|polyester chips?|iv)\b/i, "PET"],
  [/\b(eva|ethylene vinyl acetate)\b/i, "EVA"],
];

/** Group words -> group names used in the dataset, optionally tied to a polymer. */
const GROUP_WORDS: [RegExp, string, Polymer?][] = [
  [/\bhomo(polymer)?\b|\bpphp\b/i, "Homopolymer", "PP"],
  [/\b(impact\s+)?co-?polymer\b|\bppcp\b|\bimpact\b/i, "Copolymer", "PP"],
  [/\brandom\b|\bppr\b/i, "Random", "PP"],
  [/\btq\b|\btubular quench/i, "TQ Film", "PP"],
  [/\braffia\b|\bwoven\b|\btape\b/i, "Raffia"],
  [/\blamination\b/i, "Lamination"],
  [/\bextrusion coating\b/i, "Extrusion Coating / Lamination", "LLDPE"],
  [/\bthermoform/i, "Thermoforming", "PP"],
  [/\bfib(re|er)\b|\bmultifilament\b/i, "Fibre", "PP"],
  [/\bvistamaxx\b/i, "Vistamaxx", "PP"],
  [/\bblow\s*mou?ld/i, "Blow Moulding", "HDPE"],
  [/\bpipe\b|\bpe\s*(63|80|100)\b/i, "Pipe", "HDPE"],
  [/\bcable\b|\bwire\b/i, "Cable", "HDPE"],
  [/\bdrip\b|\birrigation\b/i, "Drip Irrigation", "LLDPE"],
  [/\broto\s*mou?ld/i, "Rotomoulding", "LLDPE"],
  [/\bmilk\b/i, "Milk Pouch", "LDPE"],
  [/\bgeneral purpose\b|\bld\s*gp\b/i, "General Purpose", "LDPE"],
  [/\bheavy duty\b/i, "Heavy Duty", "LDPE"],
  [/\bgpps\b/i, "GPPS", "PS"],
  [/\bhips\b/i, "HIPS", "PS"],
  [/\bbottle\b|\bcsd\b/i, "Bottle Grade", "PET"],
  [/\bsuspension\b/i, "Suspension Resin", "PVC"],
  [/\bhot\s*melt\b|\badhesive\b/i, "Hot Melt Adhesive", "EVA"],
  [/\b28\s*%?\s*va\b/i, "28% VA", "EVA"],
];

/** Subgroups inside a group (client map): pipe class, film type, blow moulding size, flow. */
const SUB_WORDS: [RegExp, string][] = [
  [/\bpe\s*100\b/i, "PE100"],
  [/\bpe\s*80\b/i, "PE80"],
  [/\bpe\s*63\b/i, "PE63"],
  [/\bhexene\b/i, "Hexene"],
  [/\boctene\b/i, "Octene"],
  [/\bperformance\b/i, "Performance"],
  [/\bnon[\s-]?slip\b/i, "Non-slip"],
  [/(?<!non[\s-]?)\bslip\b/i, "Slip"],
  [/\bhigh flow\b/i, "High Flow"],
  [/\bmedium flow\b/i, "Medium Flow"],
  [/\bhm\b|\bhm[\s-]?film\b/i, "HM Film"],
];

/** Processes stated in the listings (explicit evidence for "grades for <process>"). */
const PROCESS_WORDS: [RegExp, string][] = [
  [/\binjection\b|\bmou?lding\b(?!.*blow)/i, "Injection moulding"],
  [/\bfilms?\b/i, "Film"],
  [/\bextrusion coating\b/i, "Extrusion coating"],
];

/**
 * Finished products the listings give no application mapping for. Asking for these
 * needs approved application evidence (brief A01); MFI alone is not enough.
 */
const FINISHED_GOODS = /\b(crates?|buckets?|caps?|closures?|toys?|furniture|chairs?|containers?|houseware|household|automotive|bumpers?|battery|luggage|paint pails?|pails?|tubs?|jars?|cans?|bins?|dustbins?|helmets?|appliances?|syringes?|medical|tarpaulins?|carry bags?|garbage bags?|shopping bags?|stretch film|cling film|shrink film|geomembrane|tanks?|water tanks?)\b/i;

const PRICE_STOCK = /\b(price|prices|rate|rates|cost|₹|rs\.?|rupees|discount|stock|in stock|available|availability|delivery date|lead time)\b/i;

const norm = (s: string) => s.toLowerCase().replace(/[\s\-_/.]+/g, "");

function wordRe(w: string) {
  return new RegExp(`(^|[^a-z0-9])${w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i");
}

/** Parse "mfi 10", "mfi around 12", "mfi 8-15", "between 8 and 15 mfi", "mfi above 40", "40+ mfi". */
function parseMfi(q: string): { min?: number; max?: number; label: string } | null {
  const t = q.toLowerCase();
  if (!/\b(mfi|mfr|melt flow|melt index|flow)\b/.test(t)) return null;
  const n = "(\\d+(?:\\.\\d+)?)";
  let m = t.match(new RegExp(`${n}\\s*(?:-|–|to|and)\\s*${n}`));
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])].sort((x, y) => x - y);
    return { min: a, max: b, label: `MFI ${a} to ${b}` };
  }
  m = t.match(new RegExp(`(?:above|over|more than|greater than|>=?|at least)\\s*${n}`)) ?? t.match(new RegExp(`${n}\\s*\\+`));
  if (m) return { min: Number(m[1]), label: `MFI ${m[1]} and above` };
  m = t.match(new RegExp(`(?:below|under|less than|<=?|up to|max(?:imum)?)\\s*${n}`));
  if (m) return { max: Number(m[1]), label: `MFI up to ${m[1]}` };
  m = t.match(new RegExp(n));
  if (m) {
    const v = Number(m[1]);
    if (MFI_BANDS_APPROVED) {
      const band = MFI_BANDS.find((b) => inBand(v, b));
      if (band) return { min: band.min ?? undefined, max: band.maxExclusive != null ? band.maxExclusive - 1e-6 : undefined, label: `MFI band ${band.label}` };
    }
    // No approved bands yet: a stated tolerance, so the reason is visible.
    const lo = Math.round(v * 0.8 * 100) / 100;
    const hi = Math.round(v * 1.2 * 100) / 100;
    return { min: lo, max: hi, label: `MFI close to ${v} (${lo} to ${hi})` };
  }
  return null;
}

function editDistance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

function toMatch(p: Product, why: string[]): AskMatch {
  return {
    code: p.code,
    brand: p.brand,
    polymer: polymerById(p.polymer).short,
    groups: [...p.groups, ...p.subgroups],
    property: p.property ? `${p.property.kind} ${p.property.display}${p.property.conditions ? ` at ${p.property.conditions}` : ""}${p.dispute ? " (being confirmed)" : ""}` : `${propertyName(p.polymer)} not listed`,
    url: `/products/${p.slug}`,
    datasheetUrl: p.datasheet.state === "verified" ? p.datasheet.url : null,
    why: why.join("; "),
  };
}

function handoff(question: string, grade?: Product): AskAnswer["handoff"] {
  const u = new URLSearchParams();
  if (grade) u.set("grade", grade.slug);
  u.set("note", `Asked Ask Arihant: ${question}`.slice(0, 600));
  return { label: grade ? `Enquire about ${grade.code}` : "Send this as an enquiry", href: `/contact?${u.toString()}` };
}

const LIMIT = 8;

export function ask(raw: string, products: Product[]): AskAnswer {
  const question = raw.replace(/\s+/g, " ").trim().slice(0, 300);
  const q = question.toLowerCase();
  const nq = norm(question);

  if (!question) {
    return { kind: "clarify", text: "Ask about a grade code, a brand, a polymer group or an MFI range.", matches: [], total: 0, handoff: handoff(question), suggestions: SUGGESTED_QUESTIONS };
  }

  // 1. Exact grade codes named in the question.
  const tokens = question.split(/[\s,;:?!()]+/).filter(Boolean).map(norm);
  const codeHits = products.filter((p) => {
    const c = norm(p.code);
    // Numbers alone ("100", "700") are codes only when the whole question is the code or names the brand.
    if (/^\d+$/.test(c)) return tokens.includes(c) && (nq === c || wordRe(p.brand).test(q));
    if (tokens.includes(c)) return true;
    // Codes written with a space or hyphen ("5831 D", "TR 144"): only for codes with letters and digits, 5+ chars.
    return c.length >= 5 && /[a-z]/.test(c) && /\d/.test(c) && nq.includes(c);
  });

  // 2. Brands (canonical names and approved aliases), polymers, groups, processes, MFI.
  const brands = [...new Set(products.map((p) => p.brand))].filter((b) => [b, ...(brandAliases[b] ?? [])].some((n) => wordRe(n).test(q)));
  const polymersAsked = [...new Set(POLYMER_WORDS.filter(([re]) => re.test(q)).map(([, p]) => p))];
  const groupsAsked = GROUP_WORDS.filter(([re]) => re.test(q));
  const subsAsked = [...new Set(SUB_WORDS.filter(([re]) => re.test(q)).map(([, s]) => s))];
  const processAsked = groupsAsked.length ? [] : PROCESS_WORDS.filter(([re]) => re.test(q)).map(([, p]) => p);
  const mfi = parseMfi(q);
  const finished = q.match(FINISHED_GOODS)?.[0];
  const priceOrStock = PRICE_STOCK.test(q);

  // Grade codes take priority: the grade lookup.
  if (codeHits.length) {
    const first = codeHits[0];
    const text =
      codeHits.length === 1
        ? `${first.code} is in Arihant's list: ${first.brand}, ${polymerById(first.polymer).label}${first.groups.length ? `, ${first.groups.join(" / ")}` : ""}.${first.property ? "" : ` Its ${propertyName(first.polymer)} is not listed yet.`}`
        : `${codeHits.length} grades in Arihant's list match that code.`;
    const extra = priceOrStock ? " Prices and stock are not published online; Arihant confirms them when you enquire." : "";
    return {
      kind: codeHits.some((p) => !p.property) && codeHits.length === 1 ? "incomplete" : "answer",
      text: text + extra,
      matches: codeHits.slice(0, LIMIT).map((p) => toMatch(p, [`grade code ${p.code}`])),
      total: codeHits.length,
      handoff: handoff(question, first),
    };
  }

  // A code-looking token that is not in the list: say so, and show close codes that do exist.
  const codeLike = question.split(/[\s,;:?!()]+/).find((t) => /[a-z]/i.test(t) && /\d/.test(t) && t.length >= 3 && !/^\d+(kg|t|mt|tons?|tonnes?)$/i.test(t));
  if (codeLike && !brands.length && !groupsAsked.length && !mfi) {
    const n = norm(codeLike);
    const near = products
      .map((p) => ({ p, d: editDistance(norm(p.code), n) }))
      .filter((x) => x.d <= 2 || norm(x.p.code).startsWith(n.slice(0, 4)))
      .sort((a, b) => a.d - b.d)
      .slice(0, 4)
      .map((x) => x.p);
    return {
      kind: "no-match",
      text: `${codeLike.toUpperCase()} is not in Arihant's published list. It may still be available: send it as an enquiry and Arihant will check.${near.length ? " Similar codes that are listed (not the same grade):" : ""}`,
      matches: near.map((p) => toMatch(p, [`similar code to ${codeLike.toUpperCase()}, not the same grade`])),
      total: near.length,
      handoff: { label: `Ask for ${codeLike.toUpperCase()}`, href: `/contact?gradeText=${encodeURIComponent(codeLike.toUpperCase())}&note=${encodeURIComponent(`Asked Ask Arihant: ${question}`)}` },
    };
  }

  // Finished-product suitability without evidence (e.g. crates): be honest, offer a process route.
  if (finished && !groupsAsked.length && !processAsked.length) {
    return {
      kind: "no-evidence",
      text: `Arihant's published list does not say which grades are approved for ${finished}. Suitability depends on the producer's datasheet and your process, so Arihant would need to confirm it. Which process do you run (injection moulding, blow moulding, film)? Or send the question and Arihant will suggest grades.`,
      matches: [],
      total: 0,
      handoff: handoff(question),
      suggestions: ["PP copolymer for injection moulding", "HDPE injection moulding grades", "HDPE blow moulding grades"],
    };
  }

  if (priceOrStock && !brands.length && !polymersAsked.length && !groupsAsked.length && !mfi) {
    return {
      kind: "unsupported",
      text: "Prices and stock are not published online: they move with producer price lists. Send the grade and quantity and Arihant comes back with a rate.",
      matches: [],
      total: 0,
      handoff: handoff(question),
    };
  }

  // 3. Filters from what was asked.
  const why: string[] = [];
  let list = products;
  if (brands.length) {
    list = list.filter((p) => brands.includes(p.brand));
    why.push(`brand ${brands.join(" or ")}`);
  }
  // Group words that imply a polymer narrow to it unless another polymer was named.
  const impliedPolymers = groupsAsked.map(([, , pol]) => pol).filter((x): x is Polymer => Boolean(x));
  const pols = polymersAsked.length ? polymersAsked : [];
  if (pols.length) {
    list = list.filter((p) => pols.includes(p.polymer));
    why.push(pols.map((p) => polymerById(p).short).join(" or "));
  }
  if (groupsAsked.length) {
    const names = [...new Set(groupsAsked.map(([, g]) => g))];
    list = list.filter((p) => names.some((g) => p.groups.includes(g)));
    if (!pols.length && impliedPolymers.length && list.length === 0) list = products.filter((p) => impliedPolymers.includes(p.polymer));
    why.push(`group ${names.join(" or ")}`);
  }
  if (subsAsked.length) {
    // A subgroup word ("non-slip") also matches a group of that name (LDPE Non-slip).
    list = list.filter((p) => subsAsked.some((s) => p.subgroups.includes(s) || p.groups.includes(s)));
    why.push(`type ${subsAsked.join(" or ")}`);
  }
  if (processAsked.length) {
    list = list.filter((p) => processAsked.includes(p.process));
    why.push(`process ${processAsked.join(" or ")}`);
  }
  let unknownMfi = 0;
  if (mfi) {
    const before = list;
    list = list.filter((p) => {
      const v = mfiValue(p);
      return v != null && (mfi.min == null || v >= mfi.min) && (mfi.max == null || v <= mfi.max);
    });
    unknownMfi = before.filter((p) => mfiValue(p) == null).length;
    why.push(mfi.label);
  }

  const asked = brands.length || pols.length || groupsAsked.length || subsAsked.length || processAsked.length || mfi;
  if (!asked) {
    return {
      kind: "clarify",
      text: "I can answer from Arihant's catalogue: grade codes, brands, polymer groups and MFI. Try one of these, or send your question to the team.",
      matches: [],
      total: 0,
      handoff: handoff(question),
      suggestions: SUGGESTED_QUESTIONS,
    };
  }

  const filters: Filters = {
    brand: brands.length === 1 ? brands[0] : undefined,
    polymer: pols.length === 1 ? pols[0] : impliedPolymers.length === 1 && !pols.length ? impliedPolymers[0] : undefined,
    group: groupsAsked.length === 1 ? groupsAsked[0][1] : undefined,
    sub: groupsAsked.length === 1 && subsAsked.length === 1 ? subsAsked[0] : undefined,
    process: processAsked.length === 1 ? processAsked[0] : undefined,
    mfiMin: mfi?.min,
    mfiMax: mfi?.max,
  };
  const browse = { label: "See them in the catalogue", href: `/products${filtersToQuery({ ...filters, by: filters.brand ? "brand" : undefined })}` };

  if (!list.length) {
    return {
      kind: "no-match",
      text: `No listed grade matches ${why.join(", ")}.${unknownMfi ? ` ${unknownMfi} grades in that selection have no listed MFI, so they could not be checked.` : ""} Arihant may still source it: send the question.`,
      matches: [],
      total: 0,
      handoff: handoff(question),
      browse: mfi ? { label: "Browse without the MFI filter", href: `/products${filtersToQuery({ ...filters, mfiMin: undefined, mfiMax: undefined })}` } : undefined,
    };
  }

  const sorted = [...list].sort((a, b) => (mfi ? (mfiValue(a) ?? 0) - (mfiValue(b) ?? 0) : a.brand.localeCompare(b.brand) || a.code.localeCompare(b.code)));
  const byPolymer = [...new Set(sorted.map((p) => polymerById(p.polymer).short))];
  const appNote = finished ? ` These match the ${why.filter((w) => !w.startsWith("MFI")).join(", ") || "selection"}; the list does not confirm suitability for ${finished}.` : "";
  const missing = sorted.filter((p) => !p.property).length;
  return {
    kind: "answer",
    text: `${list.length} listed ${list.length === 1 ? "grade matches" : "grades match"} ${why.join(", ")}${byPolymer.length > 1 ? ` (${byPolymer.join(", ")})` : ""}.${list.length > LIMIT ? ` Showing ${LIMIT}.` : ""}${missing ? ` ${missing} of them have no ${propertyName(sorted[0].polymer)} listed.` : ""}${unknownMfi ? ` ${unknownMfi} more have no listed MFI and are not included.` : ""}${appNote}`,
    matches: sorted.slice(0, LIMIT).map((p) => toMatch(p, why)),
    total: list.length,
    browse,
    handoff: handoff(question),
  };
}
