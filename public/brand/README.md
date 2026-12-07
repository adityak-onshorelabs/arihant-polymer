# Arihant Polymer logo assets

Recreated from the supplied visiting card (`Arihant-Polymer-Visiting-Card.png`, in the
task brief section 9). No exact colour or font specification was supplied, so:

- **Colours** are sampled from the card: mark blue `#0556a7`, mark dot `#60514e`,
  tagline `#595353`.
- **Mark**: traced by hand over the card at 4x and checked by overlay. The slanted
  stroke, the "P" bowl and the neutral dot keep the card's proportions.
- **Wordmark**: set in Noto Serif Bold (SIL Open Font License), the closest free match to
  the card's bracketed serif. Converted to outlines, so the SVGs need no font.
  Tagline: Arimo Regular (Apache 2.0), metric-compatible with the card's Arial-like sans.
  If Arihant has the original artwork or font name, replace these.

| File | Use |
|---|---|
| `arihant-logo-horizontal.svg` / `.png` | Header, footer, documents (transparent) |
| `arihant-logo-horizontal-white.svg` / `.png` | On dark or blue backgrounds |
| `arihant-logo-stacked.svg` / `.png` | Card layout: mark, wordmark, "Trader • Dealer • Stockist" |
| `arihant-mark.svg` / `.png` | The AP mark alone |
| `arihant-favicon.svg`, `arihant-icon-192.png`, `arihant-icon-512.png` | Icons |

The site's favicon set is in `src/app/` (`favicon.ico`, `icon.svg`, `apple-icon.png`).
Source script and fonts: `data/brand/`. To regenerate:
`cd data/brand && npm i --no-save opentype.js@1 && node make-logo.cjs ../../public/brand`.
