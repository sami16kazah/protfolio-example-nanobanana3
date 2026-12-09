# Sami Kazah — 2027 layered portfolio (Three.js × Nano Banana 3)

Every section is a **pinned 3D scene** whose content is split into depth layers, set inside a world of image layers generated with Google's **Nano Banana 3** (`gemini-nano-banana-3`) and rendered with Three.js. The look is the original portfolio design system: TopBar, scroll ruler, SectionHeader, cards, chips, buttons, fonts and palette.

- **Content in depth:** a stage director turns scroll progress into a pose for every layer (position, depth, rotation, opacity), adds pointer parallax by depth, and drives the 3D camera from the same progress. Content and world move as one composition.
- **A different choreography per section:**
  - *Hero:* the copy splits into depth while the name and the orbiting tiles stay in the 3D scene.
  - *Experience:* the role card enters, responsibilities are dealt in like cards, then the shelforia system-flow pipeline builds node by node with live browser telemetry.
  - *Projects:* the first three projects marked *featured* in the dashboard play as a horizontal multilayer track (numeral, media, text, aligned chips). Every project from the dashboard then follows in an aligned grid, as a list on phones, and the camera trucks sideways with the track.
  - *Stack:* a 3D wheel of skill categories that rotates with scroll.
  - *Books:* 3D books that come forward in turn while their details slide in.
  - *Education:* milestones arrive from depth into a receding staircase, then the personal photos arc in as 2.5D layered cards.
  - *Contact:* the original form lands in depth, then holds still.
- **Left/right camera path:** chambers alternate sides, so the camera curves, looks and banks into each turn. Content enters and leaves on the side the camera turns from.
- **Your photos as layers:** Nano Banana 3 splits each photo into a person-free plate and a person mask, and the cut-out keeps the original photo pixels.

| Chamber | Section | Layers |
| --- | --- | --- |
| Hero | Sami Kazah | night above the clouds · floating data-centre platforms · microservice glass graph · data particles · orbiting tiles |
| Experience | cloudvibe GmbH | Frankfurt skyline at blue hour · glass server monoliths · light trails |
| Projects | shelforia, De Gastuin, TCP-ERP | system-blueprint atrium · floating product dashboards · connection lines |
| Stack | skills | motherboard city · floating processors · light shards |
| Books | publications | Damascene courtyard · manuscript pages · brass lanterns |
| Education | credentials & gallery | your own photo, split into plate and cut-out |
| Contact | contact & footer | sunrise over clouds · stone arch · warm mist |

The page supports EN / DE / AR (RTL), dedicated phone compositions, and reduced motion (scenes unpin into a calm stacked layout); the scenes still work without WebGL. Scrolling is inertial via [Lenis](https://github.com/darkroomengineering/lenis).

## Run it

```bash
npm install
npm run dev             # http://localhost:5173/  (the previous design: npm run dev:classic → /classic.html)
```

`npm run build` builds both pages into `dist/`: the 2027 design as `index.html` and the previous design as `classic.html`.

## Deploy (Vercel)

The 2027 design is the site's `index.html`, so Vercel (or any static host) serves it at `/`; `vercel.json` adds `/classic` for the previous design. No environment variables are needed: the Nano Banana 3 layers are pre-generated in `public/assets/2027/`, so never add your API key or other secrets to the Vercel project.

## Projects come from the dashboard

`scripts/sync-projects.mjs` reads the projects from the portfolio dashboard's public page (`PORTFOLIO_SOURCE_URL`, default `https://portfoilo-eta-ivory.vercel.app/`) and writes `src/design2027/data/projects.generated.ts`. It runs automatically before every build (`prebuild`), so each Vercel deploy picks up the current list, order and *featured* flags. If the dashboard can't be reached, the last synced list is kept. Run it by hand with `npm run sync:projects`.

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
index.html                       the 2027 design (home page); classic.html is the previous design
src/design2027/
  App2027.tsx                    TopBar, ruler, stages, footer; director → camera; Lenis; theme/locale
  stage/director.ts              scroll progress → layer poses, pointer parallax, camera state
  stage/Stage.tsx                <Stage> (pinned scene) and <Layer> (one depth layer) components
  stages/*.tsx                   the per-section scenes (experience, projects, skills, books, credentials, contact)
  Hero3D.tsx                     hero scene; the name and orbit live in the 3D world
  engine/DepthWorld.ts           chambers, S-curve camera with truck, crossfades, 3D orbit, particles, in-scene type
  engine/shaders.ts              layer + particle GLSL
  engine/canvasArt.ts            in-scene type in Bricolage Grotesque, procedural fallback plates
  orbitTiles.ts                  the original orbit tiles drawn to textures (lucide icons)
  LayeredPhoto.tsx               pop-out portrait avatar and 2.5D photo cards
  styles2027.css, stages.css     overlay on src/styles/portfolio-theme.css and the scene compositions
src/components/, src/styles/     the original design system, reused unchanged
public/assets/2027/              generated layers (WebP, lg + sm), photo splits and manifest.json
scripts/nanobanana/              generator, keyer and scene spec
```
