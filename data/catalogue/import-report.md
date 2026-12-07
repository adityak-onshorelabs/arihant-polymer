# Catalogue import report

Built by `scripts/build-catalogue.mjs` from the four client workbooks (snapshot 2026-12-07) and the current website register.

## Workbook accounting

| | Rows |
|---|---|
| Candidate product rows (brand and grade present; repeated headers, blank and category-only rows excluded) | **578** |
| Imported as a product | 558 |
| Merged into another row (same brand + grade) | 14 |
| Held for clarification | 6 |
| Balance | imported + merged + held = candidates |

Exact-label identity (trim + case, before brand aliases), as the brief counted: 564 distinct pairs, 14 repeated occurrences. Side notes held outside the table: 2.

### Per tab

| Workbook | Tab | Non-empty rows | Header rows | Empty / placeholder | Candidates |
|---|---|---|---|---|---|
| LDPE workbook | ldpe non slip | 11 | 1 | 0 | 10 |
| LDPE workbook | LDPE HEAVY DUTY | 16 | 1 | 0 | 15 |
| LDPE workbook | LD GP | 15 | 1 | 1 | 13 |
| LDPE workbook | LD MILK POUCH | 10 | 1 | 0 | 9 |
| LDPE workbook | LD LAMINATION | 13 | 1 | 0 | 12 |
| LDPE workbook | Sheet6 | 0 | 0 | 0 | 0 (empty tab) |
| Mixed polymer workbook | GPPS | 10 | 1 | 0 | 9 |
| Mixed polymer workbook | HIPS | 6 | 1 | 0 | 5 |
| Mixed polymer workbook | EVA | 14 | 1 | 0 | 13 |
| Mixed polymer workbook | PVC | 32 | 1 | 0 | 31 |
| Mixed polymer workbook | PET | 7 | 1 | 0 | 6 |
| Mixed polymer workbook | LLDPE | 131 | 1 | 0 | 130 |
| Mixed polymer workbook | HDPE | 133 | 1 | 0 | 132 |
| Mixed polymer workbook | ABS | 1 | 1 | 0 | 0 |
| PP Raffia workbook | PP Raffia | 23 | 1 | 0 | 22 |
| PP Raffia workbook | Sheet2 | 0 | 0 | 0 | 0 (empty tab) |
| Grade List for Website | PP RANDOM | 42 | 4 | 0 | 38 |
| Grade List for Website | PP HOMO | 39 | 2 | 1 | 36 |
| Grade List for Website | PP RANDOM 30+ | 13 | 1 | 0 | 12 |
| Grade List for Website | PPTQ | 15 | 1 | 5 | 9 |
| Grade List for Website | PP LAMINATION | 24 | 1 | 8 | 15 |
| Grade List for Website | PP FIBRE | 3 | 1 | 0 | 2 |
| Grade List for Website | VISTAMAXX | 15 | 1 | 8 | 6 |
| Grade List for Website | PP THERMOFORMING | 10 | 1 | 6 | 3 |
| Grade List for Website | PP CO POLYMER | 54 | 4 | 0 | 50 |

## Website register

| | Listings |
|---|---|
| Matched to a workbook product (photos, specs, URL kept) | 120 |
| Website-only, kept for Arbaaz to reconcile | 90 |
| Duplicate website listings merged | 6 |
| Held (no brand or no grade code) | 20 |
| Total | 236 (balances) |

## Published catalogue

648 products: 558 from the workbooks (113 with a website listing), 90 website-only.

| Polymer | Products |
|---|---|
| PP | 212 |
| HDPE | 154 |
| LLDPE | 135 |
| LDPE | 65 |
| PS | 22 |
| PVC | 33 |
| PET | 10 |
| EVA | 13 |
| OTHER | 4 |

| Polymer / group | Products |
|---|---|
| EVA / 28% VA | 4 |
| EVA / Film | 1 |
| EVA / Hot Melt Adhesive | 3 |
| EVA / Moulding | 5 |
| HDPE / (unassigned) | 4 |
| HDPE / Blow Moulding | 46 |
| HDPE / Cable | 1 |
| HDPE / Film / HM Film | 27 |
| HDPE / Moulding | 25 |
| HDPE / Pipe | 31 |
| HDPE / Raffia | 21 |
| LDPE / (unassigned) | 4 |
| LDPE / General Purpose | 13 |
| LDPE / Heavy Duty | 15 |
| LDPE / Injection | 1 |
| LDPE / Lamination | 14 |
| LDPE / Milk Pouch | 8 |
| LDPE / Non-slip | 11 |
| LLDPE / (unassigned) | 3 |
| LLDPE / Drip Irrigation | 7 |
| LLDPE / Extrusion Coating / Lamination | 7 |
| LLDPE / Film | 98 |
| LLDPE / Moulding | 9 |
| LLDPE / Rotomoulding | 11 |
| OTHER / ABS | 3 |
| OTHER / Additives | 1 |
| PET / Bottle Grade | 10 |
| PP / (unassigned) | 9 |
| PP / Copolymer | 56 |
| PP / Fibre | 2 |
| PP / Homopolymer | 44 |
| PP / Lamination | 15 |
| PP / Raffia | 26 |
| PP / Random | 44 |
| PP / TQ Film | 11 |
| PP / Thermoforming | 4 |
| PP / Vistamaxx | 6 |
| PS / GPPS | 16 |
| PS / HIPS | 6 |
| PVC / Suspension Resin | 33 |

## Datasheets

Verified PDFs: 0. PROVIDED flags (no file yet): 50. N/A: 1. Unknown: 597.

## Disputed values (workbook vs website)

| Product | Workbook | Website |
|---|---|---|
| reliance--1070la17 | 7 g/10 min | 8.5 g/10 min |
| lg-chem--ls100h | 66 | 67 |
| opal--f2001s | 1 g/10 min | 0.9 g/10 min |
| reliance--e19010 | 1 g/10 min | 20 g/10 min |
| reliance--jf18020 | 2 g/10 min | 2.3 g/10 min |
| hmel--b0155d | 35 g/10 min | 0.35 g/10 min |
| reliance--f46003 | 3 g/10 min | 0.3 g/10 min |
| reliance--s42005 | 5 g/10 min | 0.55 g/10 min |
| haldia--t9 | 1 g/10 min | 1.1 g/10 min |
| marlex--tr144 | 18 g/10 min | 0.18 g/10 min |
| hmel--f0050d | 5 g/10 min | 0.05 g/10 min |
| haldia--f5400 | 9 g/10 min | 0.09 g/10 min |
| reliance--46gp009 | 1 g/10 min | 0.9 g/10 min |
| hmel--f0146d | 18 g/10 min | 0.18 g/10 min |
| opal--rh03 | 3 g/10 min | 3.3 g/10 min |
| reliance--h030sg | 3.2 g/10 min | 3.4 g/10 min |
| lyondellbasell--hp456j | 3.3 g/10 min | 3.4 g/10 min |
| mrpl--hr003 | 3.4 g/10 min | 3.5 g/10 min |
| hmel--r03rr | 4.5 g/10 min | 3.4 g/10 min |
| reliance--sr20nc | 2 g/10 min | 1.9 g/10 min |
| opal--mh13 | 13 g/10 min | 13.5 g/10 min |
| mrpl--hf010 | 10 g/10 min | 10.5 g/10 min |
| reliance--h100ey | 10 g/10 min | 11 g/10 min |
| reliance--mi3530 | 3.5 g/10 min | 3 g/10 min |
| reliance--c080mt | 8 g/10 min | 9.5 g/10 min |
| reliance--b650mn | 65 g/10 min | 70 g/10 min |
| reliance--b400mn | 35 g/10 min | 38 g/10 min |

## Held

| Source | Location | Listing | Reason |
|---|---|---|---|
| LDPE workbook | LD MILK POUCH r10 | Lotrene (grade cut off) | incomplete grade code '(grade cut off)' |
| Mixed polymer workbook | PVC r8 | Other DG-1000S | brand label 'Other' is not a brand |
| Mixed polymer workbook | PVC r15 | Other HS 1000R | brand label 'Other' is not a brand |
| Mixed polymer workbook | HDPE r60 | IOCL 656534.0 | grade stored as a number in scientific format (656534.0, shown 0.00E+00); exact code unknown |
| Mixed polymer workbook | HDPE r61 | IOCL 1e+53 | grade stored as a number in scientific format (1e+53, shown 0.00E+00); exact code unknown |
| Grade List for Website | PP HOMO r4 | Vietnam NSJ105G | brand label 'Vietnam' is not a brand |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | ethylene-vinyl-acetate-granules | Ethylene Vinyl Acetate Granules | no brand and no grade code |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | natural-hd-plastic-granules | Natural HD Plastic Granules | no brand and no grade code |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | transparent-hdpe-granules | Transparent HDPE Granules | no brand and no grade code |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | 52b18uv | HDPE 52B18UV Injection Moulding Granules | no brand |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | d22s010 | D22S010 A LLDPE for Drip Irrigation Extrusion Pipe | no brand |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | white-lldpe-granule | White LLDPE Granule | no brand and no grade code |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | 0-80-iv-billion-pet-resin | 0.80 Iv Billion Pet Resin | no brand and no grade code |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | mn70 | Ppr Mn70 Pp Random Copolymer | no brand |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | white-plastic-granules | White Plastic Granules | no brand and no grade code |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | white-polycarbonate-granules | White Polycarbonate Granules | no brand and no grade code |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | polycarbonate-virgin-granule-makrolon | Polycarbonate Virgin Granule | no grade code (generic listing) |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | white-hips-plastic-granules-supreme | White Hips Plastic Granules | no grade code (generic listing) |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | white-natural-pp-granule | White Natural PP Granule | no brand and no grade code |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | r103 | R103 PP Homopolymer Granule | no brand |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | pp-virgin-granules | PP Virgin Granules | no brand and no grade code |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | uhf-reliance-pp-injection-moulding-granules-reliance | UHF Reliance PP Injection Moulding Granules | no grade code (generic listing) |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | upph-opal-pp-injection-moulding-granules-opal | UPPH Opal PP Injection Moulding Granules | no grade code (generic listing) |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | ogh-hmel-pp-injection-moulding-granules-hmel | OGH HMEL PP Injection Moulding Granules | no grade code (generic listing) |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | eva-resin | EVA Resin. | no brand and no grade code |
| Current website (arihantpolymer.in crawl, 22 Oct 2026) | white-ldpe-granule | White LDPE Granule | no brand and no grade code |
| LDPE workbook | LD LAMINATION r3 | LDPE injection: RELIANCE 16MA400 | side note outside the main table (LD LAMINATION G3); needs a complete record |
| LDPE workbook | LD LAMINATION r4 | LDPE injection: LOTRENE MG70 | side note outside the main table (LD LAMINATION G4); needs a complete record |

## Flags

| Flag | Products |
|---|---|
| approved-alias | 104 |
| website-only | 90 |
| mfi-missing | 38 |
| possible-match | 30 |
| value-disputed | 27 |
| subgroup-unassigned | 20 |
| numeric-cell-code | 19 |
| code-has-annotation | 8 |
| brand-misspelt | 8 |
| mfi-may-be-va | 4 |
| possible-duplicate-pending-alias | 4 |
| not-in-client-workbooks | 4 |
| auto-linked-code | 3 |
| website-code-written | 2 |
| possible-duplicate | 2 |
| multiple-groups | 2 |
| mdpe-label-review | 1 |
| multiple-uses-in-one-label | 1 |

