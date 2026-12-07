#!/usr/bin/env node
/*
 * Marketplace regression flows. The marketplace is hidden from public navigation
 * (brief W06) but its code is unchanged; this proves its flows still work end to end.
 * Drives a real browser against a running site and writes screenshots (mk-*.png) and a
 * JSON log to delivery/evidence/.
 *
 *   BASE=http://localhost:3000 CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
 *     node scripts/qa/marketplace-flows.mjs
 *
 * Uses playwright-core (dev dependency) with the installed Chrome; no browser download.
 * Read-only against the server: the marketplace keeps its state in the browser's
 * localStorage ("arihant-demo-v1" for the shared demo store, "arihant-market-seller" for
 * the seller session), and every browser context here starts from the seed data.
 *
 * Covers:
 *   1. every marketplace and demo route loads without page or console errors
 *   2. browse: search, family filter, order form (validation + success), show more, request form
 *   3. every /products/... link on /marketplace resolves (after redirects) to a real product page
 *   4. seller: login, dashboard edits (price, stock, dispatch, hide, remove, add), orders,
 *      buyer requests, apply to sell, approval in /demo/market, and each change on /marketplace
 *   5. /demo and /demo/market: buttons, "Explain this screen" and the full walkthrough tour
 *   6. phone (iPhone 13) pass over /marketplace and /marketplace/sell
 */

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(process.env.PW_FROM ? join(process.env.PW_FROM, "x.js") : import.meta.url);
const { chromium, devices } = require("playwright-core");

const BASE = process.env.BASE ?? "http://localhost:3000";
const OUT = join(root, "delivery/evidence/screens");
mkdirSync(OUT, { recursive: true });

// Grade key -> family, from the same catalogue the demo store seeds its items from.
const FAMILY = Object.fromEntries(JSON.parse(readFileSync(join(root, "src/content/catalogue.data.json"), "utf8")).map((g) => [g.slug, g.family]));

const log = [];
const check = (name, pass, detail = "") => {
  log.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const extra = {};

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });

// Skip the first-visit loader and the timed registration prompt in automated runs.
async function ctx(opts = {}) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  await c.addInitScript(() => {
    try {
      sessionStorage.setItem("ap-intro", "1");
      localStorage.setItem("arihant-register-prompt", String(Date.now()));
    } catch {}
  });
  return c;
}
const settle = (page, ms = 800) => page.waitForTimeout(ms);
const shot = (page, name, opts = {}) => page.screenshot({ path: join(OUT, `mk-${name}.png`), ...opts });

// Page and console errors, per page, labelled with the URL they happened on.
const allErrors = [];
function watch(page, tag) {
  const errs = [];
  page.on("pageerror", (e) => {
    const x = `[${tag}] pageerror ${page.url().replace(BASE, "")}: ${e.message}`;
    errs.push(x);
    allErrors.push(x);
  });
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const x = `[${tag}] console ${page.url().replace(BASE, "")}: ${m.text()}`;
    errs.push(x);
    allErrors.push(x);
  });
  return errs;
}

// One step of the run. A thrown error fails that step only, so later steps still run.
async function step(name, fn) {
  try {
    await fn();
  } catch (err) {
    check(`${name}: step completed`, false, String(err.message ?? err).split("\n")[0].slice(0, 300));
  }
}

/* ---------- marketplace helpers ---------- */
const searchBox = (p) => p.getByRole("searchbox", { name: "Search the marketplace" });
const groups = (p) => p.locator('section[aria-labelledby^="g-"]');
const famBar = (p) => p.getByRole("group", { name: "Polymer family" });
async function gradeCount(p) {
  const t = await p.locator("p[aria-live=polite]", { hasText: "in stock from" }).innerText();
  return Number(t.match(/^(\d+)/)[1]);
}
async function openBrowse(p) {
  await p.goto(`${BASE}/marketplace`, { waitUntil: "networkidle" });
  await p.locator("p[aria-live=polite]", { hasText: "in stock from" }).waitFor({ timeout: 15000 });
}
const keysShown = (p) => groups(p).evaluateAll((els) => els.map((e) => e.getAttribute("aria-labelledby").slice(2)));
const demoState = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("arihant-demo-v1") ?? "null"));
/** The offer row of one seller under one grade on /marketplace, after narrowing the search to that grade. */
async function offerRow(p, key, code, sellerName) {
  await searchBox(p).fill(code);
  await settle(p, 300);
  const g = p.locator(`section[aria-labelledby="g-${key}"]`);
  return { group: g, row: g.locator("li").filter({ hasText: sellerName }) };
}

try {
  /* ================= 1. every route loads ================= */
  await step("Route loads", async () => {
    const c = await ctx();
    const routes = [
      ["/marketplace", (p) => p.locator("p[aria-live=polite]", { hasText: "in stock from" }), "/marketplace"],
      ["/marketplace/sell", (p) => p.getByRole("button", { name: "Send code" }), "/marketplace/sell"],
      ["/marketplace/sell/dashboard", (p) => p.getByRole("heading", { name: "Sign in to see your dashboard" }), "/marketplace/sell/dashboard"],
      ["/demo", (p) => p.locator("[data-tour=stats]").first(), "/demo/office"],
      ["/demo/market", (p) => p.locator("[data-tour=market-open]"), "/demo/market"],
    ];
    for (const [path, ready, landing] of routes) {
      const p = await c.newPage();
      const errs = watch(p, "load");
      const res = await p.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
      let shown = true;
      await ready(p).waitFor({ timeout: 15000 }).catch(() => (shown = false));
      await settle(p, 1500);
      const at = new URL(p.url()).pathname;
      check(`Loads ${path}: HTTP ${res.status()}, lands on ${landing}, content rendered`, res.status() === 200 && at === landing && shown, `status ${res.status()}, at ${at}`);
      check(`Loads ${path}: no page or console errors`, errs.length === 0, errs.slice(0, 3).join(" | "));
      if (path === "/marketplace") await shot(p, "01-browse");
      await p.close();
    }
    await c.close();
  });

  /* ================= 2. browse flows ================= */
  const c2 = await ctx();
  const page = await c2.newPage();
  watch(page, "browse");
  let totalGrades = 0;

  await step("Browse search", async () => {
    await openBrowse(page);
    totalGrades = await gradeCount(page);
    const first = await groups(page).count();
    check("Browse lists grades, 20 per page", totalGrades > 20 && first === 20, `${totalGrades} grades, ${first} shown`);
    await searchBox(page).fill("reliance");
    await settle(page, 400);
    const n = await gradeCount(page);
    const heads = await groups(page).locator("h2").allInnerTexts();
    check("Search narrows results and every grade shown matches", n > 0 && n < totalGrades && heads.every((h) => /reliance/i.test(h)), `"reliance": ${totalGrades} -> ${n}`);
    await searchBox(page).fill("zzzz999");
    await settle(page, 300);
    check("Search with no match shows the empty message", (await gradeCount(page)) === 0 && (await page.getByText("No seller lists that right now").count()) === 1);
    await searchBox(page).fill("");
    await settle(page, 300);
    check("Clearing the search restores all grades", (await gradeCount(page)) === totalGrades);
  });

  await step("Browse family filter", async () => {
    const btns = famBar(page).getByRole("button");
    const labels = await btns.allInnerTexts();
    const famBtn = btns.filter({ hasText: /^HDPE/ });
    const want = Number((await famBtn.innerText()).match(/(\d+)\s*$/)[1]);
    await famBtn.click();
    await settle(page, 400);
    const n = await gradeCount(page);
    const keys = await keysShown(page);
    check("Family filter: HDPE pressed, count matches its badge, only HDPE grades shown", (await famBtn.getAttribute("aria-pressed")) === "true" && n === want && keys.every((k) => FAMILY[k] === "HDPE"), `${labels.map((l) => l.replace(/\s+/g, " ")).join(", ")}; HDPE ${n}, non-HDPE shown: ${keys.filter((k) => FAMILY[k] !== "HDPE").join(",") || "none"}`);
    await searchBox(page).fill("reliance");
    await settle(page, 300);
    const both = await keysShown(page);
    check("Family filter and search combine", both.length > 0 && both.length <= n && both.every((k) => FAMILY[k] === "HDPE"), `${both.length} HDPE + reliance`);
    await searchBox(page).fill("");
    await famBar(page).getByRole("button", { name: /^All/ }).click();
    await settle(page, 300);
    check("'All' restores every grade", (await gradeCount(page)) === totalGrades);
    await page.getByRole("group", { name: "Polymer family" }).scrollIntoViewIfNeeded();
  });

  await step("Browse show more", async () => {
    const more = page.getByRole("button", { name: /^Show more grades/ });
    const label = await more.innerText();
    await more.click();
    await settle(page, 300);
    const after = await groups(page).count();
    check("'Show more' adds the next 20 grades", label.includes(`(${totalGrades - 20} more)`) && after === Math.min(40, totalGrades), `"${label}" -> ${after} shown`);
    while (await more.count()) await more.click();
    check("'Show more' runs out at the full list and disappears", (await groups(page).count()) === totalGrades);
  });

  await step("Browse order form", async () => {
    await openBrowse(page);
    const g = groups(page).first();
    const key = (await g.getAttribute("aria-labelledby")).slice(2);
    const code = (await g.locator("h2 span").first().innerText()).trim();
    const li = g.locator("li").first();
    const seller = (await li.locator("b").first().innerText()).trim();
    const stock0 = Number((await li.innerText()).match(/(\d+) t\b/)[1]);
    await li.getByRole("button", { name: "Order", exact: true }).click();
    const form = li.locator("form");
    await form.waitFor();
    check("Order button opens the order form (aria-expanded)", (await li.getByRole("button", { name: "Close", exact: true }).getAttribute("aria-expanded")) === "true");
    await form.getByRole("button", { name: "Place order" }).click();
    const alert = form.locator("[role=alert]");
    check("Empty order shows validation", (await alert.innerText()).includes("Fill in your company, a 10-digit mobile number and the delivery city"));
    await form.getByLabel("Your company").fill("TEST MK Buyer (QA)");
    await form.getByLabel("Mobile number").fill("12345");
    await form.getByLabel("Deliver to (city)").fill("Daman");
    await form.getByRole("button", { name: "Place order" }).click();
    check("Short mobile number is rejected", (await alert.count()) === 1 && (await page.locator("p[role=status]", { hasText: "Order sent" }).count()) === 0);
    await page.screenshot({ path: join(OUT, "mk-03-order-validation.png") });
    const tonnes = form.getByLabel("Tonnes");
    await tonnes.fill("99999");
    check("Tonnes is capped at the seller's stock", Number(await tonnes.inputValue()) === stock0, `typed 99999, got ${await tonnes.inputValue()} (stock ${stock0})`);
    const qty = Math.min(3, stock0);
    await tonnes.fill(String(qty));
    check("Order total updates with tonnes", (await form.innerText()).includes(`${qty} t ×`));
    await form.getByLabel("Mobile number").fill("+91 90000 00021");
    await form.getByRole("button", { name: "Place order" }).click();
    const ok = page.locator("p[role=status]", { hasText: "Order sent" });
    await ok.waitFor({ timeout: 5000 });
    const msg = await ok.innerText();
    check("Valid order shows the success message", msg.includes(`Order sent: ${qty} t ${code}`), msg);
    await shot(page, "02-order-success");
    const st = await demoState(page);
    const o = st.marketOrders[0];
    check("Order is stored with buyer, phone, city and status New", o.buyerName === "TEST MK Buyer (QA)" && o.buyerPhone === "9000000021" && o.city === "Daman" && o.qty === qty && o.itemKey === key && o.status === "New", `${o.id} ${o.sellerId} ${o.itemKey} ${o.qty} t`);
    const g2 = page.locator(`section[aria-labelledby="g-${key}"]`);
    const row2 = g2.locator("li").filter({ hasText: seller });
    const stock1 = stock0 - qty > 0 ? Number((await row2.innerText()).match(/(\d+) t\b/)[1]) : 0;
    check("Ordered tonnes come off the seller's listed stock", stock1 === stock0 - qty, `${stock0} -> ${stock1}`);
    if (seller === "Arihant Polymer") check("Order for Arihant's own stock also lands in the office enquiries", st.enquiries.some((e) => e.buyerName === "TEST MK Buyer (QA)" && e.text.includes("order on the marketplace")));
  });

  await step("Browse request form", async () => {
    const sec = page.locator("section[aria-labelledby=req-title]");
    await sec.scrollIntoViewIfNeeded();
    await sec.getByRole("button", { name: "Post requirement" }).click();
    check("Empty requirement shows validation", (await sec.locator("p[role=status]").innerText()) === "Fill in your company and city.");
    const sel = sec.getByLabel("Grade");
    const opt = await sel.locator("option").nth(5).getAttribute("value");
    await sel.selectOption(opt);
    const code = (await sel.locator("option:checked").innerText()).split(" · ")[0];
    await sec.getByLabel("Tonnes").fill("7");
    await sec.getByLabel("Your company").fill("TEST MK Requester (QA)");
    await sec.getByLabel("City").fill("Silvassa");
    await sec.getByRole("button", { name: "Post requirement" }).click();
    const msg = await sec.locator("p[role=status]").innerText();
    check("Requirement posts and confirms", msg === `Posted: 7 t ${code}. Sellers who have it will send their prices.`, msg);
    check("Requirement form clears company and city after posting", (await sec.getByLabel("Your company").inputValue()) === "" && (await sec.getByLabel("City").inputValue()) === "");
    const r = (await demoState(page)).requirements[0];
    check("Requirement is stored for sellers", r.buyerName === "TEST MK Requester (QA)" && r.itemKey === opt && r.qty === 7 && r.city === "Silvassa", `${r.id} ${r.itemKey}`);
    await sec.screenshot({ path: join(OUT, "mk-04-request-posted.png") });
  });

  /* ================= 3. product links ================= */
  await step("Product links", async () => {
    await openBrowse(page);
    const more = page.getByRole("button", { name: /^Show more grades/ });
    while (await more.count()) await more.click();
    const hrefs = [...new Set(await page.locator('main a[href^="/products/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href"))))];
    const bad = [];
    const redirected = [];
    const queue = [...hrefs];
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        while (queue.length) {
          const h = queue.shift();
          try {
            const res = await fetch(`${BASE}${h}`, { redirect: "follow" });
            const html = await res.text();
            const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] ?? "";
            // The server streams pages, so a missing product still answers 200: also look for the 404 fallback.
            const soft404 = html.includes("NEXT_HTTP_ERROR_FALLBACK;404");
            const finalPath = new URL(res.url).pathname;
            if (res.redirected) redirected.push(`${h} -> ${finalPath}`);
            if (res.status !== 200 || soft404 || !/^\/products\/[^/]+$/.test(finalPath)) bad.push(`${h} -> ${finalPath} ${res.status}${soft404 ? " (not-found page)" : ""} "${title}"`);
          } catch (e) {
            bad.push(`${h} -> fetch error ${e.message}`);
          }
        }
      }),
    );
    extra.productLinks = { checked: hrefs.length, redirected: redirected.sort(), nonOk: bad.sort() };
    check(`Every /products link on /marketplace resolves to a product page (${hrefs.length} unique)`, hrefs.length === totalGrades && bad.length === 0, `${redirected.length} via redirect; bad: ${bad.slice(0, 5).join(" | ") || "none"}`);
    // Click one redirected link in the browser too.
    if (redirected.length) {
      const [from, to] = redirected[0].split(" -> ");
      await page.locator(`main a[href="${from}"]`).first().click();
      await page.waitForURL((u) => u.pathname === to, { timeout: 15000 });
      check("Clicking a 'Grade details' link that redirects lands on the product", (await page.locator("h1").first().innerText()).length > 0, `${from} -> ${to}`);
    }
  });
  await c2.close();

  /* ================= 4. seller flows ================= */
  const c4 = await ctx();
  const sp = await c4.newPage();
  watch(sp, "seller");

  // As a buyer, order from Shah Petrochem and post a requirement, so the seller sees both.
  let buyerOrder = null;
  await step("Buyer order for the seller", async () => {
    await openBrowse(sp);
    const st = await demoState(sp);
    const l = st.listings.find((x) => x.sellerId === "S1" && x.stock >= 4);
    const it = st.items.find((i) => i.key === l.itemKey);
    const { row } = await offerRow(sp, it.key, it.code, "Shah Petrochem");
    await row.getByRole("button", { name: "Order", exact: true }).click();
    const f = row.locator("form");
    await f.getByLabel("Tonnes").fill("4");
    await f.getByLabel("Your company").fill("TEST MK Seller-Flow Buyer");
    await f.getByLabel("Mobile number").fill("9000000022");
    await f.getByLabel("Deliver to (city)").fill("Vapi");
    await f.getByRole("button", { name: "Place order" }).click();
    await sp.locator("p[role=status]", { hasText: "Order sent" }).waitFor();
    buyerOrder = { code: it.code, buyer: "TEST MK Seller-Flow Buyer" };
    check("Buyer can order from a seller's listing", true, `${it.code} from Shah Petrochem`);
  });

  await step("Seller login", async () => {
    await sp.goto(`${BASE}/marketplace/sell`, { waitUntil: "networkidle" });
    const send = sp.getByRole("button", { name: "Send code" });
    await send.waitFor();
    const err = sp.locator("form [role=alert]");
    await send.click();
    check("Login: empty number rejected", (await err.innerText()) === "Enter your 10-digit mobile number.");
    await sp.getByLabel("Mobile number").fill("9123456789");
    await send.click();
    check("Login: unknown number rejected", (await err.innerText()).startsWith("No seller account uses this number"));
    await sp.getByRole("button", { name: /Shah Petrochem/ }).click();
    check("Login: picking a sample seller fills the number", (await sp.getByLabel("Mobile number").inputValue()) === "9800011111");
    await send.click();
    await sp.getByLabel("6-digit code").waitFor();
    check("Login: code step names the seller", (await sp.getByText("Code sent by SMS to").innerText()).includes("+91 98000 11111 for Shah Petrochem"));
    await sp.getByLabel("6-digit code").fill("000000");
    await sp.getByRole("button", { name: "Sign in", exact: true }).click();
    check("Login: wrong code rejected", (await err.innerText()).startsWith("That code is not right"));
    await sp.getByLabel("6-digit code").fill("123456");
    await shot(sp, "05-seller-login-code");
    await sp.getByRole("button", { name: "Sign in", exact: true }).click();
    await sp.waitForURL(/\/marketplace\/sell\/dashboard$/);
    await sp.getByRole("heading", { level: 1 }).filter({ hasText: "Shah Petrochem" }).waitFor();
    check("Login with code 123456 reaches the dashboard", true);
    check("Seller session stored in localStorage", (await sp.evaluate(() => localStorage.getItem("arihant-market-seller"))) === "S1");
  });

  const stat = async (k) => (await sp.locator("dl div", { hasText: k }).locator("dd").innerText()).trim();
  const rows = () => sp.getByRole("tabpanel").locator("ul > li");
  const listingsOf = async (sid) => (await demoState(sp)).listings.filter((l) => l.sellerId === sid);
  const itemOf = async (key) => (await demoState(sp)).items.find((i) => i.key === key);
  /** Back to /marketplace and look up one seller's offer for one grade. */
  async function onBrowse(key, seller) {
    await openBrowse(sp);
    const it = await itemOf(key);
    return offerRow(sp, key, it.code, seller);
  }
  async function toDashboard() {
    await sp.goto(`${BASE}/marketplace/sell/dashboard`, { waitUntil: "networkidle" });
    await sp.getByRole("tab", { name: /^Products/ }).waitFor({ timeout: 15000 });
  }

  await step("Dashboard edits", async () => {
    const mine = await listingsOf("S1");
    const n0 = await rows().count();
    check("Products tab lists every listing of the seller", n0 === mine.length && (await sp.getByRole("tab", { name: /^Products/ }).innerText()).includes(String(n0)), `${n0} rows, ${mine.length} in store`);
    await shot(sp, "06-seller-dashboard");
    const [a, b, d] = mine;

    // Price
    await rows().nth(0).getByLabel("Price ₹/kg").fill("88.75");
    await settle(sp, 300);
    check("Price edit saved", (await listingsOf("S1"))[0].price === 88.75);
    // Stock
    await rows().nth(1).getByLabel("Stock (t)").fill("17");
    await settle(sp, 300);
    const listedBefore = await stat("Stock listed");
    check("Stock edit saved", (await listingsOf("S1"))[1].stock === 17, `Stock listed now ${listedBefore}`);
    // Dispatch days
    await rows().nth(1).getByLabel("Dispatch (days)").fill("9");
    await settle(sp, 300);
    check("Dispatch days edit saved", (await listingsOf("S1"))[1].deliveryDays === 9);
    // Hide
    const productsListed0 = Number(await stat("Products listed"));
    await rows().nth(2).getByRole("button", { name: "Hide" }).click();
    check("Hide marks the listing hidden and lowers 'Products listed'", (await rows().nth(2).innerText()).includes("Hidden from buyers") && (await rows().nth(2).getByRole("button", { name: "Show" }).count()) === 1 && Number(await stat("Products listed")) === productsListed0 - 1);
    await settle(sp, 300);

    // Each change as a buyer sees it.
    let o = await onBrowse(a.itemKey, "Shah Petrochem");
    check("Marketplace shows the new price", (await o.row.innerText()).includes("₹88.75"), (await o.row.innerText()).replace(/\s+/g, " "));
    if ((await o.group.locator("li").count()) > 1) {
      const prices = (await o.group.locator("li").allInnerTexts()).map((t) => Number(t.match(/₹([\d.]+)/)[1]));
      check("Offers under a grade stay sorted cheapest first after a price change", prices.every((p, i) => i === 0 || p >= prices[i - 1]), prices.join(", "));
    }
    o = await onBrowse(b.itemKey, "Shah Petrochem");
    const tb = (await o.row.innerText()).replace(/\s+/g, " ");
    check("Marketplace shows the new stock and dispatch days", /\b17 t\b/.test(tb) && tb.includes("9 days to dispatch"), tb);
    await shot(sp, "07-seller-change-on-browse");
    o = await onBrowse(d.itemKey, "Shah Petrochem");
    check("A hidden listing is not offered to buyers", (await o.row.count()) === 0);

    // Show again, stock to 0, remove.
    await toDashboard();
    await rows().nth(2).getByRole("button", { name: "Show" }).click();
    await rows().nth(1).getByLabel("Stock (t)").fill("0");
    await settle(sp, 300);
    check("Stock 0 reads 'Sold out' on the dashboard", (await rows().nth(1).innerText()).includes("Sold out"));
    const n1 = await rows().count();
    const removedKey = (await listingsOf("S1"))[n1 - 1].itemKey;
    await rows().nth(n1 - 1).getByRole("button", { name: "Remove" }).click();
    await settle(sp, 300);
    check("Remove deletes the listing", (await rows().count()) === n1 - 1 && !(await listingsOf("S1")).some((l) => l.itemKey === removedKey));
    o = await onBrowse(d.itemKey, "Shah Petrochem");
    check("A listing shown again is back on the marketplace", (await o.row.count()) === 1);
    o = await onBrowse(b.itemKey, "Shah Petrochem");
    check("A sold-out listing is not offered to buyers", (await o.row.count()) === 0);
    o = await onBrowse(removedKey, "Shah Petrochem");
    check("A removed listing is not offered to buyers", (await o.row.count()) === 0);
  });

  await step("Dashboard price guard", async () => {
    // A seller typo (clearing the box, or a minus sign) should not publish a zero or negative price.
    await toDashboard();
    const key = (await listingsOf("S1"))[0].itemKey;
    const inp = rows().nth(0).getByLabel("Price ₹/kg");
    await inp.click();
    await sp.keyboard.press("ControlOrMeta+a");
    await sp.keyboard.press("Backspace");
    await settle(sp, 200);
    const cleared = (await listingsOf("S1"))[0].price;
    const shownCleared = await inp.inputValue();
    await inp.fill("-5");
    await settle(sp, 300);
    const neg = (await listingsOf("S1"))[0].price;
    const o = await onBrowse(key, "Shah Petrochem");
    const row = (await o.row.innerText().catch(() => "")).replace(/\s+/g, " ");
    extra.priceGuard = { afterClearing: { stored: cleared, inputShows: shownCleared }, afterMinus5: { stored: neg }, marketplaceRow: row };
    check("Dashboard does not store a zero price when the price box is cleared", cleared > 0, `stored ${cleared}, box shows "${shownCleared}"`);
    check("Dashboard rejects a negative price", neg > 0, `stored ${neg}; marketplace row: ${row}`);
    check("Marketplace never offers a grade at a zero or negative price", !/₹-|₹0\.00/.test(row), row);
    // Put a sane price back for the rest of the run.
    await toDashboard();
    await rows().nth(0).getByLabel("Price ₹/kg").fill("88.75");
    await settle(sp, 300);
  });

  await step("Dashboard add product", async () => {
    await toDashboard();
    const n0 = await rows().count();
    await sp.getByRole("button", { name: "Add a product" }).click();
    const f = sp.getByRole("tabpanel").locator("form");
    await f.waitFor();
    await f.getByLabel("Price ₹/kg").fill("0");
    await f.getByRole("button", { name: "Add", exact: true }).click();
    check("Add product: zero price rejected", (await f.locator("[role=alert]").innerText()).startsWith("Pick a grade and enter a price"));
    const sel = f.getByLabel("Grade");
    const key = await sel.locator("option").nth(3).getAttribute("value");
    await sel.selectOption(key);
    const taken = new Set((await listingsOf("S1")).map((l) => l.itemKey));
    check("Add product offers only grades the seller does not list yet", !taken.has(key));
    await f.getByLabel("Price ₹/kg").fill("77.25");
    await f.getByLabel("Stock (t)").fill("12");
    await f.getByLabel("Dispatch (days)").fill("5");
    await f.getByRole("button", { name: "Add", exact: true }).click();
    await settle(sp, 300);
    const l = (await listingsOf("S1")).find((x) => x.itemKey === key);
    check("Added product appears in the seller's list", (await rows().count()) === n0 + 1 && l && l.price === 77.25 && l.stock === 12 && l.deliveryDays === 5 && l.location === "Bhiwandi", l ? `${l.id}` : "missing");
    const o = await onBrowse(key, "Shah Petrochem");
    const t = (await o.row.innerText()).replace(/\s+/g, " ");
    check("Product added by a live seller shows on /marketplace", t.includes("₹77.25") && /\b12 t\b/.test(t) && t.includes("5 days to dispatch"), t);
  });

  await step("Dashboard orders", async () => {
    await toDashboard();
    await sp.getByRole("tab", { name: /^Orders/ }).click();
    const list = sp.getByRole("tabpanel").locator("ul > li");
    const mine = list.filter({ hasText: buyerOrder.buyer });
    check("Order placed on /marketplace reaches the seller as New", (await mine.count()) === 1 && (await mine.innerText()).includes("New") && (await mine.innerText()).includes(buyerOrder.code));
    const due0 = await stat("Payout after commission");
    const newCount0 = Number(await stat("New orders"));
    await mine.getByRole("button", { name: "Accept order" }).click();
    check("Accept order moves it to Accepted and updates New orders / payout", (await mine.innerText()).includes("Accepted") && Number(await stat("New orders")) === newCount0 - 1 && (await stat("Payout after commission")) !== due0, `${due0} -> ${await stat("Payout after commission")}`);
    await mine.getByRole("button", { name: "Mark dispatched" }).click();
    check("Mark dispatched moves it to Dispatched", (await mine.innerText()).includes("Dispatched") && (await mine.getByRole("button").count()) === 0);
  });

  await step("Dashboard buyer requests", async () => {
    await sp.getByRole("tab", { name: /^Buyer requests/ }).click();
    const list = sp.getByRole("tabpanel").locator("ul > li");
    const open = list.filter({ has: sp.getByRole("button", { name: "Send price" }) });
    const n0 = await open.count();
    const r = open.first();
    const head = (await r.locator("p").first().innerText()).replace(/\s+/g, " ");
    await r.getByLabel("Your price ₹/kg").fill("101.5");
    await r.getByLabel("Dispatch (days)").fill("4");
    await r.getByRole("button", { name: "Send price" }).click();
    const done = list.filter({ hasText: head }).filter({ hasText: "You sent" });
    check("Seller can quote on a buyer request", (await done.innerText()).includes("You sent ₹101.50/kg, dispatch in 4 days.") && (await open.count()) === n0 - 1, head);
    const posted = list.filter({ hasText: "Kumar Polytech" });
    check("Buyer requests include seeded ones from other sellers' buyers", (await posted.count()) > 0);
  });

  await step("Apply to sell and approval", async () => {
    await sp.goto(`${BASE}/marketplace/sell/dashboard`, { waitUntil: "networkidle" });
    await sp.getByRole("button", { name: "Sign out" }).click();
    await sp.waitForURL(/\/marketplace\/sell$/);
    await sp.getByRole("button", { name: "Send code" }).waitFor();
    check("Sign out returns to the login and clears the session", (await sp.evaluate(() => localStorage.getItem("arihant-market-seller"))) === null);
    await sp.getByRole("tab", { name: "Apply to sell" }).click();
    const err = sp.locator("form [role=alert]");
    await sp.getByLabel("Firm name").fill("TEST MK New Seller");
    await sp.getByLabel("City").fill("Thane");
    await sp.getByLabel("Mobile number").fill("9800099999");
    await sp.getByLabel("GST number").fill("27BADGST");
    await sp.getByRole("button", { name: "Send application" }).click();
    check("Apply: bad GST rejected", (await err.innerText()).startsWith("Enter a 15-character GST number"));
    await sp.getByLabel("GST number").fill("27abcde9999z1z5");
    await sp.getByLabel("Mobile number").fill("9800011111");
    await sp.getByRole("button", { name: "Send application" }).click();
    check("Apply: number already in use rejected", (await err.innerText()).startsWith("A seller account already uses this number"));
    await sp.getByLabel("Mobile number").fill("9800099999");
    await sp.getByRole("button", { name: "Send application" }).click();
    await sp.getByText("Application received.").waitFor();
    const s = (await demoState(sp)).sellers.find((x) => x.phone === "9800099999");
    check("Apply: application stored as Pending with GST upper-cased", s && s.status === "Pending" && s.gst === "27ABCDE9999Z1Z5", s ? `${s.id} ${s.gst}` : "missing");
    await sp.getByRole("button", { name: "Go to sign in" }).click();
    await sp.getByLabel("Mobile number").fill("98000 99999");
    await sp.getByRole("button", { name: "Send code" }).click();
    await sp.getByLabel("6-digit code").fill("123456");
    await sp.getByRole("button", { name: "Sign in", exact: true }).click();
    await sp.waitForURL(/\/dashboard$/);
    await sp.getByRole("heading", { level: 1 }).filter({ hasText: "TEST MK New Seller" }).waitFor();
    check("New seller can sign in and sees the 'checking your GST' notice", (await sp.getByText("Arihant is checking your GST").count()) === 1);
    const f = sp.getByRole("tabpanel").locator("form");
    check("A seller with no products sees the add form open", (await f.count()) === 1 && (await sp.getByText("No products yet").count()) === 1);
    const key = await f.getByLabel("Grade").inputValue();
    await f.getByLabel("Price ₹/kg").fill("66.5");
    await f.getByRole("button", { name: "Add", exact: true }).click();
    await settle(sp, 300);
    let o = await onBrowse(key, "TEST MK New Seller");
    check("A pending seller's product is not shown to buyers", (await o.row.count()) === 0);
    // Arihant approves the seller in the demo admin screen.
    await sp.goto(`${BASE}/demo/market`, { waitUntil: "networkidle" });
    const tr = sp.locator("tr", { hasText: "TEST MK New Seller" });
    await tr.getByRole("button", { name: "Approve" }).click();
    check("Arihant approves the seller in /demo/market", (await tr.innerText()).includes("Live") && (await tr.getByRole("button", { name: "Pause" }).count()) === 1);
    o = await onBrowse(key, "TEST MK New Seller");
    check("After approval the seller's product shows on /marketplace", (await o.row.count()) === 1 && (await o.row.innerText()).includes("₹66.50"));
    // Pause a live seller: all their offers leave the marketplace.
    await sp.goto(`${BASE}/demo/market`, { waitUntil: "networkidle" });
    await sp.locator("tr", { hasText: "TEST MK New Seller" }).getByRole("button", { name: "Pause" }).click();
    o = await onBrowse(key, "TEST MK New Seller");
    check("Pausing a seller takes their products off /marketplace", (await o.row.count()) === 0);
    await toDashboard();
    check("A paused seller sees the paused notice", (await sp.getByText("Arihant has paused your account").count()) === 1);
  });

  await step("Dashboard signed out", async () => {
    await sp.getByRole("button", { name: "Sign out" }).click();
    await sp.waitForURL(/\/marketplace\/sell$/);
    await sp.goto(`${BASE}/marketplace/sell/dashboard`, { waitUntil: "networkidle" });
    await sp.getByRole("heading", { name: "Sign in to see your dashboard" }).waitFor();
    check("Dashboard without a session asks to sign in", true);
  });
  await c4.close();

  /* ================= 5. demo screens ================= */
  const c5 = await ctx();
  const dp = await c5.newPage();
  watch(dp, "demo");

  await step("Demo market buttons", async () => {
    await dp.goto(`${BASE}/demo`, { waitUntil: "networkidle" });
    await dp.waitForURL(/\/demo\/office$/);
    check("/demo opens the office demo", true);
    await dp.goto(`${BASE}/demo/market`, { waitUntil: "networkidle" });
    await dp.locator("[data-tour=market-open]").waitFor();
    const [tab] = await Promise.all([c5.waitForEvent("page"), dp.getByRole("link", { name: "Open the marketplace" }).click()]);
    await tab.waitForLoadState("networkidle");
    check("'Open the marketplace' opens /marketplace in a new tab", new URL(tab.url()).pathname === "/marketplace");
    await tab.close();
    const [tab2] = await Promise.all([c5.waitForEvent("page"), dp.getByRole("link", { name: "Seller login" }).click()]);
    await tab2.waitForLoadState("networkidle");
    check("'Seller login' opens /marketplace/sell in a new tab", new URL(tab2.url()).pathname === "/marketplace/sell");
    await tab2.close();
    const mehta = dp.locator("tr", { hasText: "Mehta Resins" });
    await mehta.getByRole("button", { name: "Approve" }).click();
    check("Approve a pending seller", (await mehta.innerText()).includes("Live"));
    await mehta.getByRole("button", { name: "Pause" }).click();
    await mehta.getByRole("button", { name: "Resume" }).click();
    check("Pause then Resume a seller", (await mehta.innerText()).includes("Live"));
    const sales = dp.getByRole("heading", { name: /^Sales on the marketplace/ });
    check("Sales panel lists marketplace orders", (await sales.count()) === 1 && (await dp.locator("tr", { hasText: "Kandivali Toys" }).count()) === 1);
  });

  await step("Demo explain tour", async () => {
    await dp.getByRole("button", { name: /Take the tour/ }).click();
    await dp.getByRole("menuitem", { name: /Explain this screen/ }).click();
    const pop = dp.locator(".driver-popover");
    const titles = [];
    for (let i = 0; i < 6; i++) {
      await pop.waitFor({ timeout: 5000 });
      await settle(dp, 500);
      titles.push((await pop.locator(".driver-popover-title").textContent()).trim());
      if (i === 0) await shot(dp, "08-demo-market-tour");
      const next = pop.locator(".driver-popover-next-btn");
      const last = (await next.textContent()).trim() === "Done";
      await next.click();
      if (last) break;
    }
    await settle(dp, 500);
    check("'Explain this screen' tour walks the marketplace screen and closes", titles.join(" > ") === "The marketplace is on the website > Who may sell > Every sale" && (await pop.count()) === 0, titles.join(" > "));
  });

  await step("Demo walkthrough tour", async () => {
    await dp.goto(`${BASE}/demo/market`, { waitUntil: "networkidle" });
    await dp.getByRole("button", { name: /Take the tour/ }).click();
    await dp.getByRole("menuitem", { name: /Walk me through the demo/ }).click();
    const pop = dp.locator(".driver-popover");
    const seen = [];
    let marketStep = null;
    for (let i = 0; i < 20; i++) {
      await pop.waitFor({ timeout: 8000 });
      await settle(dp, 900);
      // textContent: the popover title is upper-cased by CSS, innerText would return capitals.
      const title = (await pop.locator(".driver-popover-title").textContent()).trim();
      const progress = await pop.locator(".driver-popover-progress-text").innerText().catch(() => "");
      seen.push(`${title} [${new URL(dp.url()).pathname}]`);
      if (title === "The marketplace") {
        marketStep = { path: new URL(dp.url()).pathname, highlighted: await dp.evaluate(() => document.querySelector(".driver-active-element")?.getAttribute("data-tour") ?? null) };
        await shot(dp, "09-demo-walkthrough-market");
      }
      const next = pop.locator(".driver-popover-next-btn");
      const last = (await next.textContent()).trim() === "Done" || /^(\d+) of \1$/.test(progress);
      await next.click();
      if (last) break;
    }
    await settle(dp, 600);
    extra.walkthrough = seen;
    check("Walkthrough tour runs to the end and closes", seen.length === 14 && (await pop.count()) === 0, `${seen.length} of 14 desktop steps`);
    check("Walkthrough marketplace step opens /demo/market and highlights the marketplace banner", marketStep?.path === "/demo/market" && marketStep?.highlighted === "market-open", JSON.stringify(marketStep));
  });

  await step("Demo start over", async () => {
    await dp.goto(`${BASE}/demo/market`, { waitUntil: "networkidle" });
    const btn = dp.getByRole("button", { name: /Start over/ });
    await btn.click();
    await dp.getByRole("button", { name: "Click again to start over" }).click();
    await settle(dp, 400);
    const st = await demoState(dp);
    check("'Start over' resets the sample data (Mehta Resins back to Pending)", st.sellers.find((s) => s.id === "S4").status === "Pending");
  });
  await c5.close();

  /* ================= 6. phone ================= */
  await step("Phone", async () => {
    const m = await ctx({ ...devices["iPhone 13"] });
    const mp = await m.newPage();
    const errs = watch(mp, "phone");
    await openBrowse(mp);
    await settle(mp, 600);
    await shot(mp, "10-phone-browse");
    check("Phone /marketplace has no horizontal scroll", !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
    const bar = famBar(mp);
    await bar.getByRole("button", { name: /^PVC/ }).scrollIntoViewIfNeeded();
    await bar.getByRole("button", { name: /^PVC/ }).tap();
    const keys = await keysShown(mp);
    check("Phone: family filter scrolls and works", keys.length > 0 && keys.every((k) => FAMILY[k] === "PVC"), `${keys.length} PVC grades`);
    const li = groups(mp).first().locator("li").first();
    await li.getByRole("button", { name: "Order", exact: true }).tap();
    const f = li.locator("form");
    await f.getByLabel("Your company").fill("TEST MK Phone Buyer");
    await f.getByLabel("Mobile number").fill("9000000023");
    await f.getByLabel("Deliver to (city)").fill("Nashik");
    const box = await f.getByRole("button", { name: "Place order" }).boundingBox();
    check("Phone: order form fits the screen", box && box.x >= 0 && box.x + box.width <= 390 + 1, box ? `x ${Math.round(box.x)} w ${Math.round(box.width)}` : "");
    await f.getByRole("button", { name: "Place order" }).tap();
    await mp.locator("p[role=status]", { hasText: "Order sent" }).waitFor();
    check("Phone: order placed", true);
    await mp.goto(`${BASE}/marketplace/sell`, { waitUntil: "networkidle" });
    await mp.getByRole("button", { name: /Navkar Plastics/ }).tap();
    await mp.getByRole("button", { name: "Send code" }).tap();
    await mp.getByLabel("6-digit code").fill("123456");
    await shot(mp, "11-phone-sell");
    check("Phone /marketplace/sell has no horizontal scroll", !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
    await mp.getByRole("button", { name: "Sign in", exact: true }).tap();
    await mp.waitForURL(/\/dashboard$/);
    await mp.getByRole("heading", { level: 1 }).filter({ hasText: "Navkar Plastics" }).waitFor();
    check("Phone: seller signs in and reaches the dashboard", true);
    check("Phone dashboard has no horizontal scroll", !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
    check("Phone run: no page or console errors", errs.length === 0, errs.slice(0, 3).join(" | "));
    await m.close();
  });

  check("No page or console errors across all flows", allErrors.length === 0, [...new Set(allErrors)].slice(0, 5).join(" | "));
} catch (err) {
  check("Marketplace run completed", false, String(err).slice(0, 400));
} finally {
  await browser.close();
  writeFileSync(join(root, "delivery/evidence/marketplace-flows.json"), JSON.stringify({ base: BASE, ranAt: new Date().toISOString(), results: log, errors: [...new Set(allErrors)], ...extra }, null, 1) + "\n");
  const failed = log.filter((x) => !x.pass).length;
  console.log(`\n${log.length - failed}/${log.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
}
