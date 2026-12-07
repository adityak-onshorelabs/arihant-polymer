const opentype = require("opentype.js");
const fs = require("fs");
const out = process.argv[2];
const serif = opentype.loadSync("NotoSerif-Bold.ttf");
const sans = opentype.loadSync("Arimo-Regular.ttf");
const BLUE = "#0556a7", DOT = "#60514e", TAG = "#595353";

// Mark traced from the visiting card (Arbaaz's Arihant-Polymer-Visiting-Card), in a 660 x 570 box.
const markPaths = (blue, dot) => `<g transform="translate(-70 -55)">
  <path fill="${blue}" d="M276 138L521 618H389L223 272Q210 246 226 222Z"/>
  <path fill="${blue}" d="M440 88C540 42 700 72 720 240C732 365 640 428 545 420C612 360 628 300 612 240C596 170 532 110 440 88Z"/>
  <circle fill="${dot}" cx="151" cy="545" r="76"/>
</g>`;
const MW = 660, MH = 570;

function text(font, str, size, fill, x = 0, y = 0) {
  const p = font.getPath(str, x, y, size, { kerning: true });
  const bb = p.getBoundingBox();
  return { d: p.toPathData(2), bb, fill };
}

// Wordmark + tagline (card proportions: tagline centred under wordmark, about 0.5x cap size)
const word = text(serif, "Arihant Polymer", 200, BLUE, 0, 0);
const wW = word.bb.x2 - word.bb.x1, wH = word.bb.y2 - word.bb.y1;
const tag = text(sans, "Trader • Dealer • Stockist", 96, TAG, 0, 0);
const tW = tag.bb.x2 - tag.bb.x1;

const svg = (w, h, body, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(w)} ${Math.ceil(h)}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;
const pathAt = (t, dx, dy) => `<path fill="${t.fill}" transform="translate(${(dx - t.bb.x1).toFixed(2)} ${(dy - t.bb.y1).toFixed(2)})" d="${t.d}"/>`;

// 1. Mark
fs.writeFileSync(`${out}/arihant-mark.svg`, svg(MW, MH, markPaths(BLUE, DOT), "Arihant Polymer"));
// 2. Stacked (card layout): mark, wordmark, tagline
{
  const pad = 20, gap1 = 70, gap2 = 50;
  const W = Math.max(wW, tW, MW * 0.62) + pad * 2;
  const markScale = 0.62;
  const mW = MW * markScale, mH = MH * markScale;
  const H = pad + mH + gap1 + wH + gap2 + (tag.bb.y2 - tag.bb.y1) + pad;
  const body = `<g transform="translate(${((W - mW) / 2).toFixed(2)} ${pad}) scale(${markScale})">${markPaths(BLUE, DOT)}</g>` +
    pathAt(word, (W - wW) / 2, pad + mH + gap1) +
    pathAt(tag, (W - tW) / 2, pad + mH + gap1 + wH + gap2);
  fs.writeFileSync(`${out}/arihant-logo-stacked.svg`, svg(W, H, body, "Arihant Polymer: Trader, Dealer, Stockist"));
}
// 3. Horizontal: mark left, wordmark right (header)
for (const [name, wordFill] of [["arihant-logo-horizontal", BLUE], ["arihant-logo-horizontal-white", "#ffffff"]]) {
  const markScale = (wH * 1.55) / MH;
  const mW = MW * markScale, mH = MH * markScale;
  const gap = 46;
  const W = mW + gap + wW, H = Math.max(mH, wH);
  const w2 = { ...word, fill: wordFill };
  const blue = wordFill === "#ffffff" ? "#ffffff" : BLUE;
  const dot = wordFill === "#ffffff" ? "#c9c1bf" : DOT;
  const body = `<g transform="translate(0 ${((H - mH) / 2).toFixed(2)}) scale(${markScale.toFixed(4)})">${markPaths(blue, dot)}</g>` + pathAt(w2, mW + gap, (H - wH) / 2 + wH * 0.06);
  fs.writeFileSync(`${out}/${name}.svg`, svg(W, H, body, "Arihant Polymer"));
}
console.log("ok", Math.round(wW), Math.round(wH));
