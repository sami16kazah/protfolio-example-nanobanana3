# Sami Kazah — portfolio in one continuous shot (Three.js × Nano Banana 3)

The whole site is **a single camera move**. It starts in orbit above Europe and dives through seven pictures, each one hanging inside the one before it:

**orbit → Frankfurt at sunrise → a data-centre hall → a studio at night → a circuit board → a library → a lake** … and for the contact form the camera pulls all the way back out, to an orbit where the sun has come up.

There are no cuts and no cross-fades between sections. By the time you reach the lake, the picture is magnified about 2,600 times.

| Picture | Section | What happens there |
| --- | --- | --- |
| Orbit | Sami Kazah | The name rises from behind the planet; the capability tiles really are in orbit |
| Frankfurt | Experience | Dark type set straight onto the morning sky |
| Data-centre hall | Architecture | shelforia hangs in the aisle and is leafed through, layer by layer |
| Studio | Projects | Projects play on the wall display itself, then all of them are hung in a grid |
| Circuit board | Stack | Every skill is a chip, placed by a pick-and-place machine; one row at a time gets power |
| Library | Books | Three books, picked up one after another |
| Lake | Education | A real photo; the certificate is paper, the gallery is a set of prints |
| Orbit again | Contact | The original form, with the sunrise behind it |

## How it works

- **A picture inside a picture, seven times.** The chain is generated from the inside out. The innermost picture is a real photograph. It is placed on an empty canvas, Nano Banana 3 (`gemini-nano-banana-3`) paints a room around it, that room is placed on the next canvas, and so on up to orbit. Every picture sits at a known rectangle, its *portal*.
- **One number drives everything.** The camera's position `u` runs from 0 to 6: `u = 2` shows picture 2 edge to edge, `u = 2.5` is halfway (in magnification) into its portal. Scale is exponential, so the speed feels constant.
- **Real depth.** Nano Banana 3 also draws a depth map per picture. While the camera dives, the shader pushes near pixels outwards faster than far ones; only the plane of the portal stands still, so the next picture always fits its frame exactly. Foreground objects are separate cut-outs that fly past the camera.
- **The text is part of the shot.** Each section's content is a sheet that hangs in its picture. It arrives with the picture and is flown through before the camera reaches the next frame. While you read, it holds still.
- **Blueprint mode.** The *Blueprint* button (or the `X` key) redraws the whole site as a technical drawing, live in the shader. The pointer becomes a lens onto the finished picture.
- **Your own photo stays your own.** The lake photo is extended to the left by the model, but the person is always made of the original pixels.
- **It keeps its pace.** The engine draws no more pixels than the pictures hold, watches the real frame rate, and gives slower graphics chips fewer pixels instead of fewer frames.
- **Navigation is a camera move too.** A menu link travels straight to its picture, however many lie in between.

EN / DE / AR (right to left), its own arrangement for phones, and a calm page without camera movement for visitors who prefer reduced motion or have no WebGL. The design system (type, colours, buttons, top bar, scroll ruler, footer) is the original portfolio's.

## Run it

```bash
npm install
npm run dev             # http://localhost:5173/  (the previous design: npm run dev:classic → /classic.html)
```

`npm run build` builds both pages into `dist/`: the 2027 design as `index.html` and the previous design as `classic.html`.

## Deploy (Vercel)

The 2027 design is the site's `index.html`, so Vercel (or any static host) serves it at `/`; `vercel.json` adds `/classic` for the previous design. No environment variables are needed: the Nano Banana 3 pictures are pre-generated in `public/assets/2027/`, so never add your API key or other secrets to the Vercel project.

## Projects come from the dashboard

`scripts/sync-projects.mjs` reads the projects from the portfolio dashboard's public page (`PORTFOLIO_SOURCE_URL`, default `https://portfoilo-eta-ivory.vercel.app/`) and writes `src/design2027/data/projects.generated.ts`. It runs automatically before every build (`prebuild`), so each Vercel deploy picks up the current list, order and *featured* flags. If the dashboard can't be reached, the last synced list is kept. Run it by hand with `npm run sync:projects`.

## Regenerate the pictures with Nano Banana 3

The generated pictures are already committed in `public/assets/2027/`. To regenerate them you need a Gemini API key on a project **with billing enabled**, because image models have no free-tier quota.

```bash
echo "GEMINI_API_KEY=your_key" > .env.local   # git-ignored
npm run layers                                 # both generators below, missing images only
```

- `scripts/nanobanana/nanobanana.py` + `scenes.json`: the photo work (a person-free background, a mask over the original pixels, the lake extended to a wide picture) and shelforia's four isometric platforms.
- `scripts/nanobanana/journey.py` + `journey.json`: the zoom chain with every prompt and portal, one depth map per picture, and the foreground cut-outs.
- Changing one picture means repainting the ones around it: `journey.py generate --only city,orbit --force`.
- Raw outputs are cached in `.nanobanana/` (git-ignored), so `process` never costs API calls. Images are generated at 1K to keep the cost low. Requires Python 3.9+ with Pillow and numpy.

## Code map

```
index.html                       the 2027 design (home page); classic.html is the previous design
src/design2027/
  App2027.tsx                    top bar, ruler, stages, footer; connects scroll, director and camera
  engine/Journey.ts              the camera move: nested pictures, foregrounds, name, orbit, labels, blueprint
  engine/journeyShaders.ts       picture, foreground, name, dust and final-pass GLSL
  engine/canvasArt.ts            the name as a texture in Bricolage Grotesque
  stage/director.ts              scroll → camera position and layer poses; moves the text sheets with the camera
  stage/Stage.tsx                <Stage> (one section in one picture), <Layer>, <Callout> (label pinned to a picture)
  stages/*.tsx                   the eight sections
  stages.css, styles2027.css     the sections' layouts (desktop, low screens, phones, reduced motion) and the page frame
  orbitTiles.ts, LayeredPhoto.tsx, ZoomMeter.tsx
src/components/, src/styles/     the original design system, reused
public/assets/2027/              generated pictures (WebP, three sizes), depth maps, cut-outs, photo splits
scripts/nanobanana/              generators, prompts and geometry
```
