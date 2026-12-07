#!/usr/bin/env node
/*
 * Acceptance journeys for the review build (brief section 8). Drives a real browser
 * against a running site and writes screenshots + a JSON log to delivery/evidence/.
 *
 *   BASE=http://localhost:3000 CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
 *     node scripts/qa/journeys.mjs
 *
 * Uses playwright-core (dev dependency) with the installed Chrome; no browser download.
 */

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(process.env.PW_FROM ? join(process.env.PW_FROM, "x.js") : import.meta.url);
const { chromium, devices } = require("playwright-core");

const BASE = process.env.BASE ?? "http://localhost:3000";
const OUT = join(root, "delivery/evidence/screens");
const LEADS = join(root, ".data/leads.jsonl");
mkdirSync(OUT, { recursive: true });

const log = [];
const check = (name, pass, detail = "") => {
  log.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const leadCount = () => (existsSync(LEADS) ? readFileSync(LEADS, "utf8").trim().split("\n").filter(Boolean).length : 0);
const lastLead = () => JSON.parse(readFileSync(LEADS, "utf8").trim().split("\n").pop());

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-angle=swiftshader"] });

// Skip the first-visit loader and the timed registration prompt in automated runs.
async function ctx(opts = {}) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  await c.addInitScript(() => {
    try {
      sessionStorage.setItem("ap-intro", "1");
    } catch {}
  });
  return c;
}
const settle = (page, ms = 1200) => page.waitForTimeout(ms);

try {
  /* ---------------- desktop ---------------- */
  const c = await ctx();
  const page = await c.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await settle(page);
  await page.screenshot({ path: join(OUT, "01-home-desktop.png") });
  const logoOk = await page.locator('header img[alt="Arihant Polymer"]').evaluate((img) => img.complete && img.naturalWidth > 0);
  check("Logo renders in header (SVG, no card background)", logoOk);
  check("Home has Browse by brand / polymer group entry points", (await page.getByRole("link", { name: /Browse by brand/ }).count()) > 0 && (await page.getByRole("link", { name: /Browse by polymer group/ }).count()) > 0);
  check("No marketplace or demo link on home", (await page.locator('a[href^="/marketplace"], a[href^="/demo"]').count()) === 0);

  // W01: brand-first journey
  await page.goto(`${BASE}/products?by=brand`, { waitUntil: "networkidle" });
  await settle(page);
  await page.screenshot({ path: join(OUT, "02-browse-by-brand-directory.png") });
  await page.getByRole("button", { name: /^Reliance\b/ }).first().click();
  await page.getByRole("tab", { name: /^PP/ }).click();
  await page.getByRole("button", { name: /^Raffia/ }).click();
  await settle(page, 600);
  const brandUrl = page.url();
  await page.screenshot({ path: join(OUT, "03-brand-reliance-pp-raffia.png"), fullPage: false });
  await page.getByRole("link", { name: "H030SG", exact: true }).click();
  await page.waitForURL(/\/products\/h030sg-reliance$/);
  const viaBrand = page.url();
  check("Brand route reaches grade page", viaBrand.endsWith("/products/h030sg-reliance"), viaBrand);
  await page.goBack();
  await page.waitForURL((u) => u.toString().includes("brand=Reliance"));
  await settle(page, 600);
  const restored = await page.getByRole("button", { name: /^Raffia/ }).getAttribute("aria-pressed");
  check("Back from product restores brand/group context", page.url() === brandUrl && restored === "true", page.url());

  // W01: group-first journey
  await page.goto(`${BASE}/products`, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: /^PP/ }).click();
  await page.getByRole("button", { name: /^Raffia/ }).click();
  await page.getByRole("link", { name: "H030SG", exact: true }).click();
  await page.waitForURL(/\/products\/h030sg-reliance$/);
  check("Group route reaches the same grade URL", page.url() === viaBrand);

  // W01: code search
  await page.goto(`${BASE}/products`, { waitUntil: "networkidle" });
  await page.getByPlaceholder("Grade code, brand or use").fill("h030 sg");
  await settle(page, 400);
  await page.getByRole("link", { name: "H030SG", exact: true }).click();
  await page.waitForURL(/\/products\/h030sg-reliance$/);
  check("Code search (spacing/case-insensitive) reaches the same grade URL", page.url() === viaBrand);

  // Approved alias search
  await page.goto(`${BASE}/products?q=Basell`, { waitUntil: "networkidle" });
  const basell = await page.locator("#catalogue-results li").count();
  check("Approved alias 'Basell' finds LyondellBasell grades", basell > 0, `${basell} rows`);

  // W02: MFI exact range with inclusive boundaries
  await page.goto(`${BASE}/products?polymer=PP&mfiMin=8&mfiMax=15`, { waitUntil: "networkidle" });
  await settle(page, 600);
  const mfis = await page.locator("#catalogue-results li").evaluateAll((lis) => lis.map((li) => (li.textContent.match(/MFI ([\d.]+)/) || [])[1]).filter(Boolean).map(Number));
  check("MFI 8–15 filter: all results inside the range, ends included", mfis.length > 0 && mfis.every((v) => v >= 8 && v <= 15), `${mfis.length} rows, values ${[...new Set(mfis)].sort((a, b) => a - b).join(", ")}`);
  check("MFI 8–15 includes a grade at MFI 10", mfis.includes(10));
  await page.screenshot({ path: join(OUT, "04-filter-pp-mfi-8-15.png") });
  await page.getByLabel(/Also show grades with no listed MFI/).check();
  await settle(page, 300);
  const withUnknown = await page.locator("#catalogue-results li").count();
  check("Unknown-MFI grades are distinguishable and can be included", withUnknown > mfis.length, `${mfis.length} -> ${withUnknown}`);

  // Empty result
  await page.goto(`${BASE}/products?q=zzzz999`, { waitUntil: "networkidle" });
  check("No results offers reset and enquiry", (await page.getByRole("button", { name: "Reset filters" }).count()) === 1 && (await page.getByRole("link", { name: "Ask Arihant for it" }).count()) === 1);
  await page.getByRole("button", { name: "Reset filters" }).click();
  await settle(page, 400);
  check("Reset returns all grades", (await page.locator("#catalogue-results li").count()) > 150);

  // W03: property names + datasheet fallback + dispute note
  await page.goto(`${BASE}/products/ls100-lg-chem`, { waitUntil: "networkidle" });
  check("PVC page shows K-value", (await page.locator("dt", { hasText: /^K-value$/ }).count()) > 0);
  await page.goto(`${BASE}/products/s1-indorama`, { waitUntil: "networkidle" });
  check("PET page shows IV", (await page.locator("dt", { hasText: /^IV$/ }).count()) > 0);
  await page.goto(`${BASE}/products/mi3530-reliance`, { waitUntil: "networkidle" });
  check("No fake datasheet button; enquiry fallback shown", (await page.getByRole("link", { name: /Download PDF/ }).count()) === 0 && (await page.getByRole("link", { name: "Ask for the datasheet" }).count()) === 1);
  check("Disputed MFI marked as being confirmed", (await page.getByText("Being confirmed with the producer data sheet").count()) === 1);

  // W04: 3D bag
  await page.locator("canvas").first().waitFor({ timeout: 15000 });
  await settle(page, 1500);
  const bag = page.locator("figure").filter({ has: page.locator("canvas") }).first();
  await bag.scrollIntoViewIfNeeded();
  await bag.screenshot({ path: join(OUT, "05-bag-3d-autospin.png") });
  for (const v of ["Front", "Side", "Back"]) {
    await page.getByRole("button", { name: v, exact: true }).click();
    await settle(page, 1300);
    await bag.screenshot({ path: join(OUT, `06-bag-3d-${v.toLowerCase()}.png`) });
  }
  check("Front/Side/Back buttons respond (pressed state)", (await page.getByRole("button", { name: "Back", exact: true }).getAttribute("aria-pressed")) === "true");
  await page.getByRole("button", { name: "Front", exact: true }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await settle(page, 900);
  await bag.screenshot({ path: join(OUT, "07-bag-3d-zoomed.png") });
  const canvas = page.locator("canvas").first();
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2, { steps: 12 });
  await page.mouse.up();
  await settle(page, 900);
  await bag.screenshot({ path: join(OUT, "08-bag-3d-dragged.png") });
  const spinBtn = page.getByRole("button", { name: /Auto-spin|Stop spin/ });
  await spinBtn.click();
  check("Auto-spin can be started", (await page.getByRole("button", { name: "Stop spin" }).count()) === 1);
  await page.getByRole("button", { name: "Stop spin" }).click();
  check("Auto-spin can be stopped", (await page.getByRole("button", { name: "Auto-spin" }).count()) === 1);
  check("Bag is labelled illustrative", (await page.getByText("Illustrative bag", { exact: true }).count()) > 0);

  // F01/F02: enquiry from product with quantity preserved
  await page.goto(`${BASE}/contact?grade=mi3530-reliance&qty=12&unit=tonnes`, { waitUntil: "networkidle" });
  check("Enquiry keeps grade and quantity", (await page.getByLabel(/Grade code, brand or product/).inputValue()) === "MI3530 Reliance" && (await page.getByLabel(/^Quantity/).inputValue()) === "12");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: /Send enquiry/ }).click();
  check("Required-field errors shown", (await page.getByText("Your name").count()) > 0 && (await page.getByText("Your company").count()) > 0);
  await page.screenshot({ path: join(OUT, "09-enquiry-errors.png") });
  await page.getByLabel("Your name").fill("TEST UI Buyer (Niraj QA)");
  await page.getByLabel("Mobile or WhatsApp").fill("9000000011");
  await page.getByLabel("Company").fill("QA UI Moulders");
  await page.getByLabel(/^City/).fill("Daman");
  const before = leadCount();
  const send = page.getByRole("button", { name: /Send enquiry|Try again/ });
  await send.click({ clickCount: 1 });
  await send.click({ clickCount: 1, force: true, timeout: 500 }).catch(() => {});
  await page.getByText(/^Sent · AP-/).waitFor({ timeout: 10000 });
  await page.screenshot({ path: join(OUT, "10-enquiry-sent.png") });
  const added = leadCount() - before;
  const l = lastLead();
  check("Double tap records one lead", added === 1, `${added} added`);
  check("Lead carries intent, product ID and quantity", l.intent === "buy" && l.productId === "reliance--mi3530" && l.quantity === "12" && l.unit === "tonnes", `${l.ref} ${l.productId} ${l.quantity} ${l.unit}`);

  // Recoverable failure keeps input
  await page.goto(`${BASE}/contact?grade=h030sg-reliance`, { waitUntil: "networkidle" });
  await page.route("**/api/lead", (r) => r.abort());
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Your name").fill("TEST Offline (Niraj QA)");
  await page.getByLabel("Mobile or WhatsApp").fill("9000000012");
  await page.getByLabel("Company").fill("QA Offline");
  await page.getByLabel(/^City/).fill("Silvassa");
  await page.getByRole("button", { name: /Send enquiry/ }).click();
  await page.getByRole("button", { name: "Try again" }).waitFor();
  check("Failed send shows an error and keeps the input", (await page.getByLabel("Your name").inputValue()) === "TEST Offline (Niraj QA)" && (await page.getByRole("button", { name: "Try again" }).count()) === 1);
  await page.screenshot({ path: join(OUT, "11-enquiry-network-failure.png") });
  await page.unroute("**/api/lead");

  // Registration dialog (seller)
  await page.goto(`${BASE}/products`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Register", exact: true }).click();
  const dlg = page.getByRole("dialog");
  await dlg.waitFor();
  await page.screenshot({ path: join(OUT, "12-register-dialog.png") });
  await page.keyboard.press("Escape");
  await settle(page, 300);
  check("Closing the registration popup returns to browsing", !(await dlg.isVisible()) && page.url().endsWith("/products"));
  await page.getByRole("button", { name: "Register", exact: true }).click();
  await dlg.getByRole("radio", { name: "Sell polymer" }).click();
  await dlg.getByLabel("Name").fill("TEST UI Seller (Niraj QA)");
  await dlg.getByLabel("Mobile or WhatsApp").fill("9000000013");
  await dlg.getByLabel("Company").fill("QA UI Traders");
  await dlg.getByLabel("City").fill("Bhiwandi");
  await dlg.getByRole("button", { name: "HDPE" }).click();
  await dlg.getByRole("button", { name: "LLDPE" }).click();
  await dlg.getByRole("button", { name: "Register" }).click();
  await dlg.getByText(/^Registered · AP-/).waitFor({ timeout: 10000 });
  const s = lastLead();
  check("Seller registration recorded with intent and interests", s.intent === "sell" && s.kind === "registration" && s.source === "website" && s.interests.join() === "HDPE,LLDPE", `${s.ref}`);
  await page.screenshot({ path: join(OUT, "13-register-seller-done.png") });

  // Exhibition: no grade, no quantity
  await page.goto(`${BASE}/exhibition`, { waitUntil: "networkidle" });
  check("Exhibition form has no quantity field", (await page.getByLabel(/Quantity/).count()) === 0);
  await page.getByRole("radio", { name: "Buy polymer" }).click();
  await page.getByLabel("Name").fill("TEST UI Expo (Niraj QA)");
  await page.getByLabel("Mobile or WhatsApp").fill("9000000014");
  await page.getByLabel("Company").fill("QA Expo");
  await page.getByLabel("City").fill("Nashik");
  await page.locator("main").getByRole("button", { name: "Register" }).click();
  await page.getByText(/^Registered · AP-/).waitFor({ timeout: 10000 });
  const e = lastLead();
  check("Exhibition registration recorded without grade or quantity", e.source === "exhibition" && !e.grade && !e.quantity && e.intent === "buy", e.ref);
  await page.screenshot({ path: join(OUT, "14-exhibition-registered.png") });

  // A01/A02: Ask Arihant
  await page.goto(`${BASE}/products`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Ask Arihant" }).click();
  await page.getByRole("button", { name: "PET bottle grade" }).click();
  await page.getByText(/listed grades? match/).waitFor();
  await page.screenshot({ path: join(OUT, "15-ask-pet-bottle.png") });
  const askLink = page.getByRole("dialog", { name: /Ask Arihant/ }).getByRole("link", { name: /^S1/ });
  await askLink.click();
  await page.waitForURL(/\/products\/s1-indorama$/);
  check("Chatbot answer links to a working product page", page.url().endsWith("/products/s1-indorama"));
  await page.getByRole("button", { name: "Ask Arihant" }).click();
  await page.route("**/api/ask", (r) => r.abort());
  await page.getByLabel("Your question").fill("LLDPE film grades");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.getByText(/Could not reach the catalogue/).waitFor();
  await page.screenshot({ path: join(OUT, "16-ask-api-failure.png") });
  check("API failure keeps the question and offers Retry + enquiry", (await page.getByRole("button", { name: "Retry" }).count()) === 1 && (await page.getByRole("link", { name: "Send as an enquiry" }).count()) === 1);
  await page.unroute("**/api/ask");
  await page.getByRole("button", { name: "Retry" }).click();
  await page.getByText(/listed grades? match/).waitFor();
  check("Retry succeeds once the API is back", true);
  await page.getByLabel("Your question").fill("Which grade for crates?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.getByText(/does not say which grades are approved for crates/).waitFor();
  await page.screenshot({ path: join(OUT, "17-ask-crates-no-evidence.png") });
  check("Application question without evidence gets an honest fallback", true);

  // Marketplace still works by direct URL
  await page.goto(`${BASE}/marketplace`, { waitUntil: "networkidle" });
  await settle(page);
  await page.screenshot({ path: join(OUT, "18-marketplace-direct-url.png") });
  check("Marketplace opens by direct URL", (await page.locator("main, body").first().innerText()).length > 200);
  await page.goto(`${BASE}/demo/market`, { waitUntil: "networkidle" });
  await settle(page);
  await page.screenshot({ path: join(OUT, "19-demo-market-direct-url.png") });
  check("Platform demo marketplace opens by direct URL", (await page.locator("body").innerText()).length > 200);
  check("No page errors on desktop run", errors.length === 0, errors.slice(0, 3).join(" | "));
  await c.close();

  /* ---------------- phone ---------------- */
  const m = await ctx({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 } });
  const mp = await m.newPage();
  await mp.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await settle(mp);
  await mp.screenshot({ path: join(OUT, "20-home-phone.png") });
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check("Phone home has no horizontal scroll", !overflow);
  await mp.goto(`${BASE}/products?by=brand`, { waitUntil: "networkidle" });
  await settle(mp);
  await mp.screenshot({ path: join(OUT, "21-products-phone.png") });
  await mp.goto(`${BASE}/products/h030sg-reliance`, { waitUntil: "networkidle" });
  await mp.locator("canvas").first().waitFor({ timeout: 15000 });
  const cv = mp.locator("canvas").first();
  await cv.scrollIntoViewIfNeeded();
  await settle(mp, 1200);
  await mp.screenshot({ path: join(OUT, "22-bag-phone.png") });
  // Vertical swipe on the bag must scroll the page (touch-action: pan-y).
  const touchAction = await cv.evaluate((el) => getComputedStyle(el).touchAction);
  check("Bag canvas leaves vertical swipes to the page (touch-action: pan-y)", touchAction === "pan-y", touchAction);
  const cdp = await m.newCDPSession(mp);
  const b = await cv.boundingBox();
  const y0 = await mp.evaluate(() => window.scrollY);
  const x = b.x + b.width / 2;
  const ys = b.y + b.height * 0.8;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: ys }] });
  for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: ys - i * 30 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await settle(mp, 800);
  const y1 = await mp.evaluate(() => window.scrollY);
  check("Vertical swipe over the bag scrolls the page on a phone", y1 > y0 + 50, `scrollY ${y0} -> ${y1}`);
  await mp.goto(`${BASE}/contact`, { waitUntil: "networkidle" });
  await mp.screenshot({ path: join(OUT, "23-enquiry-phone.png") });
  await mp.getByRole("button", { name: "Ask Arihant" }).click();
  await mp.getByRole("button", { name: "MI3530" }).click();
  await mp.getByText(/is in Arihant's list/).waitFor();
  await mp.screenshot({ path: join(OUT, "24-ask-phone.png") });
  check("Chatbot overlay works on a phone", true);
  await m.close();

  /* ---------------- reduced motion ---------------- */
  const r = await ctx({ reducedMotion: "reduce" });
  const rp = await r.newPage();
  await rp.goto(`${BASE}/products/mi3530-reliance`, { waitUntil: "networkidle" });
  await rp.locator("canvas").first().waitFor({ timeout: 15000 });
  await settle(rp, 600);
  check("Reduced motion: bag does not auto-spin", (await rp.getByRole("button", { name: "Auto-spin" }).getAttribute("aria-pressed")) === "false");
  await r.close();

  /* ---------------- no WebGL fallback ---------------- */
  const n = await ctx();
  await n.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return /webgl/.test(type) ? null : orig.call(this, type, ...rest);
    };
  });
  const np = await n.newPage();
  await np.goto(`${BASE}/products/mi3530-reliance`, { waitUntil: "networkidle" });
  await np.getByText(/3D view is not available on this device/).waitFor({ timeout: 10000 });
  const fb = np.locator("figure").first();
  await fb.screenshot({ path: join(OUT, "25-bag-static-fallback.png") });
  check("Without WebGL the static bag fallback is shown", true);
  await n.close();
} catch (err) {
  check("Journey run completed", false, String(err).slice(0, 400));
} finally {
  await browser.close();
  writeFileSync(join(root, "delivery/evidence/journeys.json"), JSON.stringify({ base: BASE, ranAt: new Date().toISOString(), results: log }, null, 1) + "\n");
  const failed = log.filter((x) => !x.pass).length;
  console.log(`\n${log.length - failed}/${log.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
}
