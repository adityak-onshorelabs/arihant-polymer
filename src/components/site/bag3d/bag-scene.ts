/*
 * Interactive 3D polymer bag (brief W04). One reusable sack geometry; each product only
 * changes the label texture, drawn on a canvas from catalogue data, so no product needs
 * its own model or scene. Loaded on demand by bag-viewer.tsx (three.js is never in the
 * main bundle).
 *
 * Interaction: drag or swipe sideways to rotate, pinch or scroll to zoom, Front/Side/Back
 * views, auto-spin that stops on request. Vertical swipes are left to the page
 * (touch-action: pan-y), so the viewer never traps scrolling on a phone.
 */

import * as THREE from "three";

export type BagView = "front" | "side" | "back";

export interface BagLabel {
  /** Printed polymer name, e.g. "POLYPROPYLENE". */
  polymer: string;
  code: string;
  brand: string;
  /** Group line, e.g. "Raffia · Homopolymer". */
  group: string;
  /** Pack weight from Arihant's listing, if stated. */
  packKg: number | null;
  /** True when the bag art is not the producer's verified packaging. */
  illustrative: boolean;
  /** Band colour for the label (CSS colour). */
  band: string;
}

export interface BagScene {
  setView(v: BagView, animate?: boolean): void;
  setAutoSpin(on: boolean): void;
  zoomBy(factor: number): void;
  reset(): void;
  dispose(): void;
}

const VIEW_ANGLE: Record<BagView, number> = { front: 0, side: Math.PI / 2, back: Math.PI };

/* ----------------------------------------------------------- textures */

function woven(ctx: CanvasRenderingContext2D, w: number, h: number, base: string) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // Woven PP tape: fine warp and weft lines.
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = "#000";
  for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 1, h);
  ctx.globalAlpha = 0.05;
  for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 1);
  ctx.globalAlpha = 1;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight: number, family: string) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxW && s > 12) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

const SANS = "Geologica, 'Helvetica Neue', Arial, sans-serif";

/** Front or back face art. 1024 x 1536 canvas, matching the sack's 2:3 face. */
export function drawFace(label: BagLabel, side: "front" | "back"): HTMLCanvasElement {
  const W = 1024;
  const H = 1536;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  woven(ctx, W, H, "#f3f5f6");
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  if (side === "front") {
    // Top band with the polymer name.
    ctx.fillStyle = label.band;
    ctx.fillRect(0, 170, W, 210);
    ctx.fillStyle = "#ffffff";
    fitText(ctx, label.polymer, W - 140, 104, 700, SANS);
    ctx.fillText(label.polymer, W / 2, 312);

    // Grade code, the hero of the bag.
    ctx.fillStyle = "#1d2430";
    fitText(ctx, label.code, W - 160, 260, 800, SANS);
    ctx.fillText(label.code, W / 2, 700);

    ctx.fillStyle = "#3b4350";
    fitText(ctx, label.brand, W - 200, 96, 600, SANS);
    ctx.fillText(label.brand, W / 2, 840);

    if (label.group) {
      ctx.fillStyle = "#5a6270";
      fitText(ctx, label.group, W - 200, 60, 500, SANS);
      ctx.fillText(label.group, W / 2, 940);
    }

    if (label.packKg) {
      ctx.strokeStyle = label.band;
      ctx.lineWidth = 8;
      ctx.strokeRect(W / 2 - 240, 1040, 480, 150);
      ctx.fillStyle = label.band;
      ctx.font = `700 76px ${SANS}`;
      ctx.fillText(`${label.packKg} KG`, W / 2, 1142);
    }
  } else {
    ctx.fillStyle = label.band;
    ctx.fillRect(0, 170, W, 120);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 64px ${SANS}`;
    ctx.fillText(label.code, W / 2, 252);
    ctx.fillStyle = "#3b4350";
    ctx.font = `600 54px ${SANS}`;
    const lines = ["Stockist", "Arihant Polymer", "Malad West, Mumbai"];
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 560 + i * 86));
  }

  if (label.illustrative) {
    ctx.fillStyle = "#1d2430";
    ctx.fillRect(0, H - 220, W, 96);
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 40px ${SANS}`;
    ctx.fillText("ILLUSTRATIVE BAG · NOT THE PRODUCER'S PRINT", W / 2, H - 158);
  }
  return c;
}

export function sideTexture(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 1024;
  woven(c.getContext("2d")!, 256, 1024, "#eceff1");
  return c;
}

/* ----------------------------------------------------------- geometry */

/** A filled woven sack: a box whose faces bulge and whose ends pinch flat at the stitched seams. */
function sackGeometry() {
  const w = 1;
  const h = 1.5;
  const d = 0.42;
  const g = new THREE.BoxGeometry(w, h, d, 48, 72, 16);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const nx = v.x / (w / 2);
    const ny = v.y / (h / 2);
    // Depth falls to a seam at the top and bottom, and rounds off at the sides.
    const end = Math.max(0, 1 - Math.pow(Math.abs(ny), 6));
    const sideRound = Math.max(0, 1 - Math.pow(Math.abs(nx), 4));
    const depth = Math.sqrt(end) * (0.35 + 0.65 * Math.sqrt(sideRound));
    v.z *= Math.max(0.04, depth);
    // Slight waist and a few soft creases.
    v.x *= 1 + 0.035 * (1 - ny * ny) - 0.02 * Math.pow(Math.abs(ny), 8);
    v.z += Math.sign(v.z) * 0.006 * Math.sin(ny * 9 + nx * 3) * end;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * The bag mesh with its label materials. Shared by the live viewer and by
 * scripts/export-bag.mjs, which writes the same mesh out as a .glb for the handover.
 */
export function buildBagMesh(label: BagLabel, maxAniso = 1) {
  const tex = (canvas: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, maxAniso);
    return t;
  };
  const front = tex(drawFace(label, "front"));
  const back = tex(drawFace(label, "back"));
  const side = tex(sideTexture());
  const mat = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0 });
  // BoxGeometry groups: +x, -x, +y, -y, +z (front), -z (back).
  const mats = [mat(side), mat(side), mat(side), mat(side), mat(front), mat(back)];
  const geo = sackGeometry();
  const bag = new THREE.Mesh(geo, mats);
  bag.name = "ArihantBag";
  return { bag, geo, mats };
}

/* ----------------------------------------------------------- scene */

export function createBagScene(container: HTMLElement, label: BagLabel, opts: { reducedMotion: boolean; onReady?: () => void }): BagScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.touchAction = "pan-y";
  renderer.domElement.style.display = "block";
  renderer.domElement.setAttribute("aria-hidden", "true");
  // Lenis smooth scroll ignores preventDefault, so without this the wheel zoomed the bag
  // and scrolled the page at once. Lenis now leaves wheel events over the bag alone: the
  // handler below zooms, and past the zoom limit the browser scrolls the page natively.
  renderer.domElement.setAttribute("data-lenis-prevent-wheel", "");
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8dde3, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2.2, 3, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.6);
  rim.position.set(-3, 1, -3);
  scene.add(rim);

  const { bag, geo, mats } = buildBagMesh(label, renderer.capabilities.getMaxAnisotropy());
  scene.add(bag);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 48),
    new THREE.MeshBasicMaterial({ color: 0x1d2430, transparent: true, opacity: 0.12 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.8;
  shadow.scale.set(1, 0.42, 1);
  scene.add(shadow);

  // State
  let yaw = -0.35;
  let pitch = 0.08;
  let targetYaw = yaw;
  let targetPitch = pitch;
  let dist = 3.6;
  let targetDist = dist;
  const MIN_D = 2.1;
  const MAX_D = 5.2;
  let spin = !opts.reducedMotion;
  let visible = true;
  let raf = 0;
  let disposed = false;

  function resize() {
    const r = container.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = `${w}px`;
    renderer.domElement.style.height = `${h}px`;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    kick();
  }

  function frame() {
    raf = 0;
    if (disposed) return;
    if (spin && !dragging) targetYaw += 0.006;
    const k = opts.reducedMotion ? 1 : 0.12;
    yaw += (targetYaw - yaw) * k;
    pitch += (targetPitch - pitch) * k;
    dist += (targetDist - dist) * k;
    bag.rotation.y = yaw;
    bag.rotation.x = pitch;
    camera.position.set(0, 0.05, dist);
    camera.lookAt(0, -0.02, 0);
    renderer.render(scene, camera);
    const settling = Math.abs(targetYaw - yaw) > 1e-4 || Math.abs(targetPitch - pitch) > 1e-4 || Math.abs(targetDist - dist) > 1e-4;
    if (visible && (spin || settling || dragging)) raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (!raf && !disposed && visible) raf = requestAnimationFrame(frame);
  }

  // Pointer input: one pointer rotates, two pinch-zoom.
  const pointers = new Map<number, { x: number; y: number }>();
  let dragging = false;
  let pinchStart = 0;
  let pinchDist = dist;
  const el = renderer.domElement;

  function onDown(e: PointerEvent) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) dragging = true;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      pinchDist = targetDist;
    }
    kick();
  }
  function onMove(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart > 0) targetDist = THREE.MathUtils.clamp((pinchDist * pinchStart) / d, MIN_D, MAX_D);
    } else if (dragging) {
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      if (e.pointerType !== "touch" || Math.abs(dx) > Math.abs(dy)) {
        el.setPointerCapture?.(e.pointerId);
        targetYaw += dx * 0.01;
        if (e.pointerType !== "touch") targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.006, -0.5, 0.6);
      }
    }
    kick();
  }
  function onUp(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) dragging = false;
    if (pointers.size < 2) pinchStart = 0;
    kick();
  }
  function onWheel(e: WheelEvent) {
    const zoomingIn = e.deltaY < 0;
    // At the zoom limit the wheel goes back to scrolling the page.
    if ((zoomingIn && targetDist <= MIN_D + 1e-3) || (!zoomingIn && targetDist >= MAX_D - 1e-3)) return;
    e.preventDefault();
    targetDist = THREE.MathUtils.clamp(targetDist * Math.exp(e.deltaY * 0.0012), MIN_D, MAX_D);
    kick();
  }
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
  el.addEventListener("pointerleave", onUp);
  el.addEventListener("wheel", onWheel, { passive: false });

  const ro = new ResizeObserver(resize);
  ro.observe(container);
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    kick();
  });
  io.observe(container);
  resize();
  frame();
  opts.onReady?.();

  function nearest(angle: number) {
    // Rotate the short way round from the current yaw.
    const turn = Math.PI * 2;
    return angle + Math.round((targetYaw - angle) / turn) * turn;
  }

  return {
    setView(v, animate = true) {
      spin = false;
      targetYaw = nearest(VIEW_ANGLE[v]);
      targetPitch = 0;
      if (!animate) {
        yaw = targetYaw;
        pitch = 0;
      }
      kick();
    },
    setAutoSpin(on) {
      spin = on;
      kick();
    },
    zoomBy(f) {
      targetDist = THREE.MathUtils.clamp(targetDist * f, MIN_D, MAX_D);
      kick();
    },
    reset() {
      targetYaw = nearest(-0.35);
      targetPitch = 0.08;
      targetDist = 3.6;
      kick();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("pointerleave", onUp);
      el.removeEventListener("wheel", onWheel);
      geo.dispose();
      mats.forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
      shadow.geometry.dispose();
      (shadow.material as THREE.Material).dispose();
      renderer.dispose();
      el.remove();
    },
  };
}
