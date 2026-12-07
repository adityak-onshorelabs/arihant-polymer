# Catalogue data

`scripts/build-catalogue.mjs` builds `src/content/products.json` (what the website,
filters and Ask Arihant read) and the audit files in this folder:

| File | What it is |
|---|---|
| `import-report.md` / `.json` | Every source row accounted for: imported, merged or held, with reasons; counts by polymer and group; flags |
| `exceptions.csv` | Exception register: brief section 7 items plus issues found in the data |
| `brand-aliases.json` | Approved aliases (searchable), case fixes, pending aliases (not used until approved), original labels |
| `redirects.json` | Old product URLs and where they go (merged duplicates: permanent; held listings: temporary) |

Rebuild after the sheets change:

```bash
set -a; . ./.env.local; set +a          # WORKBOOK_* sheet IDs (not committed: the repo is public)
sh scripts/fetch-workbooks.sh .data/workbooks
python3 scripts/extract-workbooks.py .data/workbooks   # needs openpyxl; writes data/workbooks/raw-rows.json
node scripts/build-catalogue.mjs
```

## Status (7 Dec 2026)

Built from the four client workbooks (`data/workbooks/raw-rows.json`, snapshot of every
non-empty cell with workbook, tab, row, type and number format) plus the old website
register for photos, specs and URLs. 578 candidate rows: 558 imported, 14 merged, 6 held.
See `import-report.md` for per-tab counts and every row's outcome.

## How the workbooks are mapped (brief D01)

- Each tab has its own entry in `TABS` (scripts/build-catalogue.mjs): polymer, client
  group, and which column holds the application or property. Headers are re-read for
  every block, because tabs repeat their header mid-sheet and change column order
  (PP RANDOM: grade then brand; PP HOMO: brand then grade, first block headed Column 1/2/3).
- Rows without both brand and grade are not candidates (blank, repeated header, the
  LD GP category-only row with MFI 0). Side notes outside the table (LD LAMINATION G2:G4)
  are held separately and not counted.
- Codes stay text. A code the sheet stored as a number is published as its integer text
  and flagged; one stored in scientific format (IOCL 6.57E+05, 1.00E+53) is held.
- Brands go through `brand-aliases.json`: approved aliases and spelling/case standardisation
  are applied; pending aliases are listed, not applied.
- PP RANDOM 30+ is an MFI segment: its rows merge into Random. A grade in two group tabs
  (SR20NC, AM010N) keeps both groups.
- LLDPE/HDPE/EVA groups and subgroups come from the Application column (maps `LLDPE_APP`,
  `HDPE_APP`, `EVA_APP`). "MDPE" is left unassigned for review.
- Datasheets: `PROVIDED` / `N/A` become states, never links. Verified PDFs go in
  `public/datasheets/<brand-slug>/<grade-slug>.pdf` (e.g. `reliance/mi3530.pdf`); the
  build links a file only if it matches a product ID and starts with `%PDF`.
