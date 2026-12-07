# Arihant Polymer: review build, 7 December 2026

For Arbaaz, from Niraj. It covers every task in the delivery brief, the checks run, and what still needs Arihant or you.

**In short:** Every website task in the brief is built and checked:
- brand and polymer-group browsing, filters, product pages and datasheet slots
- interactive 3D bags and visiting-card branding
- marketplace hidden from public navigation (still works by direct URL)
- buyer/seller/exhibition registration, enquiries and the Ask Arihant assistant

All 43 browser checks pass. The build runs on Niraj's machine and is **not deployed yet**: deployment access is still open.

Three client inputs block parts of the brief:
1. **The four product workbooks.** The catalogue is still built from the current website's 236 listings.
2. **The datasheet PDFs.** No download buttons are shown yet.
3. **The lead destination** (email, sheet or CRM). Test leads are stored locally.

## 1. Review build

| | |
|---|---|
| Review URL | Not deployed yet. Locally: `npm run build && npm start`, then http://localhost:3000. Deploy needs repository/hosting access (brief s2) |
| Branch | `delivery/catalogue-forms-chatbot-3d` (from `main` at `7373d2e`) |
| Marketplace (internal review only) | `/marketplace`, `/marketplace/sell`, `/marketplace/sell/dashboard`, `/demo`, `/demo/market` |
| Evidence | `delivery/evidence/` (screenshots, check log, chatbot answers, test leads) |

## 2. Tasks and checks

| Task | Status | Check |
|---|---|---|
| D01 One normalized dataset | Done for the current website data; **blocked for the workbooks** | 236 rows: 204 imported, 12 merged, 20 held (balances). `data/catalogue/import-report.md` |
| D02 Identities and disputed values | Done | Brand + exact grade IDs; approved aliases (RIL, Basell, Exxon labels) searchable; 11 duplicate listings merged; same code from different brands kept apart (TR-144, HR003) |
| D03 Properties | Done | MFI stored as number + units + test conditions; PVC shows K-value, PET shows IV; missing values stay "not listed" |
| W01 Brand and group browsing | Done | Same grade (H030SG) reached by brand, by group and by code search, same URL; Back restores the view |
| W02 Filters | Done, MFI bands pending | Exact MFI range (ends included) as a labelled fallback; unknown MFI shown separately. Band rules ready to switch on once approved |
| W03 Product pages and datasheets | Done, PDFs pending | No fake download buttons; "Ask for the datasheet" carries the grade; all 236 old product URLs open (merged and held ones redirect) |
| W04 Interactive 3D bags | Done (illustrative) | Drag/touch rotate, pinch/scroll zoom, Front/Side/Back, auto-spin start/stop, loading state, no-WebGL fallback, reduced motion, phone scrolling not trapped |
| W05 Visiting-card branding | Done | SVG + transparent PNG logos, favicons, card blue and charcoal in header, footer, buttons |
| W06 Marketplace entry points removed | Done | No marketplace or demo link on any public page or in the sitemap; direct URLs still open (screens 18, 19) |
| F01 Buyer/seller + exhibition | Done, field list to confirm | Register button and dismissible prompt; `/exhibition` page with no quantity field |
| F02 Lead delivery | Built and tested locally; **destination pending** | Test leads recorded with intent, source, product ID and quantity; a double tap records once; errors keep the input |
| A01/A02 Ask Arihant | Done (catalogue matching, no AI model) | All 7 required demonstrations pass (section 5) |

## 3. Catalogue: what changed for buyers

- **Wrong MFI on the live site:** 13 grades show the test method or temperature instead of the MFI. Examples: "1238" from ASTM D1238, and "190" from 190 °C. The review build shows the value from each listing's own spec table.
- **Values being confirmed:** five grades are marked "being confirmed" on their pages:
  - MI3530 (3 vs 3.5) and HMEL B0155D (0.35 vs 35): from brief section 7.
  - B030MG, B650MN and B400MN: the listing title and the spec table disagree.
- **Held listings:** 20 old listings are held: 16 without a grade code (such as "White Plastic Granules" and "PP Virgin Granules"), and 4 with a code but no brand (52B18UV, D22S010, MN70, R103). Their URLs redirect to the polymer listing. Please confirm the brand and code for each, or approve removing it.
- **Open items:** the exception register has 120 lines, 94 still open. It covers brief section 7 plus issues found here: unassigned subgroups, missing MFI, possible duplicates, and ABS/PC/additives not in your workbooks. File: `data/catalogue/exceptions.csv`.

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
| MI3530 (grade lookup) | Reliance, PP copolymer, MFI 3 "being confirmed", link to the page |
| Reliance raffia grades (brand) | 4 grades, linked; notes 2 have no MFI listed |
| PP homopolymer with MFI around 12 (subgroup + MFI) | 10 grades within 9.6 to 14.4; says 14 more have no MFI |
| Which PET bottle grade do you have? | 4 PET bottle grades with IV, linked |
| Which grade for crates? (no evidence) | Says the list does not confirm suitability for crates, asks for the process, offers an enquiry |
| Do you have XYZ123? (nonexistent) | Not in the published list; offers an enquiry |
| API failure | Keeps the question; offers Retry and "Send as an enquiry" (screen 16) |

It matches questions against the catalogue only. It never invents grades, prices or stock, and there are no AI keys in the code. You chose no AI model for now. Claude could later phrase the answers from the same matches if wanted.

## 6. 3D bags

- **How it's built:** one reusable bag shape for every product. Each bag's label is drawn from catalogue data (polymer, grade, brand, group, listed pack weight). There is no per-grade model file.
- **Labelling:** every bag is marked "Illustrative bag, not the producer's print". The bag is in the product area of every product page.
- **Source:** `src/components/site/bag3d/`. Screens 05 to 08, 22 and 25 show it working.
- **Harsh's originals:** his photos and video were not received. When they arrive, the real bag artwork can replace the drawn label without new models.

## 7. Open items

### Client assets missing

| Item | Owner | Impact |
|---|---|---|
| Four product workbooks (578 candidate rows) | Arbaaz / client | Catalogue still built from the current website listings; workbook-only grades are missing |
| Datasheet PDF folder | Arbaaz / client | No download buttons; every grade shows "Ask for the datasheet" |
| Harsh's 2 bag photos and 29 Nov video | Arbaaz | Bags stay illustrative |
| Original logo artwork or font name (optional) | Arbaaz / client | The logo is a close recreation from the card |

### Decisions needed

| Item | Owner | Impact |
|---|---|---|
| Lead destination: email inbox, Google Sheet or CRM | Arbaaz / client | Forms can't go live |
| MFI band rules (e.g. 8 to 15, 25 to 40, 40+: what about gaps and the 40 boundary?) | Arbaaz / client | Exact MFI range shown instead of bands |
| Form fields: required name, mobile, company, city; optional GST, interests, grade, quantity | Arbaaz | Built as the brief proposed; changes are small |
| Section 7 disputes, 20 held listings, unassigned subgroups, pending aliases | Arbaaz / client | Disputed values marked; held listings not shown |
| ABS, PC and additive listings (not in the workbooks): keep, replace or remove? | Arbaaz | Shown under "Other" for now |
| Repository push and hosting access | Niraj / Arbaaz | No review URL yet |

### Contact details that differ from the website

I have not changed any of these. Please confirm before contact routing changes.

| | Visiting card | Current website |
|---|---|---|
| Phone | +91 8080030494 | 080 4730 5878 (IndiaMART number) |
| Email | arihantpolymerk23@gmail.com | none shown |
| Contact | Harsh S Jain, Owner - Business Developer | Harsh Jain |
| Address | K-23, ... **Kanchpada** (card image); the brief's transcription says Kachpada | K/23, ..., **Kachpada**, Ramchandra Lane Extension |

### Not done in this delivery

- Rotating announcements: optional, after review.
- Workbook importer: the mapping rules are written in `data/catalogue/README.md`. It can't be tested until the workbooks arrive.

The deferred items in the brief were not touched: live pricing, accounts, marketplace changes and a full redesign.
