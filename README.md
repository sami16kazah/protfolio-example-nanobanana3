# Sami Kazah — 2027 layered portfolio (Three.js × Nano Banana 3)

Every section is a **pinned 3D scene** whose content is split into depth layers, set inside a world of image layers generated with Google's **Nano Banana 3** (`gemini-nano-banana-3`) and rendered with Three.js. The look is the original portfolio design system: TopBar, scroll ruler, SectionHeader, cards, chips, buttons, fonts and palette.

- **Built from its blueprint:** every scene has a second Nano Banana 3 image, a line drawing of exactly the same view. On arrival a scan front turns the drawing into the real scene (radially, sideways, upwards or by depth, depending on the scene).
- **X-ray lens and blueprint mode:** the pointer opens a lens that shows the blueprint through every layer. The *Blueprint* button (or the `X` key) switches the whole site.
- **Relief from depth maps:** Nano Banana 3 also draws a depth map per scene, and the shader uses it for per-pixel parallax, so flat plates have real depth.
- **Free-floating objects:** servers, databases, chips and connectors are cut from 3 × 3 object sheets. Each one has its own depth and clock, flies in separately and dodges the pointer.
- **Content in depth:** a stage director turns scroll progress into a pose for every layer (position, depth, rotation, opacity), adds pointer parallax by depth, and drives the 3D camera from the same progress. Content and world move as one composition.
- **A different choreography per section:**
  - *Hero:* the copy splits into depth while the name and the orbiting tiles stay in the 3D scene.
  - *Experience:* the role card enters, responsibilities are dealt in like cards, then make room for key facts and live browser telemetry.
  - *Architecture:* shelforia as four isometric platforms (client, core, AWS Frankfurt, backups). They drop in, explode apart, come into focus one by one and close again.
  - *Projects:* the first three projects marked *featured* in the dashboard play as a horizontal multilayer track (numeral, media, text, aligned chips). Every project from the dashboard then follows in an aligned grid, as a list on phones, and the camera trucks sideways with the track.
  - *Stack:* a 3D wheel of skill categories that rotates with scroll.
  - *Books:* 3D books that come forward in turn while their details slide in.
  - *Education:* milestones arrive from depth into a receding staircase, then the personal photos arc in as 2.5D layered cards, next to a wide lake scene extended from a real photo.
  - *Contact:* a ground station opens the uplink, then the original form lands in depth and holds still.
- **Left/right camera path:** chambers alternate sides, so the camera curves, looks and banks into each turn. Content enters and leaves on the side the camera turns from.
- **Your photos as layers:** Nano Banana 3 splits each photo into a person-free plate and a person mask, and the cut-out keeps the original photo pixels.

| Chamber | Section | What Nano Banana 3 made |
| --- | --- | --- |
| Hero | Sami Kazah | night above the clouds · data-centre platforms · nine infrastructure objects · data particles |
| Experience | cloudvibe GmbH | Frankfurt skyline at blue hour · glass server monoliths · light trails |
| Architecture | shelforia | data-centre silo · four matching isometric platforms |
| Projects | all dashboard projects | system-blueprint atrium · product dashboards · connection lines |
| Stack | skills | motherboard city · nine hardware objects · light shards |
| Books | publications | Damascene courtyard · manuscript pages · brass lanterns |
| Education | credentials & gallery | a personal photo, extended to a wide scene around the original pixels |
| Contact | contact & footer | satellite ground station · radio dish · signal waves |

Every chamber also has a blueprint twin and a depth map.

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

- `scripts/nanobanana/scenes.json` holds the art direction and every prompt: layers, blueprint twins (`twin`), depth maps (`relief`), object sheets (`atlas`), platforms (`slabs`) and photo handling (`fromPhoto`, `outpaint`).
- Images run as a small job graph: backgrounds first, then everything that uses them as a reference, several at a time.
- Cut-outs are rendered on a flat green or magenta key and keyed by `nanobanana.py`; object sheets are split into single sprites. Light layers are rendered on black and added.
- Photos: the person always keeps the **original pixels**. The model only supplies the mask, the person-free background and the extension of the scene.
- Raw outputs are cached in `.nanobanana/raw/` (git-ignored), so `process` never costs API calls. `generate --only hero/twin,contact --force` redoes single images.
- Images are generated at 1K to keep cost low (`"imageSize"`). Requires Python 3.9+ with Pillow and numpy.

## Code map

```
index.html                       the 2027 design (home page); classic.html is the previous design
src/design2027/
  App2027.tsx                    TopBar, ruler, stages, footer; director → camera; Lenis; theme/locale
  stage/director.ts              scroll progress → layer poses, pointer parallax, camera state
  stage/Stage.tsx                <Stage> (pinned scene) and <Layer> (one depth layer) components
  stages/*.tsx                   the per-section scenes (experience, architecture, projects, skills, books, credentials, contact)
  Hero3D.tsx                     hero scene; the name and orbit live in the 3D world
  engine/DepthWorld.ts           chambers, camera, build waves, x-ray lens, relief, floating objects, 3D orbit, in-scene type
  engine/shaders.ts              layer + particle GLSL
  engine/canvasArt.ts            in-scene type in Bricolage Grotesque, procedural fallback plates
  orbitTiles.ts                  the original orbit tiles drawn to textures (lucide icons)
  LayeredPhoto.tsx               pop-out portrait avatar and 2.5D photo cards
  styles2027.css, stages.css     overlay on src/styles/portfolio-theme.css and the scene compositions
src/components/, src/styles/     the original design system, reused unchanged
public/assets/2027/              generated layers (WebP, lg + sm), photo splits and manifest.json
scripts/nanobanana/              generator, keyer and scene spec
```
