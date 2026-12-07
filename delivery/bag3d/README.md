# 3D bag: model and textures

These are the same bag mesh and label art that the product pages render (brief W04), exported for anyone who needs to open them in Blender or a glTF viewer, or to hand them to a designer.

| File | What it is |
|---|---|
| `bag-h030sg-reliance.glb` | Binary glTF 2.0 of the bag with the H030SG (Reliance) label. 1 mesh, 6 materials (front, back, four sides), 3 embedded textures, about 11,300 vertices. Size in model units: 1 wide, 1.5 tall, 0.42 deep |
| `label-front-h030sg-reliance.png` | Front label, 1024 x 1536 |
| `label-back-h030sg-reliance.png` | Back label, 1024 x 1536 |
| `texture-side-woven.png` | Woven-tape texture for the gussets and seams, 256 x 1024 |

**Illustrative only.** Every label is drawn from Arihant's listing (polymer, grade, brand, group, listed pack weight). It carries the line "ILLUSTRATIVE BAG · NOT THE PRODUCER'S PRINT". It is not the producer's packaging.

**One model for every grade.** No product needs its own model. The site draws a new label for each grade on the same mesh. To replace the drawn label with real bag artwork, swap the front and back textures for photos or scans of the producer's print, at the same 2:3 size.

**Exporting another grade:**

```
node scripts/export-bag.mjs <product-slug> [<product-slug> ...]
```

For example, `node scripts/export-bag.mjs 266gb-agc` exports the AGC PVC bag. The script runs the site's own `src/components/site/bag3d/bag-scene.ts` in the installed Chrome. It does not need a dev server.

**Screen recording:** `delivery/evidence/bag-walkthrough.mp4` (about 50 seconds) shows the bag on a product page:
- auto-spin and stop
- drag to rotate and tilt
- Front, Side and Back views
- zoom with the buttons and the wheel
- reset
- the page scrolling on past the viewer

To record it again, run `node scripts/qa/bag-walkthrough.mjs` against a running site.
