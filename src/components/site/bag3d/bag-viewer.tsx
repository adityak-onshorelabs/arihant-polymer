"use client";

/*
 * 3D bag viewer shell: loads three.js and the scene only when the viewer nears the
 * screen, shows a static, accessible bag face while loading or if WebGL is unavailable,
 * and carries the Front / Side / Back, zoom and auto-spin controls (brief W04).
 */

import { useEffect, useRef, useState } from "react";
import { Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";
import type { BagLabel, BagScene, BagView } from "./bag-scene";
import { cn } from "@/lib/utils";

type Status = "idle" | "loading" | "ready" | "error";

const ctl =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-rim/60 bg-label px-3.5 text-sm font-medium text-graphite transition-colors hover:border-graphite aria-pressed:border-graphite aria-pressed:bg-graphite aria-pressed:text-label disabled:opacity-50";

export function BagViewer({ label, className }: { label: BagLabel; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<BagScene | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [spin, setSpin] = useState(false);
  const [view, setView] = useState<BagView | null>(null);
  const [reduced, setReduced] = useState(false);

  // Load when the viewer comes within a screen of the viewport.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(rm);
    let cancelled = false;
    const io = new IntersectionObserver(
      async ([e]) => {
        if (!e.isIntersecting || sceneRef.current || cancelled) return;
        io.disconnect();
        const probe = document.createElement("canvas");
        if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) {
          setStatus("error");
          return;
        }
        setStatus("loading");
        try {
          const { createBagScene } = await import("./bag-scene");
          if (cancelled || !host.current) return;
          sceneRef.current = createBagScene(host.current, label, { reducedMotion: rm });
          setSpin(!rm);
          setStatus("ready");
        } catch {
          setStatus("error");
        }
      },
      { rootMargin: "100% 0px" },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [label]);

  const ready = status === "ready";
  const go = (v: BagView) => {
    sceneRef.current?.setView(v, !reduced);
    setView(v);
    setSpin(false);
  };
  const toggleSpin = () => {
    const on = !spin;
    sceneRef.current?.setAutoSpin(on);
    setSpin(on);
    if (on) setView(null);
  };

  return (
    <figure className={cn("m-0", className)}>
      <div
        className="pouch relative"
        role="group"
        aria-label={`3D view of ${label.illustrative ? "an illustrative" : "the"} ${label.code} bag. Drag sideways to turn it; use the buttons below for front, side and back views.`}
      >
        <div className="seal" aria-hidden />
        <div className="pouch-window relative aspect-[4/5] touch-pan-y">
          <div ref={host} className="absolute inset-0" />
          {!ready && (
            <div className="absolute inset-0 flex items-center justify-center p-8">
              <StaticBag label={label} />
              <p className="absolute inset-x-4 bottom-4 rounded-lg bg-label/90 px-3 py-2 text-center text-sm text-graphite-2" role="status">
                {status === "error" ? "3D view is not available on this device. Showing the bag front." : "Loading the 3D bag…"}
              </p>
            </div>
          )}
          {ready && label.illustrative && (
            <span className="pointer-events-none absolute start-3 top-3 rounded-full bg-label/90 px-3 py-1 text-xs font-medium text-graphite-2">Illustrative bag</span>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Bag view controls">
        {(["front", "side", "back"] as const).map((v) => (
          <button key={v} type="button" disabled={!ready} aria-pressed={view === v} onClick={() => go(v)} className={ctl}>
            {v[0].toUpperCase() + v.slice(1)}
          </button>
        ))}
        <span className="mx-1 h-6 w-px bg-seal" aria-hidden />
        <button type="button" disabled={!ready} onClick={() => sceneRef.current?.zoomBy(0.85)} className={ctl} aria-label="Zoom in">
          <Plus aria-hidden className="size-4" />
        </button>
        <button type="button" disabled={!ready} onClick={() => sceneRef.current?.zoomBy(1.18)} className={ctl} aria-label="Zoom out">
          <Minus aria-hidden className="size-4" />
        </button>
        <button type="button" disabled={!ready} aria-pressed={spin} onClick={toggleSpin} className={ctl}>
          {spin ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
          {spin ? "Stop spin" : "Auto-spin"}
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            sceneRef.current?.reset();
            setView(null);
          }}
          className={ctl}
          aria-label="Reset view"
        >
          <RotateCcw aria-hidden className="size-4" />
        </button>
      </div>
      <figcaption className="meta mt-3">
        {label.illustrative
          ? "Illustrative bag drawn from Arihant's listing. It is not the producer's printed packaging."
          : "Bag artwork from the producer's packaging."}{" "}
        Drag to turn, pinch or scroll to zoom.
      </figcaption>
    </figure>
  );
}

/** Static fallback: the bag front as HTML, readable without WebGL or JavaScript. */
export function StaticBag({ label }: { label: BagLabel }) {
  return (
    <div className="flex aspect-[2/3] h-full max-h-[22rem] flex-col items-center overflow-hidden rounded-[0.6rem_0.6rem_1rem_1rem] border border-seal bg-[#f3f5f6] text-center shadow-[0_24px_40px_-28px_oklch(23%_0.018_250/0.6)]">
      <div className="mt-[11%] w-full py-2 text-[0.8rem] font-bold tracking-wide text-white" style={{ background: label.band }}>
        {label.polymer}
      </div>
      <p className="d-code mt-[14%] px-3 text-[clamp(1.6rem,4vw,2.4rem)] leading-none">{label.code}</p>
      <p className="mt-2 font-semibold">{label.brand}</p>
      {label.group && <p className="mt-1 px-3 text-xs text-graphite-2">{label.group}</p>}
      {label.packKg && (
        <p className="mt-auto mb-[16%] border-2 px-3 py-1 text-sm font-bold" style={{ borderColor: label.band, color: label.band }}>
          {label.packKg} KG
        </p>
      )}
    </div>
  );
}
