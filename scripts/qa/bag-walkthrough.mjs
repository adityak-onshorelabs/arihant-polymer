#!/usr/bin/env node
/*
 * Screen recording of the 3D bag viewer for the handover (brief W04): auto-spin, drag to
 * rotate, Front/Side/Back, zoom, reset, and the page scrolling past the viewer.
 * Captions name each step; a dot shows where the pointer is.
 *
 *   BASE=http://localhost:3000 node scripts/qa/bag-walkthrough.mjs
 *
 * Frames come from the Chrome DevTools screencast and are joined by ffmpeg (needed) into
 * delivery/evidence/bag-walkthrough.mp4. Playwright's own recorder drops screen regions
 * while the page scrolls, which left stale rows in the video.
 */

import { createRequire } from "node:module";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");

const BASE = process.env.BASE ?? "http://localhost:3000";
const SLUG = process.env.SLUG ?? "h030sg-reliance";
const OUT = join(root, "delivery/evidence");
const TMP = join(OUT, ".video-tmp");
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });

const size = { width: 1280, height: 800 };
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-angle=swiftshader"],
});
const ctx = await browser.newContext({ viewport: size });
await ctx.addInitScript(() => {
  try {
    sessionStorage.setItem("ap-intro", "1");
    localStorage.setItem("arihant-register-prompt", String(Date.now()));
  } catch {}
  // Pointer dot and caption bar, drawn above the page for the recording only.
  addEventListener("DOMContentLoaded", () => {
    const dot = document.createElement("div");
    dot.style.cssText = "position:fixed;z-index:99999;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(230,60,60,.75);pointer-events:none;left:-40px;top:-40px";
    const cap = document.createElement("div");
    cap.id = "__cap";
    cap.style.cssText = "position:fixed;z-index:99999;left:50%;bottom:24px;transform:translateX(-50%);padding:10px 18px;border-radius:999px;background:rgba(20,24,32,.88);color:#fff;font:600 18px system-ui;pointer-events:none;opacity:0;transition:opacity .2s";
    document.body.append(dot, cap);
    addEventListener("mousemove", (e) => {
      dot.style.left = `${e.clientX}px`;
      dot.style.top = `${e.clientY}px`;
    });
  });
});

const page = await ctx.newPage();
const frames = [];
const cdp = await ctx.newCDPSession(page);
cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
  const file = join(TMP, `f${String(frames.length).padStart(5, "0")}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  frames.push({ file, t: metadata.timestamp });
  await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});
const wait = (ms) => page.waitForTimeout(ms);
const caption = (text) =>
  page.evaluate((t) => {
    const c = document.getElementById("__cap");
    if (c) {
      c.textContent = t;
      c.style.opacity = t ? "1" : "0";
    }
  }, text);
async function moveTo(locator) {
  const b = await locator.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 15 });
  return b;
}
async function click(name) {
  const btn = page.getByRole("button", { name, exact: true });
  await moveTo(btn);
  await btn.click();
}

try {
  await page.goto(`${BASE}/products/${SLUG}`, { waitUntil: "networkidle" });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: size.width, maxHeight: size.height, everyNthFrame: 1 });
  await caption("Product page: H030SG (Reliance). The 3D bag sits beside the grade facts");
  await wait(2500);

  const canvas = page.locator("canvas").first();
  await canvas.waitFor({ state: "visible", timeout: 20000 });
  await canvas.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "smooth" }));
  await wait(1200);
  await caption("The bag loads only when it is on screen, then spins on its own");
  await wait(3500);

  await caption("Stop the spin");
  await click("Stop spin");
  await wait(1200);

  await caption("Drag sideways to turn the bag, up or down to tilt it");
  const b = await moveTo(canvas);
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  await page.mouse.down();
  await page.mouse.move(cx + 220, cy + 30, { steps: 40 });
  await page.mouse.move(cx - 200, cy - 40, { steps: 60 });
  await page.mouse.move(cx, cy, { steps: 30 });
  await page.mouse.up();
  await wait(1200);

  for (const v of ["Front", "Side", "Back", "Front"]) {
    await caption(`${v} view`);
    await click(v);
    await wait(1600);
  }

  await caption("Zoom in and out with the buttons");
  await click("Zoom in");
  await wait(500);
  await click("Zoom in");
  await wait(1200);
  await click("Zoom out");
  await wait(500);
  await click("Zoom out");
  await wait(1200);

  await caption("Or with the scroll wheel over the bag");
  await moveTo(canvas);
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, -120);
    await wait(120);
  }
  await wait(1000);

  await caption("Reset view");
  await click("Reset view");
  await wait(1600);

  await caption("Auto-spin back on");
  await click("Auto-spin");
  await wait(2500);

  await caption("Past the zoom limit the wheel scrolls the page, so the viewer never traps scrolling");
  await moveTo(canvas);
  for (let i = 0; i < 14; i++) {
    await page.mouse.wheel(0, 160);
    await wait(90);
  }
  await wait(2000);
  await caption("");
  await wait(500);
} finally {
  await cdp.send("Page.stopScreencast").catch(() => {});
  await page.close();
  await ctx.close();
  await browser.close();
}

// The screencast sends a frame only when the screen changes: hold each one until the next.
const list = frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? f.t + 1) - f.t).toFixed(4)}`).join("\n");
writeFileSync(join(TMP, "frames.txt"), `${list}\nfile '${frames.at(-1).file}'\n`);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(TMP, "frames.txt"), "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "24", "-movflags", "+faststart", join(OUT, "bag-walkthrough.mp4")]);
console.log(`wrote delivery/evidence/bag-walkthrough.mp4 from ${frames.length} frames`);
rmSync(TMP, { recursive: true, force: true });
