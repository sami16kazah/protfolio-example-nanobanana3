# Sami Kazah — 2027 layered portfolio (Three.js × Nano Banana 3)

The original portfolio design system (TopBar, scroll ruler, sections, project selector, aurora footer) set inside a **3D depth world**. Every section has a chamber of image layers generated with Google's **Nano Banana 3** (`gemini-nano-banana-3`), placed at real depths in a Three.js scene.

- **Camera path:** chambers alternate right and left. Scrolling flies the camera along an S-curve between them; it looks and banks into each turn, and the layers crossfade as it goes.
- **Content in depth:** each section's own layers (header, intro, cards) swing in and out in the same direction as the camera, at different depths and staggered.
- **Orbital hero in 3D:** the original capability tiles orbit through the hero layers, passing in front of and behind the name. Hover shows details; click jumps to the section.
- **Your photos as layers:** Nano Banana 3 splits each photo into a person-free plate and a person mask, and the cut-out keeps the original photo pixels. One chamber is built entirely from a personal photo (plate → you → the word "Education"), and the hero avatar breaks out of its ring.

| Chamber | Section | Layers |
| --- | --- | --- |
| Hero | Sami Kazah | night above the clouds · floating data-centre platforms · microservice glass graph · data particles · orbiting tiles |
| Experience | cloudvibe GmbH | Frankfurt skyline at blue hour · glass server monoliths · light trails |
| Projects | shelforia, De Gastuin, TCP-ERP | system-blueprint atrium · floating product dashboards · connection lines |
| Stack | skills | motherboard city · floating processors · light shards |
| Books | publications | Damascene courtyard · manuscript pages · brass lanterns |
| Education | credentials & gallery | your own photo, split into plate and cut-out |
| Contact | contact & footer | sunrise over clouds · stone arch · warm mist |

The page supports EN / DE / AR (RTL), dark and light themes, mobile layouts and reduced motion, and falls back to a flat layout without WebGL. Scrolling is inertial via [Lenis](https://github.com/darkroomengineering/lenis).

## Run it

```bash
npm install
npm run dev:2027        # opens http://localhost:5173/2027.html  (/2027/ redirects there)
```

`/` still serves the previous flat design. `npm run build` builds both pages into `dist/`.

## Regenerate the layers with Nano Banana 3

The generated layers are already committed in `public/assets/2027/`. To regenerate them you need a Gemini API key on a project **with billing enabled**, because image models have no free-tier quota.

```bash
echo "GEMINI_API_KEY=your_key" > .env.local   # git-ignored
npm run layers                                 # = python3 scripts/nanobanana/nanobanana.py all
```

- `scripts/nanobanana/scenes.json` holds the art direction, the per-layer prompts, depths, blend modes and exposure, plus the photo list. A chamber with `"fromPhoto"` is built from one of your photos.
- Each chamber's background plate is generated first, then passed as a reference image for its other layers, so light and palette match.
- Cut-out layers are rendered on a flat green or magenta chroma key and keyed by `nanobanana.py` (alpha estimate, colour un-mixing, edge despill). Light layers are rendered on black and composited additively.
- Raw outputs are cached in `.nanobanana/raw/` (git-ignored), so re-processing never costs API calls.
- Useful flags: `--only hero/mid --force` regenerates one layer; `photos` generates only the photo splits; `process` re-keys and re-encodes only.
- Images are generated at 1K to keep cost low (`"imageSize"`). Requires Python 3.9+ with Pillow and numpy.

## Code map

```
2027.html                        entry page for the 3D design (2027/index.html redirects to it)
src/design2027/
  App2027.tsx                    original components + windows between them, scroll → camera, Lenis, theme/locale
  Hero3D.tsx                     the original hero copy; the name and orbit live in the 3D scene
  contentDepth.ts                depth transitions for each section's header, intro and cards
  orbitTiles.ts                  the original orbit tiles drawn to textures (lucide icons)
  engine/DepthWorld.ts           chambers, S-curve camera, crossfades, 3D orbit, particles, in-scene type
  engine/shaders.ts              layer + particle GLSL (fog, plate edges into fog, wave)
  engine/canvasArt.ts            in-scene type in Bricolage Grotesque, procedural fallback plates
  LayeredPhoto.tsx               pop-out portrait avatar from the photo layers
  styles2027.css                 overlay on src/styles/portfolio-theme.css (veils, windows, preloader)
src/components/, src/styles/     the original design system, reused unchanged
public/assets/2027/              generated layers (WebP, lg + sm), photo splits and manifest.json
scripts/nanobanana/              generator, keyer and scene spec
```
