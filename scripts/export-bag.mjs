#!/usr/bin/env node
/*
 * Export the 3D bag for the handover (brief W04): the same mesh and label art the site
 * renders, written as a binary glTF (.glb) plus the label textures as PNGs.
 *
 *   node scripts/export-bag.mjs [grade-slug ...]
 *
 * Defaults to h030sg-reliance. Output goes to delivery/bag3d/. Runs bag-scene.ts in the
 * installed Chrome (canvas text needs a browser); no dev server is needed.
 */

import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const ts = require("typescript");
const { chromium } = require("playwright-core");

const OUT = join(root, "delivery/bag3d");
mkdirSync(OUT, { recursive: true });

// Same label rules as bagLabel() in src/app/(site)/products/[slug]/page.tsx.
const PRINTED = {
  PP: "POLYPROPYLENE",
  HDPE: "HIGH DENSITY POLYETHYLENE",
  LLDPE: "LINEAR LOW DENSITY POLYETHYLENE",
  LDPE: "LOW DENSITY POLYETHYLENE",
  PS: "POLYSTYRENE",
  PVC: "PVC RESIN",
  PET: "PET RESIN",
  EVA: "ETHYLENE VINYL ACETATE",
  OTHER: "POLYMER",
};
// packKg() in src/content/catalogue.ts: 1100 kg jumbo bags, otherwise 25 kg; null when no kg is listed.
const packKg = (p) => {
  const text = (p.packing ?? "").toLowerCase();
  if (!/\d+\s*kg/.test(text)) return null;
  return /1100\s*kg/.test(text) ? 1100 : 25;
};
const raw = JSON.parse(readFileSync(join(root, "src/content/products.json"), "utf8"));
const all = Array.isArray(raw) ? raw : raw.products;
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : ["h030sg-reliance"];
const labels = slugs.map((slug) => {
  const p = all.find((x) => x.slug === slug);
  if (!p) throw new Error(`No product with slug ${slug}`);
  return {
    slug,
    label: {
      polymer: PRINTED[p.polymer],
      code: p.code,
      brand: p.brand,
      group: [...p.groups, ...p.subgroups].join(" · "),
      packKg: packKg(p),
      illustrative: true,
      band: "#2b3442",
    },
  };
});

// bag-scene.ts compiled to plain JS; three.js served from node_modules.
const scene = ts.transpileModule(readFileSync(join(root, "src/components/site/bag3d/bag-scene.ts"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ORIGIN = "http://bag.local";
const page_html = `<!doctype html><html><body>
<script type="importmap">{"imports":{"three":"${ORIGIN}/three/build/three.module.js","three/addons/":"${ORIGIN}/three/examples/jsm/"}}</script>
</body></html>`;

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page:", e.message));
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/" || path === "/index.html") return route.fulfill({ contentType: "text/html", body: page_html });
    if (path === "/bag-scene.js") return route.fulfill({ contentType: "text/javascript", body: scene });
    if (path.startsWith("/three/")) {
      const file = normalize(join(root, "node_modules", path));
      if (!file.startsWith(join(root, "node_modules/three/"))) return route.fulfill({ status: 403 });
      return route.fulfill({ contentType: "text/javascript", body: readFileSync(file) });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto(`${ORIGIN}/`);

  for (const { slug, label } of labels) {
    const out = await page.evaluate(async (label) => {
      const { buildBagMesh, drawFace, sideTexture } = await import("/bag-scene.js");
      const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
      const { bag } = buildBagMesh(label);
      const glb = await new GLTFExporter().parseAsync(bag, { binary: true });
      const bytes = new Uint8Array(glb);
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return {
        glb: btoa(bin),
        front: drawFace(label, "front").toDataURL("image/png"),
        back: drawFace(label, "back").toDataURL("image/png"),
        side: sideTexture().toDataURL("image/png"),
      };
    }, label);
    const png = (d) => Buffer.from(d.split(",")[1], "base64");
    writeFileSync(join(OUT, `bag-${slug}.glb`), Buffer.from(out.glb, "base64"));
    writeFileSync(join(OUT, `label-front-${slug}.png`), png(out.front));
    writeFileSync(join(OUT, `label-back-${slug}.png`), png(out.back));
    writeFileSync(join(OUT, "texture-side-woven.png"), png(out.side));
    console.log(`wrote bag-${slug}.glb and its label PNGs`);
  }
} finally {
  await browser.close();
}
