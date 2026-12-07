#!/usr/bin/env node
/*
 * Link and URL crawl (brief section 8: direct product URLs, old URLs, navigation,
 * marketplace entry points). No browser needed.
 *
 *   BASE=https://arihant-polymer-review.vercel.app node scripts/qa/crawl.mjs
 *
 * Checks:
 * - every sitemap page and every internal link found on them answers 200 (after redirects)
 *   and is not the not-found page;
 * - every one of the 236 old product URLs (src/content/catalogue.data.json) resolves;
 * - no public page links to /marketplace or /demo, and the sitemap lists neither;
 * - the marketplace and demo still open by direct URL;
 * - review deployments carry noindex when SITE_NOINDEX=1 (reported, not failed).
 * Writes delivery/evidence/crawl.json.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = (process.env.BASE ?? "http://localhost:3000").replace(/\/$/, "");
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 8);

const fails = [];
const results = {};
// Only the error digest marks a real not-found page; the not-found copy is preloaded in every page.
const NOT_FOUND = /NEXT_HTTP_ERROR_FALLBACK;404/;

async function get(path) {
  const res = await fetch(`${BASE}${path}`, { redirect: "follow", headers: { "user-agent": "arihant-qa-crawl" } });
  const body = res.headers.get("content-type")?.includes("text/html") ? await res.text() : "";
  return { status: res.status, finalPath: new URL(res.url).pathname + new URL(res.url).search, body, headers: res.headers };
}

async function pool(items, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

const linksOf = (html) =>
  [...html.matchAll(/href="([^"#]+)/g)]
    .map((m) => m[1].replace(/&amp;/g, "&"))
    .filter((h) => h.startsWith("/") && !h.startsWith("//") && !h.startsWith("/_next") && !/\.(png|jpe?g|svg|ico|webp|pdf|xml|txt|webmanifest)$/.test(h));

// 1. Sitemap pages.
const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
results.sitemapPages = pages.length;
const sitemapBad = pages.filter((p) => /^\/(marketplace|demo)/.test(p));
if (sitemapBad.length) fails.push({ check: "sitemap lists marketplace/demo", detail: sitemapBad });

const links = new Set();
const marketLinks = [];
let noindexPages = 0;
await pool(pages, async (p) => {
  const r = await get(p);
  if (r.status !== 200 || NOT_FOUND.test(r.body)) fails.push({ check: "sitemap page", path: p, status: r.status });
  if (/<meta name="robots" content="noindex/.test(r.body)) noindexPages++;
  for (const l of linksOf(r.body)) {
    links.add(l);
    if (/^\/(marketplace|demo)(\/|$|\?)/.test(l)) marketLinks.push({ page: p, link: l });
  }
});
results.noindexPages = noindexPages;
if (marketLinks.length) fails.push({ check: "public page links to marketplace/demo", detail: marketLinks.slice(0, 20) });

// 2. Every internal link found.
const pageSet = new Set(pages);
const toCheck = [...links].filter((l) => !pageSet.has(l) && !l.startsWith("/api/"));
results.linksFound = links.size;
await pool(toCheck, async (l) => {
  const r = await get(l);
  if (r.status !== 200 || NOT_FOUND.test(r.body)) fails.push({ check: "link", path: l, status: r.status });
});

// 3. The 236 old product URLs.
const legacy = JSON.parse(readFileSync(join(root, "src/content/catalogue.data.json"), "utf8")).map((g) => `/products/${g.slug}`);
let redirected = 0;
await pool(legacy, async (u) => {
  const r = await get(u);
  if (r.finalPath !== u) redirected++;
  if (r.status !== 200 || NOT_FOUND.test(r.body)) fails.push({ check: "old product URL", path: u, status: r.status, to: r.finalPath });
});
results.oldUrls = legacy.length;
results.oldUrlsRedirected = redirected;

// 4. Marketplace and demo still open directly.
for (const p of ["/marketplace", "/marketplace/sell", "/marketplace/sell/dashboard", "/demo", "/demo/market"]) {
  const r = await get(p);
  if (r.status !== 200 || NOT_FOUND.test(r.body)) fails.push({ check: "marketplace direct URL", path: p, status: r.status });
}

// 5. A missing grade shows the not-found page (soft 404 under streaming; noindex expected).
const missing = await get("/products/zzz-not-a-grade");
results.missingGrade = { status: missing.status, notFoundPage: NOT_FOUND.test(missing.body), noindex: /<meta name="robots" content="noindex/.test(missing.body) };
if (!results.missingGrade.notFoundPage) fails.push({ check: "missing grade shows not-found page" });

const out = { base: BASE, ranAt: new Date().toISOString(), ...results, checkedLinks: toCheck.length + pages.length + legacy.length, failures: fails };
writeFileSync(join(root, "delivery/evidence/crawl.json"), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify({ ...out, failures: fails.length }, null, 2));
for (const f of fails.slice(0, 30)) console.log("FAIL", JSON.stringify(f));
process.exitCode = fails.length ? 1 : 0;
