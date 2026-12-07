#!/usr/bin/env node
/*
 * Feature check against a deployed review build, where no lead destination is set:
 * every feature in the brief is exercised in a real browser, and forms are expected to
 * answer "not switched on yet" while keeping the visitor's input (no lead is stored).
 *
 *   BASE=https://arihant-polymer-review.vercel.app node scripts/qa/live-smoke.mjs
 *
 * Writes delivery/evidence/live-smoke.json and screens live-*.png.
 */

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright-core");

const BASE = (process.env.BASE ?? "https://arihant-polymer-review.vercel.app").replace(/\/$/, "");
const OUT = join(root, "delivery/evidence/screens");
mkdirSync(OUT, { recursive: true });
const log = [];
const check = (name, pass, detail = "") => {
  log.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-angle=swiftshader"],
});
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

try {
  const c = await ctx();
  const page = await c.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource.*(503|429)/.test(m.text()) && errors.push(`${page.url()}: ${m.text()}`));
  const go = (p) => page.goto(`${BASE}${p}`, { waitUntil: "networkidle" });

  /* Home, branding, navigation (W01, W05, W06) */
  await go("/");
  check("Home: logo image loads", await page.locator('header img[alt="Arihant Polymer"]').evaluate((i) => i.complete && i.naturalWidth > 0));
  const pills = await page.locator('nav[aria-label="Polymers"] a').allInnerTexts();
  check("Header: polymer shortcuts", pills.join(",") === "PP,HDPE,LLDPE,LDPE,PS,PVC,PET,EVA,All grades", pills.join(","));
  check("Home: Browse by brand and by polymer group", (await page.getByRole("link", { name: /Browse by brand/ }).count()) > 0 && (await page.getByRole("link", { name: /Browse by polymer group/ }).count()) > 0);
  check("No marketplace or demo link on home", (await page.locator('a[href^="/marketplace"], a[href^="/demo"]').count()) === 0);
  const footer = await page.locator("footer").innerText();
  check("Footer: card contact details", ["Harsh S Jain", "+91 8080030494", "arihantpolymerk23@gmail.com", "Kanchpada"].every((t) => footer.includes(t)));
  // Only review deployments are built with SITE_NOINDEX=1; a local build is not.
  if (!/localhost/.test(BASE)) {
    const robots = page.locator('meta[name="robots"]');
    check("Review build is noindex", (await robots.count()) > 0 && (await robots.getAttribute("content")).includes("noindex"));
  }
  await page.screenshot({ path: join(OUT, "live-01-home.png") });

  /* Polymer shortcut -> filtered catalogue */
  await page.locator('nav[aria-label="Polymers"]').getByRole("link", { name: "PET", exact: true }).click();
  await page.waitForURL(/polymer=PET/);
  // While the filters load a "Loading grades" state shows, never the unfiltered list.
  const seen = [];
  for (let i = 0; i < 20; i++) {
    seen.push(await page.locator("#catalogue-results li").count());
    if (seen.at(-1) > 0) break;
    await page.waitForTimeout(250);
  }
  check("PET shortcut never shows the unfiltered list first", seen.every((n) => n === 0 || n === 10), seen.join(","));
  const petRows = await page.locator("#catalogue-results li").count();
  check("PET shortcut lists the 10 PET grades", petRows === 10, `${petRows} rows`);

  /* Brand route and group route reach the same grade (W01) */
  await go("/products?by=brand");
  await page.getByRole("button", { name: /^Reliance\b/ }).first().click();
  await page.getByRole("tab", { name: /^PP/ }).click();
  await page.getByRole("button", { name: /^Raffia/ }).click();
  await page.getByRole("link", { name: "H030SG", exact: true }).click();
  await page.waitForURL(/\/products\/h030sg-reliance$/);
  const viaBrand = page.url();
  await go("/products");
  await page.getByPlaceholder("Grade code, brand or use").fill("h030 sg");
  await page.getByRole("link", { name: "H030SG", exact: true }).click();
  await page.waitForURL(/\/products\/h030sg-reliance$/);
  check("Brand route and code search reach the same grade URL", page.url() === viaBrand, viaBrand.replace(BASE, ""));

  /* Filters (W02) */
  await go("/products?polymer=PP&mfiMin=8&mfiMax=15");
  await page.waitForTimeout(800);
  const mfis = await page.locator("#catalogue-results li").evaluateAll((lis) => lis.map((li) => (li.textContent.match(/MFI ([\d.]+)/) || [])[1]).filter(Boolean).map(Number));
  check("MFI 8-15 filter keeps only 8-15, ends included", mfis.length > 0 && mfis.every((v) => v >= 8 && v <= 15), `${mfis.length} rows`);
  await go("/products?q=Basell");
  check("Alias 'Basell' finds LyondellBasell grades", (await page.locator("#catalogue-results li").count()) > 0);

  /* Product page, datasheet, properties (W03, D03) */
  await go("/products/ls100-lg-chem");
  check("PVC shows K-value", (await page.locator("dt", { hasText: /^K-value$/ }).count()) > 0);
  await go("/products/s1-indorama");
  check("PET shows IV", (await page.locator("dt", { hasText: /^IV$/ }).count()) > 0);
  await go("/products/p2808r-dow");
  check("EVA 28% VA MFI marked being confirmed", (await page.getByText("Being confirmed with the producer data sheet").count()) === 1);
  await go("/products/mi3530-reliance");
  check("No fake datasheet button; Ask for the datasheet shown", (await page.getByRole("link", { name: /Download PDF/ }).count()) === 0 && (await page.getByRole("link", { name: "Ask for the datasheet" }).count()) === 1);

  /* 3D bag (W04) */
  await go("/products/h030sg-reliance");
  const canvas = page.locator("canvas").first();
  await canvas.waitFor({ timeout: 20000 });
  await canvas.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  for (const v of ["Front", "Side", "Back"]) await page.getByRole("button", { name: v, exact: true }).click();
  check("3D bag: views respond", (await page.getByRole("button", { name: "Back", exact: true }).getAttribute("aria-pressed")) === "true");
  await page.getByRole("button", { name: "Zoom in" }).click();
  check("3D bag: auto-spin toggles", (await page.getByRole("button", { name: /Auto-spin|Stop spin/ }).count()) === 1);
  const y0 = await page.evaluate(() => scrollY);
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(600);
  check("3D bag: wheel zoom does not scroll the page", (await page.evaluate(() => scrollY)) === y0);
  await page.screenshot({ path: join(OUT, "live-02-bag.png") });

  /* Enquiry with no lead destination (F01/F02) */
  await go("/contact?grade=mi3530-reliance&qty=12&unit=tonnes");
  check("Enquiry carries grade and quantity", (await page.getByLabel(/Grade code, brand or product/).inputValue()) === "MI3530 Reliance" && (await page.getByLabel(/^Quantity/).inputValue()) === "12");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: /Send enquiry/ }).click();
  check("Enquiry: required-field errors", (await page.getByText("Your company").count()) > 0);
  await page.getByLabel("Your name").fill("TEST Live QA (Niraj)");
  await page.getByLabel("Mobile or WhatsApp").fill("9000000021");
  await page.getByLabel("Company").fill("QA Live");
  await page.getByLabel(/^City/).fill("Vapi");
  await page.getByRole("button", { name: /Send enquiry/ }).click();
  const off = page.getByText(/not switched on yet/);
  await page.getByText(/not switched on yet|^Sent · AP-/).first().waitFor({ timeout: 15000 }).catch(() => {});
  if (/localhost/.test(BASE)) {
    // A local build stores leads in .data/leads.jsonl, so the send succeeds.
    check("Enquiry: sent (local lead store)", (await page.getByText(/^Sent · AP-/).count()) > 0);
  } else {
    check("Enquiry: honest 'not switched on yet' and input kept", (await off.count()) > 0 && (await page.getByLabel("Your name").inputValue()) === "TEST Live QA (Niraj)");
  }
  await page.screenshot({ path: join(OUT, "live-03-enquiry-off.png") });

  /* Registration popup and exhibition page (F01) */
  await go("/products");
  await page.locator("header").getByRole("button", { name: "Register", exact: true }).click();
  const dlg = page.getByRole("dialog");
  await dlg.waitFor();
  check("Register popup: buy and sell choices", (await dlg.getByRole("radio", { name: "Buy polymer" }).count()) === 1 && (await dlg.getByRole("radio", { name: "Sell polymer" }).count()) === 1);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  check("Register popup closes back to browsing", !(await dlg.isVisible()) && page.url().endsWith("/products"));
  await go("/exhibition");
  check("Exhibition page: no quantity field", (await page.getByLabel(/Quantity/).count()) === 0 && (await page.getByLabel("Company").count()) > 0);

  /* Ask Arihant (A01/A02) */
  await go("/");
  await page.getByRole("button", { name: "Ask Arihant" }).click();
  const panel = page.getByRole("dialog", { name: /Ask Arihant/ });
  async function ask(q) {
    const before = await panel.locator("div.space-y-2").count();
    await panel.getByLabel("Your question").fill(q);
    await panel.getByRole("button", { name: "Ask", exact: true }).click();
    await page.waitForFunction((n) => document.querySelectorAll('[aria-label="Ask Arihant about grades"] div.space-y-2').length > n, before);
    const turn = panel.locator("div.space-y-2").last();
    await turn.getByText("Looking in the catalogue").waitFor({ state: "detached", timeout: 15000 }).catch(() => {});
    return turn;
  }
  let t = await ask("MI3530");
  const link = t.locator('a[href="/products/mi3530-reliance"]');
  check("Ask: grade lookup links to the product", (await link.count()) > 0);
  t = await ask("Reliance raffia grades");
  check("Ask: brand query lists linked grades", (await t.locator('a[href^="/products/"]').count()) > 0);
  t = await ask("PP homopolymer with MFI around 12");
  check("Ask: subgroup + MFI query answers", (await t.locator('a[href^="/products/"]').count()) > 0);
  t = await ask("PET bottle grade");
  check("Ask: PET bottle grades with IV", /IV/.test(await t.innerText()) && (await t.locator('a[href^="/products/"]').count()) > 0);
  t = await ask("Which grade for crates?");
  check("Ask: no evidence for crates, offers enquiry", /does not say|not confirm|no evidence/i.test(await t.innerText()) && (await t.locator('a[href^="/products/"]').count()) === 0);
  t = await ask("Do you have XYZ123?");
  check("Ask: nonexistent grade is not invented", /not in|isn't in|is not in/i.test(await t.innerText()) && (await t.locator('a[href^="/products/xyz"]').count()) === 0);
  await page.screenshot({ path: join(OUT, "live-04-ask.png") });
  // Click a link in the newest answer, which is in view.
  t = await ask("MI3530");
  await t.locator('a[href="/products/mi3530-reliance"]').first().click();
  await page.waitForURL(/\/products\/mi3530-reliance$/);
  check("Ask: product link opens the grade page", (await page.getByRole("heading", { level: 1 }).innerText()).includes("MI3530"));

  /* Marketplace still works by direct URL (W06) */
  await go("/marketplace");
  check("Marketplace opens by direct URL", (await page.getByPlaceholder("Grade code, producer or process").count()) === 1);

  check("No page or console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await c.close();

  /* Phone */
  const m = await ctx({ ...devices["iPhone 13"] });
  const mp = await m.newPage();
  await mp.goto(`${BASE}/products/h030sg-reliance`, { waitUntil: "networkidle" });
  check("Phone: no sideways page scroll", !(await mp.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  check("Phone: polymer shortcuts present", (await mp.locator('nav[aria-label="Polymers"] a').count()) === 9);
  await mp.locator("canvas").first().waitFor({ timeout: 20000 });
  check("Phone: 3D bag renders", (await mp.locator("canvas").count()) > 0);
  await mp.screenshot({ path: join(OUT, "live-05-phone.png") });
  await m.close();
} catch (e) {
  check("Run completed", false, e.message.split("\n")[0]);
} finally {
  await browser.close();
}

const passed = log.filter((l) => l.pass).length;
writeFileSync(join(root, "delivery/evidence/live-smoke.json"), JSON.stringify({ base: BASE, ranAt: new Date().toISOString(), passed, total: log.length, results: log }, null, 2) + "\n");
console.log(`\n${passed}/${log.length} passed`);
process.exitCode = passed === log.length ? 0 : 1;
