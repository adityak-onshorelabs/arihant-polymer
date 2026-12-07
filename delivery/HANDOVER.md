# Arihant Polymer: review build, 7 December 2026

For Arbaaz, from Niraj. It covers every task in the delivery brief, the checks run, and what still needs Arihant or you.

**In short:** Every website task in the brief is built and checked:
- brand and polymer-group browsing, filters, product pages and datasheet slots
- interactive 3D bags and visiting-card branding
- marketplace hidden from public navigation (still works by direct URL)
- buyer/seller/exhibition registration, enquiries and the Ask Arihant assistant

Full test run on 7 Dec, after the last change. Everything passes:

| Check | Where it ran | Result |
|---|---|---|
| Browser journeys: browsing, filters, product pages, 3D bag, forms, chatbot, phone (`scripts/qa/journeys.mjs`) | Local production build | 43 / 43 |
| Feature check of the live review site (`scripts/qa/live-smoke.mjs`) | Review URL | 36 / 36 |
| Every sitemap page and every internal link, all 236 old product URLs, no marketplace links, noindex (`scripts/qa/crawl.mjs`) | Review URL and local | 2,977 URLs, 0 failures |
| Marketplace flows (`scripts/qa/marketplace-flows.mjs`) | Local | 99 / 99 |
| One grade per polymer / group / subgroup traced to its workbook row (`scripts/qa/validate-samples.mjs`) | Review URL and local | 56 / 56 |

Two problems found by this run and fixed:
- **The review site had lost its noindex.** Later deploys dropped the build settings, so search engines were allowed and the sitemap pointed at `localhost`. `SITE_NOINDEX` and `NEXT_PUBLIC_SITE_URL` are now saved on the Vercel project, so every deploy keeps them.
- **Header polymer links briefly showed all 648 grades.** Coming from another page, the full list showed for about half a second before the chosen polymer. It now shows "Loading grades" until the filtered list is ready.

Review URL: https://arihant-polymer-review.vercel.app

Pull request: https://github.com/adityak-onshorelabs/arihant-polymer/pull/2

The catalogue is now built from your four grade-list workbooks: 578 rows give 648 products, including the website listings that aren't in the sheets.

Two client inputs still block parts of the brief:
1. **The datasheet PDFs.** No download buttons are shown yet.
2. **The lead destination** (email, sheet or CRM). Test leads are stored locally.

## 1. Review build

| | |
|---|---|
| Review URL | https://arihant-polymer-review.vercel.app (Vercel project `arihant-polymer-review` on Niraj's account; not indexed by search engines). The client site `arihant-polymer.vercel.app` is untouched |
| Branch and pull request | Branch `arihant-delivery` on `adityak-onshorelabs/arihant-polymer`, from `main` at `7373d2e`. Pull request #2: https://github.com/adityak-onshorelabs/arihant-polymer/pull/2. Not merged |
| Forms on the review URL | Validate, but answer "not switched on yet" until a lead destination is set in Vercel (section 4) |
| Marketplace (internal review only) | `/marketplace`, `/marketplace/sell`, `/marketplace/sell/dashboard`, `/demo`, `/demo/market` |
| Evidence | `delivery/evidence/`: screenshots, check log, chatbot answers, test leads, the 3D bag video (`bag-walkthrough.mp4`), sample validation (`sample-validation.md`), marketplace flow checks (`marketplace-flows.json`), link crawl (`crawl.json`), live feature check (`live-smoke.json`) |
| 3D bag files | `delivery/bag3d/`: the bag as a `.glb` model, plus its label and side textures as PNGs |

## 2. Tasks and checks

| Task | Status | Check |
|---|---|---|
| D01 One normalized dataset | Done | 578 workbook rows: 558 imported, 14 merged, 6 held (balances). Brief's identity count reproduced: 564 distinct brand + grade, 14 repeats. Every product keeps workbook, tab and row. `data/catalogue/import-report.md` |
| D02 Identities and disputed values | Done | Approved aliases applied and searchable: RIL/RELIANCE, the Basell labels (incl. BASEL, Lyondel basel), Borouge (incl. BOROGUE), the Exxon labels. Codes stay text. Same code under different brands kept apart (e.g. SG-5 from 4 PVC producers). 27 workbook-vs-website conflicts marked "being confirmed" |
| D03 Properties | Done | MFI, K-value (ranges such as 54.1–56.0) and IV stored as numbers with their display text; missing stays "not listed", never zero; the zero-MFI category row is skipped |
| W01 Brand and group browsing | Done | Client groups and subgroups from the sheets (e.g. HDPE Pipe: PE63 / PE80 / PE100; LLDPE Film: slip, non-slip, performance, hexene, octene). Same grade (H030SG) reached by brand, by group and by code search, same URL; Back restores the view. Header row of polymer shortcuts (PP, HDPE, LLDPE, LDPE, PS, PVC, PET, EVA, All grades) on every page, as on the Crystal Polymers reference |
| W02 Filters | Done, MFI bands pending | Exact MFI range (ends included) as a labelled fallback; unknown MFI shown separately. Band rules ready to switch on once approved |
| W03 Product pages and datasheets | Done, PDFs pending | 50 grades marked PROVIDED in the sheets (the 51st flag is on a held row) say "Arihant has the datasheet" with no fake button; "Ask for the datasheet" carries the grade; all 236 old product URLs open (merged and held ones redirect); all 655 pages and 3,539 links checked, none broken |
| W04 Interactive 3D bags | Done (illustrative) | Drag/touch rotate, pinch/scroll zoom, Front/Side/Back, auto-spin start/stop, loading state, no-WebGL fallback, reduced motion, phone scrolling not trapped. Screen recording: `delivery/evidence/bag-walkthrough.mp4`. Model and textures: `delivery/bag3d/` |
| W05 Visiting-card branding | Done | SVG + transparent PNG logos, favicons, card blue and charcoal in header, footer, buttons |
| W06 Marketplace entry points removed | Done | No marketplace or demo link on any public page or in the sitemap. Direct URLs still open (screens 18, 19), and the marketplace flows still work (section 7, Marketplace check) |
| F01 Buyer/seller + exhibition | Done, field list to confirm | Register button and dismissible prompt; `/exhibition` page with no quantity field |
| F02 Lead delivery | Built and tested locally; **destination pending** | Test leads recorded with intent, source, product ID and quantity; a double tap records once; errors keep the input |
| A01/A02 Ask Arihant | Done (catalogue matching, no AI model) | All 7 required demonstrations pass (section 5) |

## 3. Catalogue: what changed for buyers

**Built from the four workbooks** linked in the brief (snapshot taken 7 Dec 2026):

| | |
|---|---|
| Workbook candidate rows | 578 (59 LDPE, 326 mixed, 22 PP Raffia, 171 Grade List) |
| Imported / merged / held | 558 / 14 / 6 |
| Products from the workbooks | 558; 113 of them matched to an old website listing (photos, spec table and URL kept) |
| Old website listings not in the workbooks | 90, kept and flagged for you to reconcile (30 of them look like a workbook grade written differently) |
| Published products | 648 from 92 brands: PP 212, HDPE 154, LLDPE 135, LDPE 65, PVC 33, PS 22, EVA 13, PET 10, Other 4 |

**Held:**
- From the workbooks (6): the Lotrene "(grade cut off)" row; the two IOCL HDPE codes stored as 6.57E+05 and 1.00E+53; two PVC rows under "Other" and one PP HOMO row under "Vietnam".
- Also held, outside the table: the side notes "LDPE INJ: Reliance 16MA400, Lotrene MG70".
- From the old website (20): 16 listings without a grade code, plus 52B18UV, D22S010, MN70 and R103, which have no brand. The workbooks list Oriental MN70 and Haldia R103: if those are the same products, their old URLs can point to the new pages.

**Being confirmed (27 grades):** where your sheet and the old website disagree, the page shows the sheet's value marked "being confirmed", and the grade is left out of MFI filters until confirmed. Several look like decimal slips, which the brief asked us to check, not convert:

| Grade | Sheet | Old website |
|---|---|---|
| HMEL B0155D | 35 | 0.35 |
| Marlex TR144 | 18 | 0.18 |
| HMEL F0146D | 18 | 0.18 |
| HMEL F0050D | 5 | 0.05 |
| Haldia F5400 | 9 | 0.09 |
| Reliance F46003 | 3 | 0.3 |
| Reliance S42005 | 5 | 0.55 |

MI3530 (3.5 vs 3) is among them. The full list is in `data/catalogue/import-report.md`.

**Other things in the sheets to fix at source:**
- Google Sheets turned three codes into web links: `2022.BW`, `4023.AT`, `0520.ME`.
- 19 codes were stored as numbers, e.g. Hanwha `955` and EVA `6319`. They are published as text; please confirm no leading zero was lost.
- Brand spellings: `BASEL`, `BOROGUE`, `Lyondel basel`.

- One code is typed in lower case: Borouge `fb3003` (LDPE Heavy Duty). It is published as written; please correct it in the sheet.

**Sample check:** one grade from each polymer / group / subgroup (56 in all) was traced back to its workbook row. For each one:
- the code and brand are in that row
- the published MFI, K-value or IV comes from a cell in that row
- the live page shows both

All 56 match. See `delivery/evidence/sample-validation.md`, which lists each source row.

**EVA 28% VA grades (4):** Dow P2808R, Formosa 7760S, Hanwha 6631 and Hanwha E282PV have 27 or 28 in the MFI column, the same number as their VA content. The brief asks to keep composition separate from MFI, so these values are marked "being confirmed" and left out of MFI filters until Arihant confirms the MFI.

**Open:** the exception register has 266 lines. File: `data/catalogue/exceptions.csv`.

## 4. Lead delivery evidence

Controlled test leads were submitted on 7 Dec 2026 to the local lead store (`.data/leads.jsonl`). Copies are in `delivery/evidence/lead-store-test-leads.jsonl` and `journeys.json`.

Tested cases:
- buyer enquiry with product and quantity
- seller enquiry with blank grade and quantity
- seller registration
- exhibition registration with no grade or quantity
- a repeated submission, which records once

With no destination configured, the live site would answer: "Online enquiries are not switched on yet. Please call or WhatsApp us; your details are still in the form."

To switch delivery on, set either `LEAD_WEBHOOK_URL` (Google Sheet or CRM) or the Resend email keys. **A test lead must then be sent to that destination before release**; local storage alone does not count as delivery.

## 5. Ask Arihant examples

The full answers are in `delivery/evidence/chatbot-demos.jsonl`.

| Question | Answer |
|---|---|
| MI3530 (grade lookup) | Reliance, PP copolymer, MFI 3.5 "being confirmed", link to the page |
| Reliance raffia grades (brand) | 7 grades, linked; notes 2 have no MFI listed |
| PP homopolymer with MFI around 12 (subgroup + MFI) | 21 grades within 9.6 to 14.4; says 9 more have no MFI |
| Which PET bottle grade do you have? | 10 PET bottle grades with IV, linked |
| HDPE PE100 pipe grades (subgroup) | 16 grades, linked |
| Which grade for crates? (no evidence) | Says the list does not confirm suitability for crates, asks for the process, offers an enquiry |
| Do you have XYZ123? (nonexistent) | Not in the published list; offers an enquiry |
| API failure | Keeps the question; offers Retry and "Send as an enquiry" (screen 16) |

It matches questions against the catalogue only. It never invents grades, prices or stock, and there are no AI keys in the code. You chose no AI model for now. Claude could later phrase the answers from the same matches if wanted.

## 6. 3D bags

- **How it's built:** one reusable bag shape for every product. Each bag's label is drawn from catalogue data (polymer, grade, brand, group, listed pack weight). There is no per-grade model file.
- **Labelling:** every bag is marked "Illustrative bag, not the producer's print". The bag is in the product area of every product page.
- **Source:** `src/components/site/bag3d/`. Screens 05 to 08, 22 and 25 show it working.
- **Video:** `delivery/evidence/bag-walkthrough.mp4`, about 50 seconds. It shows auto-spin, drag, the three views, zoom, reset, and the page scrolling past the bag.
- **Model files:** `delivery/bag3d/` holds the bag as a binary glTF (`.glb`) and the label textures as PNGs. Export any other grade with `node scripts/export-bag.mjs <product-slug>`.
- **Fixed while recording:** scrolling the mouse wheel over the bag zoomed it and also scrolled the page. Now the wheel only zooms; once the zoom limit is reached, it scrolls the page.
- **Harsh's originals:** his photos and video were not received. When they arrive, the real bag artwork can replace the drawn label without new models.

## 7. Open items

### Client assets missing

| Item | Owner | Impact |
|---|---|---|
| Datasheet PDF folder | Arbaaz / client | No download buttons; every grade shows "Ask for the datasheet" |
| Harsh's 2 bag photos and 29 Nov video | Arbaaz | Bags stay illustrative |
| Original logo artwork or font name (optional) | Arbaaz / client | The logo is a close recreation from the card |

### Decisions needed

| Item | Owner | Impact |
|---|---|---|
| Lead destination: email inbox, Google Sheet or CRM | Arbaaz / client | Forms can't go live |
| MFI band rules (e.g. 8 to 15, 25 to 40, 40+: what about gaps and the 40 boundary?) | Arbaaz / client | Exact MFI range shown instead of bands |
| Form fields: required name, mobile, company, city; optional GST, interests, grade, quantity | Arbaaz | Built as the brief proposed; changes are small |
| 27 disputed values, 4 EVA MFI values (possibly VA %), 6 held workbook rows, 20 held website listings | Arbaaz / client | Disputed values marked and kept out of filters; held rows not shown |
| 90 old website listings not in the sheets (30 possible matches such as HD53EA010 vs 53EA010, SRX100NC vs SRX100): same grade or different? | Arbaaz / client | Kept as separate products for now |
| Pending brand aliases: Advanced / Advance / Advance Petro (H154X), Jinneng / JENNENG, MRPL / Mangpol, HP / HPCL, BPC / BPC (Iran) | Arbaaz / client | Kept as separate brands |
| ABS, PC and additive listings (not in the workbooks): keep, replace or remove? | Arbaaz | Shown under "Other" for now |
| Review and merge of pull request #2, and the Vercel account that serves `arihant-polymer.vercel.app` | Aditya / Arbaaz | Client site not updated until it is merged and deployed from that account |

### Marketplace check

The marketplace flows were tested end to end on 7 Dec. All 99 checks pass (`delivery/evidence/marketplace-flows.json`, screens `mk-01` to `mk-12`). What works:
- browse: search, filters, orders, buyer requests
- every product link: 214 links, all open
- seller sign-in, price, stock and listing edits, orders through to dispatch
- seller applications and approval in `/demo/market`, and the walkthrough
- phone layout

Two marketplace fixes were made on request. Nothing else in the marketplace changed.

| Fix | Where |
|---|---|
| **Zero or negative prices.** Before, a seller could publish one, and clearing the price box saved 0 at once. Buyers saw "₹0.00/kg" or "₹-5.00/kg" marked "Lowest price" and could order at that price. Now the box keeps what the seller types and publishes only a valid value. An invalid entry shows "Enter a price above ₹0" and buyers keep the last saved price. The same applies to stock below 0 and dispatch under 1 day. The data store also refuses these values, and browse hides any offer at or below ₹0, including ones saved before the fix (screen `mk-12`). | `src/components/market/seller-dashboard.tsx` (`Num`), `src/lib/demo/store.tsx` (`updateListing`, `marketOrder`), `src/components/market/browse.tsx` |
| **Out-of-date demo text.** The demo said the marketplace sits "under the Marketplace button", which W06 removed. It now says the marketplace has its own web address and is not linked from the main website. | `src/app/demo/market/page.tsx`, `src/components/demo/tour.tsx` |

### Contact details: now taken from the visiting card

On 7 Dec, at Niraj's request, the site's contact details were changed to match the card:
- the footer, the Contact page (which now also shows the email), and every Call button
- the search-engine business details

The brief asks you to confirm these before contact routing changes. Please confirm, or say what to revert. Online enquiries are not routed to this email; the lead destination is still open.

| | Visiting card (now on the site) | Old website |
|---|---|---|
| Phone | +91 8080030494 | 080 4730 5878 (IndiaMART number) |
| Email | arihantpolymerk23@gmail.com | none shown |
| Contact | Harsh S Jain, Owner - Business Developer | Harsh Jain |
| Address | K-23, Sonal Heavy Industrial Estate, **Kanchpada**, Malad West, Mumbai, Maharashtra - 400064 (as printed on the card; the brief's transcription says Kachpada) | K/23, ..., **Kachpada**, Ramchandra Lane Extension |

### Not done in this delivery

- Rotating announcements: optional, after review.
- Re-importing after the sheets change: `scripts/fetch-workbooks.sh`, `scripts/extract-workbooks.py`, `node scripts/build-catalogue.mjs` (see `data/catalogue/README.md`).

The deferred items in the brief were not touched: live pricing, accounts, marketplace changes and a full redesign.
