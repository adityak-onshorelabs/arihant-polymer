# Catalogue data

`scripts/normalize-catalogue.mjs` builds `src/content/products.json` (what the website,
filters and Ask Arihant read) and the audit files in this folder:

| File | What it is |
|---|---|
| `import-report.md` / `.json` | Every source row accounted for: imported, merged or held, with reasons; counts by polymer and group; flags |
| `exceptions.csv` | Exception register: brief section 7 items plus issues found in the data |
| `brand-aliases.json` | Approved aliases (searchable), case fixes, pending aliases (not used until approved), original labels |
| `redirects.json` | Old product URLs and where they go (merged duplicates: permanent; held listings: temporary) |

Run `node scripts/normalize-catalogue.mjs` after any data change, then rebuild.

## Status (7 Dec 2026)

The source is still the 236-listing website register. **The four client workbooks
(LDPE, Mixed polymer, PP Raffia, Grade List for Website; 578 candidate rows) have not
been received.** The record shape, rules and exception handling are in place for them.

## Mapping the workbooks when they arrive (brief D01)

Map each tab on its own; do not assume column order.

1. Find the header row per tab (skip repeated headers, blank rows, category-only rows).
   Locate brand and grade columns by header text, not position.
2. Polymer: from the tab (HDPE, LLDPE tabs; PP tabs in the Grade List; LDPE tabs), except
   PET where `TYPE` holds "Bottle Grade" and `GROUP` holds "PET".
3. Read every cell as text. Never let a spreadsheet number stand in for a grade code
   (HDPE B60:B61 show 6.57E+05 / 1.00E+53: hold them until the exact codes arrive).
4. Keep `{file, tab, row}` on every record (`sources[]`).
5. Identity: brand (via `brand-aliases.json`) + grade trimmed, case-insensitive. Merge only
   exact matches; flag space/hyphen variants (5831 D vs 5831D) as possible duplicates.
6. Properties: MFI (number + display + unit + conditions), K-value for PVC (may be a
   range), IV for PET. Missing stays null. The LD GP row 2 zero-MFI placeholder is not data.
7. Groups: the tab and the client's group columns, per the category map in
   `src/content/product-logic.ts` (`GROUP_ORDER`). A grade in two subgroup tabs keeps both
   (SR20NC, AM010N) unless the client says otherwise. Random 30+ is an MFI segment, not a group.
8. Datasheets: `PROVIDED` is a flag, not a file. Put verified PDFs at
   `public/datasheets/<brand-slug>/<grade-slug>.pdf`; the script links a file only if it
   matches a product ID and starts with `%PDF`.
