# Sami Kazah — 2027 layered portfolio (Three.js × Nano Banana 3)

A portfolio where every section is a **depth chamber**: a stack of image layers generated with Google's **Nano Banana 3** (`gemini-nano-banana-3`), placed at real depths in a Three.js scene. Scrolling flies the camera through the layers; each one dissolves with a glowing noise edge as you pass, revealing the next chamber behind it. Section titles are rendered *inside* the stack, so foreground layers drift in front of the type.

| Chamber | Section | Layers |
| --- | --- | --- |
| Sami Kazah | Hero | sky above the clouds · floating library islands · drifting books · luminous mist |
| Runtime | Experience | Lower Rhine dawn · glass data monoliths · light-trail particles |
| Archive | Projects | infinite antiquarian library · floating shelves · books & manuscripts |
| Engine | Stack | obsidian aurora cavern · circuit crystals · light shards |
| Scriptorium | Books & education | Damascene courtyard · manuscript pages · brass lanterns |
| Horizon | Gallery & contact | sunrise over clouds · floating stone arch · warm mist |

The personal photos are layered as well. Nano Banana 3 splits each one into a background plate with the person removed and inpainted, and a person mask. The cut-out keeps the **original photo pixels**, so faces are never re-rendered. The gallery cards use these as 2.5D parallax photos, and the contact avatar breaks out of its frame.

Also included: EN / DE / AR (RTL), a mobile layout, reduced-motion support, a static fallback without WebGL, and live runtime telemetry.

## Run it

```bash
npm install
npm run dev:2027        # opens http://localhost:5173/2027/
```

`/` still serves the previous portfolio design; the new design lives at `/2027/`. `npm run build` builds both pages into `dist/`.

## Regenerate the layers with Nano Banana 3

The generated layers are already committed in `public/assets/2027/`. To regenerate them you need a Gemini API key on a project **with billing enabled**, because image models have no free-tier quota.

```bash
echo "GEMINI_API_KEY=your_key" > .env.local   # git-ignored
npm run layers                                 # = python3 scripts/nanobanana/nanobanana.py all
```

- `scripts/nanobanana/scenes.json` holds the art direction, the per-layer prompts, depths, blend modes and the photo list.
- Each chamber's background plate is generated first, then passed as a reference image for its other layers, so light and palette match.
- Cut-out layers are rendered on a flat green or magenta chroma key and keyed by `nanobanana.py` (alpha estimate, colour un-mixing, edge despill). Light layers are rendered on black and composited additively.
- Raw outputs are cached in `.nanobanana/raw/` (git-ignored), so re-processing never costs API calls.
- Useful flags: `--only hero/mid --force` regenerates one layer; `photos` generates only the photo splits; `process` re-keys and re-encodes only.
- Images are generated at 1K to keep cost low (`"imageSize"` in `scenes.json`). Requires Python 3.9+ with Pillow and numpy.

## Code map

```
2027/index.html                  entry page for the new design
src/design2027/
  engine/DepthWorld.ts           Three.js world: chambers, camera flight, dissolve, particles, text layers
  engine/shaders.ts              layer + particle GLSL (fog, noise dissolve, ember rim, wave)
  engine/canvasArt.ts            text-to-texture for in-scene typography, procedural fallback plates
  App2027.tsx                    scroll → depth mapping, nav, depth gauge, HUD, preloader
  Strata.tsx                     the six sections (content from src/data/portfolioData.ts)
  LayeredPhoto.tsx               2.5D personal photos and pop-out avatar
  styles2027.css                 glass UI, 3D books, layered gallery, responsive rules
public/assets/2027/              generated layers (WebP, lg + sm) and manifest.json
scripts/nanobanana/              generator, keyer and scene spec
```
