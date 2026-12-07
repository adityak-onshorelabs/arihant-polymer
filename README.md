# Arihant Polymer: website and platform demo

Two things in one Next.js app, built by Onshore Labs:

1. **The website** (`/`, `/products`, `/products/[grade]`, `/about`, `/reviews`, `/contact`, `/exhibition`): Arihant Polymer's own site. The catalogue (`src/content/products.json`, 648 published grades) is built from Arihant's four grade-list workbooks (578 rows) and enriched with the 236 listings crawled from arihantpolymer.in: photos, spec tables and old URLs kept, duplicates merged, incomplete rows held, conflicts marked "being confirmed" (see `data/catalogue/`). Browse by brand or polymer group, filter by process and MFI, search codes and approved brand aliases. Every grade has an interactive 3D bag (illustrative), a datasheet slot (verified PDFs only) and an enquiry that carries the grade and quantity. Buyer/seller registration (popup and `/exhibition`), and the **Ask Arihant** assistant, which answers only from the catalogue.
   - **Marketplace** (`/marketplace`): every live seller's price per grade, cheapest first, with an order form under each offer and a "post a requirement" form. Sample sellers and prices. **Not linked from the public site** (no navbar, footer or sitemap entry); it still works by direct URL for internal review.
   - **Seller login** (`/marketplace/sell`): demo sign-in by mobile number and code (code `123456`, sample sellers listed on the page) or apply to sell. The seller dashboard (`/marketplace/sell/dashboard`) manages products (price, stock, dispatch days, hide, remove, add), orders (accept, mark dispatched) and buyer requests.
2. **The platform demo** (`/demo`): a clickable, front-end-only demo of the three systems in the proposal, with role-based access and **invented sample data**:
   - System 1, Website and Marketplace: the marketplace and seller login live on the website (above). The demo's Marketplace screen is Arihant's side only: approve or pause sellers, every sale, earnings.
   - System 2, Arihant Business System: Owner, Sales, Accounts, Godown (Quick Quote, enquiries, orders and dispatch, stock and purchases, billing and credit, owner's dashboard, settings).
   - System 3, WhatsApp AI assistant (scripted chat that saves a lead into the enquiry inbox).

Demo changes are kept in the browser (localStorage) until **Start over** is clicked. The website marketplace and the demo share this data, so an order or a seller's change on the website shows in the demo, live across tabs. Orders for Arihant's own stock also land in the demo's Enquiries.

The demo has a guided tour (driver.js): **Take the tour** in the demo header, either a walk through the whole demo or a guide to the current screen. It only runs when clicked.

## Run

```bash
npm install
npm run dev            # http://localhost:3000
# or a production build
npm run build && npm start
```

Copy `.env.example` to `.env.local`. In development, leads (enquiries and registrations) are written to `.data/leads.jsonl` (gitignored). Production needs a lead destination: `LEAD_WEBHOOK_URL` and/or Resend keys (see `.env.example`).

```bash
node scripts/build-catalogue.mjs        # rebuild products.json and data/catalogue/* (workbook refresh: data/catalogue/README.md)
node scripts/qa/journeys.mjs           # browser acceptance checks against a running site (needs playwright-core)
```

## Design

- `PRODUCT.md`: users, purpose, personality, principles (impeccable format).
- `DESIGN.md`: concept ("the printed 25 kg polymer bag"), tokens, type, components.
- Stack: Next.js 16 (App Router, Cache Components), Tailwind v4, shadcn base, Motion. No GSAP, no smooth scroll.
- Watermelon UI sources that were adapted live untouched in `reference/watermelon/` (excluded from tsc and eslint): `command-search` → grade lookup, `morphing-discovery-bar` → family tabs, `progressive-input-stack` → rate request, `stepper` → Quick Quote quantity, `status-picker` → order stages, `continuous-tabs` → demo role switcher.

## Where things live

| What | File |
|---|---|
| Company facts, reviews, photos | `src/content/site.ts` |
| Legacy register (236 listings; the marketplace and demo still read it) | `src/content/catalogue.data.json`, typed in `src/content/catalogue.ts` |
| Normalized catalogue (website, filters, Ask Arihant) | `src/content/products.json`, `src/content/products.ts`, logic in `src/content/product-logic.ts` |
| Catalogue audit: import report, exceptions, aliases, redirects | `data/catalogue/` (built by `scripts/build-catalogue.mjs`) |
| Logo assets (SVG, PNG) and favicons | `public/brand/`, `src/app/icon.svg`, `src/app/favicon.ico`, `src/app/apple-icon.png` |
| 3D bag viewer | `src/components/site/bag3d/` |
| Lead API (enquiries, registrations) | `src/app/api/lead/route.ts`, `src/lib/leads.ts`, `src/lib/lead-delivery.ts` |
| Ask Arihant | `src/app/api/ask/route.ts`, `src/lib/ask.ts`, `src/components/site/ask-arihant.tsx` |
| Review handover (checks, evidence, open items) | `delivery/` |
| Product photos (Arihant's own, from the old site) | `public/images/products/` |
| Godown, office and building photos | `public/images/arihant/` |
| Website pages | `src/app/(site)/` |
| Site components (bag face, lookup, register, form) | `src/components/site/` |
| Demo seed data (invented) | `src/lib/demo/seed.ts` |
| Demo state and actions | `src/lib/demo/store.tsx` |
| Role access matrix | `src/lib/demo/access.ts` |
| Demo pages | `src/app/demo/` |

## Before launch (needs Arihant)

- **Contact details** now come from the visiting card: Harsh S Jain, +91 8080030494, arihantpolymerk23@gmail.com, K-23 Sonal Heavy Industrial Estate, Kanchpada. Arbaaz to confirm (the old site showed the IndiaMART number 080 4730 5878).
- **WhatsApp number** (none published). WhatsApp buttons are left out until we have the number.
- **Logo.** Recreated from the visiting card (`public/brand/README.md`). Replace with original artwork if Arihant has it.
- **Photos.** All photos are Arihant's own, taken from the old IndiaMART site (product bags and granules, godown, office, building). Newer or higher-resolution shots would help the hero.
- **Grade list.** Confirm the 236 grades are current. Codes, producers, polymer family and process were derived from the listed names and spec tables.
- **Prices.** None shown (the old site's Rs 100/kg is a placeholder).
- **Turnover** (IndiaMART says Rs 100 to 500 Cr) is deliberately not shown.
- **Lead destination** (webhook and/or Resend keys and inbox); remove `ENQUIRY_LOG_ONLY`.
- **Client workbooks and datasheet PDFs** (see `data/catalogue/README.md`), and the open items in `delivery/HANDOVER.md`.
- Domain and `NEXT_PUBLIC_SITE_URL`.
- Update `YEAR` in `src/content/site.ts` each year (prerendered pages don't read the clock).
