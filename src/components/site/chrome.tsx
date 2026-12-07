import Link from "next/link";
import { Suspense } from "react";
import { YEAR, company, nav } from "@/content/site";
import { MobileMenu } from "./mobile-menu";
import { NavLinks } from "./nav-links";
import { HeaderShell } from "./motion/header-shell";
import { btnPrimary } from "./ui";
import { RegisterButton } from "./registration";
import { PolymerPillsLive, PolymerPillsStatic } from "./polymer-nav";

/** Arihant's logo from the visiting card: the AP mark and serif wordmark (public/brand). */
export function Wordmark({ className = "h-7 md:h-8" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/arihant-logo-horizontal.svg" alt={company.name} width={1597} height={236} className={`w-auto ${className}`} />
  );
}

export function SiteHeader() {
  return (
    <HeaderShell>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-graphite focus:px-4 focus:py-2 focus:text-label"
      >
        Skip to content
      </a>
      <div className="frame flex h-[4.5rem] items-center justify-between gap-6">
        <Link href="/" aria-label={`${company.name}, home`} className="flex min-h-11 shrink-0 items-center">
          <Wordmark className="h-6 sm:h-7 md:h-8" />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          <NavLinks items={nav} />
        </nav>
        <div className="flex items-center gap-2">
          <RegisterButton className="hidden min-h-11 items-center rounded-full border border-rim/60 px-4 text-sm font-medium text-graphite transition-colors hover:border-graphite sm:inline-flex" />
          <span className="hidden lg:contents">
            <Link href="/contact" className={`${btnPrimary} min-h-11 px-5 text-sm`}>
              Send an enquiry
            </Link>
          </span>
          <MobileMenu items={nav} />
        </div>
      </div>
      <nav aria-label="Polymers" className="border-t border-seal">
        <div className="frame flex items-center gap-2 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Suspense fallback={<PolymerPillsStatic />}>
            <PolymerPillsLive />
          </Suspense>
        </div>
      </nav>
    </HeaderShell>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto overflow-hidden bg-film">
      <div className="seal" aria-hidden />
      <div className="frame pb-10 pt-16 md:pt-20">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <Wordmark className="h-8" />
            <p className="mt-2 text-sm text-brand-dot">Trader · Dealer · Stockist</p>
            <p className="mt-4 max-w-xs text-graphite-2">
              Polymer granules stockist and distributor in {company.address.short}, since {company.since}.
            </p>
          </div>
          <div className="md:col-span-4">
            <p className="meta">Godown and office</p>
            <address className="mt-3 not-italic leading-relaxed">
              {company.address.lines.map((l) => (
                <span key={l} className="block">
                  {l}
                </span>
              ))}
            </address>
            <a
              href={company.address.mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-11 items-center font-medium underline decoration-rim/60 underline-offset-[6px] hover:decoration-graphite"
            >
              Directions
            </a>
          </div>
          <div className="md:col-span-3">
            <p className="meta">Contact</p>
            <p className="mt-3">{company.contactPerson}</p>
            <p className="text-sm text-graphite-2">{company.contactRole}</p>
            <a href={`tel:${company.phone.tel}`} className="mt-1 inline-flex min-h-11 items-center text-xl font-medium tracking-[-0.01em]">
              {company.phone.display}
            </a>
            <a href={`mailto:${company.email}`} className="flex min-h-11 items-center break-all text-graphite-2 hover:text-graphite">
              {company.email}
            </a>
            <ul className="mt-4 space-y-1">
              {nav.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className="inline-flex min-h-9 items-center text-graphite-2 hover:text-graphite">
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-16 flex flex-wrap justify-between gap-x-6 gap-y-3 border-t border-seal pt-6 text-sm text-graphite-2">
          <span>
            © {YEAR} {company.name} · GST {company.gst}
          </span>
          <span className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/exhibition" className="hover:text-graphite">
              Exhibition registration
            </Link>
            <span>Website by Onshore Labs</span>
          </span>
        </div>
      </div>
    </footer>
  );
}

export function PlaceholderTag() {
  return (
    <span className="absolute end-3 top-3 z-10 rounded-full bg-label/90 px-3 py-1 text-xs font-medium text-graphite-2">
      Placeholder photo
    </span>
  );
}
