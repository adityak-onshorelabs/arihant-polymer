"use client";

/*
 * Polymer shortcuts under the main header row (direct polymer navigation, as on the
 * Crystal Polymers reference): one link per polymer straight into the catalogue,
 * plus All grades. The current polymer is marked from the URL. On a phone the row
 * scrolls sideways instead of wrapping, so the header stays one strip tall.
 */

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { polymers } from "@/content/product-logic";
import { cn } from "@/lib/utils";

const SHOWN = polymers.filter((p) => p.id !== "OTHER");

const pill = "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-colors";

function Pills({ active }: { active: string | null }) {
  return (
    <>
      {SHOWN.map((p) => {
        const on = active === p.id;
        return (
          <Link
            key={p.id}
            href={`/products?polymer=${p.id}`}
            title={`${p.label} grades`}
            aria-current={on ? "page" : undefined}
            className={cn(pill, on ? "border-graphite bg-graphite text-label" : "border-rim/60 text-graphite hover:border-graphite")}
          >
            {p.short}
          </Link>
        );
      })}
      <Link
        href="/products"
        aria-current={active === "ALL" ? "page" : undefined}
        className={cn(pill, "border-transparent", active === "ALL" ? "text-graphite underline underline-offset-4" : "text-graphite-2 hover:text-graphite")}
      >
        All grades
      </Link>
    </>
  );
}

/** Reads the URL to mark the current polymer. Needs a Suspense boundary (see PolymerNav). */
export function PolymerPillsLive() {
  const pathname = usePathname();
  const params = useSearchParams();
  const polymer = params.get("polymer")?.toUpperCase() ?? null;
  const onProducts = pathname === "/products";
  const active = onProducts ? (polymer && SHOWN.some((p) => p.id === polymer) ? polymer : params.size === 0 ? "ALL" : null) : null;
  return <Pills active={active} />;
}

/** The same links with nothing marked: the prerendered fallback. */
export function PolymerPillsStatic() {
  return <Pills active={null} />;
}
