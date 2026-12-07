"use client";

/*
 * The catalogue: browse by polymer group or by brand, then narrow with process and MFI
 * filters and grade search (brief W01, W02). Replaces the old family-only register.
 *
 * - Group route: polymer shelf (sample pouches) -> subgroup chips -> grades across brands.
 * - Brand route: brand directory -> that brand's polymers and groups -> grades.
 * - Both routes and code search lead to the same canonical page, /products/[slug].
 * - Filter state lives in the URL (history.replaceState), so returning from a product
 *   restores the same view, and any view can be shared.
 */

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Search, X } from "lucide-react";
import {
  MFI_BANDS,
  MFI_BANDS_APPROVED,
  UNGROUPED,
  brandIndex,
  filterProducts,
  filtersToQuery,
  groupTree,
  hasMfiFilter,
  mfiValue,
  polymerById,
  processesOf,
  subgroupsOf,
  propertyName,
  type Filters,
  type Polymer,
  type ProductLite,
} from "@/content/product-logic";
import { MiniPouch } from "./pouch";
import { FamilySwatch } from "./bag-face";
import { cn } from "@/lib/utils";

type View = "group" | "brand";
type State = Filters & { by?: View };

const chip =
  "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-[0.95rem] font-medium transition-colors aria-pressed:border-graphite aria-pressed:bg-graphite aria-pressed:text-label";
const chipOff = "border-rim/60 text-graphite hover:border-graphite";

export function CatalogueBrowser({ products, initial }: { products: ProductLite[]; initial?: State }) {
  const [s, setS] = useState<State>({ by: "group", ...initial });
  const [mfiDraft, setMfiDraft] = useState({ min: initial?.mfiMin?.toString() ?? "", max: initial?.mfiMax?.toString() ?? "" });
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const view: View = s.by ?? "group";

  // Keep the URL in step with the view, so Back from a product page returns here.
  useEffect(() => {
    const q = filtersToQuery({ ...s, by: s.by === "group" ? undefined : s.by });
    const url = `${window.location.pathname}${q}`;
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", url);
  }, [s]);

  const set = (patch: Partial<State>) => setS((x) => ({ ...x, ...patch }));
  const reset = () => {
    setS({ by: view });
    setMfiDraft({ min: "", max: "" });
  };

  const brands = useMemo(() => brandIndex(products), [products]);
  const processes = useMemo(() => processesOf(products), [products]);
  const results = useMemo(() => filterProducts(s, products), [s, products]);
  const unknownCount = useMemo(
    () => (hasMfiFilter(s) ? filterProducts({ ...s, band: undefined, mfiMin: undefined, mfiMax: undefined }, products).filter((p) => mfiValue(p) == null).length : 0),
    [s, products],
  );

  // Groups shown as chips: within the chosen polymer, and within the chosen brand on the brand route.
  const scope = useMemo(() => filterProducts({ brand: s.brand }, products), [s.brand, products]);
  const scopeTree = useMemo(() => groupTree(scope), [scope]);
  const polyNode = s.polymer ? scopeTree.find((p) => p.id === s.polymer) : undefined;
  const subs = useMemo(() => (s.polymer && s.group ? subgroupsOf(scope, s.polymer, s.group) : []), [scope, s.polymer, s.group]);

  const showBrandDirectory = view === "brand" && !s.brand && !s.q;

  const active: { key: keyof State; label: string }[] = [
    s.brand ? { key: "brand", label: `Brand: ${s.brand}` } : null,
    s.polymer ? { key: "polymer", label: polymerById(s.polymer).short } : null,
    s.group ? { key: "group", label: `Group: ${s.group}` } : null,
    s.sub ? { key: "sub", label: s.sub } : null,
    s.process ? { key: "process", label: `Process: ${s.process}` } : null,
    s.band ? { key: "band", label: `MFI ${MFI_BANDS.find((b) => b.id === s.band)?.label}` } : null,
    s.mfiMin != null || s.mfiMax != null ? { key: "mfiMin", label: `MFI ${s.mfiMin ?? "any"} to ${s.mfiMax ?? "any"}` } : null,
    s.q ? { key: "q", label: `Search: ${s.q}` } : null,
  ].filter((x): x is { key: keyof State; label: string } => x !== null);

  function clear(key: keyof State) {
    if (key === "polymer") set({ polymer: undefined, group: undefined, sub: undefined });
    else if (key === "group") set({ group: undefined, sub: undefined });
    else if (key === "mfiMin") {
      set({ mfiMin: undefined, mfiMax: undefined });
      setMfiDraft({ min: "", max: "" });
    } else set({ [key]: undefined } as Partial<State>);
  }

  const shelf: { id: Polymer | "ALL"; label: string; count: number }[] = [
    { id: "ALL", label: "All", count: scope.length },
    ...scopeTree.map((p) => ({ id: p.id, label: p.short, count: p.count })),
  ];
  const shelfIndex = Math.max(0, shelf.findIndex((t) => t.id === (s.polymer ?? "ALL")));

  function onShelfKey(e: KeyboardEvent, i: number) {
    let n = i;
    if (e.key === "ArrowRight") n = (i + 1) % shelf.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + shelf.length) % shelf.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = shelf.length - 1;
    else return;
    e.preventDefault();
    const id = shelf[n].id;
    set({ polymer: id === "ALL" ? undefined : id, group: undefined, sub: undefined });
    tabRefs.current[n]?.focus();
  }

  function applyMfi() {
    const toNum = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? undefined : Number(v));
    let min = toNum(mfiDraft.min);
    let max = toNum(mfiDraft.max);
    if (min != null && max != null && min > max) [min, max] = [max, min];
    set({ mfiMin: min, mfiMax: max });
  }

  return (
    <div>
      {/* Route switch + search */}
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div role="group" aria-label="Browse by" className="flex w-fit rounded-full border border-rim/60 p-1">
          {(
            [
              ["group", "Polymer group"],
              ["brand", "Brand"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => set({ by: id })}
              className={cn("min-h-11 rounded-full px-4 text-[0.95rem] font-medium transition-colors sm:px-5", view === id ? "bg-graphite text-label" : "text-graphite-2 hover:text-graphite")}
            >
              <span className="max-sm:sr-only">Browse by </span>
              <span className="sm:lowercase">{label}</span>
            </button>
          ))}
        </div>
        <label className="flex h-12 w-full min-w-0 items-center gap-3 rounded-full border border-rim/60 bg-label px-4 transition-colors hover:border-graphite-2 focus-within:border-graphite focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-graphite md:max-w-sm">
          <Search aria-hidden className="size-4 shrink-0 text-graphite-2" />
          <span className="sr-only">Search grade code, brand or use</span>
          <input
            type="search"
            value={s.q ?? ""}
            onChange={(e) => set({ q: e.target.value || undefined })}
            placeholder="Grade code, brand or use"
            className="h-full w-full min-w-0 bg-transparent outline-none placeholder:text-graphite-2/70 focus-visible:outline-none"
          />
        </label>
      </div>

      {/* Brand route: directory */}
      {showBrandDirectory && (
        <section aria-labelledby="brands-title" className="mt-10">
          <h2 id="brands-title" className="d-h3 flex items-baseline justify-between gap-4 pb-4">
            {brands.length} brands
            <span className="meta">Pick one to see its groups and grades</span>
          </h2>
          <ul className="grid gap-px overflow-hidden rounded-xl border border-seal bg-seal sm:grid-cols-2 lg:grid-cols-3">
            {brands.map((b) => (
              <li key={b.name} className="bg-label">
                <button type="button" onClick={() => set({ brand: b.name, polymer: undefined, group: undefined })} className="group flex min-h-20 w-full flex-col items-start gap-1.5 px-5 py-4 text-start transition-colors hover:bg-film">
                  <span className="flex w-full items-baseline justify-between gap-3">
                    <span className="d-code text-xl">{b.name}</span>
                    <span className="meta tabular-nums">
                      {b.count} {b.count === 1 ? "grade" : "grades"}
                    </span>
                  </span>
                  <span className="text-sm text-graphite-2">
                    {b.polymers.map((p) => `${p.short} ${p.count}`).join(" · ")}
                    {b.aliases.length > 0 && <span className="block">Also listed as {b.aliases.join(", ")}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!showBrandDirectory && (
        <>
          {view === "brand" && s.brand && (
            <div className="mt-8 flex flex-wrap items-baseline justify-between gap-3 border-b border-seal pb-4">
              <h2 className="d-h2">{s.brand}</h2>
              <button type="button" onClick={() => set({ brand: undefined, polymer: undefined, group: undefined })} className="inline-flex min-h-11 items-center font-medium underline decoration-rim/60 underline-offset-[6px] hover:decoration-graphite">
                All brands
              </button>
            </div>
          )}

          {/* Polymer shelf */}
          <div className="-mx-4 mt-8 overflow-x-auto px-4 pb-2 pt-1" data-lenis-prevent>
            <div role="tablist" aria-label="Polymer group" className="flex w-max gap-3 xl:grid xl:w-full xl:grid-cols-10">
              {shelf.map((t, i) => {
                const on = i === shelfIndex;
                const look = t.id === "ALL" ? "milky" : polymerById(t.id).look;
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      tabRefs.current[i] = el;
                    }}
                    role="tab"
                    type="button"
                    aria-selected={on}
                    aria-controls="catalogue-results"
                    tabIndex={on ? 0 : -1}
                    onClick={() => set({ polymer: t.id === "ALL" ? undefined : t.id, group: undefined, sub: undefined })}
                    onKeyDown={(e) => onShelfKey(e, i)}
                    className="group w-[6.5rem] shrink-0 text-start sm:w-[7.25rem] xl:w-auto"
                  >
                    <MiniPouch
                      id={`shelf-${t.id}`}
                      look={look}
                      seed={i * 31 + 5}
                      fill={0.35 + Math.min(0.5, t.count / 140)}
                      className={`transition-[translate,border-color,box-shadow] duration-500 ${on ? "-translate-y-1 !border-graphite shadow-[0_14px_28px_-18px_oklch(23%_0.018_250/0.55)]" : "group-hover:-translate-y-0.5"}`}
                    />
                    <span className={`mt-2 flex items-baseline justify-between gap-2 rounded-md px-2 py-1 transition-colors ${on ? "bg-graphite text-label" : "text-graphite"}`}>
                      <span className="d-code text-[0.95rem]">{t.label}</span>
                      <span className={`text-xs tabular-nums ${on ? "text-label/70" : "text-graphite-2"}`}>{t.count}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Subgroups of the chosen polymer, across brands (or within the chosen brand) */}
          {polyNode && (
            <div className="mt-6">
              <p className="meta mb-3">{polyNode.label}: groups</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={`${polyNode.short} groups`}>
                <button type="button" aria-pressed={!s.group} onClick={() => set({ group: undefined, sub: undefined })} className={cn(chip, chipOff)}>
                  All {polyNode.short} <span className="tabular-nums opacity-70">{polyNode.count}</span>
                </button>
                {polyNode.groups.map((g) => (
                  <button key={g.name} type="button" aria-pressed={s.group === g.name} onClick={() => set({ group: s.group === g.name ? undefined : g.name, sub: undefined })} className={cn(chip, chipOff)}>
                    {g.name} <span className="tabular-nums opacity-70">{g.count}</span>
                  </button>
                ))}
              </div>
              {s.group && subs.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={`${s.group} types`}>
                  {subs.map((g) => (
                    <button key={g.name} type="button" aria-pressed={s.sub === g.name} onClick={() => set({ sub: s.sub === g.name ? undefined : g.name })} className={cn(chip, chipOff, "min-h-10 text-sm")}>
                      {g.name} <span className="tabular-nums opacity-70">{g.count}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Refine: process and MFI */}
      <details className="group/refine mt-8 rounded-xl border border-seal bg-label" open={Boolean(s.process || hasMfiFilter(s))}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 font-medium [&::-webkit-details-marker]:hidden">
          Refine by process and {propertyName(s.polymer ?? "PP")}
          <span aria-hidden className="text-graphite-2 transition-transform group-open/refine:rotate-45">+</span>
        </summary>
        <div className="grid gap-6 border-t border-seal px-5 py-5 md:grid-cols-2">
          <div>
            <label htmlFor="cat-process" className="meta">
              Process or use
            </label>
            <select id="cat-process" value={s.process ?? ""} onChange={(e) => set({ process: e.target.value || undefined })} className="mt-2 h-12 w-full rounded-xl border border-rim/70 bg-label px-3 text-[1rem]">
              <option value="">Any process</option>
              {processes.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          {s.polymer === "PVC" || s.polymer === "PET" ? (
            <p className="self-end text-sm text-graphite-2">{s.polymer === "PVC" ? "PVC grades are listed by K-value." : "PET grades are listed by IV (dl/g)."} MFI filters do not apply.</p>
          ) : (
            <fieldset>
              <legend className="meta">MFI, g/10 min at 2.16 kg</legend>
              {MFI_BANDS_APPROVED ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {MFI_BANDS.map((b) => (
                    <button key={b.id} type="button" aria-pressed={s.band === b.id} onClick={() => set({ band: s.band === b.id ? undefined : b.id })} className={cn(chip, chipOff)}>
                      {b.label}
                    </button>
                  ))}
                </div>
              ) : (
                <form
                  className="mt-2 flex flex-wrap items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    applyMfi();
                  }}
                >
                  <label className="grid gap-1 text-sm text-graphite-2">
                    From
                    <input inputMode="decimal" value={mfiDraft.min} onChange={(e) => setMfiDraft((d) => ({ ...d, min: e.target.value }))} className="h-12 w-24 rounded-xl border border-rim/70 bg-label px-3 text-[1rem] text-graphite" placeholder="e.g. 8" />
                  </label>
                  <label className="grid gap-1 text-sm text-graphite-2">
                    To
                    <input inputMode="decimal" value={mfiDraft.max} onChange={(e) => setMfiDraft((d) => ({ ...d, max: e.target.value }))} className="h-12 w-24 rounded-xl border border-rim/70 bg-label px-3 text-[1rem] text-graphite" placeholder="e.g. 15" />
                  </label>
                  <button type="submit" className="inline-flex h-12 items-center rounded-full bg-graphite px-5 text-[0.95rem] font-medium text-label hover:bg-graphite/85">
                    Apply
                  </button>
                </form>
              )}
              <p className="mt-2 text-sm text-graphite-2">
                {MFI_BANDS_APPROVED ? "Bands include the lower value and stop below the next band." : "Exact range, both ends included. MFI bands are awaiting Arihant's approval."}
              </p>
              <label className="mt-3 flex min-h-11 items-center gap-3 text-[0.95rem]">
                <input type="checkbox" checked={Boolean(s.unknownMfi)} onChange={(e) => set({ unknownMfi: e.target.checked || undefined })} className="size-5 accent-[var(--graphite)]" />
                Also show grades with no listed MFI
              </label>
            </fieldset>
          )}
        </div>
      </details>

      {/* Active filters, count, reset */}
      <div className="mt-6 flex flex-wrap items-center gap-2" aria-live="polite">
        <p className="meta me-2 tabular-nums">
          {showBrandDirectory ? `${products.length} grades in all` : `${results.length} ${results.length === 1 ? "grade" : "grades"}`}
        </p>
        {active.map((a) => (
          <button key={a.key} type="button" onClick={() => clear(a.key)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-film-2 px-3 text-sm font-medium hover:bg-seal">
            {a.label}
            <X aria-hidden className="size-3.5" />
            <span className="sr-only">Remove filter</span>
          </button>
        ))}
        {active.length > 0 && (
          <button type="button" onClick={reset} className="inline-flex min-h-9 items-center px-2 text-sm font-medium underline decoration-rim/60 underline-offset-4 hover:decoration-graphite">
            Reset all
          </button>
        )}
        {hasMfiFilter(s) && !s.unknownMfi && unknownCount > 0 && <span className="text-sm text-graphite-2">{unknownCount} more have no listed MFI.</span>}
      </div>

      {!showBrandDirectory && (
        <div id="catalogue-results" role="tabpanel" aria-label={`${results.length} grades`}>
          {results.length === 0 ? (
            <div className="mt-10 max-w-xl">
              <p className="text-lg text-graphite-2">No listed grade matches these filters.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" onClick={reset} className="inline-flex min-h-12 items-center rounded-full bg-graphite px-6 font-medium text-label hover:bg-graphite/85">
                  Reset filters
                </button>
                <Link href={`/contact${s.q ? `?note=${encodeURIComponent(`Looking for: ${s.q}`)}` : ""}`} className="inline-flex min-h-12 items-center rounded-full border border-rim/60 px-6 font-medium hover:border-graphite">
                  Ask Arihant for it
                </Link>
              </div>
            </div>
          ) : (
            <ul className="mt-6 border-t border-seal">
              {results.map((p) => (
                <ProductRow key={p.id} p={p} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function ProductRow({ p }: { p: ProductLite }) {
  const prop = p.property;
  return (
    <li className="group relative isolate grid grid-cols-[auto_1fr_auto] items-center gap-x-5 gap-y-0.5 border-b border-seal py-4 before:absolute before:-inset-x-3 before:inset-y-0 before:-z-10 before:origin-left before:scale-x-0 before:rounded-lg before:bg-film before:transition-transform before:duration-500 before:ease-[cubic-bezier(0.19,1,0.22,1)] hover:before:scale-x-100 md:grid-cols-[auto_9rem_9rem_1fr_9rem_auto]">
      {p.images[0] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.images[0].src} alt="" width={56} height={56} loading="lazy" className="row-span-3 size-14 rounded-[0.3rem_0.3rem_0.75rem_0.75rem] border border-seal bg-film object-cover md:row-span-1" />
      ) : (
        <span className="row-span-3 flex size-14 items-center justify-center rounded-[0.3rem_0.3rem_0.75rem_0.75rem] border border-seal bg-film md:row-span-1">
          <FamilySwatch family={p.family} />
        </span>
      )}
      <Link href={`/products/${p.slug}`} className="d-code text-xl transition-transform duration-500 after:absolute after:inset-0 after:content-[''] group-hover:translate-x-1.5 md:text-[1.35rem]">
        {p.code}
      </Link>
      <span className="col-start-2 md:col-start-auto">{p.brand}</span>
      <span className="col-start-2 text-sm text-graphite-2 md:col-start-auto md:text-base">
        {polymerById(p.polymer).short} · {p.groups.length ? p.groups.join(", ") : UNGROUPED}
        {p.subgroups.length > 0 && ` · ${p.subgroups.join(", ")}`}
      </span>
      <span className="col-start-2 text-sm text-graphite-2 md:col-start-auto">
        {prop ? (
          <>
            {prop.kind} {prop.display}
            {prop.kind === "MFI" && prop.standardLoad === false && prop.conditions ? ` (${prop.conditions.split("/ ")[1]})` : ""}
            {p.dispute ? " · being confirmed" : ""}
          </>
        ) : (
          `${propertyName(p.polymer)} not listed`
        )}
      </span>
      <Link
        href={`/contact?grade=${p.slug}`}
        className="relative z-10 col-start-3 row-span-3 row-start-1 inline-flex min-h-11 items-center rounded-full border border-rim/60 px-4 text-sm font-medium transition-colors hover:border-graphite hover:bg-graphite hover:text-label md:col-start-auto md:row-span-1 md:row-start-auto"
      >
        Enquire
      </Link>
    </li>
  );
}
