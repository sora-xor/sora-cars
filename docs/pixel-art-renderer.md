# SORA CARS — pixel-art race renderer

Status (final build, 2026-09-26): design approved by the user on 2026-09-25. Implemented, and the default race picture since 2026-09-26 (Pixel finish on) in Arcade and Tokyo, after two refine rounds. The user has not yet reviewed the result. Nothing here claims a cutscene match. The review pack for the user is `output/browser/pixel-art/review/index.md`. The build as it stands, the decisions taken and the open ones are in [Final build](#final-build-2026-09-26); remaining gaps are in [Known limitations](#known-limitations-all-stages).

## Using it

**Picture settings and routes.**

| Route | What draws the race |
|---|---|
| Pixel finish **on** (Settings → Picture; the default), or `?picture=pixel` | The pixel-art renderer. `#race-canvas` has `data-render-style="pixel-art"`. |
| Pixel finish **off**, or `?picture=clean` | The clean cinematic render at display resolution (`data-render-style="cinematic"`). |
| `?render=regions` | The earlier display-resolution region grouping (`grouped-pixels`). |
| `?render=grouped` | Region grouping plus analytic light planes (`grouped-pixels`). |
| `?render=cinematic` | The legacy 2×2 pixelation inside the cinematic pass (`cinematic`). |

- The `?picture` override lasts for one page visit and never changes the saved choice. The `sora-cars:pixel-finish:v1` storage key is unchanged.
- The comparison routes only take effect while Pixel finish is on. With it off, every route is clean.
- Both Arcade and Tokyo use the same pass; the HUD, chapter titles, corner cue and countdown are drawn afterwards at display resolution in every mode.

**Debug switches** (URL, read once at load):
- `?pixelDebug=<view>` shows an intermediate buffer: `scene`, `resolve`, `grade`, `index`, `ramp`, `depth`, `normal`, `coverage`, `offset`, `peak`, `lut`, `marks`, `wet`, `reflect`, `held`, `cars`, `ground`, `foliage` (`final` is the normal image; `cars` is the car mask, see [car definition](#implementation-notes-car-definition); `ground` is the ground stage's lit fraction and dashes, see [ground and lamp reflections](#implementation-notes-ground-and-lamp-reflections); `foliage` shows canopy cells in green and oil-slick cells in red, see [refine round 1](#implementation-notes-refine-round-1)).
- `?pixelDebug=gi` shows the indirect HDR light added this frame. With `window.__soraPixelArt.configure({ giBounce: 0 })` this view is black.
- `?pixelUpscale=nearest` makes the canvas one colour per art cell, for colour counts and grid checks. It is palette-exact only with `?pixelPalette=lock`.
- `?pixelPalette=lock` restores the 128-colour palette over the whole image, with the cleanup, temporal accumulation and band offset that went with it (the build until refine round 4; see [the fourth pass](#implementation-notes-refine-round-4-2026-10-29)).
- `?pixelLinework=off` or `?pixelLinework=lines,glints,glow,cleanup,foliage` selects linework stages; `?pixelSurfaces=off` or `?pixelSurfaces=field,wet,temporal` selects the surface stages; `?pixelCars=off` or `?pixelCars=mask,band,paint,lines` selects the car stages; `?pixelGround=off` or `?pixelGround=dashes,flecks,columns,dry,glints,oil` selects the ground stage's parts. `off` reproduces the frame of the earlier stage exactly (A/B captures).

**Runtime handle** (`window.__soraPixelArt`, the most recently created race world): `setDebugView(view)`, `debugView()`, `views`, `configure({...})` (every `PixelArtOptions` field, live), `options()`, `stageNames()`, `grid()`, `resetHistory()`, `moverBounds()`.

**Tools.**
- `node tmp/pixel-art/capture.mjs --help`: page, canvas, world and zoom captures plus timing (`steps.wallMs` is the reliable frame time; see [Integration notes](#integration-notes-overlays-tests-and-performance)).
- `node tmp/pixel-art/review-sheets.mjs --out <dir> <frame.png> ...`: each frame beside `garage-wide-v2.png` and `harbor-wide-v2.png` at the same height, plus 4× crops of the player car beside cutscene car crops that cover the same number of art cells.
- `node tmp/pixel-art/compare.mjs <dirA> <dirB>`: A/B numbers between two capture runs.
- `node tmp/pixel-art/mood-capture.mjs --out <dir> --size 1920x1080 --query picture=pixel --scenes arcade0,arcade1,arcade2,tokyo:0:0.02,tokyo:0.5:0.4,tokyo:1:0.72`: one frame per Arcade mood, and Tokyo at a forced chapter time (`tokyo:<dawn>:<lap fraction>`). This is a render harness: the car is moved to the lap position without the simulation. The renderer treats that jump as fast camera motion, and frames that repeat a tick keep it, so near walls show the at-speed look.
- `node tmp/pixel-art/motion/clip.mjs --mode arcade|street [--track n] --out <dir> --tag <name> --frames 300 [--clean] [--press 'ArrowLeft@20,-ArrowLeft@30']`: the production frame loop on a synthetic 60 Hz clock, one art-resolution PNG per frame (see [refine round 1](#implementation-notes-refine-round-1)).
- `node scripts/build-pixel-palette.mjs`: regenerates `palette.generated.json` from the cutscene PNGs; `tests/pixel-art-palette.test.ts` fails when a cutscene PNG changes.

## Final build (2026-09-26)

This section describes the renderer as built after refine round 2. The later sections keep the design and each stage's implementation notes, for history.

### Pipeline as built

```
scene (HDR, MSAA 4, S × art grid, depth texture)
  ─► resolve ─► normals ─► carMask ─► surface ─► reflect ─► gi     (art resolution, HDR)
  ─► grade (the one tone map) ─► carPaint ─► accumulate ─► quantize ─► temporal
  ─► lines ─► carLines ─► glints ─► glow ─► cleanup ─► foliage ─► sparkle
  ─► sharp-bilinear upscale to the backing canvas ─► 2D overlays on the art grid ─► crisp HUD
```

`window.__soraPixelArt.stageNames()` returns exactly this order: `resolve, normals, carMask, surface, reflect, gi, grade, carPaint, accumulate, quantize, temporal, lines, carLines, glints, glow, cleanup, foliage, sparkle`. The debug view and the upscale follow.

| Stage | Code | What it does | Switch |
|---|---|---|---|
| resolve | `stages.ts` | One colour per art cell from its S × S samples. The nearest depth layer owns the cell. Also writes the peak sample luminance, coverage and linear depth. | none |
| normals | `stages.ts` | Normals reconstructed from art-resolution depth. | none |
| carMask | `cars.ts` | Per cell: car id, body or glass, and lamp, plate and cabin zones (two draws). | `?pixelCars` |
| surface | `surfaces.ts` | Stable anchors (world point, sky direction or car-local point); the band-offset field; ground dashes (world rows at rest, screen rows at speed); lamp-lit fraction; canopy flags; oil cells. | `?pixelSurfaces=field`, `?pixelGround` |
| reflect | `surfaces.ts` | Two draws: a screen-space reflection trace, then the HDR composite. The composite adds wet-ground reflections, analytic street-lamp columns and lamp-pool flecks over a violet floor, and applies moving-cell smoothing and the wall motion filter. | `?pixelSurfaces=wet`, `?pixelGround` |
| gi | `gi.ts`, `gi-radiance.ts`, `gi-composite.ts` | At night, the resolve’s peak sample luminance preserves small emitters through five radiance levels. The 1/4 gather lights sills and reveals. The 1/32 gather spreads the emitter’s colour across nearby surfaces, weighted by source depth, receiver normal and diffuse texture. Its reach is capped at 15% of view height and 6.5 m. Full daylight skips the pyramid. The composite applies the blue-violet ambient fill and the grade. | `giBounce` (0.75), `giAmbient` (0.8) |
| grade | `stages.ts` | The single tone map, then the OKLab hue drive (indigo/violet shadows, amber/cream highlights), with chroma kept on car paint and sky. | none |
| carPaint | `cars.ts` | Flat paint bands, red held on the crimson ramp, navy glass. Distant cars become two livery tones, chosen in an 8 × 1 car-tone pass. | `?pixelCars=paint` |
| quantize | `stages.ts` | Band offset, then an OKLab nearest-colour LUT to the 128-colour cutscene palette. | none |
| temporal | `surfaces.ts` | Reprojected hold of last frame's palette entry (world, sky and car-local anchors; screen space for screen-row dashes), plus glint and canopy history bits. | `?pixelSurfaces=temporal` |
| lines | `linework.ts` | Selective dark outlines and creases. World rims are off by default. | `?pixelLinework=lines` |
| carLines | `cars.ts` | Car silhouette lines, continuous lit rims and panel edges, lamp blocks with bezels, the plate. | `?pixelCars=lines` |
| glints | `linework.ts` | Single cream or amber cells. Car bodies, canopy, lamp blocks and plates are skipped. | `?pixelLinework=glints` |
| glow | `linework.ts` | Emitter cores and colour-ramped halos (three draws), plus analytic street-lamp heads with a 32 × 1 visibility pass. | `?pixelLinework=glow` |
| cleanup | `linework.ts` | Orphan cells take the local majority; ink gaps are connected and lone ink dropped. | `?pixelLinework=cleanup` |
| foliage | `linework.ts` | Canopy hole filling, calmer interiors, leaf glints on the lit silhouette. | `?pixelLinework=foliage` |
| sparkle | `surfaces.ts` | Wet sparkles, rain splashes, key-light glints and oil slicks, drawn as palette entries. | `?pixelSurfaces=wet`, `?pixelGround=glints,oil` |

**Other parts.**
- The pass is `createPixelArtPass` (`pass.ts`). It has the same contract as `CinematicPass.render`, and `RaceWorld` (`world.ts`) calls it whenever Pixel finish is on and no comparison route is chosen.
- The grid helper is `grid.ts`. The palette is `palette.ts` and `palette.generated.json`. The 2D overlay rules are in `overlay.ts`.

**Per-frame inputs from `world.ts`.**
- `setWetness`, `setGroundEmitters` (the 16 nearest street-lamp lenses), `setGroundAmbient`, `setHazards` (at most 8 oil slicks), `setMoverColour`.
- Registered once: `setMovers` (the fleet) and `setPoolLights` (the lamp, shop and headlight spots).
- `resetHistory` on a course change or seek.

**Pixel mode only, elsewhere.**
- `road-finish.ts` caps spot and area-light specular on the road (`setSpotSpecularLimit` 0.12).
- The painted sky (`src/poc/painted-sky.ts`) carries the moods, popcorn clouds and harbour shore for both pictures.

**Resources.** All render targets are allocated once per grid size and disposed with the pass. Per-frame CPU work writes into preallocated arrays: lamp heads, taillights, car boxes, hazards. There is no per-frame allocation.

### Decisions taken

1. **Look (user, 2026-09-25).**
   - A visible art grid of about 560 × 315.
   - A palette of at most 128 colours from the cutscenes, with hue-shifted ramps.
   - Violet dusk, amber lamps and wet roads.
   - A crisp HUD.
   - See [Goal and user decisions](#goal-and-user-decisions).
2. **Per-track Arcade moods (user-approved).** Each Arcade track has its own cutscene mood:
   - 0 Midnight Circuit: Hakone night (radio-wide, beat-blackout).
   - 1 Harbor Run: Yokohama harbour night (harbor-wide).
   - 2 Sakura Pass: Nikko sunrise (sunrise-wide).
   - Tokyo keeps its five-chapter night → dusk → dawn progression.
   - The mood table is in [sky, moods and the lighting source](#implementation-notes-sky-moods-and-the-lighting-source).
3. **"Whatever looks cooler is better" (user rule for small visual choices).** The following were chosen by comparing renders on review sheets, not approved one by one:
   - **Rail rims: off.** Settings: `rimBeadKeep` 0, `rimBeadCells` 3, `rimThinCells` 8; `creaseBeadKeep` stays 0.7.
     - Beaded rims (keep 0.85 and 0.5) and "continuous" rims (`rimThinCells` 4, 8 and 12) were rendered on Nikko, Hakone, Harbor and Tokyo dusk/dawn frames and on 60 Hz clips.
     - Every variant put dotted cells on stair-stepped rails.
     - Without rims the lighting draws a lit rail as one solid bar, as garage-wide's railing is drawn.
     - Car rims are separate and stay continuous (`carRimKeep` 1).
     - The generic glint stage still strings gold glints along sunlit rails in Nikko (see [Known limitations](#known-limitations-all-stages)).
   - **Street-lamp heads:** drawn analytically, as flat cream ovals with an amber rim and a warm halo ramp.
   - **The road at speed:** screen-row dashes that hold still, rather than world detail that boils. There are no OutRun-style bands sweeping toward the camera; the cutscenes have none.
   - **Harbour night sky:** a far shore, container cranes and a water band (painted sky, harbour mood only).
   - **Walls at speed:** the wall motion filter is on (2 frames). This is open decision 1 below.
   - **Minimap:** a dark keyline and dot rings (content unchanged).

### Open decisions

1. **Wall motion filter (needs the user).** Settings: `wallMotionFilter` 2, `wallMotionStart` 2 cells per frame.
   - The filter averages fast near walls over two frames of their own motion. That stops the 30 Hz wagon-wheel strobe: wall A-B-A at Hakone 259 km/h is 7.7% without it and 5.2% with it (clean 4.1%).
   - It also smears facades and roadside boards at speed. The SORA board's emblem, the windows and a drainpipe are lost (`output/browser/pixel-art/review/sheets/facades-at-speed-4x.png`).
   - Both critiques prefer crisp walls (0), or an edge-preserving filter, which is not built.
   - Try it live: `window.__soraPixelArt.configure({ wallMotionFilter: 0 })` (or 1).
2. **Palette regeneration (lead).** Regenerate the palette with the v3/v4 cutscenes, and add darker livery steps. `tests/pixel-art-palette.test.ts` (provenance) fails until then, because those cutscenes are newer than the palette.
3. **Harbour identity and night value (lead).** The renderer alone cannot bring Harbor Run's frame p90 near harbor-wide's (0.22-0.29 against 0.52). That needs scenery: lit windows, harbour props, crane geometry.
4. **Forward-motion cue (user).** Bands or re-rolls sweeping toward the camera at speed. Not implemented, because the cutscenes have none.
5. **Oil-slick streak colour (user).** It is lavender under the night moon; the cutscenes have no oil reference.

### Performance (final)

Figures are median `steps.wallMs` from `tmp/pixel-art/capture.mjs` (`--timing-steps 150`): simulation, full render, GPU completion and a 1-px readback, serialized, while driving.
- Clean and pixel runs alternated: three rounds at every size, plus two more at 1920 × 1080 and 960 × 600, with the order swapped each round.
- M4 Max shared with other work; the 1-minute load average was 7-12 at the start of each run.
- Runs and reports: `output/browser/pixel-art/review/perf/` (`summary.json`, `runs.log`).

| Viewport | Mode | Backing | Clean runs (ms) | Pixel runs (ms) | Clean median | Pixel median | Pixel / clean |
|---|---|---|---|---|---|---|---|
| 1920 × 1080 | Arcade | 1920 × 1080 | 31.4, 30.9, 36.1, 46.3, 37.9 | 27.0, 31.8, 33.2, 33.7, 31.4 | 36.1 ms | 31.8 ms | 0.88 |
| 1920 × 1080 | Tokyo | 1920 × 1080 | 31.3, 32.7, 32.8, 31.5, 36.6 | 27.1, 31.8, 28.1, 28.3, 29.2 | 32.7 ms | 28.3 ms | 0.87 |
| 960 × 600 | Arcade | 960 × 640 | 23.6, 23.3, 25.9, 23.4, 23.8 | 23.6, 25.3, 26.3, 24.4, 26.7 | 23.6 ms | 25.3 ms | 1.07 |
| 960 × 600 | Tokyo | 960 × 600 | 25.0, 23.9, 28.1, 27.8, 23.8 | 23.7, 23.4, 23.8, 23.6, 26.2 | 25.0 ms | 23.7 ms | 0.95 |
| 390 × 844 | Arcade | 391 × 844 | 19.4, 20.7, 23.9 | 19.0, 19.5, 21.2 | 20.7 ms | 19.5 ms | 0.94 |
| 390 × 844 | Tokyo | 390 × 844 | 23.6, 23.4, 21.6 | 22.9, 22.4, 22.7 | 23.4 ms | 22.7 ms | 0.97 |
| 844 × 390 | Arcade | 844 × 640 | 23.6, 23.5, 22.7 | 23.6, 24.5, 23.2 | 23.5 ms | 23.6 ms | 1.00 |
| 844 × 390 | Tokyo | 1169 × 540 | 24.2, 24.7, 25.2 | 23.9, 25.8, 25.8 | 24.7 ms | 25.8 ms | 1.04 |

- **1080p.** Pixel art is 12-13% faster than clean. The scene renders at 1680 × 945, with no GTAO, bloom or composer.
- **Earlier clean figures.** Clean measured 41-48 ms at 1080p in earlier stages under heavier host load; it is the more load-sensitive of the two. Compare the ratios, not absolute times across sessions.
- **960 × 600 Arcade (watch item).** Pixel's median is 1.7 ms (7%) above clean. The runs overlap (pixel 23.6-26.7, clean 23.3-25.9 ms).
  - At this size the scene target is about the backing size (S = 2), so the pass saves no pixels, and its ~20 art-resolution draws cost about what the composer does.
  - The integration stage measured 22.3 against 28.1 ms here, before the car, ground and refine stages. A frozen-frame throughput A/B would show whether those stages cost more at small grids.
- **Phone-sized viewports:** equal within noise (0.94-1.04). They ran on the desktop GPU, so real phones are unmeasured.
- **Draw calls:** pixel is 4-12 above clean (for example 718 → 722 in Arcade and 2004 → 2013 in Tokyo at 1080p).
- **Errors:** 0 console, page and GL errors in all 26 capture runs.

### Verification (final, 2026-09-26)

- `npx tsc --noEmit` passes.
- `npx tsx --test tests/pixel-art-*.test.ts`: 48 of 49 pass. The failure is the palette provenance test: the v3/v4 cutscene PNGs are newer than `palette.generated.json` (open decision 2).
- `npm test`: 416 of 431 pass. Fourteen failures come from the sibling native checkout: `ERR_IROHA_NATIVE_BINDING`, or "Native build source state does not match provenance" (address codec, inventory, music market, wagers, forfeits, native proof process). The fifteenth is the same palette provenance test. Rendering is not involved in any of them.
- Browser tests:
  - `node scripts/test-renderer-3d.mjs` passes: six cameras, HUD, native state, hazards, resources, reduced motion.
  - `node scripts/test-cinematic-runtime.mjs` passes.
  - `node scripts/test-steering-direction.mjs` passes 73 checks.
  - `node scripts/test-street-practice.mjs` passes 33 checks.
  - `node scripts/test-speed-feel.mjs` passes when run alone: 61 ticks in 2.02 s, distance / expected 1.008, rendered / distance 0.962. Its first run, alongside captures and `npm test` under a host load of 20-80, failed only the real-time check that the simulation keeps 30 Hz over 2 s of wall time.
- `npm run build` passes, with the existing chunk-size warning.
- **Palette.** The six final pixel frames checked (the four 2500 ms frames, plus Tokyo dusk and dawn) are palette-exact at cell centres: 88-108 colours per frame, with 0 off-palette cells.
- **Errors.** All captures, the 22 motion runs and the perf runs had 0 console, page and GL errors.
- **Review pack:** `output/browser/pixel-art/review/index.md`, which lists every file with a caption.
  - `frames/`: pixel and clean at 1920 × 1080 for Arcade 0/1/2 and Tokyo night, at 2500 ms and at 800 ms after GO.
  - `moods/`: the three Arcade moods and all five Tokyo chapters, pixel and clean.
  - `sheets/`: side-by-side sheets with the cutscenes at equal art-cell density, and 4× car, lamp, ground, sky and facade crops.
  - `motion/final/`: eleven 5-second, 60 fps clips of the production loop — pixel, quarter speed, clean, and pixel over clean.
  - `perf/`.

## Goal and user decisions

The race should look like the cutscene illustrations in `public/assets/story/angles/` and `beats/`. The user calls the target "ironic retro": very nice, detailed 3D graphics underneath, with a final frame that reads as **hand-drawn pixel art**. The user asked for a custom renderer rather than texture hacks, sprites or a smear filter.

The user decided the following on 2026-09-25:

1. **Art grid:** a visible grid matching the cutscenes, about 560×315 art pixels. The short side of the view is 315 art pixels and the grid scales with the window.
2. **Palette:** limited to about 96–128 colours taken from the cutscene art, with hue-shifted ramps (shadows toward indigo/violet, highlights toward amber/cream). Car liveries must stay recognisable.
3. **Lighting:** race lighting changes to the cutscene mood: saturated violet dusk sky, warm amber practical lamps and wet reflective roads.
4. **HUD:** stays crisp and modern, drawn after the pixel image at display resolution.

Later, the user approved a separate cutscene mood for each Arcade track (Tokyo keeps its chapter progression), and set the rule for small visual choices: "whatever looks cooler is better". See [Decisions taken](#decisions-taken).

These earlier rules still apply:
- The scene stays a real, high-detail 3D scene. No sprites, billboards or cutscene planes.
- No authored brush, mark or grain textures on surfaces. The look must come from renderer algorithms. A palette extracted from the cutscene art counts as renderer data.
- No Kuwahara, oil-paint or region-smear finish.
- Native simulation, input and race arithmetic are untouched.
- `?picture=clean` stays available as the unfiltered source view.

The previous display-resolution region-grouping "Pixel finish" (`src/poc/pixel-cluster-pass.ts`) had no visible grid and cost about 45 ms per frame. It is no longer the default, but stays reachable through a comparison route.

## Measured target style

The analysis workflow on 2026-09-25 measured all 68 cutscene PNGs. The full spec lives in that run's output; this is the summary.

- **Grid:** about 3.0 source pixels per art pixel in the 1672×941 PNGs, giving roughly a 557×314 art grid. Every mark is one art cell with a hard edge. Foreground cells are sometimes coarser (1.6–2×).
- **Ramps:** 4–7 hard bands per material, never a smooth gradient. Hue rotates with lightness: L<0.2 is around h285–305 (indigo), L>0.8 is around h60–95 (amber/cream). Shadows are never grey. Whites are beige-peach under lamps and lavender at night. Red is the only strongly saturated paint.
- **No ordered or checker dithering anywhere.** The measured checker index is ≤0.36%. Band boundaries break up in four ways: ragged interlocking clusters of 1–4 cells; horizontal dashes 1 cell tall and 2–10 cells long (sky strata, water, wet ground, paint reflections); sparse single-cell speckle; and mottle of 3–4 close tones.
- **Outlines:** selective and colour-aware, one cell wide. A dark line is the fill colour with L×0.56, C×0.6 and hue rotated about −10° toward violet. Near-black appears only where the fill is already dark. Silhouettes facing a light get a 1-cell bright rim instead: L×1.8, C×1.8, hue +14° toward amber (lavender where the silhouette faces the sky or a window). Far terrain and skyline have no outline. Interior lines are sparse: panel gaps, creases, stripe edges.
- **Glints:** single cells of cream or amber (`#fdd176`, `#fee59a`, `#fdf5d5`), chains of beads along lit edges, and 1-cell horizontal highlight streaks. Speculars are never soft lobes.
- **Glow:** small, colour-ramped and speckled rings of 2–8 cells that pass through mauve and plum, never grey. There is no wide bloom.
- **Wet ground:** a 3–4 tone violet-brown/indigo mottle. Each light casts a vertical column of stacked horizontal dashes, with sparse sparkles.
- **Sky:** posterized bands of constant high chroma (indigo → violet → magenta → vermilion), broken by horizontally elongated cloud clusters. Stars are single cells.

## Architecture

This is the approved design of 2026-09-25. The build as it stands, with the car, ground and foliage stages added since, is in [Pipeline as built](#pipeline-as-built).

The code is new, under `src/game/three/pixel-art/`, and exposes a pass with the same contract as `CinematicPass.render(scene, camera, outW, outH, time)`. `RaceWorld` dispatches to it when Pixel finish is on and no comparison route is selected.

```
scene (HDR, MSAA4, S×art res) ─► cell resolve (S×S → 1, depth-aware) ─► wet-ground SSR composite (art res, HDR)
  ─► grade + tone map (OKLab hue drive) ─► ramp/palette quantize (stable band offsets, temporal hysteresis)
  ─► outlines / rims ─► glints ─► cell glow ─► orphan cleanup ─► sharp-bilinear upscale to the backing canvas
  ─► (2D) crisp HUD
```

### Grid sizing (a pure, unit-tested helper)
- Short side: `artShort = min(315, floor(backingShort / 2))`. Long side: `artLong = round(artShort × aspect)`.
- Scene supersample: `S = clamp(round(backingShort / artShort), 2, 3)`. The scene target is `artW·S × artH·S`, HalfFloat RGBA, MSAA min(4, max), with a resolved depth texture. At 1080p that is 1680×945. MSAA keeps alpha-to-coverage foliage working.
- Output: a sharp-bilinear upscale to exactly the backing size (`outW×outH`), so the 2D blit stays 1:1 and the existing tests hold (WebGL canvas dims = backing dims). Sharp-bilinear blends only across the one backing pixel at each cell border, so non-integer scales (for example 3.43) give no uneven 3/4-pixel columns.

### Cell resolve (S×S → 1)
For each art cell, read the S×S depth and colour samples and take the minimum linear depth. The foreground set is the samples within a relative depth tolerance of that minimum. If the foreground set covers at least ⌈S²/3⌉ samples, the cell's colour is the mean of those samples; otherwise it is the mean of the remaining samples. This means a silhouette gets exactly one owner and colours never blend across a depth edge. The resolve also writes: linear depth for the chosen set, the maximum sample luminance (a glint candidate), and coverage. Normals are reconstructed from art-resolution depth, using the smaller one-sided difference.

### Grade, tone map and quantize
- There is exactly one tone map. It uses the pipeline's own choice; Neutral was closest to the cutscene ambers in the lighting study.
- Grade in OKLab: rotate hue toward the target hue for that lightness, weighted by an amount that grows toward the dark and light extremes. Enforce a minimum shadow chroma toward indigo so shadows are never grey. Boost warmth in the highlights.
- Band offset: before quantizing, add a small value offset of ±½ band so band edges interlock. The offset field must be stable under camera motion. On surfaces it is anchored in world space, reconstructed from depth; the feature size adapts to distance so a feature is about 1–4 cells, with horizontal dashes about 3:1. On the sky it is anchored to the view direction. There is no Bayer or checker dithering.
- Palette: an OKLab nearest-colour 3D LUT built once on the GPU from the palette (`palette.generated.json`). It is organised as ramps; the weights keep value structure.
- Temporal hysteresis: reproject each cell into the previous frame using depth and the previous view-projection. Keep the previous palette entry while it stays within a margin of the current best match. This suppresses flicker at band boundaries.

### Lines, glints, glow and cleanup (art resolution)
- **Silhouette outline:** on the nearer side of a depth discontinuity, draw the dark-line colour derived from that cell's own palette colour, then snap it back to the palette.
- **Lit rim:** where the silhouette normal faces the key or a practical light, or a top edge faces the sky, draw the bright rim colour instead. Beading comes from a stable hash along the edge.
- **Interior creases:** from normal discontinuities, drawn sparingly. Every line fades out beyond about 90–140 m.
- **Glints:** the cell's maximum luminance compared with its mean and its neighbours, then 3×3 non-maximum suppression and a threshold. Survivors become single cream or amber cells.
- **Glow:** emitter cells (very bright) grow rings of up to 8 cells, quantised through the glow ramps with stable speckle. This replaces bloom in this mode.
- **Cleanup:** an isolated single cell that is not a glint, line or emitter takes its neighbours' majority colour.

### Wet ground
For upward-facing cells, march a screen-space reflection at art resolution over the art HDR buffer. Stretch the result vertically and mask it with stable horizontal dashes. Strength follows weather wetness, with a damp dusk baseline, and a world-anchored puddle field. Add sparse sparkles.

### Integration
- Settings: the `getPixelFinish()`/`setPixelFinish()` v1 key is unchanged; Pixel finish ON selects this renderer. `?picture=clean` gives the clean cinematic view. Comparison routes: `?render=regions` (old region grouping), `?render=grouped` (grouping plus light planes) and `?render=cinematic` (legacy 2×2). `canvas.dataset.renderStyle = 'pixel-art'`.
- 2D overlays in pixel mode: rain, petals, dust and speed lines snap to the art cell grid and use palette colours. HUD, titles and countdown stay crisp. The race `.paper-grain` overlay is hidden in pixel mode. (Implemented; see [Integration notes](#integration-notes-overlays-tests-and-performance).)
- Performance: no regression against clean mode. Measure with `tmp/pixel-art/capture.mjs`.

## Verification
- `node tmp/pixel-art/capture.mjs --out output/browser/pixel-art/<run> --modes arcade,street --sizes 1920x1080,960x600 --query picture=pixel --drive-ms 2500 --frames 4 --zoom 0.35,0.55,0.3,0.3,4` produces page, canvas, world and zoom layers plus `report.json`.
- `node tmp/pixel-art/compare.mjs <dirA> <dirB>` gives A/B numbers.
- Judge the style by looking at captures next to `garage-wide-v2.png`, `harbor-wide-v2.png` and `radio-wide-v2.png`. Tests passing is not visual acceptance.

## Implementation notes: linework

Code: `src/game/three/pixel-art/linework.ts`, created by `createPixelArtPass` and appended after `quantize`. The stage order is `resolve → normals → grade → quantize → lines → glints → glow → cleanup`, and a surfaces or hysteresis stage inserted after `normals` or `quantize` keeps working. Each stage is one full-screen draw at art resolution, except `glow`, which takes three. That is six draws in total. Every derived colour is re-snapped through the palette LUT, so the art image stays palette-exact: 85–116 colours per 960×600 frame with a nearest upscale.

**Marks.** `lines`, `glints` and `glow` write a multiple-render-target pair: the image and a marks texture. The shared `marks` uniform (RGBA8) carries the marks to later stages and to the `?pixelDebug=marks` view. A channel above 0.5 is a mark:
- r: 1 is a silhouette line, 0.8 an interior crease.
- g: 1 is a rim, 0.8 a bright ridge bead, 0.6 a glint.
- b: 1 is an emitter (lamp core or lit panel), 0.6 a halo.

Stages get an optional `beginFrame(frame)` hook. `lines` uses it to bind an all-zero marks target each frame, so disabling any stage never leaves stale marks.

**Lines** (one pass, about 30 fetches per cell):
- **Silhouettes.**
  - A neighbour's surface counts as a gap when both surfaces, continued as planes, disagree. 1/z is affine over a plane, so roads and walls score zero at any slope. If the two planes cross between the cell centres, it is a crease rather than a gap.
  - The gap must be at least 3–8% relative (`lineGapStart/Full`) and at least 0.4 m (`lineGapMetres`). That keeps lamp recesses and headrest-vs-seat steps clean.
  - Only the nearer cell draws. Three cells inward must be the same surface (not farther), so thin rails, poles and wires never become ink or dotted rims.
  - Cells with background on three sides (leaf fragments) and incoherent normals (foliage) take no dark line.
  - A top edge must stand at least 0.35 m (`lineStepHeight`) above what lies beyond it in world height. This keeps kerbs, gutters and terraces unmarked, while car roofs (about 1.3 m above the road) keep their rim.
  - Lines fade between 90 and 140 m; nothing farther and no sky cell is ever outlined.
- **Decisions use the smooth graded lightness**, averaged over the two cells inside the edge. They never use the quantized fill. The band offset makes the fill alternate between neighbouring entries, and the edge cells of grazing faces are partly covered. The first versions therefore chose rim, line or nothing cell by cell, producing dotted "fairy-light" rails and kerbs.
- **Rim or dark line.**
  - The rim side is chosen in the image plane, so one straight edge decides once along its length. An edge is a rim candidate when its outward direction faces the key light's screen direction or points up; the key light is found once per scene as the strongest top-level shadow-casting directional light. The surface must face that light and be lit (`rimMinFill`), and the background must be darker.
  - Rim colour: L×1.8 and C×~1.8, turned toward amber by 14°. The turn grows to 80° as the rim nears cream, so teal and blue paint catch amber and cream edges as in the cutscenes. Rims against the sky, and under a cool key, are lavender.
  - Rims are beaded on a world-anchored 3-cell lattice. Since refine round 1 the default keeps none (`rimBeadKeep` 0): on stair-stepped rails only the step corners passed the rim test, so lit rails read as blinking strings of lights. Car rims are separate (`carRimKeep`).
  - Otherwise a dark line is drawn: L×0.56, C×0.6, hue 10° toward violet, near-black only for dark fills. It is skipped for dark fills (`lineMinFill`), against a lighter sky (selective outlining), on emitters (above 1.5× the emitter threshold) and on edge cells that are already brighter than the surface inside them (a highlight the lighting drew).
- **Creases.**
  - Normals must differ by more than 50°, nearer than 20 m. The crease must run between two smooth faces: the normal repeats along the crease, so foliage and rubble draw none.
  - The side is picked by depth, so a whole crease chooses the same side: the nearer cell of a ridge, the farther cell of a valley.
  - Valleys take a dark line. Lit ridges take bright beads (70% kept), unless the lighting already drew them brighter.

**Glints.**
- A cell's brightest-sample luminance is compared in a 3×3 window with non-maximum suppression, and must exceed the peaks of every non-horizontal neighbour by 1.35×. Rough lit textures and bright diagonal lines (kerbs, lane paint) never break into beads.
- Horizontal neighbours within 80% survive together, which gives 1-cell streaks on bumper lips.
- Glints are single cells in the palette's `#fbf5d2` / `#fee192` / `#facd76` entries, with `#f1bd8d` on dark warm paint. They appear only nearer than 60 m; beyond that, the compressed lit road collapses into a row of beads.

**Glow (replaces bloom).**
- **Emitters.** An emitter cell has exposure-scaled HDR luminance of at least 0.9, is brighter than twice its surroundings at 2 and 4 cells, and is not on an upward-facing surface; reflections of overhead lamps on the road and on roofs are glints and palette, never halos.
- **Lit panels.** Large or brightly surrounded emitters (shop interiors, lit windows, fixtures in a lit shop) keep their detail and grow no halo; the cutscenes draw them as flat lit panels. Lamps against the dark become a flat cream core with a 1-cell amber border (`#fee192` / `#fab15a`).
- **Halo field.** The halo is a separable max-plus field: max(r² − dx²) along rows, then minus dy² down columns. It is exact Euclidean distance within 8 cells, costs 34 fetches, and carries the winning emitter's radius, hue and depth.
- **Radius.** 3 cells + 1.5 per stop over the threshold, 1–2 for neon, up to 8.
- **Ring colour.** Rings run from L 0.78 / C 0.11 at the lamp hue to the local background along the shorter hue arc. Since refine round 1 the hue is eased (t²) and the chroma falls monotonically to the background's (floor 0.03), so rings go amber → tan → rose-brown and turn plum only at the last ring; the linear arc put a saturated magenta at the midpoint.
- **Speckle and occlusion.** Stable world- or direction-anchored speckle drops 15% of cells one ring outward (30% before refine round 1). Nearer occluders keep their colour.
- **Analytic lamp heads** (refine round 1): see [refine round 1](#implementation-notes-refine-round-1).

**Cleanup.**
- A cell is isolated when no 8-neighbour is within 0.08 OKLab of it. Close entries count as one colour, so thin lit lines that alternate between two entries survive; an exact-index test broke them into dots.
- Isolated cells that are not marks take the 4-neighbour majority. Marks do not vote, and 20% stay as intentional speckle (world-anchored).

**Tunables and inspection.**
- All thresholds are in `LineworkOptions` / `LINEWORK_DEFAULTS` and are part of `PixelArtOptions`, so `window.__soraPixelArt.configure({...})` changes them live.
- `?pixelLinework=off` disables the stages; `?pixelLinework=lines,glow` keeps only the listed ones (A/B captures). `?pixelDebug=marks` shows the marks over the dimmed art image.
- Unit tests are in `tests/pixel-art-linework.test.ts`.

**Measured on 2026-09-25** (M4 Max, heavily loaded machine):
- GPU timer queries, interleaved on/off on a frozen frame: the post chain costs +0.08–0.10 ms (0.43 → 0.53 ms at 1080p, 0.15 → 0.23 ms at 960×600). The full-frame difference is within timer noise.
- Capture medians match the core stage: 1080p 31.8 / 30.6 ms against 31.7 / 29.6 ms; 960×600 24.1 / 24.9 ms against 24.0 / 24.6 ms. The frame adds 6 draw calls.
- On the player car in Arcade (1080p), 5.1% of car cells take dark marks (silhouette lines and creases) and 4.4% bright ones (rims, ridge beads and glints). The target is 8–10% each, but the cutscene cars are about five times larger on screen and draw panel gaps that are sub-cell here.
- Linework raises consecutive-frame change on the player car from 18.5% to 22.7% of cells. The base image itself shifts with sub-cell motion.

**Known limits.**
- Car glazing and lamp covers do not write depth (`asset-car.ts`), so lit interiors behind the glass can still pick up lines when the interior step exceeds 0.4 m.
- Specular lobes that the scene renders as soft blobs (for example a lamp reflected on a car roof) are quantised into rings rather than redrawn as a glint.
- Glints and rims follow sub-cell motion until the hysteresis stage exists.
- Arcade street lamps become emitters only as bright as the lighting makes them; the halo appears when the lamp head resolves above the 0.9 threshold.

## Implementation notes: surfaces and temporal

Code: `src/game/three/pixel-art/surfaces.ts`, created by `createPixelArtPass`. The stage order is now `resolve → normals → surface → reflect → grade → quantize → temporal → lines → glints → glow → cleanup → sparkle`. `?pixelSurfaces=off` restores the linework-stage frame exactly (the core placeholder band field, no reflections, no hysteresis); `?pixelSurfaces=field,wet,temporal` keeps only the listed parts.

**Anchors and moving cars (`surface`).**
- Every cell gets a stable anchor, written to the shared `anchors` texture (RGBA32F): the world position (w = 0), the view direction on the sky (w = −1), or, for cells on a moving car, that car's local position (w = car slot + 1).
- Cars are registered once with `pixelArt.setMovers(cars)` (world.ts, when the fleet is created and when the detailed fleet loads). Each frame the pass reads their world transforms and keeps last frame's. A cell belongs to a car when its world position falls inside the car's local box. The box is built from the opaque, visible meshes, and its bottom is lifted 8 cm above the car's resting plane so the road under the car stays world-anchored.
- Without this, world-anchored patterns streamed across the car body at road speed and re-randomised the player car every frame. Linework's `anchoredHash` (rim beads, cleanup speckle) now uses `artAnchor()` too, so beads ride with the cars.

**Band field.**
- The core placeholder is replaced. On surfaces the field is value noise on power-of-two lattices, chosen per axis from the cell's footprint on the surface, blended between the two nearest levels and renormalised so contrast is kept. The footprint is the image-plane step of one cell carried along the view ray onto the surface's tangent plane, so foreshortened walls and road get features that are the same number of cells on screen, not the same in metres.
  - Horizontal planes use the camera-right direction as the long axis, snapped to 8 world orientations (22.5°) and blended between the two nearest. A continuously rotating lattice would slide everywhere far from its pivot.
  - Walls use fixed x/z planes with the long axis horizontal.
  - Cars use their own axes.
- Features are 6 × 1 cells (`fieldDashCells`, `fieldRowCells`). Ground (upward world surfaces) takes a stronger offset, up to a full band (`fieldGroundGain` 3). This gives the cutscenes' 3–4-tone horizontal mottle of 1-cell rows instead of blobs.
- **Sky.** The field is anchored to azimuth (in turns, with a periodic lattice so there is no seam) and elevation, so it holds still under yaw, pitch and travel. It combines fine 8 × 1 dashes with a 4× coarser octave of cloud-strata clusters (`skyFieldScale` 0.8). The painted sky still carries the large cloud masses.
- **Motion widening.** A world feature must outlast the frame-to-frame shift, or 1-cell world detail strobes (wagon-wheel) on the near road at speed. Footprints are widened by twice the surface's travel per nominal frame, taken from a smoothed camera velocity. Per-frame reprojection alternates with the 30 Hz simulation and would pulse.
  - As the ground slides 1–4 cells per frame, the ground gain, the lit-fleck swing and the sparkles calm down. Fast ground keeps world-anchored but softer, stretched detail. **Superseded for upward ground by refine round 1**: ground dashes never use the motion widening; beyond about a cell of slide per frame they are screen-row dashes (see [refine round 1](#implementation-notes-refine-round-1)). Walls keep the widening.

**Wet ground (`reflect`, `sparkle`).**
- **Wet weight.** Only cells whose normal and 4-neighbour normals face up (normal.y > 0.85) count as wet ground, and never cars, so leaves, wires and 1-cell ledges stay dry. The weight is weather wetness times the road finish's world-anchored damp-patch field. The same hash, scales and thresholds are used as in `road-finish.ts`, so reflections are strongest where the road material is glossy. `world.ts` passes the road finish's wetness and the rain amount through `pixelArt.setWetness(wetness, rain)`. Dry dusk is 0.6, with patches carrying most reflections; rain wets everything.
- **Reflection trace.** A screen-space reflection at art resolution: the reflected ray is clipped to the screen and marched in screen space with perspective-correct inverse depth. It takes 40 steps growing linearly from 1 cell, a thickness test, and a 4-step binary refinement. Rays that find nothing take the sky where the reflected direction lands (×0.35) and fade at the screen edges.
- **Columns.** The composite takes the brightest reflection within 24 cells above and 4 below each wet cell (fading with distance). Only lights and lit panels stretch; dim reflections (poles, walls, sky) stay in their own cell. It multiplies that by Fresnel, the wet weight and a world-anchored dash mask: rows about 1 cell tall, 2-cell segments with a random phase per row, 50% duty, nothing between dashes. Level changes happen dash by dash (stable-hash level choice), never along a seam.
  - Lamp heads and shop windows now drop vertical columns of stacked amber dashes onto the road; the red sign drops a red one.
  - Lit wet ground (lamp pools) breaks into horizontal amber flecks: the same dashes swing its brightness by ±35%.
- **Sparkles** are drawn after cleanup, as palette entries:
  - amber/gold (`#fab55a`/`#fdd176`) under warm light, lavender under cool light, on up to 5% of lit wet cells;
  - pale/lavender rain splashes on up to 4% of wet cells in rain.
  - Each sits on a one-cell world lattice, and only the screen cell over the lattice centre may sparkle (the offset is carried back through the inverse footprint), so sparkles are single cells, even on oblique pavements.

**Temporal hysteresis (`temporal`).**
- A history pair (image + history, RGBA8 MRT, ping-ponged) stores, per cell: the palette index, a 16-bit log depth, the anchor kind, a state (new / same / held) and a "carried a glint" bit.
- Each cell's anchor is reprojected into last frame's image: world points directly, car cells through that car's previous transform, sky through its direction. The history is valid only when the kind matches and last frame's depth there matches where the point was (4% + the local depth slope + 5 cm).
- A valid cell keeps last frame's entry while it is within a margin of the current best match in the LUT's weighted OKLab distance. The margin is at most 0.025 and at most half the colour step to the neighbouring cells. On smooth gradients (sky), a boundary therefore lags by under half a cell instead of dragging; an early fixed margin dragged sky band edges into vertical streaks.
- The history is reset on resize, when the stage was off last frame, on a camera cut (`view` change) and on a course change or seek (`reset`). `world.ts` calls `pixelArt.resetHistory()` for the last two.
- **Glints.** The temporal stage reads last frame's final marks (intact until the lines stage draws) at the reprojected cell. A surface that carried a glint keeps it with thresholds × 0.75 (`glintHold`, linework.ts).

**Inspection.**
- `?pixelDebug=wet`: wet weight in red, dash in green, car-anchored cells in blue.
- `?pixelDebug=reflect`: the HDR the reflect stage added.
- `?pixelDebug=held`: yellow held, red no valid history.
- `?pixelDebug=offset` shows the new band field.
- `window.__soraPixelArt.moverBounds()` and `.resetHistory()`.
- All tunables are in `SurfaceOptions` / `SURFACE_DEFAULTS` (part of `PixelArtOptions`). Unit tests are in `tests/pixel-art-surfaces.test.ts`.

**Measured on 2026-09-26** (M4 Max, 1080p unless noted).
- **Texture statistics.** High-passed OKLab L, measured per art cell with the research method; the method reproduces the cutscene figures: garage sky 0.42 / 0.04, harbor wet ground 0.27 / −0.13.
  - Tokyo wet road beside the shops: hpStd 0.040 → 0.073 (harbor 0.064); vertical autocorrelation at 1 cell 0.19 → −0.05 (target −0.13).
  - Arcade road: vertical autocorrelation 0.40 → 0.21.
  - Horizontal autocorrelation stays higher than the cutscenes (0.55–0.68 against 0.27).
  - Checker index is at most 0.5%, comparable to the harbor ground's 0.44%.
- **Temporal.** Consecutive 60 Hz frames on the manual clock, off → on (`scratchpad/surf` tools):
  - **Static:** 0% change in both.
  - **Creep (about 20 km/h), player car:** same-tick change 7.5% → 4.7% (Arcade) and 20.3% → 11.7% (Tokyo); A-B-A flicker 7.2% → 2.9% and 6.1% → 1.65%.
  - **Full speed, player car:** A-B-A 8.9% → 4.3% and 4.05% → 0.73%.
  - **Sky and facades:** same-tick change roughly halves (Arcade house 11.6% → 6.0%).
  - **Rims on the player car:** tick-to-tick change 23% → 6.6% (Arcade) and 32% → 7.2% (Tokyo).
- **Cost.** Serialized frame (simulation + render + readback, alternating runs) is 25.0 → 25.1 ms Arcade and 25.9 → 26.4 ms Tokyo. Back-to-back throughput shows no measurable full-frame difference, and the post chain alone (empty scene) grows 0.51 → 0.62 ms. The frame adds 5 draws.
  - ANGLE/Metal `TIME_ELAPSED` queries around the pass report about +9 ms whenever the reflect or temporal stage runs, but wall-clock work does not grow. Treat those query numbers as unreliable for this pass.

**Known limits.**
- The near road in Tokyo changes more cells per frame at low speed (45% → 50% at 20 km/h). This is real world-anchored detail moving 2–3 cells per frame; motion widening calms it, but it cannot be held.
- Glints are view-dependent speculars that slide across the body, so reprojection keeps only some of them (Arcade car glints still change about 84% per simulation tick). Silhouette lines follow sub-cell motion of the body, unchanged.
- Street-lamp reflections land inside their own lamp pools, and lamp heads off the top of the screen cannot be reflected (screen-space). Since the ground stage, street lamps drop analytic columns instead (see [ground and lamp reflections](#implementation-notes-ground-and-lamp-reflections)); shop windows still rely on the trace.
- Rain splashes are world-anchored and static (no animation). The rain look was checked by forcing `setWetness(1, 1)`; a raining race was not captured.
- The painted sky (lighting) supplies the large cloud masses; the band field only rags band edges and adds strata dashes. The Arcade zenith stays a flat violet run.

## Integration notes: overlays, tests and performance

Integration stage, 2026-09-26. The renderer, linework, surfaces and lighting stages were already done; this stage added the 2D overlay rules, test fixes, the performance comparison, the final captures and these notes.

**2D overlays** (`src/game/three/pixel-art/overlay.ts`).
- `pixelOverlayGrid(canvas)` returns the art grid only when `canvas.dataset.renderStyle === 'pixel-art'`, so clean frames, comparison routes and the Canvas compatibility renderer are unchanged. The grid comes from the canvas backing size (`canvas.width` × `canvas.height`), exactly as the pass sizes it, not from the renderers' logical 540-pixel coordinates.
- Particles keep their clean-mode positions and motion. Their logical coordinates are converted to cells (`artWidth / width`), and each is drawn with `fillArtCells` in backing pixels using the identity transform. Cell edges are rounded the same way the upscale places them, so cells tile the canvas with no gaps at non-integer scales (a unit test checks 1080p, 960×600, 390×844 and 844×390).
- **Rain** (Arcade `#weather`, Tokyo `#rain`): vertical dashed columns of single cells, as the cutscenes draw rain (`office-window-rain`, `radio-window-rain-city`). The column length follows the clean streak length. About one cell in four is a stable gap, fixed per drop, so the dashes move with the drop rather than flickering. Far drops are periwinkle `#507dc6`; nearer drops end in a lavender `#819eed` or pale lavender `#c1c5ff` leading dot. Wind still moves the columns sideways, but they stay vertical. Arcade splashes become 1-cell-tall lavender dashes.
- **Petals and dust** (Arcade, compatibility path only today): 2×1-cell pink stamps (every third with a cell above) and 1–2-cell dust, in the palette entries nearest the clean colours.
- **Speed lines** (Tokyo): the same line, drawn as a dash of every second cell in a dusty lavender, cream while boosting.
- All overlay colours are palette entries, chosen once at load as the nearest entry to the measured or clean colour (`PIXEL_OVERLAY_COLOURS`). They are opaque, with no alpha blending.
- The HUD, chapter titles, corner cue, countdown and minimap are unchanged and stay crisp.
- `src/style.css` hides `.paper-grain` while `#race-canvas[data-render-style="pixel-art"]` is shown in the `race` or `street` view. Menus and clean races keep the grain.
- Unit tests: `tests/pixel-art-overlay.test.ts`.

**Browser tests.** Playwright's bundled Chromium is not installed on this machine. `scripts/lib/browser-launch.mjs` (`launchChromium`) launches with the caller's exact options and, only when the bundled executable is missing, retries once with the system Chrome channel, adding `--use-angle=metal` on macOS. Since refine round 1 it also probes a browser that did launch for its WebGL renderer: Playwright's headless shell (installed on this machine since 2026-09-26) runs WebGL on SwiftShader, where races take minutes per frame and tests time out; such a browser is replaced by system Chrome on the GPU. It is used by `test-renderer-3d`, `test-cinematic-runtime`, `test-steering-direction`, `test-speed-feel`, `test-street-practice`, `tmp/picture-settings-qa.mjs` and `tests/live-terms.test.ts`. The live-terms test previously hung `npm test`: its failed launch left its Vite server open. No assertion changed, except that `test-renderer-3d` now also asserts `data-render-style="pixel-art"` for all six default cameras. It still asserts that the WebGL canvas equals the backing size.

**Performance.** Median frame time (`steps.wallMs` from `tmp/pixel-art/capture.mjs`: simulation, full render, GPU completion and readback, serialized) with 120–180 manual-clock steps per run. Clean and pixel-art runs alternated on an M4 Max: two rounds at every size, and five at the phone-sized viewports, where the first two rounds were within noise. Runs are in `output/browser/pixel-art/final-build/perf/`.

| Viewport | Backing | Mode | Clean (runs) | Pixel-art (runs) | Clean median | Pixel-art median |
|---|---|---|---|---|---|---|
| 1920×1080 | 1920×1080 | Arcade | 60.4, 35.1 | 25.6, 30.2 | 47.8 ms | 27.9 ms |
| 1920×1080 | 1920×1080 | Tokyo | 48.9, 33.0 | 25.9, 27.3 | 41.0 ms | 26.6 ms |
| 960×600 | 960×640 / 960×600 | Arcade | 32.6, 23.5 | 21.3, 23.3 | 28.1 ms | 22.3 ms |
| 960×600 | 960×600 | Tokyo | 26.0, 23.3 | 22.4, 22.0 | 24.6 ms | 22.2 ms |
| 390×844 | 391×844 | Arcade | 20.7, 17.6, 16.9, 17.2, 17.3 | 18.2, 17.9, 16.6, 16.5, 16.8 | 17.3 ms | 16.8 ms |
| 390×844 | 390×844 | Tokyo | 21.7, 20.4, 21.2, 20.8, 20.8 | 21.9, 20.7, 20.5, 20.5, 20.5 | 20.8 ms | 20.5 ms |
| 844×390 | 844×640 | Arcade | 24.7, 20.7, 20.1, 20.2, 20.6 | 25.8, 21.1, 19.9, 20.3, 19.7 | 20.6 ms | 20.3 ms |
| 844×390 | 1169×540 | Tokyo | 24.2, 22.4, 23.1, 22.6, 23.6 | 29.5, 22.1, 22.1, 22.4, 22.2 | 23.1 ms | 22.2 ms |

- Pixel-art is faster than clean at 1080p and 960×600: the scene renders at 1680×945 instead of 1920×1080, with no GTAO, bloom or composer. At the phone-sized viewports the two are equal within noise. There the scene target is about the size of the backing (S = 2), so the saving is only the composer passes.
- Clean timings at 1080p varied most between runs (35–60 ms). The machine was shared with other work (load average 5–7).
- Draw calls per frame are within 3 of clean (for example 813 → 810 in Arcade and 1970 → 1964 in Tokyo at 1080p). The pass replaces the composer's draws with its own art-resolution draws.
- The desktop GPU at phone-sized viewports is not a phone benchmark. Real phone performance is unmeasured.

**Verification on 2026-09-26.**
- `npx tsc --noEmit` passes. `npx tsx --test tests/pixel-art-*.test.ts`: 25 of 25 pass.
- `npm test`: 390 of 404 pass, including `live-terms`. The 14 failures are all `ERR_IROHA_NATIVE_BINDING` ("dirty source tree … iroha_js_host.node does not match current SDK source") from the sibling native repository, unrelated to rendering.
- Browser tests pass: `test-renderer-3d` (six default cameras on the pixel-art renderer), `test-cinematic-runtime` (clean mode restores exactly), `test-steering-direction` (73 checks) and the others listed in `progress.md`.
- Final captures are in `output/browser/pixel-art/final-build/`:
  - `pixel/` and `clean/`: Arcade and Tokyo at 1080p, three frames each, with car zooms.
  - `pixel-portrait/`: 390×844.
  - `pixel-rain/`: native rain on the Arcade Harbor Run track, tick 331.
  - `pixel-nearest/`: palette-exact frames, 107 and 93 colours.
  - `compare/`: review sheets.
  - All captures have 0 console, page and GL errors.

## Implementation notes: sky, moods and the lighting source

Sky and lighting stage, 2026-09-26. Code: `src/poc/painted-sky.ts` (race path only; the garage proof's sky is unchanged), `src/game/three/world.ts` (moods), `src/game/three/road-finish.ts` (key specular ceiling). Nothing in `pixel-art/` changed.

**Per-track moods (approved by the user).** Each Arcade track has its own cutscene mood; Tokyo keeps its five-chapter night -> dusk -> sunrise progression. A mood is data (`RaceMood` in `world.ts`) that feeds the same daylight machinery as Tokyo's chapters (key colour and swing, painted sun, sky keyframes, fog, wet road):

| Course | Daylight | Night sky | Stars | Damp road | Lamps | Reference |
|---|---|---|---|---|---|---|
| 0 Midnight Circuit (Hakone) | 0 (night) | `mountain`: violet-indigo #46308f -> #211a62 | 0.75 | 0.6 | #ffb065, 620 cd, pool cone | radio-wide, beat-blackout |
| 1 Harbor Run (Yokohama) | 0 (night) | `harbor`: navy-plum #2d1d4d -> #0f0f40 | 0.8 | 0.85 | sodium #ffa24c, 520 cd, cone 1.1 rad / 32 m (refine round 1; was 640 cd, 1.3 rad, 42 m); far-shore skyline in the sky | harbor-wide |
| 2 Sakura Pass (Nikko) | 1 (sunrise) | (sunrise keyframes) | 0 | dries to 0.2 | #ffb468 x0.45 | sunrise-wide |
| Tokyo | chapter clock | `city`: indigo #2d1d54 -> #130f3d | 0.5 | 0.6, dries to 0.2 at sunrise | #ffb065 | harbor/garage/confession/sunrise |

- At night the moon key is 0.6 (was 0.35) with a small fill/environment lift, so unlit asphalt is dark violet-brown rather than black; the amber lamps still dominate.
- Nikko's sunrise azimuth is 120 deg (`sunTurn(2.09)`): ahead-right at the start, and nearly ahead through the first lap's right-hand drift. Tokyo keeps its measured sunrise azimuth.
- Toward sunrise (any course) the road dries (wetness -> 0.2), the road albedo darkens (#b8b6bc -> #9d99a3) and street lamps fade to 45%.

**Sky keyframes.** Nine stops, horizon -> zenith, at 0, 2, 4.3, 6.9, 9.5, 12, 14.9, 18.3 and 22.9 deg, so the chase view's 0-24 deg opening shows the whole rotation. Dusk away from the sun is garage-wide over confession's vermilion (#d1574b, #c84b54, #b45093, #984899, #6f3f9c, #653fa3, #4b39a1, #3c36a2, #353495); toward the sun it is the deeper confession ramp. All dusk stops keep OKLab chroma 0.12-0.19 (a unit test checks it). Night stops are authored about 0.015 chroma above the art, because the grade's dark-chroma compression otherwise lands them on a grey navy. After the pixel pass, a Tokyo dusk frame shows 7-8 posterized bands (#352a85 -> #562d81 -> #76356e -> #814d7d -> #99426d -> #ad4a61 / #c25559 -> #d95e4d), broken by cloud entries.

**Clouds.** Five strata (`RACE_STRATA`): horizon wisps, a low bank, mid lit strata, a large upper bank and sparse high wisps. Each is three anisotropic octaves of periodic value noise (base lobes 10-40 art cells wide, 2.5-5 times wider than tall), a flat-bottomed vertical envelope and a fourth octave that only scallops the silhouette. Tone -1 banks are darker violet masses from higher in the gradient with lit pink/vermilion undersides (the lowest ~3 art cells above clear sky, broken into clusters); tone +1 strata are lighter pink/coral bands with deeper cores. Toward the sun the lowest edge cell turns amber (`RIM_AMBER`). Night skies keep a few faint masses one palette step off the sky.

**Stars.** At most one per cell of an equal-area direction lattice (0.045 rad rows). Each star is drawn into exactly one art cell: the sky shader projects the star's direction and compares art-cell indices (`setArtCell`: the scene supersample in pixel art, 2 px at 1080p in clean). The brightest 6% are a 5-cell plus, 6% are 2-cell dashes, a few are peach. Display colours peak at about 0.965, which inverts to radiance just above the emitter threshold: the cleanup keeps the lone cell, but wet-ground reflections do not stretch it into a column. Measured on 8 consecutive 30 Hz frames at 1080p (Hakone, driving): 43-49 single-cell stars, 3 pluses and 1 dash per frame; 91-100% of stars persist within 2 cells to the next frame (the rest pass behind wires and poles).

**Sunrise glare.** `road-finish.ts` routes the directional key through `soraRoadDirect`, a wrapper of `RE_Direct_Physical` with a soft ceiling on the key's specular (`setKeySpecularLimit`: 0.3 at dusk, 0.06 at sunrise, linear radiance before exposure; linear below half the ceiling, exponential shoulder above). Spot (lamp/shop) speculars are untouched. With the drier, darker sunrise road, the Tokyo sunrise road (left lane, facing the sun) goes from L0.57 (p90 0.81) to L0.50 (p90 0.60) in the first pass, and further after the albedo and lamp changes.

**Lamp pools.** Street lamps use cone 1.05 rad, penumbra 0.7, range 30 m (was 1.30 / 0.5 / 34 m): a bright amber centre that falls away within ~12 m over dark violet-brown asphalt. The harbour's cone is a little wider (1.1 rad, penumbra 0.7, 32 m, 520 cd since refine round 1; its 1.3 rad / 42 m cones had lit the whole quay road orange-brown); its long columns come from the wetter road.

**Sky early-out.** In the race the sky draws after the opaque scene with a depth test at the far plane (`setDepthOccluded(true)`; it still writes no depth), so only uncovered pixels are shaded. Interleaved A/B on one frozen frame (`node tmp/pixel-art/sky-ab/sky-ab.mjs --out <dir> --scene arcade0|tokyo:<dawn>:<lap> --query picture=pixel --variants tmp/pixel-art/sky-ab/sky-timing-variants.mjs --settle 60`; 60 renders per sample, rounds 1-3, 1080p; `previous-painted-sky.ts` there is the previous shader, for timing only):

| Scene | Sky off | Previous sky | New sky, drawn first | New sky, occluded |
|---|---|---|---|---|
| Hakone night, pixel | 9.1 ms | 12.0 ms | 12.1 ms | 10.5 ms |
| Tokyo dusk, pixel | 8.6 ms | 11.1 ms | 10.6 ms | 8.9 ms |
| Nikko sunrise, clean | 10.7 ms | 15.1 ms | 14.8 ms | 13.1 ms |

The new sky costs the same as the old one when drawn first; the early-out saves 1.5-2.2 ms per frame.

**Tests.** `tests/pixel-art-sky-moods.test.ts` (dusk chroma, night moods, stars, art cell, draw order, allocation-free re-evaluation) and a new case in `tests/road-finish.test.ts` (the ceiling wraps only the directional light).

## Implementation notes: car definition

Car definition stage, 2026-09-26. Code: `src/game/three/pixel-art/cars.ts` (new), with localized hooks in `pass.ts` (stage order and options), `stages.ts` (shared `cars` uniform, `cars` debug view, `carBandStreaks`), `glsl.ts` (`artCarId`, `artCarKind`, `artCarFeature`; car cells in `artBandOffset`), `linework.ts` (`LINEWORK_COMMON` and `LINE_COLOURS` exported, `carHandoff`, car silhouettes left to the car stage, no generic glints on lamp blocks and plates) and `surfaces.ts` (the mover slots are shared). The stage order is now `resolve → normals → carMask → surface → reflect → grade → carPaint → quantize → temporal → lines → carLines → glints → glow → cleanup → sparkle`. `?pixelCars=off` gives exactly the previous frame; `mask` alone changes nothing either (checked byte for byte).

**Car mask (`carMask`, two draws).**
- Each cell's owning depth layer (the resolve's choice, so a car partly behind another belongs to the nearer one) is reconstructed in world space and tested against every mover's oriented box, inflated by max(5 cm, 0.6 × the cell footprint) at the sides and top. The bottom stays at the mover's lifted floor, so the road under a car is never car. Deepest-inside wins where boxes overlap.
- Glazing writes no depth, so a window cell resolves to what lies behind it. When the view ray crosses a car's box before that surface and the car's own cells enclose the cell on all four sides (40 × 20 cells at a 315-cell short side), it becomes that car's glass (`kind` 2).
- Features in each car's own frame, measured once per model from its named meshes: 1 the taillight frame (`TailightFrame`), 2 the rear plate (`LicensePlate`), 3 the cabin behind the glazing (`Windows`). Models without those meshes (the procedural fleet) get none and are drawn from colour structure alone.
- Shared as `cars` (RGBA8: r id, g kind, b feature). `?pixelDebug=cars` shows it: r = id × 28, g = 100 body / 200 glass, b = 160 lamp frame, 240 plate, 110 cabin.

**Paint (`carPaint`, one draw, on graded OKLab).**
- The band field no longer draws dashes across paint: on car body cells the offset is only the car-anchored field's extremes (`carStreakStart`/`Full` 0.38/0.46), so bands are flat and only a few 1-cell horizontal reflection streaks cross their edges; glass takes no offset.
- A 3 × 3 edge-preserving smoothing inside one material (ΔL < 0.06, Δab < 0.035) removes render mottle before quantisation.
- Highlights above L 0.74 keep 35% of their rise (`carLobeKnee`/`carLobeKeep`), so a lamp or sky lobe on a roof reads as one or two flat lit bands rather than rings. The strict maximum of 7 × 5 paint cells that rises 0.09 over the paint around it is flagged in the graded alpha and becomes one glint cell (cream, gold, or peach on red). A per-panel lower envelope was tried instead of the knee: its per-cell estimate mottled flat panels.
- Red paint (C > 0.09-0.105 from crimson to lamp-lit orange-red, h -35..60°) is held on the cutscene crimson ramp: lit cells turn to h26 with the ramp's chroma (#491915 → #d1423f), L above 0.56 is compressed to the lit band, and only L > 0.7 turns to the #ef915c highlight (snaps to #f29649). Lamp-lit white (C < 0.09), yellow (h > 64°) and the shade's violet rotation are untouched. This replaces the rose/coral entries (#af7086, #ea8976) that the grade's highlight drive and chroma compression produced on lit red.
- Glass (cabin cells darker than L 0.32): L = 0.1 + 0.6 L, chroma at least 0.04, hue turned 70% toward h285, so windows are dark navy/indigo with the seats and driver as lighter shapes instead of near-black.

**Lines (`carLines`, one draw, after `lines`).**
- Silhouette from the mask: a cell whose 4-neighbour is not this car (another car only when that car is farther) draws a 1-cell dark line on the car side (the fill with L × 0.56, C × 0.6, hue 10° toward violet; near-black fills are left alone). Top edges and edges toward the key take a beaded bright rim instead when the paint inside is lit (fill ≥ 0.22) and the background darker: amber/cream under a warm key, lavender toward the sky under the night moon. Beyond 35-110 m the line lightens and turns lavender (haze); lamps are never inked.
- Interior lines from colour structure, judged on the grade before `carPaint` (flattened bands and highlight patches draw no ink): an L step of 0.10-0.16, or an ab step of 0.07, to a neighbour of the same car puts a dark line on the darker side, only where the brighter side is a region (2 cells deep), so decal lettering and 1-cell trim keep their strokes. Window frames, bumper and stripe edges come from this. Glass never inks its own interior.
- The lit top edge of a panel under a darker one (the boot lid under the rear window, the bumper lip) takes a beaded bright line (`carEdgeBeadKeep` 0.8 of a 3-cell lattice), which pairs with the frame line above it.
- Lamp blocks: taillight-frame cells that are red to amber, lit, or a pale reverse lens held between red lenses, are flattened to two tones per lens section (its lit and shaded half), and the cells around them take a dark bezel. The generic glint stage skips lamp blocks and plates.
- Plate: a flat pale rectangle (the palest plate cell across 13 × 5 cells, lifted 0.08, drawn as the nearest step of the palette's warm pale greys `CAR_COLOURS.plateRamp`, #7a5d62 → #d1ae91) with a dark border where the plate is at least 3 cells across. The nearest palette colour alone landed on sage or mint entries.
- The existing `lines` stage keeps creases on car bodies; `carHandoff.lineSkipCars` hands their silhouettes to `carLines`.

**Tunables.** `CarOptions` / `CAR_DEFAULTS` (part of `PixelArtOptions`, live through `configure`): switches `carMask`, `carBand`, `carPaint`, `carLines`; mask `carPadMetres`, `carPadCells`, `carGlassReach`; band `carStreakAmount`, `carStreakStart`, `carStreakFull`; paint `carSmoothL`, `carSmoothAB`, `carLobeKnee`, `carLobeKeep`, `carGlintRise`, `carCrimson`, `carGlassFloor`, `carGlassKeep`, `carGlassChroma`, `carGlassMax`; lines `carEdgeStart`, `carEdgeFull`, `carEdgeAB`, `carEdgeMinFill`, `carHazeStart`, `carHazeEnd`, `carRimKeep`, `carEdgeBeadKeep`, `carRimMinFill`. Unit tests: `tests/pixel-art-cars.test.ts`.

**Measured on 2026-09-26** (M4 Max, 1080p, player car, art cells; `before` is `?pixelCars=off`). Five scenes (Hakone night, Harbor night, Nikko sunrise, Tokyo at 2.5 s and 7 s), mean:

| Player car cells | Before | After |
|---|---|---|
| Dark marks, all | 5.0% | 16.2% |
| — silhouette, bezels, plate border | 3.8% | 7.9% |
| — interior lines and lamp tones | 1.2% | 8.3% |
| Bright marks, all | 1.2% | 3.9% |
| — rims | 1.1% | 1.5% |
| — panel-edge beads and glints | 0.1% | 2.4% |
| Thin dark / bright lines (research measure) | 3.3% / 5.5% | 5.2% / 7.5% |

Per scene, dark / bright after: Hakone 13.4 / 3.8, Harbor 22.2 / 4.6, Nikko 17.3 / 6.2, Tokyo 12.7 / 2.4 and 15.2 / 2.5 (before 4.6-5.5 / 0.5-2.2).

- The dark share is above the 8-10% target because it now includes the whole silhouette, lamp bezels and the plate border (7.9%); interior lines alone are 8.3%. Bright lines stay below target, most in the night moods, where only sky-facing top edges catch a rim.
- The research's thin-line measure on the art image (both sides within 0.08 L, the cell 0.10 darker or brighter) gives cutscene car regions 10-13% dark and 11-15% bright at art resolution; the player car moves from 3.3% / 5.5% to 5.2% / 7.5%. The rest is sub-cell detail at race scale (panel gaps, badges, bolts).
- Liveries (white, red, teal, purple, yellow, blue forced on every car, at Hakone night, Nikko sunrise and Tokyo): all stay recognisable, and none changes family. Red is crimson with vermilion/peach top edges at sunrise instead of rose; purple and blue stay violet and indigo; yellow stays ochre-gold at night as before (lighting and palette, not this stage).
- Temporal (10 consecutive 60 Hz frames on the manual clock, player car, cars on / off): Hakone creep A-B-A 2.37% / 2.22%, same-tick 3.7% / 3.6%; Hakone full speed A-B-A 5.02% / 5.03%; Tokyo creep A-B-A 2.28% / 2.04%. The car stages add no measurable flicker; rim and edge beads ride with the car (car-local hash).
- Cost: interleaved throughput on a frozen frame (7 rounds, cars off → on): post chain alone 0.63 → 0.70 ms (Hakone 1080p), 0.80 → 0.96 ms (Tokyo 1080p), 0.47 → 0.58 ms (Hakone 960×600); full frame 10.8 → 11.1, 11.7 → 12.2 and 13.8 → 14.2 ms. So about 0.3-0.45 ms per frame. Four art-resolution draws; four art-size targets (two RGBA8, one HalfFloat, one RGBA8 MRT pair), allocated once, resized with the grid and disposed with the pass; no per-frame allocation (the feature boxes are measured once per model). Capture step medians: 24.7 / 24.7 ms at 1080p (off 24.1 / 25.6 ms), still well under clean's 41-48 ms.
- Captures: `output/browser/pixel-art/cars-final/` (`pixel`, `pixel-off`, `pixel-slow` and `pixel-slow-off` at 1080p and 960×600, `moods` and `moods-off` for Harbor and Nikko, `marks`, `mask`, `portrait`, `compare/` review sheets). All have 0 console, page and GL errors.

**Known limits.**
- Lamp, plate and cabin zones come from the detailed AE86's mesh names; another model needs those names (or gets colour-only lines).
- Race cars are about a fifth of the cutscene cars' size, so panel gaps, badges and the lettering stay sub-cell; interior line density comes mostly from frames, lamps and bumpers.
- Bright lines at night are sparse (only sky-facing rims); `carRimMinFill` and `carEdgeBeadKeep` raise them.
- The window through-view uses the scene behind the car; the cutscenes' reflected amber dots on glass are not drawn.
- The palette has no neutral mid grey, so the plate is a warm rose-beige grey rather than the cutscenes' cooler pale grey.

## Implementation notes: ground and lamp reflections

Ground stage, 2026-09-26. Code: `src/game/three/pixel-art/surfaces.ts` (inside the existing `surface`, `reflect` and `sparkle` stages; the surface stage writes a third target), with localized hooks in `pass.ts` (API, `?pixelGround`), `stages.ts` (shared `groundFields`, `ground` debug view), `glsl.ts` (declares `groundFields`) and `world.ts` (registers the pool lights once; passes lamp heads and the ambient light every frame). No new stage and no new draw. `?pixelGround=off` gives exactly the previous frame (checked cell for cell on a frozen frame); `?pixelGround=dashes,flecks,columns,dry,glints` keeps only the listed parts.

The target is the style spec's `reflections_wet_ground` and `dithering_rules`: a 3–4 tone violet-brown mottle of short horizontal dashes, lamp pools as dense amber flecks over violet, and a vertical column of stacked 1-cell dashes under every light.

**Ground dashes (`dashes`).**
- Upward world ground (normal.y > 0.55; not cars) takes hard-ended dash segments instead of the smooth value-noise band field. Rows are about one cell tall on the footprint's power-of-two lattice (the same camera-snapped orientations as the dash mask); each row has its own segment length around `groundDashCells` 2.5 (± `groundDashSpread` 0.35 octave), and the lattice level is picked per row by a stable hash, so dashes run about 1–5 cells and rows are independent. Each segment has one random value, mixed with a one-cell speckle on the same rows (`groundSpeckle` 0.6).
- The value is the band offset on ground (so quantisation interlocks by dash) and, in HDR, a brightness mottle of ± `groundMottle` 0.45 (× `groundDryMottle` 0.5 on a dry road: sunrise-wide's asphalt is calmer than the wet harbour ground).
- Road markings and kerb edges keep their colour: a cell `markingStart`–`markingFull` (1.6–2.3) times brighter than the darker of the cells 3–4 either side is left alone (albedo ratio, independent of the lighting).

**Lit flecks (`flecks`).**
- The surface stage computes each ground cell's lamp-lit fraction: the irradiance of the registered pool lights (`setPoolLights`: street-lamp pools, shop lights, headlights; Three's spot model with inverse-square falloff, range cutoff and smooth cone) against the ambient irradiance on upward ground that `world.ts` passes each frame (`setGroundAmbient`: key × its elevation, hemisphere sky colour, environment × intensity). Albedo cancels, so markings and asphalt texture keep their share. Checked against a render with the pool lights off: estimated 0.8 → measured 0.92 (Hakone), 0.69 (Tokyo, whose shop area lights are not in the list).
- The composite splits the cell's light into an unlit base (turned toward the ambient colour, `fleckTint`) and the lit rest. The lit part is drawn as the ground dashes whose value clears `1 − density`, with density = `fleckDensity` 0.65 × smoothstep(`fleckLitStart` 0.02, `fleckLitFull` 0.5) of the exposure-scaled lamp-lit luminance: dense amber flecks in bright pool centres, a few boosted flecks (≤ `fleckBoost` 3, mean-preserving) at dim rims. Between flecks the lit light drops to `fleckGap` 0.25, and that darkening grows with the density, so dim ground keeps its brightness. **Superseded by refine round 2** (the split left moderately lit road as an orange wash; see [refine round 2](#implementation-notes-refine-round-2)).
- (Before refine round 1; replaced by the screen-row dashes described there.) At speed the dash value eased from the hard segments to a smooth, motion-widened value-noise field as the ground slides 1–4 cells per frame: hard segments alias at 30+ cells per frame (near-road A-B-A flicker at full speed was 12.4% against 5.7% without the stage). That field has the dashes' length across (2.5 cells), widening to the band field's 6 where the ground slides 6–24 cells per frame; for the flecks it is spread (0.5 + 2.5 × field) so the threshold still leaves gaps, and their contrast falls to `fleckSpeedKeep` 0.5. A lamp pool at speed becomes narrow radial amber streaks over violet instead of the earlier flat orange wash.
- This replaces the earlier dash sheen on lit wet ground (`wetSheen` still applies with the flecks off).

**Lamp columns (`columns`).**
- `world.ts` passes the nearest 16 visible street-lamp lenses each frame (`setGroundEmitters`): the lens position (lamp frame (0, 6.6, −1.28)), the ground under it, the mood's lamp colour × the lens radiance (5 at 620 cd, scaled with the mood's lamp intensity and the sunrise fade) and a reflection width of 1.2 m (0.45 m before refine round 1: the lens itself; the road's roughness spreads its reflection).
- Once per frame on the CPU (`lampColumnScreen`, unit-tested) each lamp becomes a screen column: x at its mirror image in the ground plane, the far end at the ground under the lamp, width = the reflection width at the mirror image's depth, 1–6 cells (`lampColumnWidth`; 1–3 before refine round 1).
- The composite draws, on wet ground between the camera and the lamp, a glossy lobe along the column: exp(−(Δ/α)²), Δ being the lamp's elevation minus the camera's as seen from the cell (0 at the mirror point); α toward the camera is `lampLobeDamp` 0.11 rad on damp ground, rising to `lampLobeWet` 0.2 on soaked ground (half that toward the lamp). Across the column every screen row is one horizontal dash of whole cells. Since refine round 1 the dash is centred on the column axis (a quarter of the rows shift one cell), its length follows the lobe (1 + 2 × round(0.6–1.2 × lobe × (width + 3) / 2): longest at the mirror point, one cell at the ends), and it has tones: a cream core (`lampColumnCore` 1.6 ×, 1–3 cells), amber cells around it (`lampColumnEdge` 0.6 ×, varied per cell, 30% of them plum), and on a third of the rows a dim plum cell just beyond each end (`lampColumnFringe` 0.25 ×), so the column melts into the ground. Before, dashes were 2–6 flat cells jittered by up to 1.5 cells and read as floating glyphs. Rows drop out more toward the ends (20–85% kept with the lobe). Rows are counted down from the column's far end and hashed with the lamp, so the dashes ride with the column rather than streaming (or stretching) with the road at speed. The colour is the radiance × lobe × Fresnel × `lampColumnGain` 0.8 × the road's wetness weight (smoothstep 0.15–0.85, 1 in rain) × 0.55–1 by damp patch, fading from 56 to 140 m (`lampColumnFar`). The brighter of this and the screen-space column is added in HDR, so it goes through the grade and palette.
- Per mood this follows the road wetness: Harbor Run (0.85) has full-strength, longer columns; Hakone and Tokyo night/dusk (0.6) about two thirds; sunrise (0.2) none; rain the longest.

**Drying road (`dry`).** The reflection weight between damp patches (`wetDampBase` 0.35) now scales with smoothstep(0.2, 0.6, wetness), so the drying sunrise road stops mirroring the sky; damp patches keep sky-coloured, horizontally broken mirror patches (the cutscenes' puddles).

**Key glints (`glints`).** In the sparkle stage, under a warm key (dusk or sunrise sun), sunlit upward ground glints where the key's specular lobe peaks (N·H¹², `sparkleKeyLobe`; up to `sparkleKey` 0.12 of lattice cells): amber and gold single cells in the zone where the road finish caps the soft glare.

**Camera travel.** Frames that repeat a simulation tick (60 Hz frames, 30 Hz simulation; the camera moves less than a quarter of the expected step) no longer pull the smoothed camera velocity down, so motion-widened footprints stop pulsing between the two frames of a tick. On consecutive 60 Hz frames (Harbor Run, near road): same-tick change 13.3% → 2.4% at full speed and 8.4% → 2.2% at creep with the ground stage; this also helps the earlier fields (3.7% → 2.5% with `?pixelGround=off`).

**Inspection.** `?pixelDebug=ground`: red lamp-lit fraction, green the dash field, blue upward ground. `?pixelDebug=reflect` shows what the composite added. Tunables are in `SurfaceOptions` / `SURFACE_DEFAULTS` (live through `window.__soraPixelArt.configure`): `groundDashes`, `litFlecks`, `lampColumns`, `wetDryFade`, `keyGlints`; `groundDashCells`, `groundDashSpread`, `groundSpeckle`, `groundMottle`, `groundDryMottle`; `fleckDensity`, `fleckLitStart`, `fleckLitFull`, `fleckGap`, `fleckBoost`, `fleckTint`, `fleckSpeedKeep`, `groundAmbientScale`, `markingStart`, `markingFull`; `lampColumnGain`, `lampLobeDamp`, `lampLobeWet`, `lampColumnWidth`, `lampColumnFar`; `sparkleKey`, `sparkleKeyLobe`. Unit tests: `tests/pixel-art-ground.test.ts`.

**Measured on 2026-09-26** (M4 Max under heavy load from other work, 1080p, frozen frames; texture statistics after the research method on art cells: 5 × 5-cell high-pass of OKLab L, autocorrelation at one cell, same-colour runs, checker index).

| Road region | hpStd | acH1 | acV1 | runH / runV | checker |
|---|---|---|---|---|---|
| Cutscene: harbor wet ground | 0.064 | 0.27 | −0.13 | 1.9 / 1.5 | 0.44% |
| Cutscene: umbrella wet street | 0.130 | 0.28 | −0.03 | 1.5 / 1.3 | 0.04% |
| Cutscene: community pavement | 0.080 | 0.28 | −0.08 | 1.8 / 1.4 | 0.31% |
| Cutscene: sunrise asphalt | 0.036 | 0.16 | −0.09 | 2.3 / 1.9 | 0.42% |
| Hakone night, off → on | 0.039 → 0.052 | 0.57 → 0.35 | 0.20 → 0.11 | 2.5 / 1.4 → 1.4 / 1.2 | 0.10 → 0.38% |
| Harbor night | 0.045 → 0.060 | 0.57 → 0.39 | 0.21 → 0.09 | 2.0 / 1.3 → 1.4 / 1.2 | 0.14 → 0.38% |
| Nikko sunrise | 0.038 → 0.044 | 0.60 → 0.37 | 0.21 → 0.17 | 2.6 / 1.4 → 1.5 / 1.3 | 0.00 → 0.39% |
| Tokyo night | 0.055 → 0.072 | 0.56 → 0.46 | 0.03 → −0.02 | 2.3 / 1.4 → 1.5 / 1.2 | 0.10 → 0.35% |
| Tokyo dusk | 0.052 → 0.067 | 0.51 → 0.40 | 0.17 → 0.06 | 2.4 / 1.4 → 1.6 / 1.3 | 0.01 → 0.31% |
| Tokyo sunrise | 0.048 → 0.058 | 0.57 → 0.34 | 0.08 → 0.05 | 2.5 / 1.5 → 1.6 / 1.3 | 0.26 → 0.40% |

- Consecutive 60 Hz frames on the manual clock (10 frames; A-B-A flicker with the stage / `?pixelGround=off`; near road unless noted): at creep (about 20 km/h) Hakone 11.4% / 10.5% (mid road 3.8% / 4.0%), Harbor Run 12.0% / 12.6% (lamp streak 10.7% / 11.4%, mid road 3.6% / 4.0%), Tokyo 13.3% / 14.7% (right side 7.4% / 7.6%, mid road 3.4% / 2.3%); at full speed (about 260 km/h) Hakone 7.8% / 5.7% (12.4% with hard dashes at speed), Harbor Run 6.3% / 3.6% (lamp streak 8.2% / 3.4%, mid road 5.1% / 5.2%); at about 110 km/h Harbor Run 10.9% / 14.6%. Same-tick change stays 1.3–2.6% on the arcade near road.
- Forced rain (`setWetness(1, 1)`, same frames): acH1 0.06–0.25 and acV1 −0.04–0.01, with the columns at their longest and the existing splashes.
- Cost: no new draws or passes; one more RGBA32F target (the surface stage's third output, about 2.8 MB at 560 × 315); the per-frame CPU work is 16 pool lights read and 16 column projections, with no allocation. Interleaved throughput on frozen 1080p frames (same page, 4 rounds of 60 renders, ground off → on): Hakone 18.3 → 17.5 ms, Harbor Run 19.5 → 19.9 ms, Tokyo night 18.2 → 17.3 ms, so the cost is below the ±1 ms noise. Capture step medians at 1080p under a load average of about 200 from other work (two alternating rounds): Arcade pixel 42.1 / 39.4 ms, ground off 42.6 / 45.9 ms, clean 49.8 / 82.6 ms; Tokyo pixel 39.9 / 37.7 ms, ground off 38.3 / 75.1 ms, clean 45.4 / 103.6 ms. Pixel art stays faster than clean; the absolute numbers should be re-measured on an idle machine.

**Known limits.**
- Horizontal correlation is still above the cutscenes (acH1 0.35–0.46 against 0.27): much of what remains is the rendered asphalt texture itself, foreshortened into horizontal streaks at art resolution. Shorter dashes or more speckle lower it further but raise the checker index.
- The lit fraction counts only the registered spot lights. Shop area lights and emissive panels do not make flecks, and Tokyo's lit fraction runs about 0.1 high.
- Lamp columns come from street lamps only; shop windows still rely on the screen-space trace (they are on screen when their reflection is). Columns are not occluded by a car standing between the ground and the lamp's mirror direction.
- Column dashes ride with the column: at rest they are fixed, and while the camera approaches a lamp they slide with its reflection rather than rippling like water.
- (Fixed in refine round 1 by the harbour's narrower pools.) The Harbor Run's wide lamp cones lit most of the road near the start, so flecks covered most of it there.
- Rain splashes are unchanged (static, world-anchored).

## Implementation notes: refine round 1

Refine round 1, 2026-09-26: fixes for three independent critiques (style against the cutscenes, motion stability on production 60 Hz clips, gameplay readability). Code: `surfaces.ts` (ground at speed, motion smoothing, screen-space history, lamp columns, oil hazards, foliage flags, stepped camera motion), `linework.ts` (analytic lamp heads, halo ramp, foliage stage, rims off), `cars.ts` (distant cars, taillights, glint hysteresis, hue lock), `stages.ts` (grade chroma protection, `foliage` debug view), `glsl.ts` (no streaks on distant cars), `pass.ts` (`setHazards`, `setMoverColour`), `world.ts` (harbour pools, reflection width, oil and livery hand-off), `src/poc/painted-sky.ts` (popcorn cumulus, harbour shore), `src/game/renderer.ts` (minimap keyline) and `scripts/lib/browser-launch.mjs` (SwiftShader fallback). The user's rule for small choices was "whatever looks cooler is better".

**Ground at speed (the road boil and the radial smears).** Measured with `tmp/pixel-art/motion/clip.mjs` (the production frame loop on a synthetic 60 Hz clock, interpolated poses) and `analyze.mjs`; the causes, in order of size:
- *Reconstructed normals.* The art-resolution normal of grazing asphalt jitters by a few degrees frame to frame, and through the footprint it re-picked the dashes' lattice levels cell by cell every frame. Upward world ground now takes its footprints on the level ground plane.
- *Fine world detail sliding 1-30 cells per frame* aliases whatever its shape (hard dashes strobe, the old motion-widened field smeared radially). Beyond `groundSpeedStart`..`groundSpeedFull` (0.3-0.9 cells of slide per frame) each dash turns, dash by dash, into a **screen-row dash**: rows are the screen rows (exactly one cell tall), cut into dashes whose ends sit at the world's lateral position, `dot(p - camera, level right) + the camera's accumulated lateral travel` (`createLateralTravel`). Driving straight a lateral world position keeps its column in a row, so the dashes hold still; steering slides them sideways with the world. Dashes last at least 2.5 frames of the sideways slide and lose the one-cell speckle when sliding (corners), and each row's speckle lattice has its own phase (aligned across rows its edges drew lines toward the vanishing point). Their mottle keeps `groundSpeedMottle` 0.7.
- *The rendered asphalt, grass and facade textures* alias in the cell resolve once they slide a fraction of a cell per frame. Moving world cells (all of them: ground, walls, foliage) take an edge-preserving 5 × 3 mean over cells of the same depth layer and similar light (`groundSpeedSmooth`); pools, shadows, windows, silhouettes and paint are edges or smooth and stay. At rest nothing is smoothed.
- *History.* Ground drawn with screen-row dashes keeps its temporal history in screen space, as its dashes do (the same cell last frame carried the same dash), with a margin of `temporalSpeedMargin` 0.04.
- *Thresholds riding on wobble.* The smoothed camera speed and turn still wobble frame to frame (60 Hz frames of a 30 Hz simulation), and a dash whose mode threshold sat on that wobble flipped every frame. The speed and the yaw rate (which now also counts toward each cell's slide: corners sweep the far road sideways) are held on quarter-octave steps with hysteresis (0.75 of a step) and at most one change per 0.3 s (`createStepper`).
- World rows (at rest and slow) are at least one cell tall (`groundRowOctave` 1): cell-centre sampling never skips a row. Walls sliding 4+ cells per frame keep `fieldWallSpeed` 0.4 of their band field.
- Sparkles go once the ground slides about two cells per frame; key glints fade on a drying road (`sparkleKeyDry` 0.15 of `sparkleKey` at wetness 0.2: Tokyo dawn's gold confetti is gone). Screen-space wet reflections at speed count their dash rows from the reflected source, so a shop window's column of dashes rides with it instead of turning into a smooth capsule.

A-B-A reversals (% of region cells per consecutive 60 Hz frame, 1920 × 1080; old → new, clean in brackets; nine clips as in the motion review; metrics, heatmaps and scripts in `output/browser/pixel-art/refine1/motion/`):

| Clip | Near road | Mid road | Whole frame |
|---|---|---|---|
| Hakone 259 km/h | 7.92 → 1.25 (0.77) | 8.28 → 1.39 (0.65) | 6.96 → 4.31 (1.84) |
| Hakone 108 km/h | 7.82 → 1.94 (0.95) | 7.69 → 1.91 (0.60) | 5.79 → 3.90 (1.72) |
| Hakone creep | 6.75 → 0.66 (1.19) | 4.34 → 1.31 (0.22) | 4.00 → 2.10 (0.88) |
| Hakone corner | 7.68 → 2.63 (1.26) | 7.74 → 2.36 (1.09) | 6.14 → 4.34 (2.01) |
| Harbor 259 km/h | 7.23 → 1.23 (1.45) | 7.77 → 1.20 (0.80) | 7.27 → 4.97 (2.16) |
| Nikko 259 km/h | 10.33 → 2.90 (3.59) | 10.41 → 2.59 (3.53) | 7.47 → 4.29 (3.63) |
| Tokyo low | 8.69 → 1.36 (0.80) | 8.58 → 1.90 (0.60) | 5.82 → 3.38 (1.47) |
| Tokyo full | 7.03 → 2.45 (1.37) | 7.40 → 2.04 (0.94) | 5.72 → 3.95 (1.72) |
| Tokyo corner | 3.98 → 1.73 (0.73) | 3.23 → 1.28 (0.35) | 3.04 → 2.27 (0.98) |

The near road is within about twice clean in every clip (corners 2.1-2.4 ×); blink on the near road fell from 6-14% to 1-9%. The sky is unchanged (as stable as clean). What remains is mostly not the road: the analyzer's "far road" region (upward cells in the upper 55% of the frame: awnings, balconies, terrain beside the road) stays at 2.5-4.7% against 0.1-2.5%, and facades at 3-15% against 1-8% (the resolve's aliasing of fine geometry; the smoothing and the calmer wall field take off only 0-4 points). Rival cars (2-6%) and the player car are unchanged by these stages.

**Lamp columns.** Wider (the 0.45 m lens reflects about 1.2 m wide on rough wet asphalt; `lampColumnWidth` 6), centred, tapering with the lobe and toned cream / amber / plum; see [ground and lamp reflections](#implementation-notes-ground-and-lamp-reflections). They and screen-space reflections skip lane paint.

**Lamp heads and halos** (reworked in [refine round 2](#implementation-notes-refine-round-2): larger flat heads held on cells, one visibility decision per lamp, squashed halos, a warm ring ramp). Every lens passed to `setGroundEmitters` whose intensity is at least half the moods' nominal (sunrise lamps fade out) is projected into art cells each frame and, where nothing nearer hides it, drawn in the glow seed as a stair-stepped flat ellipse wider than tall (half-width `lampHeadSize` 0.35 m, 0.5-2.5 cells): cream `#fbf5d2` core, `#fab15a` rim, seeding a halo of `lampHeadHalo` 3 + `lampHeadHaloNear` 2 × nearness cells whatever the HDR threshold says. Bright cells around a head seed no second halo. Far lamps (60 m and beyond) that never reached the emitter threshold now read as a core plus rings, and near ones as a cream ellipse instead of a pink fuzzball. Halo rings follow the eased ramp above.

**Foliage mass** (extended in [refine round 2](#implementation-notes-refine-round-2)). The surface stage flags a cell as canopy when at least `foliageTurns` 0.6 of the 12 neighbouring normal pairs in its 3 × 3 window turn 30 degrees and the mean normal is short (a crease between planes turns only the pairs across it); never at the image border. Canopy cells carry anchor w = 0.25 and one band offset per domain-warped world clump of about `foliageClumpCells` 5 cells. The new `foliage` linework stage (after cleanup, one draw) fills background cells with at least `foliageFill` 5 of 8 canopy neighbours in front of them with the darkest of those (sky holes and twig lace close up; bigger sky clusters stay), and under a warm key puts 1-2-cell amber/gold leaf glints (`#fab55a`/`#fdd176`) on `foliageGlint` 0.3 of the lit canopy silhouettes against sky or far background (the edge cell is lit, graded L ≥ 0.3, with at least 4 canopy neighbours). Roof ridges and eave rafters can pass the canopy test; they take a clump offset but no glints. `?pixelDebug=foliage`.

**Rims.** World rims are off by default (`rimBeadKeep` 0): with them on, a lit guardrail's stair steps drew a blinking string of cream beads (23, 12, 12, 6, 6, 12 cells over six frames); off, the lighting draws the rail as a solid lit bar, as garage-wide does. Car rims are unchanged.

**Distant cars (readability).**
- The grade no longer compresses dark chroma on car paint (`carChromaKeep` 1), and its shadow drive decides protection from the chroma before any compression, so a dark teal livery or a red vending machine in shade keeps its hue instead of turning navy.
- `world.ts` passes each car's livery colour (`setMoverColour`, cached per slot). From `carFarStart` 28 to `carFarFull` 42 m a car's paint becomes two flat tones of its palette livery ramp (`liveryRampFor`: the race liveries and club skins by name): the pair of neighbouring steps nearest the ramp's middle whose tones both stand `carFarContrast` 0.1 L off the road around the car, split at the car's local mean lightness. Distant cars take no streaks, interior lines, glints or beads (`carMarksFar` 22 m, `glintCarFadeEnd` 22 m), keep their dark outline (haze now 70-200 m) and get an analytic taillight pair: the `TailightFrame` box halves projected into cells, lamp red `#d13d32`, whenever the rear faces the camera.
- Lit paint keeps its livery's hue within `carHueLock` 25 degrees (a teal rival under an amber lamp stays teal).
- Opponent contrast (`critic-readability/evidence/carvis.mjs`, the same frame; SNR = contrast against the road's noise): Hakone night, cars 68-116 m ahead: 0.35-1.56 → 0.58-3.31 (clean 0.35-1.34), car chroma 0.024-0.045 → 0.032-0.071, cars under half the road noise 5/7 → 0/7. Nikko sunrise: 0.19-1.51 → 0.68-1.89 (clean 0.17-1.06).

**Player-car glints.** carLines keeps a glint the car carried last frame (the temporal history's glint bit, reprojected with the car) while its cell is within 0.03 L of the local peak, and a new peak within 7 × 5 cells yields to it; bead and rim colours come from the smooth paint, not the quantised fill. One-frame glints on the player car (Hakone 108 km/h): 28.4% → 2.8% of glint cells; there are more of them per frame (8 → 19), mostly beads along the bumper and boot edges.

**Oil slicks.** `world.ts` hands each visible slick's ellipse (centre, heading, half width and length) to `setHazards` every frame (at most 8). The surface stage flags ground cells inside it (core, ring, and two one-row highlight streaks across it), zeroes their band offset, wet weight, flecks, columns and sparkles, and the sparkle stage draws them last as palette entries: a flat two-tone dark gloss (`#161625`/`#222239` at night, `#312631`/`#413241` under a warm key), a darker 1-cell outline and lavender `#819eed` (or amber) streaks. In the run9 frame (oil 18 m ahead) it was invisible; now it is an outlined dark oval with two light streaks. `?pixelGround=...,oil`.

**Lane paint.** Styled ground never rises above `groundPaintCap` 1.5 × the darker ground either side (or its own light), fleck boost is 1.5 (was 3), mottle, flecks and band offset calm by `groundFarCalm` 0.7 between 35 and 80 m, sub-cell paint is recognised by its brightest sample too, and reflections, columns and sparkles skip paint cells. Damp-patch mirrors of sky and walls add at most `wetPatchCap` 0.8 of the ground's own light (lights and lit panels keep their full columns).

**Sky** (`painted-sky.ts`, race path; clean and pixel alike).
- *Popcorn cumulus* at dusk and sunrise: one rounded lobe per cell of a fixed direction lattice (512 columns per turn, 180 rows per radian, about 3.5 × 1.6 art cells at 1080p, never tied to the art cell so a speed-driven FOV change cannot re-roll it), grouped by a slow field, up to about 30 degrees; lit and shaded clusters one step off the band, a lit underside cell turning amber only toward the sun. Palette-snapped flat interior of the sky (critique method): Nikko 59% → 38%, Tokyo dawn 58% → 35%, Tokyo dusk 56% → 35% (garage-wide 33%, sunrise-wide 20%); horizontal runs 5.5-8.8 → 3.5-4.0 cells (cutscenes 1.6-3.3).
- The grade skips its light-chroma compression on sky cells: the sunrise halo keeps its saturated peach instead of beige.
- *Harbour shore* (the `harbor` night only): a violet skyline of blocky tops up to about 0.8 degrees at the horizon, sparse 1-cell amber and pale window dots in it and a few red crane warning lights above it, each drawn into exactly one art cell like the stars and below the emitter threshold (no halos or columns). With the narrower harbour pools this is what separates Harbor Run from Hakone; the track's own trees hide much of the horizon.

**Minimap.** A 4 px dark keyline under the path and a dark ring around each dot keep it legible over the Nikko sunrise sky (content unchanged).

**Checks and cost.** `npx tsc --noEmit` passes; `npx tsx --test tests/pixel-art-*.test.ts` 44/45 (the palette provenance test fails because the v3/v4 cutscenes are not yet palette inputs; regenerating the palette is a lead decision); `node scripts/test-renderer-3d.mjs` passes; `node scripts/test-street-practice.mjs` with the default launcher now falls back from SwiftShader and passes 33 checks. All captures have 0 console, page and GL errors. Capture step medians at 1080p, alternated (`output/browser/pixel-art/refine1/perf`, load average about 25): pixel Arcade 36.8 / 34.0 ms, Tokyo 36.0 / 33.0 ms; clean 41.8 / 37.6 ms and 42.0 / 39.2 ms. The frame adds one art-resolution draw (foliage); the composite's smoothing costs about 40 fetches per moving world cell. No new targets and no per-frame allocation (the new per-frame CPU work is 16 lamp-head and 8 taillight projections into preallocated vectors).

**Captures.** `output/browser/pixel-art/refine1/final/`: `pixel` (2500 ms drives, zooms), `pixel-800`, `clean`, `pixel-portrait` (390 × 844 at DPR 3), `moods` (the three Arcade moods and Tokyo at dawn 0, 0.5, 0.8, 1) and `pairs` (same-frame pixel/clean for the distant pack, the oil slick and the car masks).

**Not done in this round.** Dotted diagonal silhouettes (connect-or-drop), the plate's step memory and taillight tone split from geometry, the palette regeneration with the v3/v4 cutscenes and darker livery steps (lead decision), the Arcade landscape layout (`#app` min-height, not the renderer), and the facade and roadside flicker above.

## Implementation notes: refine round 2

Refine round 2, 2026-09-26: fixes for two critiques of round 1 (style against the cutscenes; motion on production 60 Hz clips). The user's rule for small choices is "whatever looks cooler is better". Code: `surfaces.ts` (ground style and flecks, markings, wet reflections, wall motion filter, canopy hysteresis and smoothing, eased mode pick, oil), `linework.ts` (lamp heads and halos, leaf glints, ink cleanup, glints and ridge beads off car bodies), `cars.ts` (continuous lit edges, point glints, distant-car tone pass), `stages.ts` (debug view decode), `world.ts` (sunrise pools, pixel-mode road specular ceiling), `road-finish.ts` (spot and area-light specular ceiling, no glossy patches on a drying road) and `src/poc/painted-sky.ts` (harbour cranes, taller skyline and water band, orange-peach striated sun halo, pinker dusk popcorn bodies). No new render targets at art size; three tiny ones (lamp visibility 32 × 1 and car tone 8 × 1, both ping-ponged) and the glow seed became a ping-pong pair.

**Lamp pools: flecks, not an orange wash (the P0).** On moderately lit road the round-1 split kept almost all of the lamp light in every cell (the gap darkening grew with a brightness the road never reached), so the near road at every Arcade night start was a uniform orange-brown sandpaper (Hakone L0.47, 97% orange cells). Now, in `groundStyle`:
- Of the lamp-lit light, only a dim share up to `fleckFloor` 0.05 (exposure-scaled; under Neutral's toe that is the cutscenes' violet-grey ground, L about 0.25) stays in every cell, turned toward the ambient colour by `fleckTint` 0.65 (plum-brown rather than blue-violet).
- The rest is drawn only as flecks: density `fleckDensity` 0.25 in pool centres, `fleckSparse` 0.3 of that in dim fringes (level on the excess over the floor, `fleckLitFull` 0.25), gaps at `fleckGap` 0.15 of it wherever the light is lamp light, the flecks carrying about `fleckKeep` 0.65 of it (at most `fleckBoost` 3.5 ×, and the paint cap). `fleckSpeedKeep` is 1 (the dashes at speed are screen-anchored and stable).
- The fleck pick is the ground's whole dash value mixed with `fleckSpeckle` 0.5 of its one-cell speckle (`groundFields.x` now packs both: whole units of 1/255 the dash, the fraction the mottle value), so flecks are 1-4-cell horizontal marks, not brick blocks or checkerboards.
- The ground style follows the cell's own normal (the wet weight keeps the four-neighbour test), and a marking must be brighter than the ground on both sides (cells 3-6 either way): beside a dark gutter, a car's shadow or a kerb, lit asphalt had passed as paint and kept its orange.
- `fleckSplit.w` fades the fleck split out as the street lamps fade toward sunrise (lens level 0.5-0.85), and `world.ts` fades the pools themselves to `SUNRISE_POOL_GAIN` 0.15 (lenses keep 0.45 for weak streaks): at 45% the pools still washed Tokyo's sunrise road warm brown.
- World rows at rest are about a cell tall (`groundRowOctave` 1 → 0.5, `groundSpeckle` 0.6 → 0.3) and the moving-ground smoothing is 5 × 1 on ground (5 × 3 elsewhere): no 2-4-cell bricks.

**Wet reflections.**
- `road-finish.ts` gains `setSpotSpecularLimit` (the key's soft ceiling applied to spot lights and, through a `RE_Direct_RectArea` wrapper, to the shop tubes' area lights); `world.ts` sets it to `PIXEL_ROAD_SPOT_SPECULAR` 0.12 while the Pixel finish draws (clean keeps full highlights). The smooth airbrushed lobe beside the cars in Tokyo was the shop tube's LTC highlight.
- A light's screen-space column is now stacked long dashes at rest too, rows counted from its source: `wetColumnDashCells` 6, `wetColumnDashDuty` 0.85, `wetColumnRowKeep` 0.9 (the world-anchored 2-cell mask read as a leopard dissolve); damp-patch mirrors use 4-cell dashes at 0.65 duty (`wetDashCells`, `wetDashDuty`).
- Street-lamp columns: a thinned row keeps one dim cell on the axis near the lobe's core instead of going dark across the column, a quarter of the rows shift a cell each way, and long dashes take 1-cell breaks: one body of stacked dashes, not a totem.
- Reflections, lamp columns and key glints need level ground (`smoothstep(.93, .98)` on the four-neighbour normal.y): no amber glyphs on grass banks.
- A drying road (wetness ≤ 0.2-0.35) keeps no glossy damp patches (`road-finish.ts` and the pass alike): the pale lavender sky smear beside the cars at sunrise is gone.

**Lamp heads and halos.**
- Heads are held on slots (`createLampHeadSlots`, 32 slots for 16 heads; a lamp keeps its slot by world position): the centre cell moves only when the projection leaves it by 0.75 cell, the half-width snaps to half cells with 0.35 hysteresis, the halo radius to whole cells with 0.85.
- One visibility decision per lamp (a 32 × 1 pass: the share of the core's cells nothing nearer hides; on above 0.6, off below 0.3), and a visible head is drawn whole: leaves and wires no longer blink it cell by cell.
- Shape: a cream core about twice as wide as tall (`lampHeadSize` 0.45 m, 0.5-3 cells: 7 × 3 near) with a 1-cell amber rim at its ends; halos `lampHeadHalo` 3.5 + `lampHeadHaloNear` 1.5 cells, `lampHeadSquash` 1.4 × wider than tall.
- Warm halo ramp: hue 58° → 35° (rose-brown), chroma falling from `glowChroma` 0.13 before the hue turns, lightness falling fast then slowly; only the last ring turns toward the background (plum). It no longer passes #99426d on the violet sky.
- Halo speckle hashes the offset to the emitter cell (the spread target is 32-bit and carries the winning emitter's column), and ring colours read the smooth grade rather than the quantised entry.
- HDR emitters (shop tubes and fixtures) keep last frame's decision and radius (ping-ponged seeds, reprojected): the threshold and contrast drop to 0.8 × for a held emitter, the radius comes from the brightest emitter cell around, on whole cells, kept unless it moves by 0.75.

**Cars.**
- Silhouette rims and panel-edge lines are continuous (`carRimKeep` 1, `carEdgeBeadKeep` 1). The outward direction comes from the car's cells in a 5 × 5 window, so a stair-stepped flank decides alike along its length. Under a cool key only top edges take a (lavender) rim; panel edges are warm, need lit paint (`carEdgeLit` 0.5), never face down, and need a neighbour along the edge that passes too.
- Paint glints are point highlights: the peak must also stand clear of the paint 3 cells along its row (a lit bumper lip took a glint at every local maximum). The generic glint stage and the lines stage's ridge beads leave car bodies to the car stage.
- Distant cars: one tone pair per car per frame (an 8 × 1 pass sampling the road around the car's projected box, kept while it stays 0.8 × `carFarContrast` off the road), split at a car-local height (`carSplit` 0.5 of the box) instead of the local mean lightness. Car cells hold their temporal entry with `temporalCarMargin` 0.05.

**Foliage.**
- Canopy flags: 5 of 9 leaf cells and 5 neighbouring pairs suffice (lace at silhouettes), crease and eave cells whose normals spread along one arc are rejected (second principal moment of the normal covariance under 0.06 of its squared trace), and a cell that was canopy last frame on the same surface (history bit 128, reprojected, depth-checked) holds with a looser test (`foliageHysteresis` 0.12 on the turn share).
- Canopy cells are smoothed at rest too, over canopy cells only (`foliageSmooth` 0.8); `foliageClumpOffset` 1.5.
- The foliage stage closes a hole when six neighbours stand in front and one is canopy, calms an interior leaf more than `foliageCalm` 0.12 lighter than the canopy around it to the canopy's common entry, and puts leaf glints only within two cells of the canopy's outer silhouette (background three cells deep) on the key or sky side, as 2-4-cell clusters on a 3-cell lattice (gold edge cell, amber inward). The generic glint stage skips canopy and cells next to it: backlit sunrise trees had been peppered with single bright cells.

**Motion.**
- *Walls, kerbs and trees at speed* average their resolved light over `wallMotionFilter` 2 frames of their own screen motion (the period of the 30 Hz wagon-wheel strobe; up to 12 taps on their depth layer) once they slide `wallMotionStart` 2 cells per frame. Posterised it reads as speed streaks on the fastest walls. Ground keeps its screen-row dashes.
- *Far ground* turns to screen-row dashes sooner (`groundSpeedStart` 0.15, `groundSpeedFull` 0.5 cells per frame) and calms more (`groundFarCalm` 0.85).
- *Mode pick:* dashes switch between world rows and screen rows on the travel eased over about 0.15 s (`pickMotion`), so a stop no longer re-rolls a fifth of the road in one frame.
- *Wall band field at rest:* `fieldWallGain` 1.6 rags lit falloff arcs into band edges.
- Tried and reverted: shifting the screen-row history lookup by the lateral travel, lengthening the dashes by their own lateral travel instead of the smoothed velocity's sideways component, and easing the lateral travel (each measured worse; noted in the code).

**Ink.** The cleanup stage connects a 1-cell gap in a line (ink on both sides along one axis, not across it) and drops a lone ink cell with no ink among its 8 neighbours (`inkCleanup` 1): the perforated shoulder lines are gone. World rims stay off (`rimBeadKeep` 0, the critique's recommendation; with `rimThinCells` 8 the rail tops still beaded).

**Sky and moods.**
- *Harbour:* the far shore stands up to about 3 degrees; container cranes (A-frame, boom, stay, legs and cross tie as 1-cell lines drawn per art cell, rust-orange, amber lights along the boom, red at the apex and tip, 4-7 degrees tall, on about half of 28 azimuth slots) and a band of water with dashed amber reflections under the shore. At the start and along the lap a crane shows in the vanishing gap.
- *Sunrise halo:* #fcb877 near the disc to #f5976b outside (was #fdd176 yellow), broken into 1-cell horizontal strata dashes (a third a step dimmer).
- *Dusk popcorn:* lit bodies from lower and pinker in the gradient (filled pink lobes, not ribbons).

**Oil.** Highlight streaks every 2 m along the slick across part of its width (world-anchored), and a calm mottle of the ring tone on the ground's dashes inside the core.

**Measured.**

Near road (critic regions, `capture.mjs` 1080p frames converted to art cells), before → after:

| Frame | L | C | Orange cells | Violet cells |
|---|---|---|---|---|
| Hakone 800 ms | 0.465 → 0.332 | 0.079 → 0.034 | 97% → 9% | 3% → 88% |
| Harbor 800 ms | 0.423 → 0.324 | 0.087 → 0.036 | 94% → 10% | 2% → 87% |
| Nikko 800 ms | 0.391 → 0.270 | 0.055 → 0.030 | 62% → 5% | 20% → 93% |
| Tokyo 800 ms | 0.305 → 0.265 | 0.038 → 0.026 | 26% → 1% | 56% → 98% |
| harbor-wide lit ground | 0.307 | 0.039 | 31% | |

Road texture at 800 ms: acV −0.09..0.12 (was 0.19-0.23 at rest), acH 0.42-0.49, checker 1.1-1.8% (cutscenes 0.04-0.44%). Tokyo sunrise road near the car (mood capture, dawn 1): L0.40 h41 → 0.33 h352, orange cells 80% → 11% (sunrise-wide L0.26 h293). Player car: isolated bright cells per frame 21-46 (3-12 cool) → 2-8 (0-2 cool).

Fair A-B-A (% of region cells per 60 Hz frame, pixel; clean in brackets; round-1 → round-2 on the same production-loop scenarios, the critic's clean clips and region masks):

| Clip | Near road | Mid road | Far road and verges | Walls | Rivals | Halos |
|---|---|---|---|---|---|---|
| Hakone 259 km/h | 1.0 → 0.9 (0.8) | 1.1 → 1.1 (0.7) | 1.9 → 1.2 (0.3) | 7.3 → 5.2 (3.9) | 3.1 → 3.2 (1.2) | 5.2 → 4.6 (1.9) |
| Hakone 108 km/h | 1.6 → 1.6 (1.0) | 1.6 → 1.5 (0.6) | 2.1 → 1.6 (0.7) | 6.3 → 5.3 (3.5) | 3.2 → 3.4 (1.6) | 3.9 → 4.3 (1.5) |
| Hakone creep | 0.6 → 0.5 (1.2) | 0.9 → 0.7 (0.2) | 1.2 → 1.4 (0.1) | 2.2 → 2.4 (1.1) | 4.1 → 4.6 (1.8) | 3.6 → 3.0 (0.6) |
| Hakone corner | 2.8 → 3.4 (1.1) | 2.4 → 2.8 (0.8) | 2.1 → 1.5 (0.5) | 6.3 → 5.1 (3.8) | 4.6 → 4.8 (2.7) | 3.9 → 4.2 (1.6) |
| Harbor 259 km/h | 1.0 → 0.7 (0.9) | 0.8 → 0.8 (0.6) | 1.7 → 1.1 (0.2) | 7.9 → 4.5 (2.9) | 3.2 → 3.2 (1.4) | 8.0 → 7.3 (2.4) |
| Nikko 259 km/h | 2.7 → 2.4 (3.5) | 2.5 → 1.9 (3.4) | 4.9 → 2.0 (2.6) | 10.3 → 7.1 (7.8) | 4.0 → 4.4 (1.7) | 5.8 → 5.4 (5.3) |
| Tokyo low | 1.2 → 1.2 (0.8) | 1.7 → 1.6 (0.6) | 3.0 → 1.8 (0.6) | 5.6 → 5.1 (2.9) | 5.2 → 5.3 (2.7) | 3.5 → 4.1 (1.4) |
| Tokyo full | 2.2 → 2.0 (1.4) | 1.9 → 2.0 (0.9) | 2.6 → 1.8 (0.6) | 5.3 → 4.5 (3.1) | 4.1 → 4.0 (1.5) | 4.1 → 4.5 (1.7) |
| Tokyo corner | 2.7 → 3.0 (1.5) | 2.1 → 2.3 (0.8) | 2.6 → 1.8 (0.6) | 4.9 → 4.7 (2.6) | 5.5 → 5.4 (3.0) | 3.7 → 3.7 (1.8) |

- The halo and rival regions come from the round-1 masks; the new heads are larger and squashed, so those two columns compare different shapes. Per lamp, the far lamp heads no longer reshape frame to frame (they grow as one oval as the lamp nears), and at a standstill the halo region's A-B-A fell 2.9 → 2.0 (clean 0.1) and its change 20% → 14% per frame.
- The stop pop is gone: near-road change per frame around the stop 1-2% → at most 1% (was a 13% spike).
- Canopy region (critic's foliage script): Harbor 14.9 → 13.8 (clean 5.6), Nikko 7.9 → 7.0 (6.1); the canopy flag still flips on about 31% of ever-flagged cells (sub-cell leaves).
- Corners got worse on the road: the fleck and mottle dashes are higher contrast than round 1's wash, and their ends slide with the camera.

**Cost.** Capture step medians at 1080p, pixel and clean alternated four rounds (`output/browser/pixel-art/refine2/perf`, load average 8-10): Arcade pixel 33.2 / 28.8 / 30.3 / 31.3 ms against clean 32.9 / 35.4 / 31.2 / 35.6 ms; Tokyo pixel 29.9 / 27.5 / 28.9 / 27.7 ms against clean 30.5 / 32.9 / 32.8 / 31.2 ms. Three new tiny draws (lamp visibility, car tone) and more work in existing ones (wall filter up to 12 taps on fast world cells, 5 × 5 car outward direction on silhouette cells, canopy covariance on non-ground cells, foliage gather); the glow spread target is now RGBA32F. Per-frame CPU work: lamp-head slots and car box projection into preallocated arrays; no per-frame allocation.

**Captures.** `output/browser/pixel-art/refine2/final/`: `pixel` (2500 ms, zooms), `pixel-800`, `clean`, `pixel-portrait` (390 × 844 at DPR 3), `moods` (the three Arcade moods and Tokyo at dawn 0, 0.5, 0.8, 1) and `compare` (near road now / round 1 / harbor-wide / garage-wide, lamp 10 ×, Tokyo wet road beside radio-umbrella, full frames before and after). Motion metrics, evidence sheets and tools in `output/browser/pixel-art/refine2/motion/` (`logs/anf-*-final.log` are the fair tables above; `q.sh`/`all.sh` capture a clip with `tmp/pixel-art/motion/clip.mjs`, align it to the round-1 critique's masks and clean clips with `mkalign.py` and run its `analyze-fair.mjs`; `abamap.mjs` maps A-B-A cells; `studio.mjs` renders one frozen frame under several `configure` variants).

**Not done, or needs the user.** Harbor value (frame p90 0.26 against 0.40 wanted) needs brighter lit subjects (scenery materials, not the renderer); lit night windows on facades (scenery); rival-car flicker (unchanged at 2-3 × clean); the corner road; canopy flag stability; a forward-motion cue on the road at speed (OutRun-style bands or dash re-rolls sweeping toward the camera; the critique proposes it, the cutscenes have no such bands, so it is left for the user); palette regeneration with the v3/v4 cutscenes (lead decision).

## Implementation notes: refine round 4 (2026-10-29)

On 2026-10-29 the user said the race "looks shabby" and supplied a Codex
image of how it should look in the cutscene style:
`art/reference/rain-night-target.png`, Tokyo on a rain-wet night. Compared
with it, the race frame had streaky band dither on every wall, a speckled
road, unframed windows, a flat night sky and a dull road. This round moves
the defaults toward the target. Capture with `tmp/pixel-art/variants.mjs`,
which A/Bs live options on one view after a real 30-frame drive.

**Defaults changed.**

| Option | Was | Now | Why |
|---|---|---|---|
| `bandStrength` | 0.6 | 0.3 | Walls and the road read as clean clusters, not streaky dither. |
| `upscaleSoftness` | 1 | 0.4 | Crisper art cells. |
| `groundSpeckle`, `groundMottle`, `groundDryMottle` | 0.3, 0.45, 0.5 | 0.1, 0.3, 0.35 | A calmer road. |
| `fleckDensity` | 0.25 | 0.15 | Fewer orange flecks on the road. |
| `wetReflection`, `wetSheen` | 1, 0.35 | 1.5, 0.6 | A stronger mirror on wet ground. |
| `wetSkyReflection` | 0.35 | 0.15 | A darker road under the reflections. |
| `wetColumnDown`, `lampColumnGain` | 24, 0.8 | 32, 1.3 | Longer, brighter lamp columns (32 is the composite shader's window). |

**New.**
- **Value-edge outlines** (`contrastLines`, `contrastStep` 0.17, `contrastFadeEnd` 85 m), in the lines stage. A plain darker stretch of upright surface next to a region at least 0.17 lighter and two cells deep, on the same surface, takes a dark line on its own side. That frames lit windows, sign boxes and shop panels as the cutscenes do.
- **Tokyo's night sky** (`painted-sky.ts`) has a plum-magenta horizon glow and a broken cloud deck (cloud amount 0.75 at night against 0.14 before). Its undersides are lit pink by the city (`skyRaceCityGlow`).
- **Tokyo's night road** is wetter (`DAMP_ROAD_WETNESS` 0.6 → 0.85).
- **Tail lamps** stay lit on the move (0.85, 2.4 braking). `tail-streaks.ts` lays their reflections on wet roads as rippled red dashes behind each car, as strong as the road is wet (none below 0.3).

**Second pass, the same day.**
- **Night grade** (`nightDarkChromaCompression` 0.2, `nightShadowHue` 272, `nightChroma` 1.15, and `setNight`). Measured against the target, the road's luminance was already close (median 41 against 34); the difference was colour. The target's darks are saturated navy and its highlights saturated amber, where ours were greyish violet and pale orange. `world.ts` passes `setNight(1 - dusk)`, so Tokyo's night and the Hakone and Yokohama nights take the navy grade, while dusk and the sunrise moods keep the day values.
- **Road** (`road-finish.ts`):
  - A soaked road darkens all over, by up to 50% above wetness 0.55, as well as in its damp patches.
  - `setEnvironmentDim` takes up to 80% of the environment's reflection off a wet night road, where the dusk HDR's lavender mirrored over the whole carriageway. Dusk keeps it.
- **Far horizon** (`painted-sky.ts`, Tokyo): a low violet mountain ridge over two thirds of the horizon. Before it stands the far city in blocks and towers, with 1-cell amber and cream windows after dark and red aviation lights.

**Third pass, the same day.** The user said the frame was still "not good enough" and pointed at the concept's detail: lettering readable in the distance, clear faces, and lit rooms inside the buildings.
- **A finer art grid.** `ART_SHORT_SIDE` 315 → 470, the concept's own density (about 836 x 470 art pixels at 1080p, with a 2x scene supersample, so the scene costs about the same). Windows smaller than 940 x 470 keep two backing pixels per cell (720p is 640 x 360). Everything tuned in art cells now draws finer.
- **The night grade's contrast** (`nightContrast` 0.5 below a pivot at L 0.38, `nightContrastLight` 0.12 above it; `nightLightChromaCompression` 0.1). Walls and asphalt sink toward navy while lights glow. The stretch is gentle above the pivot and highlights keep their chroma, so lit windows and shop fronts stay amber; a symmetric curve washed them to cream. `nightChroma` rose to 1.3.
- **A glittering wet road:** `fleckDensity` 0.35, `wetReflection` 2.2, `lampColumnGain` 1.8.
- **Sharper prints:** sign, neon and street-sprite textures sample one mip sharper (a −1 LOD bias), so lettering and faces 40 m away keep their strokes for the art cells to take.
- **Pink night clouds:** Tokyo's night deck is now full cover, its undersides lit pink and magenta by the city, strongest low over the street.
- **A navy floor** (`nightFloor` 0.18). With walls darker at night and the contrast stretch, a quarter of the frame crushed to pure black, and some views were mostly black; the concept's darkest tenth never drops below about 15/255. Lightness below 2.5x the floor is lifted toward it, the lift fading out linearly (monotonic; the sky is untouched), so shadows read as deep navy with their structure. On the Kanda shop street the frame's luminance p10/25/50/75/90 went from 0/8/39/71/130 to 17/23/53/78/133; the concept is 15/27/44/76/131.

**Fourth pass: detail that reads (the same day).** The user again pointed at the concept's clear lettering, faces and interiors. Measured, not tuned:
- **The palette was the main loss.** The concept holds about 195,000 colours at its own 836 x 470 grid; the race snapped every cell to 128. That merged a sign's strokes into its ground, eyes into faces and rooms into blotches. The quantize and temporal stages now write each cell's graded colour (`paletteLock` 0, the default). The palette index still rides in the image's alpha, so the line, glint, glow and car stages decide by it and draw their marks in palette colours. `?pixelPalette=lock` restores the old image.
- **Cleanup off** (`cleanup` 0). The orphan-cell pass mended palette speckle; in full colour it only erased one-cell detail, such as lettering strokes and eyes.
- **Temporal accumulation off** (`temporalAccumulate` 0). It steadied palette flicker but ghosted everything that moves against the world: walkers' faces and clothes smeared into blurs. The index hold (`temporal`) still steadies the line stages.
- **No band offset** (`bandStrength` 0). Nothing needs dithering between palette entries.
- **Car lamps** draw their own colours (`CAR_COLOURS.lampGlow`): red lenses a clean signal red (`#ec2427`, fifth pass) with a pink-white hot core. On the palette's crimson ramp they read as dark red blocks, and the first red-orange read as salmon beside the concept. The tail lamps glow at 1.8 (3.2 braking).
- **Night foliage** (`gradeFoliage`): canopy cells below mid lightness lose 30% lightness and 50% chroma at night, so street trees read dark green instead of lime and teal.
- **Dark green crowns** (fifth pass). Near crowns at night are not the grade's work: the linework's foliage stage redraws them as clumps in palette tones, and its teal-navy families read as blue-grey blots beside the concept's near-black green trees. In full colour the clumps now draw `FOLIAGE_TONE_COLOURS`: dark green, dark teal-green and lamp-lit olive-gold, step for step within 0.05 of the palette tones' lightness, so the clump choice and the sky cap behave as before. The palette entries still give each cell's index and draw under `?pixelPalette=lock`. Crowns the stage leaves alone (beyond `foliageToneFar`) take `nightFoliageOlive` 0.7 in the grade: green and teal leaves turn toward olive and are spared that share of the shadow and plum drives, which had turned them violet-grey.
- Results, at 1:1: the vertical shop signs, the awnings' lettering (SORA, やきとり) and the SORA billboards read; walkers' faces show eyes and mouths; shop windows show their rooms.
- **A glossier wet road** (fifth pass): the gaps between the wet-ground dashes keep 70% of the reflection (`wetDashGap` 0.7, `wetDashDuty` 0.8), and lights' reflection columns run unbroken (`wetColumnDashDuty` 1, `wetColumnRowKeep` 0.97). Reflections of signs, windows and lamps now fall as long smooth streaks, as in the concept, rather than broken dashes. A little more grain (`groundSpeckle` 0.2, `groundMottle` 0.35) and sky sheen (`wetSkyReflection` 0.3) keep the asphalt from reading as flat navy.
- **Tail-light reflections run out from under the cars** (fifth pass). From the chase camera, the road just behind a car's bumper shows through the gap under the rear overhang, in the car's shadow. Streaks laid from the bumper line (measured: they started exactly at the ground point under each lamp) therefore read as floating a hand's width below the car. Each streak now starts 0.9 m under the car (`UNDER` in `tail-streaks.ts`) and runs toward the camera as deep red stacked dashes (30 rows), a little warmer at the bumper, breaking up more toward its far end.

- **Glitter on the wet road** (sixth pass; `wetGlitter` 0.18 since the eleventh, `wetGlitterLift` 0.17, in the sparkle stage). The density is full on damp ground (reflection weight 0.35 and up) and no higher on a soaked road: it first scaled with the weight, and the regression sheet's rainy dusk drew specks on about half the road, a snowfall. The concept's wet asphalt is speckled all over with the light it mirrors; ours was flat navy between the reflection columns. In full colour, that share of calm damp cells takes its own colour lifted by 0.17 in OKLab L, with its chroma raised, so specks keep the hue they mirror: violet off the night sky, gold under the lamps, pink or green under signs. The specks are surface-anchored like the sparkles, so they ride with the road, and they are off where the road slides about two cells a frame (the near road at speed), where single cells would boil. The palette sparkles keep their measured 5%.
- **Far lights** (sixth pass): lamp globes, lanterns, box signs and the race's street lamps stay glowing points with halos down to the vanishing point; see [the period city](period-city.md).
- **Every lit thing mirrors** (seventh pass; `wetColumnStart` 0.15, `wetColumnFull` 0.4, `wetPatchCap` 1.2). A reflection stretched into a column only above 0.5 to 1 exposure-scaled light, so only lamps and signs streaked and the rest of the road stayed flat navy. Measured against the concept, the colour of the dark road already matched (OKLab hue 309 against 307, chroma 0.041 against 0.033); the difference was how its light is spread. Lit facades, shop fronts and windows now stretch too, and the road carries the concept's many warm columns.
- **Glitter trails at speed** (seventh pass). Where the ground slides more than about 1.5 cells a frame, a single speck would jump, so the sparkle stage draws each glitter speck as the path it travelled since the last frame: bright at its head and fading behind, found by stepping along the cell's reprojected travel (up to 16 taps). The paths of successive frames join into the light streaks a wet road throws at speed, running out from the vanishing point. There are fewer specks the longer the path, so the cover stays about the glitter's, and they hand over to the still glitter as the ground calms.
- **Night cars** (eighth pass). The concept's cars sit deep in the night: a dark red body, highlights only where the street light catches an edge, and raindrops on the roof and boot. Ours read as bright plastic.
  - Car paint now takes all of the night contrast (`nightCarContrast` 1; by day it keeps taking half, so liveries stay bright).
  - On a wet night the sparkle stage puts raindrops on the upward-facing paint and glass of near cars (within 30 m): a few cells of their own colour lifted, on a lattice about a cell across in the car's own frame (the anchors' car-local position), so the drops ride with the car instead of crawling over it.
  - `wetGlitterTrail` 0.6 thins the road's trails at speed a little, for a calmer near road.
- **Navy, starrier sky** (ninth pass). Measured, the concept's night sky is navy (OKLab hue 271-274, L 0.21-0.24) with a dozen crisp stars in a patch of sky where ours showed one; ours rendered indigo-violet (hue 280). Tokyo's upper sky stops moved from h 280-286 toward h 273-280 (`painted-sky.ts`; the plum-magenta horizon stays), and Tokyo's star density went from 0.5 to 1.2 (`TOKYO_MOOD`).
- **Lamp-lit crowns as dark masses with gold** (ninth pass). The concept's lamp-lit street trees are dark with gold-lit clusters; ours drew every lamp-lit clump on the olive steps near its light, an even olive. Now only some clumps catch the lamp (more the nearer it is), the rest keep the dark steps, and the lit steps lean gold (`FOLIAGE_TONE_COLOURS.olive`, hue 88-95, still within 0.05 of the palette steps' lightness).
- **A golden near road** (tenth pass; `wetFresnelFloor` 0.3, `wetColumnDown` 64). The concept paints the road near the camera golden; ours went dark below the cars for two physical reasons. The Fresnel term left the road 5 m ahead, seen steeply, eight times darker than at 20 m (0.06 against 0.5). And reflections stretched at most 32 cells below their mirror point, while the far street's lights mirror near the horizon, so the bottom third of the screen was out of their reach. Wet ground now keeps at least 0.3 of the mirror, and the composite's column search runs to 64 cells (every other row past 32), so the far street's streaks and the shop signs' reflections reach the bottom of the frame. Cost within noise (about 12.0-12.7 ms a frame either way). Between the cars the road still mirrors the cars themselves.
- **Wispy clouds** (tenth pass, `painted-sky.ts`). On Tokyo's night only (`skyRaceCityGlow`), a fine octave stretched along the azimuth breaks the cloud deck's interiors into streaks of small clusters, as the concept draws them, and the pink-lit undersides run two cells deeper.
- **Judged against repaints of our own frames** (twelfth pass). Codex (`gpt-6-astra`, ultra reasoning) repainted two race frames in the cutscene style with our camera and layout kept (`art/reference/mockups/`, prompts in `docs/art-prompts/race-mockups-v1.json`), so the renderer is compared with the same composition rather than a different street. Side by side they showed five gaps, each now closed or narrowed:
  - **A rippled mosaic, not glossy bars.** The repaint breaks every reflection into short dashes with dark gaps; our unbroken columns (fifth pass) read as solid synthetic bars, the SORA billboard's reflection a cream block. Now `wetDashDuty` 0.65, `wetDashGap` 0.2, `wetColumnDashCells` 3, `wetColumnDashDuty` 0.55, `wetColumnRowKeep` 0.78.
  - **Tail-light reflections** run continuous from under the bumper with a hot yellow core down the axis, saturated red either side, ragged edges and small dark holes toward the far end (`tail-streaks.ts`).
  - **Crisp interiors and faces at speed.** The composite's edge-preserving smoothing at speed (`groundSpeedSmooth`) blurred every moving world cell, so a shop's interior, its lettering and the walkers' faces went soft whenever the car moved. It now applies to the ground only (`wallSpeedSmooth` 0 for upright surfaces); the road keeps it.
  - **Darks a step less saturated** at night (`nightDarkChromaCompression` 0.2 → 0.45): the repaint's darks measure chroma 0.036 against our 0.047.
  - **Slate facades** and warmer windows (see [the period city](period-city.md)).
  - Fewer glitter trails at speed (`wetGlitterTrail` 0.3); more of the city lit at dusk (`WINDOW_LIGHTS.dusk` upper 0.45, ground 0.65, gain 1.6), as the dusk repaint shows.
- **Wider, longer reflections** (thirteenth pass). Against the night repaint, our reflections were as narrow as the lights and stopped short of the near road. A new ripple-spread pass between the trace and the composite (`SPREAD_FRAGMENT`) gives each row of the wet road its own reach left and right, up to `wetSpread` 4 cells (a hash of the row's world position, so the ripples ride with the road), each cell `wetSpreadFalloff` 0.08 dimmer; the composite then stretches the widened reflections. The column search runs to `wetColumnDown` 96 cells (every other row past 32). Cost within noise of the old settings (13.3-13.9 ms a frame, load average 37-69). Hakone, Yokohama and the dry sunrise roads checked.
- **A textured wet road** (fourteenth pass). The user: "the road is more textured in the cutscene style mockups." Up close the repaints draw a wet road as organic blobs of reflected light and dark asphalt with pebble specks, gold where the lamps reach and pale specks on the dark; ours was a regular mosaic of one-cell horizontal dashes, which read as scanlines.
  - **Ripples** replace the dashes in light columns (`wetRipple` 1): two octaves of value noise, blobs about `wetRippleCells` 4.5 cells wide and `wetRippleRows` 4 rows tall, holes where the field falls below `wetRippleHoles` 0.42, `wetRipplePebbles` 5% dark specks, and tones from 0.62 to 1.15 of the reflection. Across, the field is laid out in the column source's own world-anchored lateral cells (every cell of a column shares them, so the blobs stand upright on screen and ride sideways with the light; the current cell's own position sheared them toward the vanishing point), at a power-of-two lattice level with the two nearest levels blended; down, on screen rows (counted from each column's source, the blobs sheared along a sign's slanted lower edge). `wetRipple` 0 restores the dashes.
  - **Drizzle** (`wetDrizzle` 0.05): on a wet road (wetness 0.65 to 0.85 and up), that share of wet cells takes a pale speck re-rolled about every other frame, on screen cells: in a still frame the speckled asphalt of the repaints, in motion a light drizzle, and the near road's texture where it slides too fast for glitter.
  - Glitter on dark asphalt is now a pale cool blue-white (OKLab chroma 0.035) instead of saturated violet, which read as lavender snow on the rainy dusk road; on lit ground it keeps the light's hue. The cars' raindrops are warmer, catching the street lamps.
  - Motion, measured over six consecutive frames at 25 m/s (share of road pixels changing by more than 40/255 a frame): dashes 16.1%, ripples 17.0%, ripples and drizzle 17.2%; most of that is the scene moving. Cost within noise (12.9-13.1 ms a frame).
- **Gold reflections** (fifteenth pass; `wetReflectionWarmth` 0.75). The repaints draw the whole wet road gold under the street's light, the white SORA billboard's reflection included; ours mirrored it cream-white. Pale reflections (relative OKLab chroma under about 0.1) now move 75% of the way to the sodium lamps' gold (linear 1, 0.55, 0.22) with their luminance kept, so the road's mean light is unchanged (measured 95, 58, 56 before, 97, 58, 52 after); tail lamps and neon keep their hue. It follows the lamps' night strength (`fleckSplit.w`), so the sunrise road keeps the sky's peach.
- **Dusk, unresolved.** The dusk repaint's road carries strong gold columns from lit ground-floor rooms that our scene keeps behind a stone retaining wall: a screen-space reflection cannot see them, and neither stronger lamp columns (`lampColumnGain` 3.2) nor a stronger sky mirror (`wetPatchCap` 3-5, `wetSkyReflection` 0.6-0.9) closed the gap in tests.
- **Streaks down the road** (sixteenth pass). Near the camera the repaints break a reflection into organic blobs, down the road into long vertical streaks. The ripples now ease from the near shape (4.5 cells by 4 rows) to `wetRippleCellsFar` 2.5 by `wetRippleRowsFar` 11 between 6 and `wetRippleFarStart` 12 m (the reflection's own distance), so a wide lit source such as the SORA billboard mirrors as a bundle of streaks rather than a block.
- **Shop fronts in the wet ground** (sixteenth pass). The repaints paint the pavement and road under every lit shop gold. Our screen-space trace from the pavement finds no surface there (the reflect view shows sky), and shorter traces (`wetMaxDistance` 30-60) did not change that. The four nearest lit shop fronts ahead of the camera (more than 9 m along its view) now join the street lamps as analytic column emitters (`GroundEmitter.head` false, `maxCells` 16): warm columns from the ground under each shop light, as bright as the shops are lit (none by day). They are no lamp heads, so the linework draws no lamp core or halo for them and they do not count toward the lamps' night level; four of the sixteen emitter slots are kept for them in the period city. The effect shows mainly as gold streaks on the road below the shops; the pavement itself still reads darker than the repaint's. Cost within noise (12.9-13.2 ms a frame).
- **Horizontal waves and vertical streaks** (seventeenth pass). The user: "the road is totally different. cutscene road has horizontal wave patterns and lights that are vertical reflections. yours doesn't have this so cleanly." Up close, the cutscene's wet street (`radio-rain-v1.png`) and the repaint draw every light's reflection as a vertical streak of short horizontal strokes, dense at its core and thinning to sparse dashes at its edges, cut by horizontal wave lines that run across the whole road; the dark road between carries fine blue-violet ripple marks. Ours had organic blobs, drizzle specks and glitter trails, with no shared horizontal structure. The wave mode (`wetWaves` 1) replaces them:
  - **Wave bands** (`waveBand`): screen rows, so every reflection breaks along the same wave lines; `wetWaveRowsNear` 3.5 rows apart at the bottom of the screen, `wetWaveRowsFar` 1.8 at `wetWaveHorizon` 0.55 of its height and above (the band coordinate is the integral of one over the period, so it never chirps), wandering a little across the screen. Below `wetWaveThreshold` 0.33 a band is a trough.
  - **Ripple dashes**: every reflection (screen-space trace, lamp and shop-front columns) is drawn as horizontal dashes of 2-4 cells on screen rows, each with its own threshold, its density following the reflection's light (full at `wetWaveDashFull` 0.6, exposure-scaled), thinned to `wetWaveStreakFloor` 0.2 between vertical streaks about `wetWaveStreak` 5 cells apart (anchored to the reflected source's lateral position, so they ride with it), and denser on crests than in troughs. A dash keeps the reflection's colour; the gaps fall to `wetWaveTrough` 0.1. Each row's reflections shift up to `wetWaveJitter` 1.5 cells sideways, smoothly from row to row, so a streak wavers.
  - **Ripple marks**: `wetWaveDashBase` 0.15 of the dark road (1-2-cell marks on their own partition) take a faint blue-violet sheen of the night's ambient colour (`wetWaveSheen` 0.045).
  - **Tail-light streaks** break on the art grid's own screen rows (`TailStreaks.setArtCell`), some whole rows dark, more toward the far end.
  - Off by default now: the organic ripple blobs (`wetRipple`), drizzle (`wetDrizzle`) and glitter trails (`wetGlitterTrail`); glitter is down to 0.05 (0.025 since the twenty-first pass) and the asphalt's mottle to 0.15, since the ripple dashes carry the texture. Pale reflections turn further toward gold (`wetReflectionWarmth` 0.9).
  - Steadier in motion: over six consecutive frames at 25 m/s, the share of road pixels changing by more than 40/255 a frame fell from 17.6% (blobs, drizzle, glitter) to 8.1%. Cost unchanged (13.3-13.6 ms a frame). Hakone, Yokohama, Tokyo dusk (the marks thinned after its rainy road read as grey static) and both dry sunrises checked.
- **Car detail** (eighteenth pass). Against the cutscenes' cars (crisp badges, a legible plate, moulded lamps), ours flattened their detail away:
  - The plate drew one flat palette tone over its whole face. In full colour (`carExact`) it now draws the model's own plate texture (its green number on white), lifted to the held plate tone's lightness so the lettering keeps its contrast, its chroma halved so it stays white under the tail lamps.
  - The flat lamp tones (refine round 3) keep their family colours and now take the lens texture's ridges in full colour (the cell's light against its section's, 0.78-1.18).
  - Pale, nearly neutral cells on a coloured car (SORA's roundel, the club strip, white specular streaks) are kept out of the highlight knee and the livery hue lock, so they stay white instead of being pulled down and tinted toward the livery.
  - The race cars' roof and bonnet roundels have a wide white ring (30% of the radius, `soraEmblemTexture(url, size, ring)`; the garage viewer keeps the thin one), so the exact emblem's red disc reads on a red roof at the chase camera's low angle.
  - Raindrops on the paint went from 5.5% to 2.2% of the eligible cells: they read as noise beside the cutscenes' clean bodywork.
- **Glossier car paint** (twenty-first pass). The cutscenes paint a red car at night with the street's warm light along its flank and boot lid; the car paint stage held lit red on the palette's crimson ramp (`carCrimson` 1) and pressed highlights above L 0.74 to a third of their rise, so the local reflection probe's warm streaks (the cars already reflect the real street through a cube probe, `reflections.ts`) came out as flat red. Now `carCrimson` 0.15 (the ramp only leans on it), `carLobeKnee` 0.84 and `carLobeKeep` 0.65: orange-gold reflections show along the flank and the boot lid's edge at night, and the sunrise and dusk cars are unchanged to the eye (no coral or salmon).
- **Fewer ripple marks on lighter roads** (twenty-first pass): the marks thin to a quarter where the road itself is lighter (dusk, sunrise), where they read as grey static; glitter halved to 0.025.
- **The city sky** (twenty-second pass, `painted-sky.ts`). The repaint's night sky is thick with stars and its low clouds are red-magenta streaks lit from below; ours had few stars and plum-pink edges only on each mass's lowest cells. The star lattice is finer (rows 0.03 rad, 210 columns at the horizon, from 0.045 and 140) and Tokyo's density 1.5; low over the street (below about 0.17 rad) whole cloud masses now take the city's red-magenta glow in broad patches (`skyRaceCityGlow`, a slow lattice), and the glow is redder (1, 0.3, 0.5).
- **Matching every environment** (twenty-third pass). The user: "don't stop until it looks like the cutscenes ... render sample race frames in the same style as the cutscenes and compare across environments until they all match." Codex repainted a race frame of each course in the cutscene style with our camera kept (Hakone and Yokohama nights, Nikko sunrise, Tokyo sunrise, besides the Tokyo night and dusk frames of the twelfth pass; `art/reference/mockups/`, prompts in `docs/art-prompts/race-mockups-v1.json`). Each pair was measured region by region (OKLab lightness quantiles, chroma, hue, and the share of warm-lit cells) and the gaps closed where the renderer was at fault:
  - **Dusk and sunrise exposure** (`dayExposure` 1.45, eased out toward night). Their frames sat a step dark in the midtones (OKLab L median 0.18-0.28 against the repaints' 0.23-0.36) while the nights matched. The painted sky keeps its authored colours (`gradeSkyExposure` divides the lift back out of sky cells). Tokyo sunrise now measures p10/p50/p90 0.18/0.33/0.70 against 0.20/0.35/0.67.
  - **A high mackerel sky at dusk and sunrise**: two more cloud strata (0.42 and 0.59 rad) that only form by day (`skyRaceDay`), deeper violet cloud bodies at sunrise and more saturated lit edges, as the sunrise repaints fill the upper sky.
  - **Hakone's night**: the sky a step darker and less saturated (chroma 0.157 against the repaint's 0.113; new `mountain` stops), a broken cloud deck on the mountain and harbour nights (cloud amount 0.55, was 0.14), tall layered mountain ridges on the horizon and no far city (`skyRaceSkyline`); Yokohama's horizon a denser, taller lit city across the water.
  - **More lit rooms**: at night 72% of upper windows and 90% of ground floors (were 55% and 75%), at sunrise 50% and 75% (were 5% and 18%), as every repaint lights its rooms.
  - **Road reflections**: `wetReflection` 3.2, `wetWaveDashFull` 0.35, `wetWaveTrough` 0.2, `wetWaveStreakFloor` 0.35, and shop fronts may take every emitter slot the lamps leave free (up to eight). Warm-lit share of the road at night, ours against the repaint: Tokyo 0.268 / 0.254, Hakone 0.109 / 0.151 (was 0.045), Yokohama 0.053 / 0.113 (its warehouses have no lit fronts).
  - **Cars**: the roof roundel 0.84 m across (was 0.62), car paint taking a third of the shadow drive (a white car's roof went mauve), and after dark the cars take more of the local reflection probe (`setDetailedCarNight`: envMapIntensity up to 2.2) and SORA's emblems light a little from within, so the roof emblem reads as a bold red disc.
- **Stones, streaks and the dusk road** (twenty-fourth pass; with the street-routes session's measures of Irohazaka, Aizu, Kyoto and Nara against their repaints).
  - **The wet road is a mosaic of small wet stones** (`wetStones`), as the rain-night target and every repaint lay it. Its courses are `wetStoneRowsNear` 2.2 rows tall at the bottom of the screen and `wetStoneRowsFar` 1 at the horizon (the waves' row integral). The stones are irregular Voronoi cells about 1.4-2.2 times as wide as tall, with one-cell gaps where a stone is big enough. A gap is darker than its stone (at most half its tone): when the gaps of unlit stones kept 12% of a bright shop front's mirror, every dark stone was outlined in gold, a woven curtain over the near road. Every cell of a stone mirrors what its centre mirrors (the column search runs from the centre), so a light's streak is a stack of lit stones.
  - **When a stone lights.** A stone is lit whole, by its own hash against the streak density, which counts only as far as the reflection outshines the ground's own light (a cell's own, unstretched mirror lights few). Lit stones take a few tones and a lifted upper rim. Unlit ones keep 3% of the reflection (`wetWaveTrough`) and a faint sheen of the night's ambient colour, so the road between the streaks stays navy.
  - **Streaks.** Light columns break into streaks about 7 cells apart, keeping about 45% of a broad reflection's width (`wetStoneStreakDuty`). The edges are sharp and the troughs mild, so a streak is a continuous column broken by thin gaps. The streak coordinate is the source's camera-relative lateral position over the cell size at its depth: about its screen offset, the same for every source down a screen column, so the streaks stand upright and ride with their sources. Adding the accumulated lateral travel, which divided by each source's own cell size differed with its depth, scattered a lit shop front's many sources into a random field. A column fades toward the camera as 1 - (rows / reach)^2.5 (`wetColumnFade`; linear before), so the far street's streaks reach the bottom of the frame. A street lamp's analytic column stays whole; a shop front's breaks up like the reflected columns. Before this, every highlight inside a lit shop window streaked into one field of solid gold.
  - **The column window reaches 224 cells** (every fourth row past 96), so the far street's streaks reach the bottom of the frame (`wetColumnDown` 200), and half the mirror is kept where the road is seen steeply (`wetFresnelFloor` 0.5).
  - **What never stretches into a column.** The sky does not, unless it is as bright as the sun (`wetSkyColumn`), and neither do canopy hits (both are flagged with a negative trace alpha). By day and at dusk the column thresholds are 3 times higher, easing to the night's by half night strength (`wetColumnDay`). At dusk every facade lit by the sky had cleared them, and the road mirrored the whole street as a pale cream mosaic. Eight times higher cleared the mosaic but also the lit windows, which the dusk repaints streak as long gold columns. A light's column needs less contrast with the ground than a cell's own mirror.
  - **Reflection knee.** Reflections above `wetReflectionKnee` 0.6 keep a third of the excess and gain chroma (`wetReflectionChroma` 1.3), so streak cores stay gold rather than cream.
  - **The damp dusk road.** It loses 80% of its direct light and image-based specular and 70% of its ambient (`DUSK_ROAD_DIM`, `DUSK_ROAD_AMBIENT_DIM`, through the road finish's pool, environment and new ambient dims; cache key v5).
    - **The fleck reference.** The ground stage's ambient reference is scaled by the share of ambient kept over the share of direct light kept, so it measures the lamp pools as dimmed. Measured against undimmed pools, it had taken a damp road's sky light for lamp light and gathered it into amber flecks over the whole carriageway.
    - **The night road dims from a damp road on** (wetness 0.35 up, was 0.55) and loses up to 80% of the pools' direct light (was 60%): Hakone's damp night road (0.6) had kept nearly all of its lamp pools and read as pale grey-violet asphalt between the streaks.
    - **Kerbs and pavements are wet paving too.** They share the road's environment, pool and ambient dims (`shareSpecularLimits(..., wetPaving)`); lit in full, the concrete pavement under Iimoriyama's lamp read as a pale gold band where the repaint keeps it dark and wet. Aizu's Iimoriyama frame went from 0.32 to 0.30, Akechidaira from 0.47 to 0.43 and Tokyo's dusk from 0.19 to 0.18.
    - **A soaked road shows a pool as its reflection, not as lit grit:** the flecks thin by up to 70% between wetness 0.6 and 0.9 (`fleckWetCut`). A small further gain on those two frames; drier roads keep theirs.
    - **The real source of the grey dusk road** was the lamps' overlapping specular on the wet road. The pixel-art spot-specular ceiling is now 0.01 (`PIXEL_ROAD_SPOT_SPECULAR`, was 0.12). With it, Tokyo's dusk road median falls from 0.34 to 0.28 against the repaint's 0.23, and the night road is unchanged.
  - **Result.** Kyoto's Shijo dusk road (x 0.2-0.8, y 0.62-1) now measures L p10/p50/p90 0.19/0.38/0.67 with lit share 0.093, against the repaint's 0.19/0.36/0.76 and 0.139. It was 0.30/0.63/0.88 and 0.39.
  - **Water** (the moats, Nara's ponds) is half rough with a fifth of the environment. At roughness 0.3 it kept a specular sheen of its own at grazing angles and read as a flat pale salmon sheet. Fully rough without the environment (the twenty-fourth pass), the moats of Aizu and Nijō-jō were black slabs merging with their stone walls, where the repaints paint a dark violet mirror carrying the sky's glow. A floor under the damp-patch cap (`wetMirrorFloor`) lets dark wet ground keep a dim sky mirror too.
  - **Lamp-lit cherry crowns** take at most 0.35 of direct diffuse (`BLOSSOM_DIRECT_CAP`). Blown out brighter than the lit windows, the Chidorigafuchi crowns mirrored as a broad pale bar down the road.
- **Sunrise and late-day skies.** Cloud bodies are lit coral and orange toward the sun and a lighter mauve away from it; deepened, they had read as grey-brown smudges. The popcorn puffs keep a third of the sunrise thinning, with their lit and shaded lobes drawn from farther apart in the gradient, as the community-dawn cutscene and the sunrise repaints contrast them. The grade's day chroma is 1.2 (was 1): every repaint of the dusk and afternoon frames was 15-35% more saturated. The painted sky, which already matched, keeps 1 (`gradeSkyChroma`, as `gradeSkyExposure` keeps it out of the exposure lift): lifted, the Aizu and Irohazaka skies' chroma went from 0.13-0.15 to 0.16-0.18 against the repaints' 0.13-0.15.
- **Yokohama's far city** stands denser and taller: 220 tower slots a turn (were 44), 70% of them built, 4-10 degrees tall and several cells wide, their window grids 70% lit, as the harbour repaints line the far shore with lit towers.
- **Yokohama's bay mirrors the far city**: below the waterline the painted water reflects the skyline's lit windows as broken vertical streaks (the mirrored point, stretched over three rows and broken into whole-row ripple dashes, more of them nearer), as the harbour repaints draw the bay. Where the quay's container stacks stand in front of the water, as in the arcade frame, little of it shows.
- **Hakone's mountains at night.** Where the mountains are tall the night sky over them holds the towns' haze (a lighter violet below 9 degrees), and the ridges are darker, so they read as silhouettes as the Hakone repaint paints them; at the sky's own navy they were hardly there.
- **The street routes' golden hours** (the `lowSun` mood: a route with a sun bearing).
  - **Sun.** The key light swings to the route's bearing, and the painted sun sets on the horizon at the vanishing point (`LOW_SUN_ELEVATION` 0.03 rad) while the key keeps 8 degrees. The bearing holds through dusk, so the afterglow stays ahead where the route heads into it (Akechidaira, from 0.50 to 0.47); swinging back to the dusk key had put the glow behind the camera. The golden sky holds through dusk too, fading into the night below daylight 0.3, as Akechidaira's repaint keeps an orange afterglow over the mountains (0.43 to 0.41).
  - **Lamps.** Street lamps, their pools and the period city's globes are off by afternoon light, fading in between daylight 0.85 and 0.62. Lit, the near shopping-lamp globes drew as white clouds, and their pools flecked the sunlit asphalt.
  - **Light.** A warm fill (`#e8b07e`, plus 0.3) and a brighter key (plus 1.2) whose shadows stay open (shadow intensity 0.55). The asphalt is warm grey (`#c6b4a2`) with a glare sheen toward the sun (key road specular 0.45). Irohazaka's near road (bottom 16%) measures L p50 0.33 against the repaint's 0.49; it was 0.23.
  - **Maples.** Autumn maples are crimson, orange or gold tree by tree, with a third of the cherries' glow; one orange over every crown read salmon.
  - **Golden sky** (`setRacingGolden`, eased in between daylight 0.6 and 0.85). The low sky toward the sun deepens to orange-red, the whole sky is 15% more saturated, and the upper sky keeps 40% more of its violet toward the sun. The repaints glow orange only low down, with gold-lit clouds against violet above; ours had been cream-peach and salmon all the way up. Irohazaka's sky band (x 0.2-0.8, y 0-0.22) now measures L median 0.59 and 0.57 at laps 0.12 and 0.45, against the repaints' 0.59 and 0.60. Their lit clouds are still brighter than ours (lit share 0.08 against 0.2).
  - **Lit windows by route.** A street route may light nearly every window at dusk (`windows` in its mood; Kyoto and Aizu 0.9), as their repaints do. Tokyo's dusk repaint keeps most office windows dark.
- **The look of the light** (twenty-fifth pass; scored with `tmp/pixel-art/match-score.mjs`, which sums each region's OKLab gaps to its repaint over the sky, both sides, the horizon and the middle and near road).
  - **The dusk road mirrors the sky again.** An unlit stone keeps 85% of a cell's own mirror (`wetStoneMirror`: the sky, walls), and that mirror may reach six times the ground's own light (`wetPatchCap`, was 1.2), with the sky mirrored at half strength (`wetSkyReflection`, was 0.3). Light columns still drop to the trough between their streaks. At one band of the dimmed dusk road the mirror was gone, and the street routes' dusk roads read as black fields where their repaints mirror the evening sky as a violet sheen between the lamps' streaks. Kyoto's torii avenue went from 0.47 to 0.39 and Aizu's moat from 0.29 to 0.26.
  - **Streaks are vertical reflections broken along the ripples.** A stone's gaps are split by their orientation: between a stone and the next course (horizontal) they stay dark, the ripple breaks; between stones side by side (vertical) a lit stone keeps half its light (`wetStoneSideGap`), so a streak reads as one vertical stroke, not a dotted column. The gaps also thin out smoothly as the courses shrink toward a cell; a hard cut-off at 1.6 rows drew a seam across the whole road, darker below it.
  - **Tail-lamp streaks** are 0.4 m wide (were 0.26), about the lamp cluster's own width, as the repaints draw each car's twin red streaks (mean gap 0.229 to 0.225 over six frames).
  - **Options left off** after A/B: `wetStoneJitter` (calmer stone tones: no change on any frame) and `wetStoneCool` (an unlit stone's sky mirror tinted navy rather than the dusk sky's violet and pink: Kyoto's Shijō 0.246 to 0.258 and torii 0.439 to 0.454, since their repaints keep the wet dusk road's sheen warm).
  - **Streak variety** (`wetStreakVariety`, off): a slower second octave in the streak pattern gives varied widths and spacing rather than a barcode, but it thinned the lamps' streaks on the street routes' dusk roads (Kyoto Horikawa 0.34 to 0.38 at 0.4; the street-routes session measured the same), so it stays an option.
  - **Small stones read as smooth streaks.** Stones under about two rows tall (down the street) light, tone and rim as one: picked and toned stone by stone, the far road's streaks broke into gold glitter where the repaints draw smooth strokes. The mosaic's grain fades in between 1.6 and 3.2 rows, so the near road keeps its stones.
  - **Crisp streaks** (`wetStoneCrisp`): a streak's stones are lit together and its edges cut sharply, rather than each stone picked against the soft density, which broke the far street's streaks into gold dust. The scores barely moved; the streaks read cleaner.
  - **Streaks.** Many thin streaks rather than a few broad ones, as the Hakone and Kanda repaints draw them: lamp columns 2.5 cells wide (were 3), broad reflections split every 4 cells, keeping 35% of the width (`wetStoneStreakDuty`), and a faint blue-grey grain on the dark road between them (`wetWaveSheen` 0.03). Wider (5 cells, 60% every 6) raised Kanda's road lit share from 0.115 to 0.137 against the repaint's 0.18, but turned Hakone's and Yokohama's wetter roads into gold curtains.
  - **Amber windows.** At dusk the windows' gain was 1.6, lifted by the day exposure to about 2.3, brighter than at night (2), and the grade's day light-chroma compression (0.4) took most of what chroma survived the tone map's shoulder: the dusk windows read cream. The dusk and sunrise gains now match the night's radiance (1.15, 0.95), the day compression is 0.15, the window light deeper amber, and a lit window keeps less of the dusk sky's glare. Kyoto Shijo's lit window chroma went from 0.08 to 0.12, against the repaint's 0.15.
  - **Sunrise clouds** are violet masses a step lighter than the sky, with fewer puffs lit (42%), their lit undersides pink and orange, as community-dawn and both sunrise repaints draw them. Lit coral whole (the twenty-fourth pass), they washed out the sunrise sky. A violet upper sky toward the sun was tried and rejected: it darkened Tokyo's sunrise and Irohazaka's afternoon skies below their repaints.
  - **Golden hours.** The key stands at 30 degrees (the painted sun stays on the horizon) and brighter (plus 2). At 8-20 degrees the roadside trees' long shadows covered the whole road. Irohazaka's frame went from 0.55 to 0.31. A late-day route's road dries through its golden hours as it does toward Tokyo's sunrise (wetness 0.2): its repaints keep the afternoon road dry under the low sun, wet only after dusk, and half dry, the leaf carpets on the verges glittered like a wet road. The dry asphalt is a light neutral grey (`#c6c2c6`), warmed by the low sun where the camera faces it, with a little glare (0.2); a warm albedo turned the road gold where the camera looks away from the sun (Irohazaka lap 0.3, whose repaint paints it cool grey-violet). The region score prefers the wet road (Irohazaka lap 0.45: 0.43 wet against 0.50 dry, since the repaint's road is lit warm by the sun and scattered leaves), but the dry road is what the repaint draws.
  - **Street lamps every 22 m** (were 26), 20 a side, every head a far light (capacity 40), as every repaint lines its roads with lamps. Over seven deterministic frames the mean gap was 0.275 at 26 m, 0.259 at 22 m and 0.271 at 18 m; frame by frame it swings widely with where the lamps fall (Tokyo's dusk road 0.31 at 26 m, 0.16 at 22 m), partly because each repaint kept the lamps where our frame had them.
  - **Measuring.** Other sessions edit the city concurrently, and the dev server reloads their work, so A/B variants are compared only within one capture run (one page load); runs minutes apart differ by more than most changes.
  - **Shop fronts and facades.** A shop front's flat glow is 0.2 (was 0.5) and its room shows from 16 scene pixels across, so the stall inside reads at a lamp-lit middle tone; before, Kanda's near shop front was an orange fog over a faint room. The lamps' wash on the facades is 0.5 (was 1.2), capped at one head's worth. Window rooms are 1.4 (was 1.9).
  - **Cars under a lamp.** A street lamp's, shop light's or headlight's cone puts at most 1 (scene-linear luminance) of irradiance on a car (`CAR_SPOT_CAP`, a cap after each spot light in the car materials' lighting); the key light and the sky are untouched. With the lamps every 22 m a pool often stands right over the cars, and its full 600 cd a few metres up washed Akechidaira's red coupe out to salmon and its windows to pale grey, where the repaint keeps the paint red and the glass dark.
  - **Water mirrors in full.** The period city's water material writes alpha 0.5 into the pixel pass's scene target (opaque, so nothing blends it; the canvas has no alpha), and the pass treats those cells as water at any road wetness: fully wet, the sky mirrored in full, without the road's stones, flecks or damp-patch cap. Nara's ponds and Yokohama's harbour now carry the far shore's lights as long streaks; they were dark navy under a bright afternoon sky.
  - **Street-tree leaves under a lamp** take at most 0.08 of direct diffuse after dark (`FOLIAGE_DIRECT_CAP`, the same cap as the cherries'), so Kanda's kerb trees read dark olive-green with a few lit leaves rather than bright yellow (Kanda 0.295 to 0.280, the office frame 0.230 to 0.222).
  - **Street trees at night** take fewer amber leaf glints (0.15, were 0.35 and 0.45 near the lamps; none since the twenty-sixth pass) over a 5 m lamp reach (was 6). With the lamps closer together, Kanda's kerb trees had turned bright yellow, where the repaints keep them dark green with a few lamp-lit leaves. The lamps' light on the cherry crowns stays capped only after dark.
  - **Maple crowns are mostly crimson.** Five tones, four of them crimson to vermilion and one orange, tree by tree. Each repaint's crowns are about 70% crimson, where a third each of crimson, orange and gold read two-thirds orange (the street-routes session's hue census). By day the crowns take the painted crown light the street-routes session's flora and authored trees use (`autumn-foliage.ts` `crownLightGlsl`): the crown keeps its hue through light and shade, and its highlights stay under the tone curve's shoulder rather than paling to peach. At dusk the crown light held the lamp-lit crowns under its ceiling, darker than the repaints' lamp-lit reds, so it fades out below daylight 0.8.
  - **Autumn routes.** Maples stand 8 m apart in two rows (2.9-3.1 m and 6-9 m out), from a pool of 40, and the hillsides take the street-routes session's leaf drifts (`createSlopeTerrain`'s `autumn`).
- **Lobbies, rooms and walls at night** (twenty-sixth pass; scored on seven street frames with `match-score.mjs` and with `tmp/pixel-art/texture-score.mjs`, which compares the road's texture with the repaint's: lightness autocorrelation lengths across and down, in art cells, and the mean step between neighbouring cells).
  - **Office lobbies light with the shops**, each pane showing a bright office room. The room behind blue blinds is never used: the night grade turned it violet across a whole lobby. At 60% lit, with their rooms at 45% brightness, Horikawa's office stood dark at street level, where every office repaint's ground floor is a lit glass hall. That frame's left side went from 0.71 to 0.50, the frame from 0.340 to 0.305, and the seven frames' mean from 0.237 to 0.231. The office frame's right building now lights its entrance too, which its repaint keeps dark (that side 0.22 to 0.46). Lighting 80% of lobby panes recovered none of it.
  - **A lobby's room is amber** (`inside` × (1.1, 0.84, 0.58)): its fluorescent office read salmon-pink behind the glass, where the repaints' lobbies glow warm (0.229 to 0.228; 1.4 times as warm gave it back).
  - **Windows show their rooms from 40 scene pixels across** (was 70), as the repaints' office windows show desks, plants and people. The scores did not move.
  - **Walls lose 70% of direct light after dark** (`wallDirectCut`, was 45%). A street lamp a few metres from a pale wall lit it as a broad beige panel (the moat frame's flats); the mean went from 0.232 to 0.229, and 90% gave 0.232 back. The lamps' wash on the facades was not the cause: halving it changed that wall by one level in 255.
  - **Street trees after dark.** Their trunks and branches take at most 0.08 of direct diffuse (`BARK_DIRECT_CAP`, as the leaves do), and leaves and bark at most as much of the lamps' specular. The lamps' leaf glints are off (`foliageLampGlint` 0, was 0.15). Beside the office frame's lamp the kerb tree stood as a bright orange trunk under a crown dotted with gold, where the repaint keeps a dark mass with a few lit leaves. That frame went from 0.266 to 0.244. The trunk is still warmer than the repaint's.
- **Golden-hour shadows open with the sun behind the camera** (`GOLDEN_SHADOW_OPEN_BEHIND` 0.85, 0.55 since the crowns let sun flecks through: see *Sun flecks through the crowns* below; 0.45 with it ahead, blended on the key's bearing against the car's heading). Nara's true-sun repaints paint the road and verges sunlit, the long tree shadows across them light. At 0.45 the shadowed ground kept 40% of the key and the road read near black. Nara Park went from 0.436 to 0.414 and Wakakusa from 0.343 to 0.296; with the sun ahead (Umagaeshi) nothing changes, and the six golden frames' mean went from 0.363 to 0.359. Irohazaka's bends have the sun behind too, but its repaint keeps the road in the valley's shade, which the race-local shadow map cannot cast: opened, that frame went from 0.341 to 0.380. So a route whose own hills stand higher toward the sun (its `sunHeight`, Irohazaka's mountains) keeps its golden shadows with the sun behind as well; the bends came back to 0.329 and nothing else moved. Opening every golden shadow instead cost Umagaeshi 0.335 to 0.395. The road's golden albedo is unchanged: four albedos tied (a lighter grey helped Nara and cost the bends).
- **Golden-hour clouds away from the sun are front-lit**: their lit lobes and undersides turn coral and orange, more so the farther from the sun they stand, where they kept the away gradient's lavender. Nara's true-sun repaints, with the low sun behind the camera, paint the clouds ahead lit warm. Over seven golden frames the mean went from 0.368 to 0.357, every frame the same or better (Wakakusa 0.296 to 0.270, Akechidaira's dusk 0.421 to 0.409). Keeping the golden hours' extra 15% saturation only toward the sun was worse (0.371).
- **Lit rooms and shops in the golden hours**: a late-day route lights 90% of its windows and shop fronts as its golden hours come on, 80% brighter (`GOLDEN_WINDOW_SHARE`, `GOLDEN_WINDOW_GAIN`). Nara Sanjō's true-sun repaint lights the tea shop and the rooms above it against the low sun, where ours stood dark; the frame went from 0.212 to 0.189, and the golden frames without buildings are unchanged.
- *Tried and left out*: the sunrise's disc and halo drawn for the golden afternoon sun, as two of Irohazaka's repaints paint the low sun ahead. In every golden frame our sun stands outside the view or behind the crowns, so nothing changed (the repaints place it for the picture).
- **Walls lose 20% of direct light in the golden hours** (`setPeriodCityGolden`; upright faces 50% since the dynamic-range pass's day stretch: see *Sanjō's façade in the golden hours* below). Under the low key the pale tile of Nara Sanjō's zakkyo blew out to flat peach (OKLab L median 0.70, 41% of it above 0.7), where its repaint keeps a warm beige tile grid (0.63, 8%). That side of the frame went from 0.50 to 0.16 and the frame from 0.262 to 0.229; a 35% cut overshot (0.241).
- **Tried on the wet road and left out** (twenty-sixth pass).
  - *Broader streaks for near sources* (more of a near reflection's width kept): every frame worse, the mean 0.237 to 0.272.
  - *Streaks every 8 cells* (`wetWaveStreak`, was 4), with or without a wider sideways spread (`wetSpread` 4). The texture comes nearer the repaints' (texture gap 0.305 to 0.280: our streaks are 3-5 cells across where the repaints' are 6-13), but the region score is slightly worse (0.231 to 0.235), and frame by frame it is a toss-up: Aizu's moat is better on both, Horikawa worse on both. The Hakone and Yokohama night repaints draw many thin streaks, so they stay every 4 cells.
  - *Bigger stones near the camera* (courses 3.2 rows, 1.8 times as wide): cobbles that read at full size, as the repaints draw them, but a darker road, and both scores worse (0.244 to 0.251, texture 0.287 to 0.300).
  - *Fewer streaks* (duty 0.28, with the wider spacing): worse on both.
- **Shijō–Gion's horizon** (0.51, the worst region left on the street frames) is the repaint's sky: it paints a bright coral afterglow low over the street end, but there the route runs east toward Yasaka, with the November sunset behind the camera. As at the torii avenue, that is a repaint error.
- **Measured: the facade relief is free.** With the twentieth pass's wall relief switched off the frame took 14.2-14.4 ms, with it on 12.4-12.6 ms (the same host load): the 1 ms seen after that pass was run-to-run noise, which under this load is about ±1 ms between runs.
- **Cost of the stones** (twenty-fourth pass; 1920 x 1080, Kanda, timed with `gl.finish()`, load average about 11): 7.3 and 7.4 ms a frame with the stones against 7.1 ms without, within run-to-run noise.
- **Cost** (1920 x 1080, Tokyo, timed with `gl.finish()` after each frame, A/B within one run, load average about 10): about 13 ms a frame. Far lights cost nothing measurable, glitter and trails about 0.4 ms, and the lower column threshold is within noise; hiding all window glass saves about 1 ms. The production loop in headless Chrome still presented about 27-29 fps with 24 ms of callback time, so the frame is bound outside the renderer's GPU work.

**Still short of the target.**
- The twenty-fifth pass brought the mean region gap over the repaints from 0.317 to about 0.28-0.30 (fifteen frames); the twenty-sixth took the seven street frames from 0.237 to 0.228. What remains is mostly composition the repaints add or change: water and lit far shores beside the road (Tokyo's moat, Yokohama's bay behind the container stacks), mountains and a valley in view (Irohazaka's maple bend), rows of lamps, stalls and people. Two repaints invent light the routes cannot have: the sunset glow behind Kyoto's torii (Jingu-michi faces north, the November sunset is west-south-west) and Nara's suns on the wrong side; their gaps are the repaints' errors.
- The wet road's streaks are thinner than the street routes' repaints' (3-5 cells across against 6-13) and its stones smaller (2-3 cells at the bottom of the frame against 7-9), but the Hakone, Yokohama and Kanda repaints draw thin streaks, and broader ones tie on the scores. The streaks also cover less of the road than the repaints'. Lit share of the road (x 0.2-0.8, y 0.62-1), ours against the repaint: Kanda night 0.115 / 0.182, Kyoto Shijo dusk 0.104 / 0.139, Kyoto torii 0.093 / 0.172. The street routes' dusk repaints paint broad gold sheets under every lamp; Tokyo's dusk repaint paints a navy road (ours 0.28 against 0.23 median).
- Golden-afternoon clouds are lit more dimly than in the street routes' repaints (sky-band lit share 0.08 against 0.2).
- Hakone's and Yokohama's night roads are over-lit (near road lit share 0.06-0.09 above their repaints, warm share 0.07-0.13 above: solid gold columns where the repaints keep a dark pebbled road with tail-lamp streaks and a few speckled gold ones), while Kanda's is under-lit, under the same settings. Both arcade nights are damp (wetness 0.6), not raining, so a rain-only change cannot separate them.
- Nara's original v1 repaints placed the sun on the wrong side and remain composition references only. The corrected Sanjō, Sarusawa and Wakakusa v2 repaints and Nara Park v1 are available in `art/reference/mockups/` and are the current lighting references (October 30, 2026).
- Lit shop fronts now streak the road, but their interiors are still plainer than the target's rooms. (They read as rooms under striped awnings; see [the period city](period-city.md).)
- Lamp-lit crowns read as an even olive; the target's are near-black masses with gold-lit clusters.
- The far street now carries rows of lamps and lanterns, and its taller flanks lit windows, but the target's distance is a dense city before mountains; ours often ends in a bend or the Yasukuni torii. (Turning fog off for the city's self-lit materials barely changed the distance: it lacked light sources, not clarity.)
- At speed the near road's texture is radial trails rather than the target's still specks; that is what holds steady in motion.
- Measured under extreme host load (load average 47 to 140), 1080p ran about 40 fps with 34-36 ms GPU time. That isn't a usable number; re-measure the finer grid on a quiet machine.

## Known limitations (all stages)

The user has not yet compared the race with the cutscenes; nothing here claims a match. This list comes from the final review pack (`output/browser/pixel-art/review/`) and from the two critiques of refine round 2, which ran on the final code:
- style: `output/browser/pixel-art/critique-style/r3/`;
- motion: `output/browser/pixel-art/review/motion/refine2-verify/`.

The finalize stage changed no rendering code.

In every mood the frames read as pixel art in the cutscene palette family: square 560 × 315 cells, a crisp HUD, and 88-108 palette-exact colours per frame with no off-palette cells. They do not yet read as the same drawn language as the cutscenes. The style critique scored 6.5 of 10 overall:

| Mood | Score |
|---|---|
| Hakone | 6.5 |
| Harbor | 5 |
| Nikko | 6 |
| Tokyo night | 6 |
| Tokyo dusk | 7.5 |
| Tokyo dawn | 6 |

**Style.**
- **Facades at speed** are smeared by the wall motion filter: windows, pipes and the SORA board's emblem (open decision 1; `output/browser/pixel-art/review/sheets/facades-at-speed-4x.png`). At rest they hold drawn structure but stay flat, with no lit night windows (scenery).
- **Lit shoulders, verges and pavements.**
  - The road itself is fixed: violet-grey with sparse amber flecks. Hakone near road: L0.32-0.33, 5% orange cells.
  - Lamp-lit shoulders and Tokyo pavements are regular courses of 2-4-cell amber dashes that read as brick paving. Hakone shoulder: L0.39, 67% orange. harbor-wide's lit ground: L0.31, 31% orange.
- **Sunrise skies.**
  - In Nikko and at Tokyo dawn the popcorn clouds are as bright as the sun disc: 3.3-4.0% of sky cells lie above L0.9, against 0.1% in sunrise-wide.
  - The sun loses its value hierarchy, and the sky reads as confetti rather than strata.
- **Night darks.**
  - Dark cells are blue-slate where the cutscenes are plum and plum-brown: chroma-weighted hue in the L0.2-0.3 bin is h286-310, against h311-343.
  - Frames are darker overall. Frame p90: Harbor Run 0.22-0.29 against harbor-wide's 0.52; Hakone 0.36-0.46 against radio-wide's 0.51.
- **False glow orbs.** Two specular hot spots that are not light sources get lamp halos: a lamp's specular on the teal rival's rear wheel, and sun glare on a Nikko kerb.
- **Foliage.** Night canopies are featureless near-black masses, with no clump tones and no sky-side rim. Backlit Nikko trees are better, but some gold dots fall inside canopies.
- **Harbor Run** still reads as a tree-lined road. The painted crane is a 1-cell wireframe that reads as a "4", and the shore and water are hidden by the trees.
- **Reflection columns** are stacked dashes, but their breaks go near-black (zebra). A pale mottled patch remains beside the cars in Tokyo at 800 ms.
- **Thin geometry.** Overhead wires are perforated dashes. They are the main source of checker quads: 0.85-1.15% of cells, against at most 0.36% in the cutscenes.
- **Rails.** With world rims off, the generic glint stage still strings gold glints along sunlit rails in Nikko. The proposed fix, not built, is to reject glint candidates on elongated lit ridges.
- **Teal livery** is saturated turquoise: median chroma 0.056, against 0.037-0.041 for the cutscenes' sage teal.
- **Nikko shoulder:** a smooth cream glare band runs under the rail.
- **Distant lamps** at 40-150 m keep 3-5-cell cores and halos, so a receding row merges into a chain of orbs. The cutscenes draw far lights as single dots.
- **Cars** are about a fifth of the cutscene cars' size, so panel gaps and badges stay sub-cell and bright lines are sparse at night (see [car definition](#implementation-notes-car-definition)). Paint bands, red paint, lamp blocks, plates and glass are fixed.
- **Overlays.** The 2D rain is screen-space and uniform in density; the cutscenes vary it by depth and light.

**Motion.** Figures are A-B-A reversals (% of region cells per 60 Hz frame), pixel against clean, from the motion critique's production-loop clips on the final code.

| Problem | Where | Pixel | Clean |
|---|---|---|---|
| Night canopy boil (flag flips on 31% of cells) | Hakone | 12.2 | 5.0 |
| | Harbor | 13.8 | 5.6 |
| Walls at speed (filter on) | Hakone 259 km/h | 5.2 | 4.1 |
| Walls at 40-60 km/h (below the filter's start) | Hakone | 3.4 | 1.7 |
| Far road and verges at full speed | all tracks | 1.1-1.8 | 0.2-0.6 |
| Shop-tube and fixture halos, car stopped | Hakone | 2.0 | 0.1 |
| Near road while steering | Hakone lane change | 2.6 | 1.3 |
| | Tokyo corner | 2.4 | 1.1 |

- **Halos.** Moving shop-tube and fixture halos flicker 2.4-3 × clean; at a stop, whole rings re-roll.
- **Rival cars** flicker 2.3-3 × clean, mostly inside the bodies. Number plates step between tones.
- **Steering.** While steering, near-road dashes become 5-20-cell horizontal planks.
- **Glints** away from the player car: 40-48% last a single frame.
- **Whole frame** (the final 5-second clips in `output/browser/pixel-art/review/motion/final/`, the method in `output/browser/pixel-art/review/index.md`): A-B-A is 1.9-4.6% against 0.9-3.3% for clean, about 2.1 × typical (Nikko 1.1 ×).
- **Stable:**
  - near road on straights, equal to clean;
  - lamp-pool flecks and street-lamp heads;
  - the stop, with no texture pop;
  - the player car on straights;
  - the sky.
- **Next step.** The motion critique found the highest-leverage fix: a reprojected OKLab accumulation before quantisation. It would keep an art-size history of graded OKLab plus depth, clamped to the current neighbourhood, and address the canopy boil, mid-speed walls, the far ground and rival-car interiors together.

**Other.**
- **Performance** was measured on a desktop GPU (M4 Max, shared with other work) only. Real phone performance is unmeasured.
- **Arcade landscape layout.** At 844 × 390 the Arcade canvas backing is 844 × 640 (`#app` min-height in `style.css`, not the renderer).
- **Palette provenance.** Repaired on October 31, 2026: the generated palette records all 101 current cutscene inputs and keeps foliage and lamp tones exact. Earlier failed-test results in this document are historical.
- Stage-specific limits are listed in the stage sections above.


## Graphics takeover — October 31, 2026

Codex recovered the local Claude sessions **In-game racing graphics parity** (`1254b338-df44-4862-82a9-dc9244934533`) and **1986 Japan driving graphics** (`58bf466e-cf62-4302-8700-043a3b10cd3c`). Continue both as one graphics task: detailed 1986 Japanese environments rendered as crisp, full-colour pixel art matching the approved cutscenes. Preserve source artwork, accurate geography and sun directions, the exact centred SORA emblem, and the sprite exception for street people. The existing terrain-verge and Irohazaka shadow corrections were retained.

The optional locked palette was rebuilt from the 101 current cutscene inputs, with foliage and car-lamp colours required as exact anchors. The generator now preserves a livery highlight's warm hue shift when reusing nearby palette colours. The full-colour default remains in place; locked mode, parts previews and palette-derived drawn details use the rebuilt palette.

`node scripts/test-graphics-parity.mjs --url http://127.0.0.1:5180 --out output/browser/graphics-parity` provides maintained capture checks. It keeps one cloned native race state and timestamp per scene, checks repeated captures, and saves pixels, source state and errors. This establishes comparison repeatability, **not** cutscene parity. Keep visual inspection and moving gameplay checks: stationary captures cannot establish motion quality.

Current reference corrections: use Nara Sanjō/Sarusawa/Wakakusa **v2**, plus Nara Park **v1**. The older Nara images placed the sun on the wrong side. Historical city and renderer scores use different region definitions and must not be compared numerically with each other. New evidence is kept under `output/graphics-takeover-20261031/`. A brighter crown-light ceiling (.4/.7 rather than .3/.5) made little visual difference in Nara Park and was not retained.

Remaining work includes wet-road reflection coverage across the night/dusk routes, sunlit road and sky values, distant scenery and tree/ground detail, and motion stability. The existing hand-painted references still show a meaningful quality gap; passing unit tests or a lower colour-region score does not establish a visual match.

Takeover verification: 109 focused tests and 33 desktop/mobile street-practice checks pass; production build succeeds. The maintained harness passes exact repeated and identical-options captures on Tokyo, Hakone, Yokohama and Nikko. It conditions every capture with the same public render seek and warmup because the ad airship eases by render call and glow seeds retain history outside the pixel pass reset. These checks do not certify arbitrary stopped-frame or moving-frame invariance. Final evidence: `output/graphics-takeover-20261031/report.json`.


## Dynamic-range pass — October 31, 2026

The user's next priority was road bump mapping and the cutscenes' stronger dynamic range. Same-run grade comparisons on Kanda night, Nara's afternoon forest and Tokyo dawn found different problems at night and by day: the night floor raised shaded facades and dark asphalt too much, while the day grade left its upper midtones compressed. Raising overall exposure would brighten night lights that already match or exceed the references.

The night floor is now **0.14** (was 0.18), and the daytime upper contrast stretch **0.20** (was 0), around the existing L 0.38 pivot. Day shadow contrast stays off, so the already-dark afternoon road is not pulled down. Global exposure, sky grading and full-colour output are unchanged. Day car paint takes half of the upper stretch. The highlight taper retains the existing protection near white.

Evidence: `output/road-range-20261031/dynamic/` contains four same-page exploratory variants per scene; `output/road-range-20261031/final-grade/` validates the exact retained defaults against the old defaults with road relief disabled in both, isolating the grade. Kanda's whole-frame OKLab L p10/median/p90 went **.193/.298/.794 → .157/.263/.794** at the .14 floor (reference **.147/.265/.783**), with no added black pixels or white clipping. Nara's .20 upper stretch raised p90 **.610 → .637** and p99 **.837 → .880** (reference **.688/.882**). Tokyo dawn's p90 rose **.666 → .692** with .20, and p99 **.828 → .890**; it remains visibly detailed in the sign and wall highlights. The dawn frame uses a different progress from its available repaint, so its reference statistics are a mood check rather than a matched composition.

Rejected: a .12 night floor made Kanda too dark (.137/.244 p10/median) and added pure-black pixels; a .30 daytime upper stretch pushed Nara's p99 to .902 and produced more saturated-channel clipping. The .08/.10 lower contrast experiments also darkened the afternoon road, so the retained change only opens the upper range. Exact final-grade validation confirms the Kanda and Nara upper-range statistics above. Nara’s p10 remains .239, road median .302→.303, and black-pixel share .11% is unchanged: the final zero lower contrast preserves shadow tones. Its saturated-channel share rises 1.06%→2.38% (reference 1.69%); white-pixel share stays zero. The dawn numbers are still from the exploratory .20-upper/.08-lower variant; the retained zero lower contrast preserves its original shadow tones. Zero-white clipping is not zero per-channel clipping: saturated signs, paint and warm lights still reach an individual RGB channel's ceiling. This is a tonal-range improvement, not HDR display output or a claim of cutscene parity.


## Asphalt relief and preserved daylight — October 31, 2026

The scanned normal map already shaded the road material, but the pixel pass reconstructed a geometric normal from depth for reflections. Asphalt now adds one shared, stationary height field to both the physical shading normal and the pixel pass's reflection normal. Its three filtered bands represent 10 cm/6 mm aggregate, 65 cm/18 mm wear and 1.6 m/20 mm shallow undulation. Each fades as its features become smaller than the projected pixel footprint. The separate geometric normal still handles silhouettes, ground/foliage classification and wet eligibility. No mesh displacement or driving physics changed.

The opaque road material tags its scene-target alpha as .875 (water is .5); majority coverage selects asphalt in the post pass without a new render target. Relief affects the screen-space reflection ray, Fresnel, key-light glints and the analytic street-lamp reflection's vertical lobe. Water, paving and road markings keep their original material response. `roadRelief` defaults to 1, with 0 available for isolated comparisons. Strength 2 added distortion without useful additional depth. This shares the added height field, not the exact scanned tangent-space normal, with the post pass.

For dry roads, source detail also needed to survive the pixel grid. The authored 3 m scan now uses a deliberate **6 m art scale** on the road ribbon, and `roadSpeedSmooth: .35` retains only part of the ground filter on asphalt. Other ground keeps its existing smoothing. At 720p and 1080p the larger scan makes aggregate and cracks legible; stronger scan normals added little, so normalScale remains .55. Six-frame motion strips at 25 m/s favoured partial smoothing over no filtering. This is sampled motion review, not a guarantee for every camera or speed.

Source/resolve inspection found warm Nara asphalt (median OKLab b +.012) becoming purple in the grade (−.018). Dark albedo had incorrectly subjected physically warm illumination to the violet shadow drive. The grade now preserves positive-b source warmth on majority asphalt coverage during dry daylight; cool shade, non-road materials and wet/night grading keep their existing treatment. The protection eases out over wetness .2–.5 and with night level. `dayRoadColourKeep: 0` isolates the old behaviour. The world already folds rainfall into its road-wetness input.

Evidence: `output/road-range-20261031/accepted-parity/` contains final captures and exact repeated-frame checks on Tokyo, Nara and all three Arcade tracks. Turning daytime road-colour preservation off/on produces byte-identical frames on Tokyo night, Hakone and Yokohama. `comparison.png` shows the full pass before (left) and after (right), Tokyo above Nara; captured native state/options/time match across those source revisions. Production build and 81 focused tests pass. The adapted bundled web-game client also reaches live Nara driving after throttle/steer/brake input, with no console errors; screenshots and text state are in `gameplay-final/`.

Remaining visual gap: the Nara reference has a wider range of warm sunlight patches across the asphalt. The earlier broad-region median .302 included objects and was not evidence that the asphalt itself matched. Asphalt-only reference p10/median/p90 is .264/.343/.463, compared with .243/.269/.302 before the larger-scan and local-colour correction. This pass improves material readability, reflection response and tonal separation; it does not establish complete cutscene parity.


## Sun flecks through the crowns — October 31, 2026

The remaining gap from the asphalt pass was Nara Park's road (lap 0.6): one even shade where the cutscenes paint dappled sun on the ground under trees (`nara-detail-v1`). Forcing full-strength shadows showed why. The whole road lay in the shade of the roadside maples and of the forest behind them; removing either one's shadows still left it shaded, removing both lit it. The procedural crowns are closed leaf meshes and the forest's leaf cards overlap densely, so their shadows were solid, and with the sun behind the camera the shade kept 85% of the key: the road read flat (asphalt-only p10/median/p90 .218/.259/.302).

`canopy-gaps.ts` gives every crown's directional shadow pass one shared gap field, laid out in the plane across the key light's direction (two value-noise octaves, 1.1 m cells and 2.7 times finer). A gap discards a whole column of leaves along the sunbeam, through every crown it crosses, so sunlight reaches the ground as flecks stretched by the sun's elevation; the field is fixed in the world, so the flecks hold still while the shadow volume follows the race. It applies to the procedural maple, cherry and broadleaf crowns (`createTree`), the forest's leaf cards (`asset-scenery.ts`, `*leaves*` materials) and the period city's flora. Half of the field is open (`CANOPY_GAP_SHARE` 0.5; the threshold's fit to the open share was measured on 200,000 samples). The crowns' own colour pass is unchanged. With flecks to carry the light, the golden shade with the sun behind the camera keeps 55% of the key (`GOLDEN_SHADOW_OPEN_BEHIND`, was 85%): at 85% the flecks barely showed.

Asphalt-only lightness (p10/median/p90, near road), before → after, against Nara's true-sun repaints:

| Frame | Before | After | Repaint |
|---|---|---|---|
| Sanjō, lap 0.05 | .318/.354/.403 | .306/.343/.390 | .299/.374/.437 (v2) |
| Sarusawa, lap 0.185 | .301/.338/.379 | .284/.335/.378 | .262/.322/.388 (v2) |
| Nara Park, lap 0.6 | .218/.259/.302 | .217/.276/.337 | .222/.297/.406 (v1) |
| Wakakusa, lap 0.95 | .298/.336/.382 | .266/.320/.371 | .265/.345/.464 (v2) |

Region scores (`match-score.mjs`): Sanjō .300 → .300, Sarusawa .236 → .218, Nara Park .302 → .305, Wakakusa .226 → .220, Kyoto's torii avenue .399 → .396. Irohazaka's bends got worse (.351 → .371): its valley lies in the mountains' shade, which the race-local shadow map cannot cast, and the flecks lit the road its repaint keeps dark. A route with a `sunHeight` therefore keeps solid crowns, and its frames are unchanged. Tokyo's night and sunrise and the three Arcade tracks are visually unchanged: at most 408 of their 921,600 pixels each (0.04%) differ by more than 6 levels summed over RGB. Aizu's castle moat at dusk changes in 1.1% of its pixels. An eight-frame strip at 25 m/s through Nara Park shows no added flicker (mean frame-to-frame change on the near road 25.75 solid, 26.09 with flecks).

Nara Park's v1 repaint, although prompted with the sun behind and to the left, paints the low sun ahead-left over the pond, so its road is backlit with glare. Judge its composition and colour, not its light direction.

*Tried and left out:* a 1.5 times brighter golden key (the flecks reached the repaints' brightness, but the crowns washed out and the red car turned pink), and a 1.25-1.4 times lighter golden road albedo (closer on Sanjō, Wakakusa and Nara Park, but Sarusawa's road median went to .366-.382 against its repaint's .322).

Remaining gap, frame by frame: the crowns. The repaints draw red maples lit gold on their sunlit side and deep crimson beneath; ours are an even orange.


## Maple crowns — October 31, 2026

The repaints' maples are red in the mass, crimson underneath and gold only where the sun catches their tops, and their edges read as star-shaped leaves. Ours were an even orange of oval flakes (crown hue median 41-43 degrees against the repaints' 31-34 at Wakakusa and Nara Park; OKLab, warm high-chroma pixels in the upper corners). Measured before the grade, the scene was already orange (Wakakusa 47 degrees; the grade took it to 43), so the cause was the crown shading, not the grade.

- **A maple crown of its own** (`scenery.ts`). The roadside maples were the cherry template recoloured. On the autumn routes `setFloweringCrown` now swaps each flowering tree's crown for a maple's on the same trunk and limbs: five-lobed palmate leaves (12 vertices against the oval's 10), each leaf's normal 65% that of a rounded crown (an ellipsoid about its middle) and 35% its own, where the cherry's crown normal points nearly straight up, so the sunlit side and the underside part. The maples' vertex ramp is neutral (`#887878`-`#dfd2cd`): the cherries' pink tinted the tones toward magenta. A ramp matched to the pink on luminance took 28% of its red, which lights a crimson leaf almost alone, and the crowns darkened (Wakakusa crown L median 0.56 to 0.50; mean region score 0.325). The cherries keep their own crowns: Tokyo and the Arcade tracks are visually unchanged (at most 0.11% of their pixels move by more than 6 levels summed over RGB, Tokyo's city flora).
- **Gold only where a leaf faces the sun** (`crownLightGlsl`, shared by the maples, the forest's autumn crowns and the city's flora). The direct share (`sunlit`) is high on any leaf the sun reaches, so warming by it turned most of every crown orange. The warming now follows how squarely the leaf faces the key light; a lit leaf turned from the sun stays crimson.
- **Sun through the leaves** (`crownTranslucencyGlsl`). With rounded normals the side of a crown turned from the sun sank to maroon (Nara Park's nearest crown, seen from below). A red or orange crown now passes the key through its leaves on that side (the forest and flora 0.75 of it, the maples all of it, at any hour: at dusk the maples skip the painted crown light, and Kyoto's crowns had darkened).

Crown hue median (left and right upper corners), before → after against the repaint: Nara Park 34.5/43.0 → 30.3/38.2 (33.4/34.4), Wakakusa 42.7/41.0 → 35.9/37.0 (31.7/33.6), Irohazaka's bends 40.8/38.4 → 31.1/35.3 (33.6/32.1), Kyoto's torii avenue 24.9/28.1 → 27.4/29.2 (28.4/29.5). Nara Park's crown lightness median went from 0.49 to 0.53 (0.55).

Region scores (`match-score.mjs`): Nara Park .305 → .257, Irohazaka's bends .351 → .347, Sanjō .300 → .300, Sarusawa .218 → .220, Wakakusa .220 → .224, Aizu's moat .196 → .202, Irohazaka's maples .449 → .487 and Kyoto's torii avenue .396 → .435; the mean of the eight from .304 to .309. On the maples frame the true sun stands ahead and to the right (the camera heads south-southwest, the sun at bearing 245), so the camera sees the crowns' backlit sides: the repaint keeps them dark red against the glow, where the light through the leaves lifts ours (the right side's lightness median 0.05 above the repaint's before, 0.15 after). Kyoto's dusk crowns stay darker than its lamp-lit repaint's (L median 0.38-0.41 against 0.52-0.54), and the wet road mirrors them darker.

- **A valley's crowns answer less of the sun** (`crownLight.z`, `VALLEY_CROWN_SUN` 0.35 on a route with a `sunHeight`). Scored against the true-light mockups below, Irohazaka's maples frame read bright orange (0.348): its valley lies in the ridges' shade, where the stand-in key lit the crowns' gold tips and the light through their leaves in full. At 0.35 that frame scores 0.292 (0.309 before this pass) and the bends 0.250 (0.259); 0.5 gave 0.304/0.246, 0.2 0.290/0.256. The orange still on the right of the maples frame is the orange tone of one crown, not light.

Re-scored against the true-light mockups (next section), the pass helps: Nara Park .320 → .273, Sarusawa .233 → .219, Wakakusa .313 → .307, Irohazaka's bends .259 → .250 and maples .309 → .292; Kyoto .155 → .157 and Aizu .186 → .190 are within noise, and the other six frames are unchanged. Kyoto's crowns match its mockup (hue median 27.4/29.2 against 27.7/29.0 degrees, lightness median 0.38/0.41 against 0.38/0.42): the older repaint painted them brighter than a lamp-lit dusk gives.

*Tried and left out:* gold on any leaf facing the sun more than 0.6, up to 60% of its red in green (large yellow patches where the repaints sprinkle orange-gold); the rounded normals at 75% without light through the leaves (the nearest crowns maroon); raising the crown light's ceiling (0.4/0.7 for 0.3/0.5) on its own (the crowns' p90 lightness rose by 0.01).

Evidence: `output/maple-crowns-20261031/` (`comparison.png`, before left; `near-crown-zoom.png`, before, after and the repaint; `report.json`).


## True-light mockups — October 31, 2026

At the user's request, gpt-6-astra (Codex CLI, ultra reasoning, built-in image_gen) repainted every graphics-parity scene from its current race frame in the cutscene style, so each scene has a comparison target with its true light. Prompts, sources and references are in `docs/art-prompts/race-mockups-2026-10-31.json`; the images are `art/reference/mockups/*-v2.png` and `*-v3.png` beside the earlier versions, which are kept. All thirteen came back in 92-157 s each, at 1672x941.

Each prompt places the route's real sun for its season relative to the camera's heading, recorded from the race after drawing the scene's own state: late-autumn afternoon at bearing 240 (Nara) and 245 (Irohazaka, hidden behind the ridges), dusk with the sun just set at 245 (Kyoto, Aizu), Tokyo's spring sunrise at 83, night with no sun (Kanda, Hakone, Yokohama), and on the Arcade's Nikko the sun where the race paints it. Headings: Nara Sanjō, Sarusawa and Wakakusa east (sun behind and to the right), Nara Park north (behind and to the left), Irohazaka's bends east-northeast (directly behind) and maples south-southwest (ahead and to the right), Kyoto's torii avenue north-northwest (sunset to the left), Aizu's moat north (behind and to the left), Tokyo's sunrise frame northwest (behind and to the right).

Two lighting findings while preparing them: Tokyo's race sunrise stood at bearing 7 (north), where the real spring sun rises at 83, so the race put the sunrise glow ahead and to the right of that frame and the true sun is behind and to the right (fixed: see *Tokyo's true sunrise* below); and Kyoto's dusk key light came from bearing 126, opposite the true afterglow at 245 (fixed: see *Kyoto's and Aizu's afterglow* below).

Region scores (`match-score.mjs`) of the current frames against these mockups, after the maple crowns: Sanjō .385, Sarusawa .219, Nara Park .273, Wakakusa .307, Irohazaka's bends .250 and maples .292, Kyoto's torii avenue .157, Aizu's moat .190, Kanda .185, Tokyo's sunrise .223, Hakone .183, Yokohama .130, Nikko .281; mean .237 (.243 before the maple crowns). The largest gaps: Sanjō's left side (the pale office building lit far brighter than the mockup's, lit share +0.48), Wakakusa's crowns on the right (the mockup's lit 0.66 against our 0.52 median), and Nikko's sky and horizon.

Evidence: `output/true-light-mockups-20261031/` (frame and mockup side by side for each scene; `report.json`).


## Tokyo's true sunrise — October 31, 2026

Tokyo races in cherry-blossom spring (see [the cutscene art](cutscene-art.md)), when the sun rises at bearing 83 over Tokyo; at the 8-11 degrees the race's sunrise stands (`SUNRISE_ELEVATION` plus its rise), an early-April sun is due east. `SUNRISE_AZIMUTH` put it at bearing 7, in the north, so that the sun would enter the chase view on the final chapter's north-west run. It now stands at its true bearing, 88 (`SUNRISE_BEARING`); the key swings 38 degrees from the dusk key (bearing 126) instead of 119. Only Tokyo's dawn uses it: the Arcade nights and the dusk routes never swing to it, and Nikko has its own sun. On the final chapter's run north (laps 0.7-0.97, headings 347-19 degrees and 320 at lap 0.8) the sun now stands to the right, out of view; on the east-south-east run before it (dawn 0.8, lap 0.6) it rises ahead and to the left.

With the sun behind the camera the sky ahead took the away gradient's violet. The clouds away from a low sun are front-lit coral at sunrise as in the golden hours (`painted-sky.ts`, `max(skyRaceGolden, skyRaceCloud.z)`), as the true-light mockups paint them. Nikko, the sun ahead, changes in 0.04% of its pixels.

Region scores against true-light mockups painted from the new frames (`tokyo-sunrise-l080-v3`, `-l070-v1`, `-l060-v1`), old sunrise → true sunrise: lap 0.8 0.262 → 0.276, lap 0.7 0.363 → 0.287, lap 0.6 0.670 → 0.208; mean 0.432 → 0.257. Lap 0.8's mockup also lights the right-hand building fronts warm, though they face away from the eastern sun.

Two lessons for mockups. A mockup keeps its source frame's sky: `tokyo-sunrise-l080-v2`, painted from a frame with the northern sunrise, kept its glow ahead although its prompt put the sun behind (against it the true sunrise scored 0.337, the old 0.223). Make mockups after a lighting change from the changed frames. And a mockup takes the prompt's wording over the frame: a first try at these three asked for cherry trees and a dry road, and Codex replaced the river wall's green trees with cherries and dried lap 0.6's wet road (discarded). Describe what the frame shows.

Evidence: `output/tokyo-sunrise-20261031/` (old sunrise, true sunrise and mockup for each frame; `report.json`).


## Kyoto's and Aizu's afterglow — October 31, 2026

Kyoto and Aizu race through a late-autumn evening, but with no sun bearing their key light and the warm side of their sky stood at the generic dusk key, bearing 126 (east-south-east): about where Tokyo's pre-dawn glow lies, and opposite the evening's afterglow, which stands where the sun has just set, at 245. Both moods now take `sun: 245` (`street-scenes.ts`). Their daylight never reaches the golden hours (Kyoto 0.55 → 0.22, Aizu 0.6 → 0.38), so of a late-day route's light they take only what dusk uses: the key and the sky's warm side keep the sun's bearing, and the golden afterglow sky holds through dusk toward it, fading below daylight 0.3, as on Irohazaka's Akechidaira. Lamps, windows, wet roads, shadows and the crowns are unchanged.

The six dusk frames checked (headings in degrees): on eastbound Shijō (99) the old key lit a warm glow ahead, where an evening looking east has none; now the sky ahead is violet with coral clouds catching the sun set behind. On Aizu's station street (218) the warm afterglow now stands ahead and to the right, and at the Heian torii (345) to the left, where the true-light mockup paints it. A control frame (Nara, lap 0.95) was identical in both capture runs.

Not scored: a parallel session was rebuilding the driving model in the same working tree, and the harness's frames now place the cars and camera differently from the true-light mockups' source frames, so region scores against them measured composition rather than light (Kyoto's torii frame from 0.157 to 0.326 with the old light alone). Re-score once the driving work settles, from new mockups of the then-current frames.

Evidence: `output/dusk-afterglow-20261031/` (before and after for each frame; `report.json`).


## Sanjō's façade in the golden hours — October 31, 2026

On Sanjō-dōri (lap 0.05) the pale tile façade that fills the left quarter of the frame measured OKLab L median 0.72, three quarters of it above 0.7. Its true-light mockup paints it in shade at 0.51; the earlier true-sun repaint, painted under the same light, keeps it lit at 0.64. Its lit windows (medians 0.79-0.87) were as bright as the mockup's (0.62-0.77), but against a wall nearly as pale they read washed out.

Refine round 4 had already cut the walls' direct light by a fifth in the golden hours for this façade (`WALL_GOLDEN_CUT`, `period-city/materials.ts`), tuned before the dynamic-range pass. That pass's daytime upper stretch (`contrastLight` 0.2) lifts everything above L 0.38, and took the façade back over 0.7. Upright faces now lose half their direct light in the golden hours, the landmarks' floodlit plaster as well as the walls (the floodlit material lost none). Half the light is about what the key gives without its golden-hours boost (`GOLDEN_KEY`). That boost is there for the road and verges under the raised stand-in key, so flat tops (copings, parapets, sills) keep the full sun as the road does, where round 4's cut took a fifth of theirs too. Only Nara and Irohazaka reach the golden hours.

A/B in one capture run, the old behaviour set by a shader hook (the hooked new code pixel-identical to the plain build):
- Sanjō's façade: L median 0.72 → 0.64 (p10-p90 0.63-0.74 → 0.56-0.66), above 0.7 76% → 6%, hue 55 → 40 degrees. Region score against the true-light mockup 0.447 → 0.325, against the earlier repaint 0.366 → 0.263.
- The temple wall along Sarusawa-ike (floodlit): L median 0.83 → 0.73, where the mockups paint 0.68-0.70. Against the true-light mockup 0.264 → 0.264 (its side of the frame better, the far wall now darker than the mockup paints it); against the earlier repaint 0.290 → 0.269.
- Irohazaka: only the retaining walls' copings and faces change (the bends 2.2% of pixels, the maples 0.3%); both scores unchanged (0.297, 0.339).
- Kyoto's torii avenue at dusk and Tokyo's sunrise are pixel-identical, as are Nara Park and Wakakusa (no walls in view).

Rejected: dropping the upper stretch (`contrastLight` 0) brought the façade down too (0.66), but darkened Nara Park and Wakakusa against their mockups (0.285 → 0.330, 0.304 → 0.367). A 35% cut left a fifth of the façade above 0.7.

Still open: the true-light mockup keeps the façade in shade, as the buildings across the street would cast it under the true 12-degree sun; under the stand-in key at 30 degrees (`GOLDEN_KEY_ELEVATION`) their shadows fall short of it. The mockups' tile joints are darker than ours, and their lit windows a deeper amber (OKLab chroma medians 0.11-0.15 against our 0.09-0.12). The capture frames place the cars differently from the mockups' source frames (the parallel driving-model work), so these scores compare the two versions within one run, not with earlier passes (Sanjō scored 0.385 on the earlier frames).

Evidence: `output/sanjo-facade-20261031/` (before and after for each changed frame, side by side with the true-light mockup; `report.json`).


## Wakakusa-yama's summit lawn — October 31, 2026

Near the top of the Wakakusa-yama driveway (lap 0.95) the right side of the frame looks south-east over the summit's lawn, a park district beside the road. The route's hillside (`terrain.ts` `createSlopeTerrain`) covered it with the same dark russet leaf litter as the forest floor, tuned for Irohazaka's wooded bank. Wakakusa-yama is open grass, though: the far land already paints its lawns golden tan (`#9a8450`), the victory cutscenes seat the crew on its grass, and the mockup asked for "golden grass" (v2) paints a golden slope beyond the fence. Our right side was as light as v2's but held half its warm, sunlit share (OKLab L median 0.46; warm share 0.20 against 0.38).

The hillside now takes a `lawn(p, side)` mask (world.ts: the road's district on that side is a park), decided per vertex by the nearest road station's side (`roadSide`, the period city's own rule; a test checks they agree). On the autumn hillside a lawn is late-autumn straw in the far land's tan, its edge ragged. Near the car it grows tufts about 20 cm across, tawny between the blades and gold where they catch the light, with a scatter of fresh leaves. Both fade where a scene pixel spans more ground than they do (`fwidth` of the world position), because there they only shimmer. On Nara the mask covers 2,264 of the hillside's 38,676 vertices; Irohazaka's hillside has none.

A/B in one capture run, the old shading set by zeroing the mask (the restored mask pixel-identical to the plain build): Wakakusa's region score against the true-light mockup 0.304 → 0.240, against v2 0.263 → 0.226; its right side 0.56 → 0.23 (L median 0.46 → 0.53, warm share 0.20 → 0.40). Sanjō, Sarusawa, Nara Park and Irohazaka's bends are pixel-identical.

Variants, with the lawn's flicker in motion (40 frames at about 100 km/h with no history reset: the share of the lawn's pixels whose lightness jumps by more than 0.04 against both neighbouring frames; the old litter on the same pixels 15%):

| Lawn | True-light mockup | v2 | Flicker |
|---|---|---|---|
| flat straw | 0.245 | 0.229 | 19% |
| soft tufts | 0.258 | 0.238 | 21% |
| two-tone tufts | 0.255 | 0.229 | 28% |
| coarser two-tone tufts | 0.256 | 0.228 | 28% |
| tufts fading to a mid tone | 0.260 | 0.242 | 17% |
| **tufts fading to the flat straw (kept)** | **0.240** | **0.226** | **15%** |
| kept, plus metre-scale mottling | 0.243 | 0.229 | 18% |

Still open: far from the car the lawn is a plain golden tan. The mockups paint grass as blade strokes, which ground seen edge-on cannot show without shimmering. The true-light mockup (v3) paints the Nara basin and a sunset glow on that side, as its prompt asked for the basin, where the frame looks south-east over the summit; v2 is the reference for the lawn.

Evidence: `output/wakakusa-lawn-20261031/` (before and after, the right side against v2, the lawn variants; `report.json`).


## Nikko's dawn sky — October 31, 2026

**Composition first.** The harness's Arcade frames now start elsewhere. Since the rigid-body driving model, the player stands 39.5 m along Nikko's lap after the scripted start instead of 94.6 m, so the current frame no longer matched its mockup's (0.534 against the morning's 0.281). The comparison below replays the morning's saved race state (`output/road-range-20261031/final-parity/arcade2/state.json`), which scores 0.282 as before. Arcade captures are repeatable within a run: three identical variants gave identical frames.

**What differed** from the true-light mockup (`nikko-sunrise-v2`) and both dawn cutscenes (community-dawn, sunrise-crew):
- **Sky toward the sun.** The sunrise stops stay salmon to the top of the view. The top band measured OKLab hue 8-52 at chroma 0.10-0.115; the mockup runs from magenta-violet through rose and coral to gold (hue 329-60, chroma 0.11-0.15).
- **Clouds.** Nearly half the popcorn lobes were lit whole and the rest lavender, a camouflage of gold and lavender lobes. The mockup paints violet puffs, darker than the sky, with coral and gold undersides.
- **Ridges.** The sky's far mountains were the gold toward the sun darkened by 38%: tan hills (`#ac7149`, hue 54-63) blending into the sky. The mockup's are mauve to plum (`#8e5979` far, `#594455`-`#654c6a` near) against the glow.
- **Glow.** The mockup's gold reaches some 25 degrees from the sun; ours faded within 10.

**The change** (`painted-sky.ts` `setRacingDawn`). The world sets it to the sunrise weight on routes without a late-day sun, which means Nikko and Tokyo's last chapter. The late-day routes keep their afternoon sky; their sunrise weight stands at 0.2-0.8 in the golden hours, so it cannot gate this. At a dawn:
- the stops toward the sun are `RACE_DAWN_TOWARD`: gold at the horizon (L 0.85, hue 72), coral at 12 degrees, rose at 15 and magenta-pink from 18 (L 0.65, hue 353), at chroma 0.12-0.15;
- the ridges are mauve, the nearer darker;
- the halo spreads wider (a further 0.3 falling off over 0.4 rad);
- the puffs toward the sun are backlit. Their bodies come from higher in the gradient and darker (× 0.8), 30% are lit whole (was 42%), and their undersides are lit two cells deep. All of this is weighted by how directly the view faces the sun, so puffs away from it keep their coral faces. Unweighted, it worsened Tokyo's lap 0.8, where the sun is behind the camera (0.306 → 0.320-0.334).

**Variants** (Nikko's region score against v2 and the older v1, all from one replayed state):

| Variant | v2 | v1 |
|---|---|---|
| as before | 0.282 | 0.210 |
| mauve ridges only | 0.256 | 0.209 |
| violet upper sky (the stops toward the sun mixed 40-70% toward the away side's violet) | 0.329-0.357 | 0.281-0.309 |
| magenta stops with the gold only below 7 degrees | 0.305-0.321 | 0.258-0.274 |
| dawn stops, ridges and wider glow | 0.230 | 0.219 |
| **plus backlit puffs (kept)** | **0.235** | **0.222** |

The violet upper sky is the one round 4 rejected; mixed toward the away side it turns greyish lavender and loses the mockup's coral and gold. The backlit puffs cost 0.005 in the region score, which does not see cloud structure, and are kept because they paint the mockup's and community-dawn's clouds where whole-lit lobes paint camouflage.

**Results** (A/B in one capture run per page load; before = `setRacingDawn` pinned to 0):
- Nikko against v2: 0.282 → 0.235 (sky 0.42 → 0.29, horizon 0.36 → 0.21). The top band's mean colour is now RGB (203, 111, 133) against the mockup's (204, 112, 137); before, it was (205, 120, 114). Against v1, painted from an older frame with an orange sky: 0.210 → 0.222.
- Tokyo's sunrise frames: lap 0.8 0.306 → 0.306, lap 0.7 0.309 → 0.305, dawn 0.8 lap 0.6 0.246 → 0.244.
- Every other scene is pixel-identical: Nara × 4, Irohazaka × 2, Kyoto, Aizu, Kanda, Hakone and Yokohama.
- Flicker of the changed sky in motion (Nikko, 40 frames at about 100 km/h, on the pixels that differ): 3.16% → 3.07%.

**Still open:**
- Nikko's sun stands 11 degrees up and 30 degrees right of the start straight, behind the right-hand building, while the mockup and the cutscenes set it on the horizon at the end of the street. It is in view over most of the lap.
- The mockup's lower sky is brighter still: its sky region is 37% above L 0.7, ours 26%.

Evidence: `output/nikko-dawn-20261031/` (before, after and mockup for the start frame and the lap; `report.json`).


## Irohazaka's valley shade — November 1, 2026

**What differed** from the true-light mockups (`irohazaka-maples-l450-v2`, `irohazaka-bends-l300-v2`). Their prompts give the true sun: bearing 245, about 9 degrees up, hidden behind the valley's ridges. They keep the road cool grey-violet and the lower maples crimson in the ridges' shade, with only high treetops catching gold.
- **Light.** The renderer lit the whole climb with the golden hours' extra key (`GOLDEN_KEY`, +2 over the day's 1.8). The maples' crowns stood orange (OKLab hue 39-58) against the mockup's crimson (24-30), and the near road was warm brown against cool violet-grey.
- **Ridges.** The sky's painted far ridges stood tan (`#ab5938`-`#b1602e`, L 0.55-0.57): the sky's gold toward the sun, darkened. The mockups paint them hazed blue-violet (`#604986`, `#4f4486`, `#3c3a6b`; L 0.36-0.49, hue 284-325).

**The terrain agrees with the mockups.** Marching the far land's elevation grid (DEM10B) from 3 m above each road sample toward bearing 245, the ridges rise 14-28 degrees above the road over the whole climb, and still 10.2 at Akechidaira. The 9-degree sun never clears them (`output/irohazaka-shade-20261101/terrain-horizon-toward-sun.json`).

**The change.**
- **No extra key in the shade** (world.ts). A route whose own hills hide the sun (its `sunHeight`) takes no golden extra key. Irohazaka's afternoon key is 1.8 instead of 3.8; the fill, shadows, crowns and walls are unchanged.
- **A route's own ridges** (`ridges` in a route's mood, through `RacingSkyMood.ridges`). The sky paints the far ridges by day in the route's colour, the nearer a third darker, and gives way to the night's below dusk. Irohazaka's is `#5f4a88`.

**Variants** (region scores against v2; maples / bends):

| Variant | Maples | Bends |
|---|---|---|
| as before | 0.339 | 0.297 |
| no extra key | 0.180 | 0.292 |
| a quarter of the extra key | 0.206 | 0.278 |
| key cut below the day's (× 0.4 of the old) | 0.176 | 0.311 |
| key × 0.25 | 0.214 | 0.352 |
| key × 0.25 with a cool lavender fill | 0.261 | 0.372 |
| key × 0.1 with a cool lavender fill | 0.358 | 0.450 |
| blue-violet ridges only | 0.323 | 0.272 |
| **no extra key and blue-violet ridges (kept)** | **0.177** | **0.285** |

Rejected:
- **Blue-violet ridges for every afternoon route.** Nara Park went 0.284 → 0.302 and Wakakusa 0.240 → 0.259: Nara's mockups paint its hills lit by the sun behind the camera, which the sky's own warm colour suits.
- **Taking the key below the day's or cooling the fill.** Both darken the bends' road and verges below the mockup's.

In these hook runs a variant inherited a little of the one before it (the restored maples frame scored 0.343 against 0.339). The final run alternates before, after, before, after, and both pairs are identical.

**Results** (A/B in one capture run; before = a hook restoring the extra key and the sky's own ridges):
- Against the true-light mockups: maples 0.342 → 0.177, bends 0.297 → 0.285.
- Against the older repaints, painted under the old sunlit light: maples 0.481 → 0.492, bends 0.391 → 0.330.
- The other 13 frames are pixel-identical: Nara × 4, Kyoto, Aizu, Kanda, Tokyo's sunrise × 3 and the three Arcade tracks.
- Flicker on the maples climb in motion (40 frames at about 100 km/h, on the pixels that changed): 25.4% → 23.3%.

**Composition:** the street frames still match the mockups' source frames, except that the red rival now sits nearer the camera (the rigid-body driving model). Their road regions include more of it, so compare scores within one run.

**Still open:**
- On the bends, the river under the gorge reflects a pale pink sky, brighter than the mockup's (left side: lit +0.08).
- The mockups' high treetops catch gold light, which the race's crowns, already at 35% of the sun on this route, do not single out.

Evidence: `output/irohazaka-shade-20261101/` (before, after and mockup for both frames, the maples frame's horizon, the terrain table; `report.json`).


## Sanjō and the afternoon sky — November 1, 2026

**The façade's shade does not hold up.** The true-light mockup (`nara-sanjo-l050-v3`) paints Sanjō's pale office façade in shade (OKLab L 0.50), as if the buildings across the street shaded it from the true 12-degree sun.
- **Geometry:** the façade faces south, 60 degrees off a sun at bearing 240. The shops across the street stand about 30 m away and 7-8 m tall, and a 12-degree sun casts their shadows toward bearing 60, so reaching the façade needs a building at least 12.8 m tall.
- **Test:** with the key at the true 12 degrees the façade took no shade; its L rose from 0.63-0.66 to 0.65-0.68.
- **The other mockup:** the earlier repaint under the same light (`v2`) paints the façade lit at L 0.62-0.66, as ours stands. The shade is v3's own.

**The stand-in key stays at 30 degrees.** Lowering it toward the true sun worsened every Nara frame: the mean of Sanjō, Sarusawa, Nara Park and Wakakusa went from 0.278 to 0.292 at 20 degrees, 0.300 at 16 and 0.313 at 12. The long shadows darken the road and verges below the mockups', and Nara Park goes from 0.284 to 0.337.

**What every late-afternoon mockup shares.** Against all seven late-afternoon frames' mockups, our upper sky was bluer and had about half their bright cloud edges (top 22% of the frame):

| Frame | Mean RGB, ours | Mean RGB, mockup | Bright share (L above 0.7), ours / mockup |
|---|---|---|---|
| Sanjō | 129, 88, 139 | 142, 91, 128 (v3); 140, 95, 140 (v2) | 0.070 / 0.131-0.152 |
| Nara Park | 135, 65, 104 | 146, 72, 92 | 0.037 / 0.074 |
| Wakakusa | 142, 82, 118 | 162, 91, 104 | 0.091 / 0.156 |
| Irohazaka's bends | 111, 62, 104 | 133, 64, 96 | 0.025 / 0.057 |

**The change** (`painted-sky.ts` `RACE_GOLDEN_AWAY`). A late-day route's afternoon sky away from the sun takes its own stops: rose to magenta-violet, lighter and warmer than the sunrise's blue-violet (zenith hue 298 against 287, the upper stops 3 points lighter). They mix in by the golden hours times the afternoon palette weight, so the dusk routes (Kyoto, Aizu) keep their afterglow.

**Results** (A/B in one capture run, before, after, before, after; both pairs identical):

| Frame | Before | After |
|---|---|---|
| Sanjō, against v3 | 0.324 | 0.316 |
| Sanjō, against v2 | 0.262 | 0.260 |
| Sarusawa | 0.263 | 0.252 |
| Nara Park | 0.284 | 0.265 |
| Wakakusa, against v3 | 0.240 | 0.217 |
| Wakakusa, against v2 | 0.226 | 0.226 |
| Irohazaka's bends | 0.285 | 0.281 |
| Irohazaka's maples | 0.177 | 0.181 |

Sanjō's upper sky now averages RGB (143, 93, 139), Wakakusa's (155, 86, 118). Kyoto, Aizu, Kanda, Tokyo's three sunrise frames and the three Arcade tracks are pixel-identical.

Rejected:
- **Undoing the tone map's highlight desaturation in the sky's inverse.** The cream puffs low in Sanjō's sky (L 0.90, chroma 0.067, where the mockups paint saturated gold at 0.82-0.84 and 0.11-0.12) are authored coral that Neutral's desaturation whitens. Inverting it exactly moved the other frames by ±0.005 and took Tokyo's wet dawn from 0.244 to 0.408: near-white sky paint, such as the sun's halo, needs negative channels and turns red in the road's mirror.
- **Brighter front-lit puffs in the golden hours** (coral front light 0.6 → 0.9, 55% of the puffs lit). Aizu's dusk went 0.253 → 0.415 and Sarusawa 0.263 → 0.278.

**Still open:** v3's shaded façade, which the scene's geometry does not support; the cream low puffs, which come from the tone map; the brighter cloud edges every mockup paints.

Evidence: `output/sanjo-sky-20261101/` (Sanjō at 30 and 12 degrees beside both mockups; before, after and mockup for the late-afternoon frames; `report.json`).


## Tokyo's dawn light — November 1, 2026

**What differed.** Against their true-light mockups (`tokyo-sunrise-l080-v3`, `-l070-v1`, `-l060-v1`), Tokyo's sunrise frames stood darker almost everywhere: OKLab L −0.04 to −0.08 in every region, the road most. Ours sat at L 0.22-0.29; the mockups add warm sunlit patches at 0.35-0.43 between long shadows. Lap 0.7's sky also had about half the mockup's bright peach clouds (L 0.78, 20% of the sky, against ours at L 0.69, 11%). Nikko's road stood just as dark against its own dawn mockup. A dawn keeps the true low sun as its key (8-11 degrees), and a road under it takes only about a fifth of the key's light.

**The change** (world.ts `DAWN_FILL`). A spring dawn (Nikko's Sakura Pass, Tokyo's last chapter; the same dawn weight as the sky's `setRacingDawn`) adds 0.7 to the hemisphere fill. The key, its height and the shadows are unchanged.

**Results** (A/B in one capture run, before, after, before, after; both pairs identical):

| Frame | Before | After |
|---|---|---|
| Tokyo lap 0.8 | 0.306 | 0.262 |
| Tokyo lap 0.7 | 0.305 | 0.269 |
| Tokyo dawn 0.8, lap 0.6 | 0.244 | 0.243 |
| Nikko | 0.235 | 0.200 |
| Nikko against the older orange-sky mockup | 0.222 | 0.233 |

The other 11 frames are pixel-identical. Flicker on Nikko in motion (40 frames at about 100 km/h, on the pixels that changed) goes from 8.4% to 8.9%; the near road gains about a point.

**Rejected: the golden hours' key at dawn.** I tried lighting a dawn as the late-day routes are lit: the key raised to 30 degrees (`GOLDEN_KEY_ELEVATION`, with the painted sun kept at its true height), an extra key and the golden fill.
- **Stills:** it scored better (Tokyo 0.252, 0.270, 0.225, Nikko 0.175 with half the golden extra key; the full extra key gave Nikko 0.167 but Tokyo's lap 0.7 0.285).
- **Motion:** the raised key casts crisp branch shadows across the near road, which blinked. Nikko's near road went from 2-4% to 9-11% of its pixels, and the overall flicker from 8.1% to 10.6%.
- **Finding the cause:** with the key's shadows switched off, raising it added no flicker; brightness alone added little.
- **Variants:** the golden hours' open shadows (Nikko back to 0.220, flicker 9.6%) and a key at 20 or 25 degrees (near road 6-11%) did not cure it.

Fill-only variants:

| Fill | Mean score | Flicker |
|---|---|---|
| +0.5 | 0.249 | 8.6% |
| **+0.7 (kept)** | **0.243** | **8.9%** |
| +1.0 | 0.240 | 9.2% |

**Still open:**
- The mockups' warm sunlit patches on the road between long shadows: a low key cannot light them, and a raised one shimmers.
- Lap 0.7's bright peach clouds.

Evidence: `output/tokyo-dawn-20261101/` (before, after and mockup for the four dawn frames; the rejected raised key beside the kept fill; `report.json`).


## Nara Park's ridges — November 1, 2026

**What differed.** Nara Park (lap 0.6) heads north with the low sun behind and to the left. Against its true-light mockup (`nara-park-l600-v2`), its left side scored worst of the frame: 0.57, darker (L −0.06) and with far fewer sunlit and warm pixels (−0.16, −0.16). It showed a tall, smooth tan mountain, a pale lavender band and a flat olive plain. Raycasts and layer captures (the far land hidden; the sky's ridge removed) name them:
- **The mountain** is the sky shader's painted ridge. Nara takes the mountain night keyframe, whose ridges stand 2.6 times Tokyo's (Hakone's pass), coloured by the sky's gold low toward the sun, darkened.
- **The band and plain** are the far land: the basin's far edge fading into the haze.

Both mockups read the band as a lake, with the sun's gold glitter on it, which a sun 120 degrees left of the view could not lay. They paint the mountains lower, violet with sunlit crests. From the park, the Ikoma range across the basin stands about 2 degrees high.

**The change.** A route's mood can set `ridgeHeight`, the painted ridges' height against Tokyo's low ridge (`street-scenes.ts` → world.ts → `RacingSkyMood.ridgeHeight`). The sky sets it on every call, since its palette is cached by daylight and night. Nara's is 1.6.

**Variants** (mean of Nara Park, Wakakusa against v3 and v2, Sanjō and Sarusawa):

| Variant | Mean |
|---|---|
| 2.6 (as before) | 0.255 |
| 1 (Tokyo's low ridge) | 0.247 |
| **1.6 (kept)** | **0.246** |
| 1, violet | 0.253 |
| 1.6, violet | 0.255 |

Height 1 suits Wakakusa best but flattens the park's mountains away. Violet ridges do not suit Nara, whose mockups paint its hills sunlit; Irohazaka's valley keeps its own. Removing the ridge cleared the park's left side (0.57 → 0.36) but bared the sky where the mockup paints mountains across the middle (horizon 0.27 → 0.44).

**Results** (A/B in one capture run, before, after, before, after; both pairs identical):

| Frame | Before | After |
|---|---|---|
| Nara Park | 0.265 | 0.244 |
| Nara Park, against v1 | 0.252 | 0.242 |
| Wakakusa, against v3 | 0.217 | 0.208 |
| Wakakusa, against v2 | 0.226 | 0.217 |
| Sarusawa | 0.251 | 0.241 |
| Sanjō, against v3 | 0.316 | 0.321 |
| Sanjō, against v2 | 0.260 | 0.261 |

The park's left side goes from 0.57 to 0.43. The other 11 frames are pixel-identical. The ridges are sky paint fixed to the view direction, so motion is unchanged.

**Still open:** the band at the basin's far edge still reads as water. The far land's haze over its last kilometres could stand as the Ikoma range's silhouette instead.

Evidence: `output/nara-park-ridges-20261101/` (the park's left side in layers; the three heights beside the mockup; before, after and mockup for the park, Wakakusa and Sarusawa; `report.json`).

## Finish pass — November 11, 2026

The user: "finish the graphics without unreal", and "make sure your a/b comparisons are actually meaningful to a human". This pass was judged by eye on labelled before / after / target sheets at the mockups' own size (1672 x 941, art grid 835 x 470), not by region scores. Sheets: `output/finish-20261111/review/01` to `06`.

**Capture tooling.** Since the asynchronous shader preparation of November 10-11, a draw returns early while a course's programs compile. `scripts/test-graphics-parity.mjs` seeks and captures in one synchronous callback, so its street frames kept the pre-seek view (its November 11 baseline shows Nara Wakakusa as Sanjō-dōri). `tmp/pixel-art/shots.mjs` draws, yields and repeats until the canvas reports every asset `detailed`, stops the live frame loop meanwhile, and can roll the field at 25 m/s and keep a strip of frames (`--drive`, `--keep`). `tmp/pixel-art/sheet.mjs` lays labelled images and crops out for review; `tmp/pixel-art/flicker.mjs` counts A-B-A reversals over a strip.

**Wet road.** What the eye saw against the rain-night concept and every night mockup: our reflections were one flat saturated gold cut into evenly spaced hard-edged vertical bars (a barcode), with fine lit dots between, where the paintings break each light's streak into stones that step from deep red through orange and gold to cream, soften at the streak's edges, and speckle the dark asphalt between. Causes: the mirror's gain 3.2 under a 0.6 knee put every reflection at the same level; stones were lit all together (`wetStoneCrisp` 1); streaks stood at one frequency.
- `surfaces.ts`: a lit stone's tone ramp (`wetStoneRamp` 1, `wetStoneRampFull` 4, `wetStoneRampSpread` 0.7). A stone's level is the square root of its light against a core stone's, stepped up or down stone by stone; warm reflections (OKLab hue 38-122 degrees) take the ramp deep red, orange, gold, cream at that level, and the level scales the stone's light. Tail lamps and neon keep their hue.
- Defaults: `wetReflection` 3.2 to 2.6, `wetReflectionKnee` 0.6 to 2.5, `wetReflectionChroma` 1.3 to 1.15, `wetColumnFade` 2.5 to 3.5, `wetStoneCrisp` 1 to 0.35, `wetStoneStreakDuty` 0.35 to 0.62, `wetWaveStreak` 4 to 5, `wetWaveStreakFloor` 0.05 to 0.12, `wetStreakVariety` 0 to 0.5, `wetStoneRowsNear/Far` 2.2/1 to 3/1.3, `wetStoneMirror` 0.85 to 0.32, `wetStoneCool` 0 to 0.35, `wetWaveDashFull` 0.25 to 0.14, `lampColumnGain` 1.8 to 2.4, `lampLobeDamp` 0.11 to 0.18, `wetGlitter` 0.025 to 0.08, `wetGlitterLift` 0.17 to 0.3.
- Seen on Tokyo night, Hakone, Yokohama, Kyoto and Aizu dusk: broad warm streaks of varied stones in place of the bars. Still short of the targets: theirs are thinner and more numerous, with more red and orange among the gold, and Tokyo's lit shop front lays a wide gold field on the right of the road.
- At 25 m/s the road's A-B-A flicker: Tokyo night 2.9% to 3.6% of road pixels, Hakone 0.12% to 0.13%, Yokohama 0.15% to 0.22%.

**Golden hours (Nara).** Half-open shadows (`GOLDEN_SHADOW_OPEN_BEHIND` 0.55) left the cars, walkers, lanterns and rails on evenly lit ground; every golden-hour mockup lays long shadows across road and pavement. `world.ts`: `GOLDEN_SHADOW_OPEN_BEHIND` 0.12, `GOLDEN_KEY` 2 to 2.8 (3.6 looked the same with more glare). Road flicker at 25 m/s: Nara Park 5.7% to 6.2%, Sarusawa 2.4% to 3.2%. Irohazaka (its `sunHeight`) is unchanged.

**Dawn (Tokyo's last chapter, Nikko).** Tokyo's dawn street read as dusk: road OKLab L 0.27 against its mockup's 0.35, the whole frame 0.36 against 0.43. `DAWN_FILL` 0.7 to 1.25 and `DAWN_ENVIRONMENT` 0.15 (new): Tokyo road 0.31, frame 0.40; Nikko's road 0.33 to 0.38 (mockup 0.36).

**Roof emblems.** At Nikko's sunrise the roof emblem's red disc mirrored the bright sky and washed to pale peach with the white mark lost. The emblem decals are matte now (`sora-emblem.ts` `EMBLEM_ROUGHNESS` 0.9, `EMBLEM_SKY` 0.3; `asset-car.ts`, `period-cars/model.ts`). A change to the pixel-art crimson ramp did nothing and was removed.

**Still open** (sheet 06 and the others): flat walls and pavements without leaf shadows or tile joints (Sarusawa's wall), smooth dry asphalt where the mockups draw cracked aggregate, Wakakusa's lawn a plain bright slab, low-polygon tree crowns against the mockups' leaf masses, Tokyo dusk's road warmer and busier than its mockup, and Tokyo night's streak count and colour variety. The harness's rival car sits closer than in the mockups since the driving model changed; that is placement, not rendering.

Validation: 136 graphics and city tests, 135 pass; `Arcade chunks build finite geometry, landmarks included` fails in `period-city` layout files another session was editing during this pass (`tsc` reported its unfinished `viaducts` plan at the same time). Fourteen scenes captured from the real page with no console or page errors. Nothing committed.

## Finish pass, second round — November 11, 2026 (kerbs, pavements, asphalt, streaks)

The user, shown the first round's sheets: "Yes, continue" (with walls, pavements and asphalt). Sheets `output/finish-20261111/review/07` to `09`; every before/after pair is two variants of one capture run (`tmp/pixel-art/finish-ab.json`), because other sessions were changing the Arcade and Kanda scenery between runs.

**Kerb stones and paving** (`src/game/three/paving-joints.ts`, new). The roadside kerb and walkway (`infrastructure.ts`, 'Beveled curb and sidewalk') was one flat bright band and the concrete frontage beyond it (`urban-paving.ts`) one flat tone, where every repaint draws kerb stones and paving slabs.
- The kerb mesh carries `roadEdge` (metres beyond the road edge). `decorateKerb` draws 0.9 m granite kerb stones to 0.47 m, then three rows of 0.6 x 0.377 m slabs in a running bond, a shade darker, each stone and slab with a tone of its own and dark joints. Poles and copings of the same material lack the attribute and stay plain.
- The frontage takes 0.45 m flags on world axes (the scan's weight to 15-22 m from the road).
- A joint is at least two scene pixels wide (an art cell), and fades where a slab spans under about three cells.
- Joints that cross the travel fade as the camera's travel per tick passes 0.3-0.6 slab lengths (`soraPavingTravel`, set in `world.ts` from the player's speed and the road's heading): at race speed they would strobe; the joints along the travel hold still and stay. Standing or cornering slowly the whole pattern shows.
- `pavingUniforms.soraPavingStrength` 0 restores the plain scans for A/B.
- At 25 m/s the pavement side's A-B-A flicker is the same with and without (Sarusawa 3.3% and 3.4%, Tokyo's dawn 1.45% and 1.46%).

**Dry asphalt.** `groundDryMottle` is now the dry road's mottle against the wet road's (0-4, was a 0-1 share): 2.2, with `groundSpeckle` 0.2 to 0.4. The dry road reads as grainy asphalt at rest and at speed; road flicker at 25 m/s is unchanged (Tokyo's dawn 0.46% to 0.44%, Sarusawa 1.9% to 1.8%, Tokyo night 3.1% both).

**Streaks.** Tokyo night's lit shop front still lay as one gold field. `wetStoneStreakDuty` 0.62 to 0.47, `wetWaveStreakFloor` 0.12 to 0.06, `wetStoneRampFull` 4 to 6, `wetStoneRampSpread` 0.7 to 0.9, `wetStoneRowsNear` 3 to 2.6, `wetStoneMirror` 0.32 to 0.45: separate streaks with dark road between, more orange among the gold. Against the old look at 25 m/s the lower half's flicker: Tokyo night 2.9% to 3.3%, Kyoto 4.2% to 4.0%, Sarusawa 3.3% to 3.1%, Yokohama 0.16% to 0.18%.

**Still open.** Kyoto's and Tokyo dusk's roads carry fewer streaks than their mockups (the mockups light more street lamps); the temple wall's thin bright courses stair-step and it takes little leaf shadow; no leaves lie on town pavements; the stone lanterns are unlit by day; parked cars and tree crowns are coarse; Wakakusa's lawn is a plain slab. Kanda, Yokohama and Nikko changed under this pass (another session's scenery work), so their frames no longer line up with their mockups' composition.

Tests: `tests/paving-joints.test.ts` (new), `tests/pixel-art-ground.test.ts`, `tests/pixel-art-surfaces.test.ts`.

## Finish pass, third round — November 11, 2026 (lamp streaks, clouds, lanterns, walkway leaves)

The user: "Keep going first", then "get to work". Sheets `output/finish-20261111/review/10-skies.png`, `11-lamps-and-lanterns.png`, `12-walkway-leaves.png`. Sheets 10 and 11 pair this round's changes off and on within one capture run (`tmp/pixel-art/round3-ab.json`); 12 compares two runs, because the leaves are chunk geometry.

**Lamp streaks down the street** (`world.ts`). Nearest to the car first, three of every eight reflection slots went to lamps behind the camera, so the wet road's lamp streaks stopped about 90 m out where every night and dusk repaint runs them to the vanishing point. Now only lamps ahead of the camera, or less than 12 m behind its plane (`LAMP_BEHIND`), take a slot. The 20 nearest (`LAMP_COLUMNS`: ten a side at the lamps' 22 m) and up to eight lit shop fronts share `MAX_GROUND_EMITTERS` 28 (was 16). `lampColumnFar` is 220 m (was 140). Seen at Aizu and Kyoto: streaks reach the far street. Lower-frame flicker at 25 m/s is unchanged: Aizu 2.69% and 2.70%, Kyoto 4.37% and 4.42%, Tokyo night 3.46% and 3.48%, Hakone 0.13% and 0.12%.
- The wet composite now uses at most 191 of WebGL 2's guaranteed 224 fragment uniform vectors (155 at 16 emitters), counted conservatively; `tests/pixel-art-surfaces.test.ts` keeps every surface program within 224.
- `world.lampsAheadOnly`, `lampSlotLimit` and `shopSlotLimit` restore the old selection for A/B.

**Clouds** (`src/poc/painted-sky.ts`, uniform `skyRaceStyle`, handle `paintedSky.raceStyle`). Zoomed against the repaints, our popcorn alternated pale-peach and lavender lobe by lobe, a mottle of small bricks under broad dark violet banks; the repaints paint whole clusters salmon-orange over clear violet.
- x: popcorn lobes are lit or shaded by a slow cluster field (16 columns by 5 rows of the lattice), a few lobes of each cluster the other way.
- y: in the low sun (golden hours, sunrise, dawn) lit bodies turn gold-orange low and salmon-pink higher.
- z: shaded lobes a step darker than the sky (deep violet).
- w: the strata thin in the low sun, the dark banks most (coverage less 0.3; lit strata 0.12).
- Ragged lobe edges were tried and dropped: no visible difference.
- Sky flicker at 25 m/s: Sarusawa 2.94% to 2.89%, Tokyo sunrise 2.48% to 2.46%, Nikko 0.02% both. Night skies draw no popcorn and are unchanged.

**Stone lanterns** (`period-city/open-ground.ts`, `materials.ts`, `geometry.ts`). Lamp mode 3, lit by day too, takes the brighter of the night's lamps and `lanternGolden` (0.3) times the golden hours, steady. Only the stone lanterns' fireboxes use it, so the street lamps stay off in the afternoon (their globes read as white clouds over the golden sky). At 0.8 the paper washed out to cream; 0.2-0.35 glows amber as in the repaint.

**Leaves on the kerb's walkway** (`period-city/street.ts`). The walkway stands 0.18 m above the road from 0.31 to 1.6 m beyond the edge, so leaves strewn at the road's level lay hidden in it. Seven a metre a side now lie on it, from their own stream, along the autumn litter ranges. They show at Wakakusa's guard rail; Sarusawa lies outside Nara's litter range (from 1310 m), so its pavement stays bare.

**Still open.** Leaf shadows on Sarusawa's temple wall: with the stand-in golden key at about 30 degrees no tree can shade it, the trees by the pond cast short of the road's far side, and the wall's own pavement has no trees (planting clearance); the true 12-degree sun would reach it. Also distant mountains on the horizon at Sanjō, Sarusawa and Aizu, the glow low over the horizon, tree crowns, parked cars, and Wakakusa's view over the basin.

Tests: `tests/finish-pass-lights.test.ts` (new), the uniform budget test in `tests/pixel-art-surfaces.test.ts`, `tests/pixel-art-ground.test.ts`.

## Finish pass, fourth round — November 11, 2026 (far ridges)

The user: "go". Sheet `output/finish-20261111/review/13-far-ridges.png`; each before/after pair comes from one capture run (`tmp/pixel-art/ridge-final.json` switches the stage off with `land.ridges = null`).

**What the horizon was.** Every Nara, Aizu and Irohazaka repaint closes its view with blue-violet ridges darker than the sky. Ours showed a pale band. The far land (`period-city/far-land.ts`) does draw the real Kasuga hills, about 6 degrees high and 3 km east of Sarusawa: a debug render coloured by distance and drawn over everything put them where the elevation grid says. But it faded them into a haze that renders lighter than the sky. Sarusawa's pure haze measured #ce8692 against its sky's #b06857, so the ridge read as part of the sky. The repaint's mountain body is #714879 under a sky of #d1727e.

**Ridge colour by day** (`FarLandPlan.ridges`, uniforms `farRidgeAway`, `farRidgeToward`, `farRidge`).
- What it covers: wooded hills (`landWood`) take a violet ridge colour from 0.6 to 2.2 times the plan's metres, under the haze beyond.
- Light: slopes facing the low sun (`landShade`, the vertex shading factor) are paler and warmer; shaded ones are deeper and cooler.
- Texture: a world-anchored mottle 30-250 m across, so the 250 m grid facets no longer read as smooth gradients.
- When: on from daylight 0.15 to 0.45, deepening toward night; the night keeps the land's own tint and haze.
- Calibration: `#4b3f78` renders #744682 at Sarusawa, almost the repaint's #714879.
- Values: Nara `#4a3468`/`#5a3450` over 1800 m; Irohazaka `#3f3a72`/`#4c3866` over 1200 m (2200 m barely reached its ranges across the Daiya valley). Aizu has none.
- Visible at Sarusawa (the end of the road) and Irohazaka's maples (the range left of the road). At Sanjō the ridge is only a sliver between the buildings.
- Flicker at 25 m/s: Sarusawa's horizon 3.30% both; Irohazaka's mountain region 4.03% to 4.37%.

**Tried and dropped.**
- A darker haze (`#6a5c94`/`#b8806e`) turned the far basin floor into a flat periwinkle plane.
- Letting Nara's slope terrain fall to the real ground (the far land's grid) where it lies below the road: at Wakakusa's summit the wooded slopes below then showed as a lake, first blue-violet, then navy, then teal with a day gain and the crown canopy. The level lawn reads better.
- A patchwork texture for the basin floor: invisible without that terrain change.
- Hence the stage skips land looked down on from above (more than about 3 degrees below the camera) and fields and towns.
- The repaint's city view on Wakakusa's right is not real: at lap 0.95 the camera looks east-southeast, with the basin behind it.

**Still open.**
- Leaf shadows on Sarusawa's temple wall. The wall uses the `floodlit` material, which 77 landmark parts share, so a leaf dapple needs its own material first.
- Aizu's mountains: Bandai-san's silhouette renders maroon where the repaint paints navy-violet ranges.
- Nara Park's hill beyond the lake is the painted sky's ridge (`ridgeHeight` 1.6), not far land.
- The warm glow low over the horizon, tree crowns, parked cars.

Tests: `tests/finish-pass-lights.test.ts` (far ridges); `tests/street-routes.test.ts` passes.

## Finish pass, fifth round — November 11, 2026 (temple wall shade, painted ranges)

The user: "Keep going first". Sheet `output/finish-20261111/review/14-temple-wall-and-ranges.png`; each before/after pair comes from one capture run (`tmp/pixel-art/leaf-ab.json` sets `leafShadeGolden` to 0; `ridgesky-final.json` wraps `setRacingSky` to drop the mood's ridge colour).

**Leaf shade on Sarusawa's temple wall** (`period-city/materials.ts`, new material key `tsuiji` in `geometry.ts`, `open-ground.ts` temple()).
- Why it had none: the wall's trees stand behind it in Kōfuku-ji's grounds, so no real shadow can reach its sunlit face. Every repaint dapples it anyway.
- Why a new key: the wall used `floodlit`, which 77 landmark parts share. It now has `tsuiji` (築地塀), the same plaster plus leaf shade in a late-day route's golden hours, `leafShadeGolden` 0.9 of the low key.
- Pattern: drawn on the wall's own plane and stretched about three times along it. Isotropic, the foreshortened blobs stood up as dark figures. Crowns' clusters are about 4 m by 1.5 m; leaves are about 0.5 by 0.19 m and 0.22 by 0.09 m.
- Light: the shade shows the sky's cooler light (violet-brown, as in the repaint).
- In motion: the leaves fade as they shrink toward an art cell, and as the camera's travel per tick nears their length along the wall (the paving joints' `soraPavingTravel`). At race speed the near wall passed a leaf a tick and strobed; the crowns' clusters then take nearly full shade, so the wall stays dappled in soft patches. Standing, the full leaf dapple shows.
- Wall flicker at 25 m/s: 4.69% before; 5.17% with leaves at any speed (dropped); 3.34% now.

**Painted ranges** (`street-scenes.ts` moods: Aizu `ridges` `#3a2c5e`, Nara `#5e4470`).
- At Aizu's moat the mountain at the end of the street is not the far land nor the Bandai-san cone (hiding either changed nothing). It is the painted sky's ridge (night `mountain`). Its colour came from the sky's low gradient at 62%, which read maroon; it is now navy-violet against the afterglow (the repaint's body is #36265b). The `RacingSkyMood.ridges` weight is 0.85-1 over Aizu's daylight 0.38-0.6.
- Nara Park's hill beyond the pond was the same painted ridge in tan; it is now mauve, as the far land's ridges.
- Relief in the painted ridges (gullies and lit crests from value noise) was tried and dropped: blurry vertical streaks like rain, where the repaints draw crisp spurs.

**Still open.**
- The warm glow low over the horizon.
- Crisp spurs and lit faces in the painted ranges.
- Tree crowns and parked cars.

Tests: `tests/finish-pass-lights.test.ts` (leaf shade, ridge colours); `tests/street-routes.test.ts`, the pixel-art and period-city suites pass (120).

## Finish pass, sixth round — November 12, 2026 (horizon glow)

The user: "Keep going first". Sheet `output/finish-20261111/review/15-horizon-glow.png`; each before/after pair comes from one capture run (`tmp/pixel-art/glow-final.json` sets `paintedSky.raceGlow` to 0).

**The glow low over the horizon** (`src/poc/painted-sky.ts`, uniform `skyRaceGlow`, handle `paintedSky.raceGlow`).
- What was missing: the true-light repaints wash the low sky, clouds and all, with the low sun's light. Ours stayed lavender-pink under its low clouds. Measured:

  | Place | Repaint | Ours |
  |---|---|---|
  | Nara Park, toward the sun | #f29944 | #d16540 |
  | Sarusawa | #e0845c | #c2737e |
  | Aizu (afterglow) | #9f3b3c | #b87085 |

- Now: in a late-day route's golden hours, the sky within about 11 degrees of the horizon takes gold toward the sun and orange away from it (deep red-orange at dusk), at 0.55-0.9 of the colour, full to about 3 degrees.
- Order: drawn after the clouds but before the painted ridges and far city, so they stand in front of it; the golden hours' darkening low toward the sun spares it.
- First try: a band fading from the true horizon changed 0.02% of Sarusawa's pixels. A debug render painting it green showed why: the far land and ridges hide the sky up to about 5 degrees, so only its faint top showed.
- Pixels changed: Sarusawa 3.1%, Nara Park 3.3%, Aizu 4.8%, Kyoto 3.1%. Sky flicker at 25 m/s at Aizu: 3.31% to 3.33%.
- Tokyo's sunrise and the nights are unchanged (no golden hours).

**Tried and dropped: larger maple leaves** (`scenery.ts`, the roadside momiji crowns).
- Leaves 1.2 and 1.4 times larger, compared in separate runs (geometry), could not be told apart from the old crowns at Wakakusa or Irohazaka. Crown flicker: 5.59%, 5.46%, 5.37%.
- Nara Park's near crowns are the flora maples (`period-city/flora.ts`) and did not change.
- The gap to the repaints is the leaf drawing itself: distinct palmate leaves, crisply lit gold and orange, where ours blur into clusters.

**Still open.**
- Leaf drawing in the crowns.
- Crisp spurs in the painted ranges.
- Parked cars.

Tests: `tests/finish-pass-lights.test.ts` (horizon glow); 121 graphics, city and street-route tests pass.

## Finish pass, seventh round — November 12, 2026 (survey, sunlit temple wall, dusk clouds)

The user: "keep going and improve more". Sheet `output/finish-20261111/review/16-sunlit-wall-and-dusk-skies.png`; each before/after pair comes from one capture run (`tmp/pixel-art/tsuiji-final.json`, `afternoon-ab.json`).

**Survey.** All 13 true-light scenes captured as they stand (`output/finish-20261112/survey/`, sheets and `match-score.mjs`; mean region gap 0.340).
- Tokyo and the Arcade roads now pass different streets than their October 31 repaints show (the real-road layouts), so their scores mostly measure layout, not rendering.
- Seen there, for the sessions that own those streets: a large flat yellow wall at Hakone's night street (right side), and white walls washed out under Nikko's sunrise.

**Sarusawa's temple wall in the sun** (`period-city/materials.ts`, `tsuijiGoldenCut` 0 and `leafShadeCover` 0.14).
- The repaint paints it golden ochre with violet-brown leaf shadows. The band from the wall's foot to its roof measured L 0.46 against the repaint's 0.58: the walls' golden-hours cut halved its sun, and the round-5 shade covered about half of it.
- The wall now keeps its full sun, and the shade's threshold on the crown field rises 0.14, so it covers about a third: L 0.58 at race speed, 0.61 standing.
- The cut alone, removed, lifted it only 0.03-0.07.
- Wall flicker at 25 m/s: 3.34% to 3.97%, still under the 4.69% before any shade.
- The cut and the shade apply only in golden hours; Aizu's temple stretch is unchanged.

**Dusk clouds** (`src/poc/painted-sky.ts`, uniform `skyRaceAfternoon`, `RacingSkyMood.lowSun`).
- The round-3 warm cloud bodies and thinner dark banks followed the sky's golden-hours weight, which includes a late-day route's afterglow. Aizu's and Kyoto's dusk clouds therefore stood as bright salmon blobs where the repaints paint dark violet masses with rose undersides.
- They now follow the sunlit afternoon only (daylight 0.6-0.85 on a late-day route). Brightest tenth of the upper sky:

  | Place | Before | Now | Repaint |
  |---|---|---|---|
  | Aizu | 0.71 | 0.64 | 0.50 |
  | Kyoto | 0.63 | 0.53 | 0.47 |

- At Aizu the share above L 0.7 fell from 12% to 1%. Sarusawa and Irohazaka (afternoon) are unchanged. Sky flicker at Aizu: 2.41% to 2.39%.

**Tried and dropped.**
- Halo settings at Aizu's dusk lamps. The lamp heads are cream by the cutscene measurements and their halos run a short ramp to grey-mauve; that is the cutscenes' look, left alone.
- More gold glints on crown edges (`foliageGlint` 0.6): under 0.1% of pixels.
- A higher highlight ceiling for the crowns (`crownLight` 0.4/0.72): under 1.1%.
- Lit and shaded faces on the painted ranges: hard vertical seams, then a soft vertical band like a shaft of light; the repaints' shading follows ridges and gullies.

**Fixed.** Removing the faces left `const float PI` behind a line comment, so the sky failed to compile and every race drew a flat dark sky, as once before in this pass. A new test fails on any statement after a comment in the sky shader.

Tests: `tests/finish-pass-lights.test.ts` (wall, dusk clouds, comment guard); 122 graphics, city and street-route tests pass.

## Finish pass, eighth round — November 12, 2026 (golden-hour asphalt)

The user: "keep going and make better" (after the finish pass was committed as e655094). Sheet `output/finish-20261111/review/17-golden-hour-asphalt.png`; each before/after pair comes from one capture run (`tmp/pixel-art/roadkeep-final.json` sets `dayRoadColourKeep` back to 1).

**The road's colour in the golden hours** (`pixel-art/pass.ts`, `dayRoadColourKeep` 0, was 1).
- Measured: the median of the road's low-chroma asphalt cells (`tmp/pixel-art/asphalt.mjs`). Every golden-hour road was darker and orange-brown (OKLab hue 26-51) where its true-light repaint paints slate and mauve (hue 306-354; Sarusawa's sunlit road 15).
- Cause: the grade's road guard, which spares warm-lit dry asphalt from the shadow drive. It was added when sunlit asphalt at sunrise turned purple; Tokyo's sunrise and Nikko now measure the same with or without it, so it acted only in the golden hours.
- Off, every golden-hour road takes its repaint's hue:

  | Scene | Before (hue, b) | After | Repaint |
  |---|---|---|---|
  | Irohazaka bends | 34, +0.017 | 332, -0.015 | 349, -0.005 |
  | Irohazaka maples | 38, +0.020 | 341, -0.011 | 306, -0.026 |
  | Wakakusa | 26, +0.013 | 346, -0.007 | 354, -0.003 |
  | Sarusawa (sunlit) | 51, +0.038 | 21, +0.017 | 15, +0.008 |

- Summed b gap over five scenes: 0.126 to 0.053. Road flicker at 25 m/s at Irohazaka's bends: 3.27% to 3.28%.

**Tried and dropped.**
- A cooler golden-hours fill (sky violet instead of peach): b moved only 0.008 and the road darkened.
- Extra sky fill in the valley shade (`lowSunElevation` routes): even at +1.4 the shaded road rose only 0.01 in L. The repaints' lighter shaded road (L 0.32-0.33 against our 0.26) needs another lever.

Tests: `tests/finish-pass-lights.test.ts` (the road guard default); 123 graphics, city and street-route tests pass.

## Finish pass, ninth round — November 12-13, 2026 (maple leaves, station halls, lanterns)

The user: "continue and make it better". Sheet `output/finish-20261111/review/18-maple-leaves-station-hall-lanterns.png`. Hakone, Wakakusa and Irohazaka compare a capture run before the round with one after it (some of the change is chunk geometry); Kyoto and Yokohama pair the round's switches off and on within one run (`tmp/pixel-art/r9-ab.json`).

**Fallen maple leaves** (`period-city/materials.ts` `fallenLeafMaterial`, new material key `leaf`; `street.ts` `leaf`).
- What was wrong: every autumn repaint strews the road with maple leaves about a third of a metre across. Ours were plain diamonds on the ground's scan, which read as confetti (and at twice the length more so).
- Now: each leaf is one square, still 6 vertices, whose corners carry the leaf's own coordinates. The shader cuts the outline: seven pointed lobes from a hub below the middle (the two lowest short), a notch where the stalk joins, and the stalk while it spans a scene pixel. Each lobe has a paler midrib, one half of the leaf is a shade darker, and the rim is darker than the blade.
- Size: `LEAF_SPAN` 1.1 (0.25-0.47 m across). At 1.35 the largest lay a third of a car's width across.
- Far leaves: lobes thinner than an art cell would only shimmer. From about ten art cells across down to six the leaf fills out to the old diamond, which alone remains beyond that, so the far road's scatter is as it was.
- Colour: the leaf's own tone straight from its vertex colour (the leaves no longer use the ground's forest-floor scan, so they are no longer divided by its mean). Shrubs keep the ground material.
- The leaves cast no shadows now (they lay 2 cm above the road).
- `fallenLeafShape.value = 0` draws the diamonds for A/B.
- Road flicker at 25 m/s, shapes off and on in one run: Wakakusa 4.95% and 4.92%, Irohazaka's maples 4.07% and 4.16%, Kyoto 4.14% and 4.20%.

**Station halls** (`materials.ts` glass shader, `geometry.ts` `hallGlazing`).
- What was wrong: a hall's glazing (`WINDOW_KIND.hall`: station concourses, pachinko parlours, a warehouse's open doors) was lit flat with no room behind it. Hakone-Yumoto's front, nine panes 4.6 m wide at the Midnight Circuit's start line, stood as flat amber slabs across the right of the story's first race frame (noted in round seven).
- Now: the builder packs a hall rectangle's bays (about 1.15 m each) and height (half metres) into the fraction of its kind, under a half so every test of the kind still holds. The shader draws mullions between the bays, a transom over the doors of a tall front and a kick plate; inside, a dim floor under a lit wall with a darker dado, a fluorescent strip to each bay, posters and timetable boards, ticket barriers or counters, and people standing (head, shoulders, two legs; a second figure further in, in a few bays).
- It fades to the old flat light where a bay spans under 4-10 scene pixels. A hall's triangle (Tōbu Nikkō's glazed gable) carries no size and stays flat.
- `hallGlazingDetail.value = 0` restores the flat panes for A/B.

**Lit canopies** (`geometry.ts` `CityMeshBuilder.soffit`). Eleven canopies (Hakone-Yumoto, Tōbu Nikkō, hotel and office entrances, pachinko fronts, the petrol stand) lit their underside as one flat sheet at the lamps' own light: a cream slab across the frame at Hakone. Each is now a warm ceiling at about a third of that light under a row of tubes (one every 2.4 m, two rows under a deep canopy) brighter than it.

**Lanterns** (`geometry.ts` `ROUND_LAMP`, lamp shader `cityLampLimb`; `street.ts` `shoppingLamp`).
- The shopping streets' twin globes stood as flat cream discs, 85 pixels wide beside the start line.
- A steady lamp built as a cylinder is marked round (in its unused phase), and the shader deepens its light toward amber by the square of how squarely a face looks at the eye (`lampLimb` 0.85). A gentler ramp left all but the last sliver cream, as the lamps' light is far over the display's white.
- The globes have 14 sides (were 10) and wear a dark cap and collar.
- Kanda's street, seen from further off, is unchanged to the eye.

**Seen and left.**
- Nikkō's start: the grey corrugated flank on the left and the pale open ground on the right are as they were.
- Sanjō's pale blank flank behind the house on the left (flanks are deliberately mostly blank).
- A blown-out cream panel inside one of Yokohama's lit lobbies (the interiors atlas).

**Still open.** Leaf drawing in the crowns, crisp spurs in the painted ranges, parked cars, Wakakusa's lawn, the shaded valley road's lightness (round eight).

Tests: `tests/finish-pass-lights.test.ts` (hall sizes packed and unpacked, round lamps, canopy ceilings, the leaf's outline: five long lobes, 20-34% of its square), `tests/street-routes.test.ts` (each leaf a flat square 0.25-0.47 m across in its own mesh).

## Finish pass, tenth round — November 13, 2026 (leaf carpet, lawn, Nikkō's start)

The user: "Keep going" (to Wakakusa's lawn and Nikkō's start line). Sheet `output/finish-20261111/review/19-leaf-carpet-lawn-nikko-start.png`. The Nara and Irohazaka pairs switch the round's shader changes off and on within one capture run (`tmp/pixel-art/r10-ab.json`); Nikkō compares round nine's frame with this round's, because the tin signs and the flank's finish are chunk geometry.

**A carpet of maple leaves on the autumn banks** (`terrain.ts` `AUTUMN_LITTER`, `soraCarpetLeaf`; outline shared from `maple-leaf-glsl.ts`).
- What was wrong: the banks' litter is noise speckle, which a few metres from the car read as a flat orange-brown plane, where every autumn repaint carpets the verge with leaves.
- Now: the newest leaves lie on top, each drawn whole with the road leaves' outline and colours, in two grids of cells placed and turned by their cell, each with a dark rim (its own shadow) so it lifts off litter of its own colour.
- Size: true-size leaves (0.34-0.42 m) are too small to draw beyond about 15 m, and most bare bank is seen further off than that. A repaint draws a bank's leaves about as large on the canvas wherever they lie, so the carpet is drawn at three sizes (true size, twice and four times), each fading in as the one before grows too small for its lobes, all anchored in the world. Past the largest (9-13 cm of ground to a scene pixel) they melt into their mean colour.
- The first try, true size only with the mean colour beyond, showed no leaves at all and turned every mid-distance bank red.
- The measure of distance is the root of a scene pixel's area on the ground, so a bank seen at a low angle keeps its leaves.
- Colours: more orange than the road's leaves, so a bank does not read as one red; a quarter gold in the golden hours only (`terrainAutumnGolden`, set by `world.ts`: lamp-lit, gold leaves speckled Aizu's night verges).
- Lower-frame flicker at 25 m/s, off and on in one run: Wakakusa 5.23% and 5.21%, Irohazaka's maples 4.87% and 4.94%.
- `terrainAutumnFinish.value.x = 0` removes the carpet for A/B.

**Wakakusa's lawn** (`terrain.ts`, `terrainAutumnFinish.value.y`). One even straw tone read as a slab of sand. The lawn now lies in broad patches, paler where the grass stands long and deeper where it is grazed, with russet stretches, each several metres across so they hold at any distance. The band of flat dark shade across it (the wood's shadow) is as it was.

**No mirror of the sun on grass** (`terrain.ts`, `terrainGroundGlare` 0). Looking toward a low sun, the banks' rough ground still mirrored it at a grazing angle. At Nikkō's sunrise the hillside behind the JNR station stood as a pale peach sheet (taken for open ground in round nine); a test with the reflection removed showed dark grass with a sunlit patch. Both ground programs now drop the sun's and the sky's mirror reflection. It also takes the glare off Wakakusa's lawn. 1 restores it for A/B.

**Painted iron sheet** (`geometry.ts` `WALL_PATTERN.sheet`, wall shader, `sheetRust`).
- Corrugated sheds and sheet-clad shophouses take a new finish: the seams' ribs plus a lap line every 1.8 m up the wall and rust drawn down the ribs in ragged blooms, most along the foot and under each lap, some walls far gone and some nearly clean (by a slow field over the town).
- Its mark rides in the pattern's fraction (3.25, which the shader rounds to the seams), so the bamboo inuyarai keeps plain seams.
- A copper-fronted shop's flanks and back are now sheet too, as such shops' sides were; the flank at Nikkō's start is one of these.
- In shade and at dawn the grade turns the rust to dark streaks rather than orange-brown. First drawn as round blooms at 0.78 strength it read as camouflage; it is now streaks at 0.55.
- Flicker on that flank at 25 m/s: 0.03% both.

**Tin signs** (`buildings.ts` `tinSigns`). Low frontage buildings (3.4-10.5 m) carry one to three tall enamel strips at head height on the flank that faces oncoming drivers, and on a deep flank now and then a painted board, one in three of those SORA's. They come from the lot's own seed, so no building or its street life changed. About four in ten flanks stay bare, and a flank with a neighbour against it hides them.

**Also.** The petrol stand's kiosk models its own mullions and shelves, so its glass keeps the flat light (`HALL_PLAIN`) instead of round nine's drawn frame.

**Seen and left.**
- The blank lilac flank of the machiya right of Nikkō's road (no sign fell on it).
- The flat shade band across Wakakusa's lawn.
- The banks are still far barer than the repaints', which crowd them with golden grass and shrubs.

**Still open.** Denser grass and shrubs on the banks, leaf drawing in the crowns, crisp spurs in the painted ranges, parked cars, the shaded valley road's lightness.

Tests: `tests/finish-pass-lights.test.ts` (the carpet's three sizes never drawn under six scene pixels and never leaving a gap near the car; the glare cut; sheet's mark; tin signs drawing from the lot's seed only; the plain kiosk).

## Finish pass, eleventh round — November 13, 2026 (thicker banks)

The user: "Keep going" (to denser grass and shrubs on the banks). Sheet `output/finish-20261111/review/20-thicker-banks.png`: round ten's frames against this round's (the planting is chunk geometry, so the pairs come from separate runs; nothing else changed between them).

**What was wrong.** The repaints crowd every autumn verge with golden grass and turned bushes. Ours had five grass tufts to a metre and side, a susuki clump every other metre and a plate shrub about every second metre, with bare litter between them.

**Swards** (`period-city/flora.ts` `FLORA_KIND.sward`, `buildSward`; `street.ts` `SWARDS` 2).
- A sward is four grass tufts of different sizes within about 1.2 m, as one plant (24 triangles). Two to a metre and side stand beside the five single tufts, thickest near the road as the tufts are, from their own stream (the tufts, trees and susuki stand where they did).
- Why one plant for four tufts: a batch culls and draws by the instance. The first version planted twelve single tufts to a metre; it looked the same and took 2.4 times the plant instances (34,873 against 14,671 at Irohazaka's maples). With swards it is 1.5 times (22,090; Nara Park 7,140 to 11,001).

**Bushes** (`flora.ts` `FLORA_KIND.bush`, `buildBush`; `street.ts` `BUSH_BANDS`, `bushTint`).
- A low bush about a metre across and 0.8 m tall: seven cards of the maples' own leaf clusters heaped into a mound, lit as one mass and tinted per plant (14 triangles). Crimson, vermilion, orange, gold, a few deep crimson or still green, with more orange and gold than the crowns so the scrub stands out under them.
- About six metres in ten carry one within 3 m of the verge's edge, and three in ten another in the 6.5 m beyond. Beyond a parapet they stand clear of it, on the slope below.
- The plate shrubs stay.

**Checks.**
- Lower-frame flicker at 25 m/s against round ten's run: Wakakusa 5.21% to 5.10%, Irohazaka's maples 4.94% both.
- Frame cost: the capture harness could not time it reliably (its median draw is about 22 ms with or without any plants). By the best of twelve interleaved runs, hiding every plant saves 3-4 ms in both scenes, which have 22,090 and 11,001 instances, so the cost is not mainly the instance count. It has not been measured in the real game on a slow machine.
- Aizu's lamp-lit verge at Iimoriyama was captured with and without the new plants: the grass under the lamp was already bright gold and is only a little fuller.

**Still open.** The banks' leaf carpet and grass are still sparser than the repaints' beyond about 12 m from the road; leaf drawing in the crowns; crisp spurs in the painted ranges; parked cars; the shaded valley road's lightness.

Tests: `tests/street-routes.test.ts` (swards and bushes per 80 m, each plant on the ground under it, no more than six new plants to ten old; the new kinds' triangle budgets).

## Finish pass, twelfth round — November 13, 2026 (golden-hour lanterns and walls; four tries dropped)

The user: "keep going". Sheet `output/finish-20261111/review/21-golden-lanterns-and-walls.png`; before and after come from one capture run (`tmp/pixel-art/r12-ab.json` sets `world.goldenLamps` to 0 and `WALL_GOLDEN_CUT.value` to .5).

**Town lamps in the golden hours** (`world.ts` `GOLDEN_LAMPS` 0.45, `goldenLamps`).
- Since refine round 4 a late-day route's lamps were off by afternoon light, because the shopping lamps' bare globes drew as white clouds over the golden sky. With their caps and amber limbs (round nine) that no longer happens.
- Sanjō-dōri's pole lanterns hung as dark brown boxes, where the true-light repaint lights lanterns all down the street.
- The period city's lamp material (globes, lanterns, lamp boxes) now burns at 0.45 of the night's in the golden hours: the lanterns glow warm cream with amber edges. At 0.7 they read pale cream.
- The road's light pools still follow the lamps alone, so no pools lie on the sunlit road. The far lights were already lit by the golden hours' window share.
- The repaint lights about half its lanterns (the nearest pair on the right is dark); all are lit here.

**Sunlit walls in the golden hours** (`period-city/materials.ts` `WALL_GOLDEN_CUT` 0.65, was 0.5). Sanjō's tall blank flanks in the low sun measured L 0.72, flat cream blocks, where the repaint keeps its concrete at 0.52-0.64; they now measure 0.66. Shaded walls, flat tops and the temple wall (its own share, `tsuijiGoldenCut` 0) are unchanged.

**Tried and dropped** (each judged on before / after / target images in one capture run).
- *Far lights by the street lamps.* Nara Park's basin horizon carries a pink-white streak: the basin towns' far lights, lit by the golden hours' window share. Gating every far light (the basin's and the street's far beacons) by the lamps' on-state removed the streak but also the lit lamps down Sanjō-dōri and Sarusawa, which their repaints paint. The streak also sits where the Nara Park repaint paints sun glitter on its lake. Reverted.
- *Forward scattering over the basin.* The haze toward the low sun gathering in fewer metres, to brighten Nara Park's flat basin plane. No visible change: the basin lies about 85° off the sun's bearing from there (we look north-west, the sun is west-south-west), where no forward glow or glitter would appear in reality either.
- *Leaf-by-leaf variety in the maple crowns.* Per-leaf light and a share of leaves turned orange-gold, in both crown systems (the roadside maples' leaf geometry and the flora atlas, decoded in the foliage shader). At native resolution it could not be told from before, and the warm leaves first read olive-brown: the crown light keeps a crimson leaf's luminance while changing its hue, and orange at crimson's luminance is brown. The repaints' crowns differ by crisp leaf silhouettes and dark gaps, which is the cell resolve's handling of alpha-tested leaves, not leaf colour.
- *Haze thinning with height, and Chūgūshi's lights* (Irohazaka's far land). Meant to darken Nantai-san over Akechidaira and light the plateau at dusk. Nothing changed in the frame: the large cone there is the painted sky's range; the real Nantai-san (3.9 km, 17° up) stands behind the near maples; and Chūgūshi lies 53° left of the camera's view.

**Findings for later.**
- The Akechidaira repaint's dark mountains are the painted sky's ranges in our frame; making them read as dark plum at dusk (ours L .45-.49 against .28-.33) would be a painted-sky change.
- The roadside crowns' speckled edges against the sky are the biggest remaining gap in the autumn frames.

Tests: `tests/finish-pass-lights.test.ts` (golden lamps and the wall cut).

## Finish pass, thirteenth round — November 13, 2026 (maple leaves drawn larger with distance)

The user: "Keep going" (to the maple crowns' speckled edges). Sheet `output/finish-20261111/review/22-maple-leaves-with-distance.png`; before and after come from one capture run (`tmp/pixel-art/r13-ab.json` sets both growth switches' z to 0).

**What the speckle was.** The renderer's debug views (`window.__soraPixelArt.inspectViews` / `setDebugView`: `foliage`, `resolve`, `coverage`) showed the following:
- The speckle is already in the cell resolve, before any grade or foliage stage.
- The crowns are full of mixed cells where a leaf covered fewer than two of a cell's four samples, so the cell took the sky behind it.
- The canopy flag (normal turn test) catches only a scattered minority of crown cells, so the foliage stages barely act.
- Five settings of those stages were compared in one run (no smoothing, no hole fill or calm, ink on canopy, no clump offset, and combinations): no visible difference.

The cause is leaf size on screen. The repaints draw a maple's leaves as crisp stars about eight to twelve art cells across in every crown, near or far. At true size ours fall under five cells beyond about 25 m, and their lobes under one.

**Leaves grow about their stalks with distance** (`autumn-foliage.ts` `leafGrowthGlsl`, `roadsideLeafGrowth`, `floraLeafGrowth`).
- A vec4 attribute `leafCentre` carries each leaf's stalk (w 0 for a maple leaf that may grow, 1 for anything else). A geometry without it reads (0, 0, 0, 1) and never grows.
- The vertex shader scales the leaf about that point by its distance from the camera over 14 m (none nearer), up to 2.6 times for the roadside maples (`scenery.ts`, `world.ts` `mapleCrownLight`) and 1.8 for the flora maples' leaf cards (`period-city/flora.ts`). Cards hold a whole cluster, so they puff the crown out more as they grow.
- Only maples grow: cherries' petals, cedars, pines, grass, susuki and the turned bushes keep their size.
- Shadows keep the true size; the depth materials lack the growth.
- Seen: mid-distance crowns read as fuller masses with leaf-shaped edges in place of red speckle with sky pinholes. This shows at Wakakusa, Nara Park, Kyoto's avenue, Irohazaka, Umagaeshi, Sarusawa and Aizu. The near crowns (under 14 m) are unchanged.
- A stronger setting (from 10 m, up to 3.2 times, flora 2.4) turned mid crowns into solid blobs with spiky outlines and was not taken.
- Upper-frame flicker at 25 m/s, off and on in one run: Wakakusa 5.51% to 5.30%, Nara Park 4.78% to 4.73%, Irohazaka 5.07% to 4.90%.
- `roadsideLeafGrowth.value.z` / `floraLeafGrowth.value.z` 0 for A/B.

**Tried and dropped: per-leaf shading.**
- Each maple leaf lighter at its middle and darker at its lobes' tips (vertex colours, and a radial fill in the flora atlas), with a wider per-leaf tone spread, so overlapping leaves would part.
- No visible difference in three scenes. The crown light's highlight ceiling (`crownLight`) holds lit leaves together, and round twelve's per-leaf colour failed the same way.

**Still open.** The repaints' crowns still show more internal structure (leaf by leaf light and dark, branches through the crown) than ours. That needs the crown light's highlight handling revisited, not leaf geometry.

Tests: `tests/finish-pass-lights.test.ts` (growth defaults, the gating and distance in the GLSL, the flora cards' centres and which plants grow, the roadside attribute and both materials, shadows untouched).

## Finish pass, fourteenth round — November 13, 2026 (lamp rows through the maples, warm halos, flank windows)

The user: "Keep going", then "Try again" (the turn had been cut off; the work went on from where it stood). Sheet `output/finish-20261111/review/23-lamp-rows-halos-flank-windows.png`. Kyoto's rows switch the round's lamp windows and warm halos off and on within one capture run (`tmp/pixel-art/r14-ab.json`); Kanda's flank compares the survey run with this round's (geometry).

**Survey.** Ten frames against their repaints (`output/finish-20261113/survey/`). The largest gaps found:
- Kyoto's torii avenue: the repaint lines it with lit lamps on both sides receding to the torii; ours showed none.
- Kanda at night: a blank dark flank two thirds of the frame high on the right.
- Grey smudges round lamps in red foliage.

**Lamp rows through the maples** (`world.ts` `LAMP_WINDOWS`, `placeLampWindows`, `mapleCrownLight`).
- Why they were hidden: the race lamps hang their heads at 6.6 m, half a metre beyond the road's edge. A render with the roadside crowns hidden showed both rows lit down the avenue.
  - The maple crowns (lowest leaves at 4 m, measured in the page) reach 3.85 m from their trunks at that height. The trunks stand 2.9 m from the edge, so the crowns reach about a metre over the road, and 1.8 m with round thirteen's leaf growth.
  - Seen down the avenue, every head beyond about 20 m sat inside that wall of leaves. Round thirteen's growth hid the last few that had peeked through.
  - Pulling the far beacons toward the camera cannot fix this: the line of sight runs inside the crown band for up to two thirds of its length.
- Now: each lit lamp head between 18 m and the 24th lamp opens a small round window in screen space through the roadside crowns' leaves. The window is about the head's glow wide (0.3 m, at least 1.5 art cells) and cuts only leaves in front of the head and farther than 30% of its distance, so a crown near the camera stays whole.
- The leaves round each window take the lamp's light, fading out by two window radii, as the repaint lights the leaves round its lanterns.
- Variants compared in one run: holes only (stark cream dots), the chosen soft glow, and twice that glow at 2.6 radii (large glowing orbs).
- Windows grow in between 18 and 26 m, so none pops shut near the camera.
- They are placed as the race camera renders (`scene.onBeforeRender`), for that camera only; the reflection probes render the same scene from their own cameras. The first version placed them earlier in the frame: in a motion strip at 25 m/s they trailed the lamps by the camera's travel and showed dark rings beside the heads.
- Only lit lamps: none in a late-day route's afternoon.
- Cherry crowns use the same materials; Tokyo's moat frame changed only where a lamp behind a cherry now shows, and in that lamp's reflection.
- `world.lampWindowsOn` false for A/B; `lampWindowGlow`, `lampWindowGlowReach` for tuning.
- Upper-frame flicker at 25 m/s, off and on in one run: Kyoto 5.52% to 5.53%, Iimoriyama 5.12% both.

**Warm halos over warm ground** (`pixel-art/linework.ts` glow stage, `glowWarmKeep` 1).
- A warm lamp's halo ramp falls to a chroma of .045, made for the dark violet skies and walls behind most lamps. Over crimson crowns its outer rings drew as grey-taupe crescents round every lamp, a smudge even without the windows (Kyoto's avenue).
- Over warm, saturated ground (hue within 50-65° of amber, chroma above .05-.1) the halo now keeps the background's chroma and leans to its hue toward the rim. Violet and blue backgrounds keep the old ramp, so no magenta rims appear.
- Shijō and Aizu's moat changed in under 0.05% of their pixels.

**Windows round a flank's board** (`period-city/buildings.ts` `flankGrid`, `FlankBoard`).
- A building whose flank carries a painted advertisement had no windows on that flank at all. Where Kanda's road turns it toward the camera it stood as a dark wall two thirds of the frame high under its board.
- That flank now takes its window grid round the board, at least 0.4 m clear of it sideways and 0.5 m up and down, from a stream of the lot's own, so the street life drawn after it is unchanged.
- In the Kanda frame this adds one lit row of two windows below the board; the repaint's flank is lit all over, so the gap there is smaller but still open.
- Tried and dropped: placing boards high on the flank (cubed draw), so the exposed upper half kept windows. It moved the board almost out of the frame's top edge.

**Still open.**
- The Kyoto repaint's far shore across the canal (a lit city reflected in the water) is a dark plane in ours.
- The repaint's lamps are period lantern posts in front of the trees. Ours are the modern lamps seen through windows in the leaves.
- Kanda's flank is still mostly dark.

Tests: `tests/finish-pass-lights.test.ts` (window constants, the discard and depth range, render-time placement for the race camera only, the warm-halo GLSL and its hue range), `tests/period-city.test.ts` (on every advertised flank of the Tokyo layout the windows stay clear of the board, and there are more than four per board).

## Finish pass, fifteenth round — November 13, 2026 (the Biwa canal at Okazaki)

The user: "Keep going" (to round fourteen's open items), then "Try again" twice (turns cut off; the work went on from where it stood). Sheet `output/finish-20261111/review/24-biwa-canal-okazaki.png`: round fourteen's frame against this round's (the canal is geometry, so separate runs), with a motion strip.

**What the dark plane was.** The flat dark ground left of Kyoto's torii avenue (and beside Niōmon-dōri before it) was a park lawn (the route's `park` district on that side). Probing the frame found no water there at all. The real 1986 place, from the route's OpenStreetMap extract (`output/street-routes/research/kyoto-1986/data/rail_water.json`, ways 83328817 and 83327644):
- The Biwa canal (琵琶湖疏水, 1890) leaves the Nanzen-ji basin and runs due west along latitude 35.01202-35.01203, about 20 m north of Niōmon-dōri.
- Jingū-michi crosses it on Keiryū-bashi (慶流橋) at the turn, about 75 m before the great torii.
- It runs on west about 200 m, then north.
- The route's own research notes have the canal on the right along Niōmon-dōri (`world/research/routes/kyoto-1986.md`, stretch 9).
- The true-light repaint paints water on that side: its wide lit river beside the avenue is licence, but the canal under the bridge is real.

**Canals** (`period-city/layout.ts` `PeriodCanal`, `PeriodStreetPlan.canals`, `canalDistance`, `canalFootprints`; `open-ground.ts` `canals`, `canalPieces`, `canalBridges`; `street-scenes.ts` `KYOTO_CANAL`).
- Course: Kyoto's canal follows the map's points converted to route metres with the track compiler's projection (`routeMetres`). It is drawn from the Nanzen-ji end to about 90 m west of Jingū-michi, as far as the race's ground reaches.
- Size: 16 m wide (the map's width) with its water 1.2 m below the street (an estimate from photographs, not a survey). At 2.1 m the near bank hid the water from the car's camera entirely.
- Drawing: the canal is drawn in pieces about 2 m long, each by the chunk of its nearest route progress. Each piece has water (the moat's water material, which the pixel pass mirrors), dressed-stone walls and a stone coping along each bank. Under the road and its walkway (the bridge deck, 1.7 m beyond the road edge) only the water is drawn. A piece crossing the deck's edge is split there by bisection, so no wall stands on the walkway.
- Keiryū-bashi: granite parapets along the walkway's outer edge, the length of the channel and its copings, with their face down to the water.
- A black railing along the copings was tried and dropped: where it ran close past the camera it drew as a dark smear.
- Ground: the urban ground opens over the channel and 4 m beyond its copings, never under the deck (`periodCityGroundCut`'s new `canals`). The park lawn and hedge stop at each coping and resume beyond (`canalGap`), with extra lawn sections where the canal passes under the road.
- Lots keep off the channel and copings. Trees keep their trunks off (`periodCityPlantingClear`: 1.5 m), so crowns may lean over the water from the banks.
- The verge's autumn planting, bushes, swards, grass and fallen leaves keep off the canal and its coping (`street.ts` `verge`). A probe had found the autumn wood planted inside the channel.
- A dark blotch on the bridge parapet near the camera is a planted maple's shadow (gone with the key light's shadows off) and was left.
- Only Kyoto has a canal; Shijō and Horikawa are unchanged.
- Flicker at 25 m/s: over the canal's patch, 4.04% (round fourteen's run, a lawn) to 4.78% (water mirroring the sky shimmers, as the moats do); whole frame 4.93% to 5.00%.

**Still open.**
- The repaint's lit far shore: ours shows the north bank's lawn, trees and the Okazaki museums beyond the canal, darker than the repaint's city lights. The real view across the canal there is the zoo and the park, not a lit city.
- The water mirrors the dusk sky but no far lights, since few stand across it.

Tests: `tests/street-routes.test.ts` (the Kyoto canal follows the map within 1.5 m of one latitude for about 480-520 m; Jingū-michi crosses it at 5.95-6.0 km; the ground opens over the channel but never under the deck; no lot corner stands in the channel; trees keep off but a crown may lean over; water is drawn, no wall stands under the deck, and nothing is planted in it).

## Finish pass, sixteenth round — November 13-14, 2026 (windows on low blocks' end walls, lobbies lit)

The user: "Keep going". Sheet `output/finish-20261111/review/25-low-flank-windows-lit-lobbies.png`. The lobby pairs come from one capture run each (`tmp/pixel-art/r16-ab.json` sets `lobbyShare` to 1); Sanjō compares the round-fourteen survey run with this round's (geometry).

**Windows on a low block's end walls** (`period-city/buildings.ts` `lowFlankGrid`, `LOW_FLANK_GRID`).
- What was wrong: the largest blank area left of Sanjō's frame was the end wall of a three-storey apartment block (lot 1:1:3445, 26.9 by 11.5 m) standing over the low house in front of it. Probed: its flank, pale cream in the low sun, carried a single stray window, where the repaint's building at that place lights two rows of rooms.
- Cause: `flankGrid` draws flank windows only from 10 m up, so two- and three-storey blocks (most of a town's) kept blank end walls. shell()'s "few stair and toilet windows" (0-2 a flank) were all they had.
- Now: apartment blocks, tenant buildings and offices under 10 m tall take windows on both flanks above the ground floor, floor by floor (each floor a lot's height over its storeys), 1.3 m wide every 3 m along the flank, all of them. Corner flats have windows on their end walls. Dropped at random (as tall frontage flanks are, 70%), a flank read as a gap-toothed wall.
- The stray stair windows give way on those flanks; their draws are kept, so the building itself is unchanged.
- The grid comes from a stream of the lot's own, so the street life drawn after it from `extra` is unchanged. Tall blocks keep `flankGrid`'s rows.
- Kanda, Aizu's moat, Shijō, Sarusawa and Horikawa showed no visible change in their frames.

**Lobbies lit with the ground floors** (`period-city/materials.ts` glass shader, `lobbyShare` 2).
- What was wrong: a lobby pane lit only when its random seed fell under the ground floors' lit share (0.75 at sunrise, 0.65 at dusk, 0.9 at night), so a quarter to a third stood unlit: dark mirrors metres high between lit ones. On Tokyo's sunrise frame one of Mitsui Bussan's twelve 3.6 by 4.6 m lobby panes (seed 0.81) stood as a navy slab; every repaint lights its lobbies.
- Now a lobby's share is twice the ground share (every lobby lit from a ground share of one half). Shops and halls keep their own rule (a shut shop at dawn is real).
- Pixels changed: Tokyo sunrise 0.87%, Tokyo's office street at night 1.38% (a lobby and its reflection on the wet road), Tokyo dusk 0.09%, Yokohama 0.04%.

**Still open.**
- Sanjō's repaint puts a four-storey tiled building with a vertical sign (歯科 喫茶) at the frontage, where our layout has a low house in front of a set-back block.
- Tokyo sunrise's moat: the repaint's water glitters with the dawn sky; ours is darker with a few streaks.
- Tokyo sunrise's frontage: the repaint has a lit yakitori shop, vertical signs and crowds; ours has an office's lobbies.

Tests: `tests/period-city.test.ts` (every two- or three-storey frontage block of the three kinds in a town layout carries both flanks' windows on every upper floor and column, each within its floor, with no stray stair windows; tall blocks keep flankGrid's rows), `tests/finish-pass-lights.test.ts` (the lobby share, its uniform, and the lobby flag defined before it).

## Finish pass, seventeenth round — November 14, 2026 (ripple glints on open water)

The user: "Keep going". Sheet `output/finish-20261111/review/26-water-ripple-glints.png`; every before/after pair comes from one capture run (`waterGlint` 0 against the default).

**What the moat was.** On Tokyo's sunrise frame the palace moat read as a dark slate band under its stone wall, where the true-light repaint paints it glittering pink and violet with the dawn sky. The pixel pass's water mirror (the moat material's alpha .5 flag) is a true mirror: from the road it reflects the far wall, which fills most of the water.

**Ripple glints** (`pixel-art/surfaces.ts` composite, `waterGlint` 0.24, `waterGlintLight` 0.75).
- Wind ripples tilt a real mirror up past the far bank to the open sky, which is what the glitter is. A share of the water's cells now does that: each mirrors the sky found straight up its screen column past the bank (the first cell the cell resolve marks as sky) at 0.75 of its light.
- Drawn in screen-row dashes 2-5 cells long, like the wet road's ripple dashes, so they hold still under a still sky.
- Only ever brighter than the mirror (a lamp's column keeps its light).
- Water cells only: the moats, the ponds, the canal, the harbour and rivers. Shared by every route, with the sky's own colour, so at night the glints are faint violet.
- Pixels changed: Tokyo sunrise 0.40%, Tokyo's moat at night 0.21%, Yokohama's harbour street at 60% of the lap none (no water in view).
- Flicker at 25 m/s over the water, off and on in one run: Tokyo's moat 2.78% to 2.81%, Sarusawa's pond 5.94% to 5.84%.
- Densities 0.16 and 0.28 compared; 0.24 taken (0.16 read sparse beside the repaint's glitter).

**Still open.** The repaint's glitter is warmer toward the low sun (orange among the pink); ours takes the sky straight above each cell, which at sunrise is violet-pink. A sun-path term (glints brighter and warmer toward the sun's bearing) would need the key light's direction in the composite.

Tests: `tests/finish-pass-lights.test.ts` (defaults, water cells only, the upward sky search, never darker than the mirror, the uniform), `tests/pixel-art-surfaces.test.ts` (the composite stays within WebGL 2's guaranteed uniform vectors).

## Finish pass, eighteenth round — November 16, 2026 (Akechidaira's far ranges and maple crowns)

A review of the retained matched sheets, made while closing the remaining work, found two gaps still material at Irohazaka's Akechidaira at dusk (lap 0.97; `output/finish-20261114/r18-look/sheet.png`): the far land drew as one flat lavender cone, and the maples as saturated red masses. The user asked not to reopen every earlier "keep improving" turn as a job of its own, so this is one round aimed at those two. Sheets: `output/finish-20261116/r18/` (`01-akechidaira.png` before | after | target, `02-far-land.png`, `03-maple-crowns.png`, `04-other-scenes.png`; the frames are in `frames/`).
- Before is the round-seventeen frame, captured from the unchanged code at the start of the round in the round's own worktree, where nothing else changed the scene (two untouched runs there differed in 0.01% of pixels).
- The other pairs are two variants of one capture run (`tmp/pixel-art/r18/ab-regress.json`; the round's probes, prototypes and measures are beside it). It switches the round off: `foliageWarmKeep` 0, `world.crownDuskOn` false, the far land's `duskShare` 0 and its relief 0.
- In such a run the "before" cars still reflect the "after" world: the car reflection probe fills one face per frame of the render clock, which a frozen capture does not advance. That shows only on the car bodies.

**The far land.**
- What it was: a probe put the camera at heading 338 with Nantai-san 3.9 km away at bearing 326, 17 degrees up. Hiding the far land removed the cone (`output/finish-20261114/r18-look/layers.png`), so the cone is the real mountain in the elevation grid.
- Why it was pale: the day haze (`#7a6c9c` over 3 km) took 74% of the cone's colour, and at dusk that haze graded lighter than the sky's blue (OKLab L .47-.50, hue 293-301). The repaint paints the mountain's body dark navy-violet (L .27-.37, hue 280-293) and the ranges behind it paler.
- Dusk (`FarLandPlan.dusk`, Irohazaka only). As the afterglow fades (daylight .75 to .55, giving way to the night's land below .4):
  - the haze darkens to `#4e4068` and thins to 7 km;
  - the ridges deepen to `#2c2c46`;
  - the near wooded slopes' tint goes .6 of the way to the night's. At the day's tint they stood lighter than the cone behind them.
  - The cone now measures L .30-.37, hue 293-296.
- Relief (`FarLandPlan.relief`): spurs and gullies down each slope's fall line, 60 m across and nine times as long. A spur stands lighter and a gully darker by .45 of the slope's light (`RELIEF_DEPTH`, `RELIEF_STREAK`).
  - The fall line is a new vertex attribute from the elevation grid (`landSlope`).
  - The streaks are value noise along four fixed directions, blended by how near each lies to the fall line. One noise turned to follow the fall line swirls on a far cone, where a degree's turn moves the pattern by tens of metres.
  - None on gentle ground, none beyond 9-16 km.
- Snow: a dusting above 2,200 m that lies in the gullies, the spurs bare rock nearly to the top. The grid's Nantai summit is 2,463 m; Nyohō-san and Ōmanago carry a little too.
  - Real? The Utsunomiya observatory's normal first snow on Nantai-san falls in early November: 2024's came on 7 November, three days late, and 2023's on 25 October. That is when the climb's maples finish. The route research has it as possible but unconfirmed for late October.
- Prototypes, in one run: haze `#2e2a52` to `#5a4670` over 3-9 km, ridges `#24224c` to `#2a2858`. The saturated ones read vivid blue-purple (chroma .14-.16 against the repaint's .10), because the dusk grade doubles a far colour's chroma, so the kept colours are greyer.
- By day the relief and snow change Irohazaka's far ranges only lightly: Umagaeshi 0.20% of pixels, the bends 0.15%, the maples frame 0.50%, Kurokamidaira 0.18%.

**The maple crowns.**
- Green clumps. At dusk the dark half of every crown (local L under .3, under a violet sky) was redrawn by the foliage stage's night clump tones as dark green clumps, and the crown beside the lamp as olive. Refine rounds 3-4 made those tones for the rain-night concept's dark green street trees.
  - Now a saturated crimson or red-orange canopy keeps its own colours (`foliageWarmKeep`, linework.ts `warmCanopy`: OKLab hue 10-45, chroma over .28 of its lightness).
  - Lamp-lit street trees and night cherries are warm too, but amber and paler, and keep their tones. Shijō and Kanda measured hue 42-59 at .23-.29 of their lightness, the maples hue 22-35 at .29-.41.
- One red. The debug views showed the scene drawing the crowns orange-red with lit tops (hue 30-35), and the grade taking them to one saturated red (hue 26-29, chroma .19). The painted crown light (gold tips) is off at dusk, so every leaf took the same deep red.
- Dusk light (`crownDusk`, autumn-foliage.ts `crownDuskGlsl`).
  - At dusk each maple leaf is relit by how squarely it faces the afterglow (the key) and the open sky, plus a value of its own from its stalk (`LEAF_HASH_GLSL`, from `leafCentre`).
  - Leaves facing the light turn lighter and go through orange to gold; those beneath and turned away stay crimson.
  - A leaf keeps its red channel's light, so a lit leaf brightens as it turns gold instead of browning at crimson's luminance (round twelve's olive-brown).
  - The amber of a far lamp's glow on the leaves round its window (round fourteen) is kept out of it: relit, it ringed the lamp head red.
  - Both crown systems take it, on maple leaves only (`leafCentre.w` 0); grass, susuki and bushes keep their colours.
  - Gain 2.5, the least lit leaves taking .45 of it. At 1.5 the crowns stayed darker than the repaint's; at 2.7 the far crown by the rest house turned yellow-orange.
  - Warm crown pixels in the top of the frame, OKLab L p10/median/p90: .29/.35/.63 before, .32/.44/.66 after, .35/.51/.68 in the repaint. Darker than L .3: 17%, 6%, 3%.
- Valley routes only (`sunHeight`). On Kyoto's torii avenue, lit by its lamps at a later dusk, the crowns turned ochre-brown where its repaint keeps them red.

**Tried and dropped** (each in one capture run):
- Per-leaf tone (±28% of each leaf's vertex colour), dark leaf rims and a darker crown interior: the crowns mottled but stayed one red mass, and the darkened leaves turned green (the clump tones above).
- The painted crown light at dusk: the lit crowns went orange-brown.
- Other ways to brighten the crowns, none of which broke up the mass: the full sun share on the valley's crowns (`crownLight.z` 1), more orange tones per tree, and four times the crowns' glow.
- Relief at .7 and 100 m streaks: harder bands, no more structure.

**Not drawn: the repaint's valley lights.**
- Its lit town under the mountain is not in this view. Chūgūshi and Kegon lie at bearing 283, ten degrees beyond the frame's left edge (the view spans 293-22), and Nikko lies behind the camera (bearing 79).
- The First Irohazaka across the gorge is in view, but whether it was lit in 1986 is unconfirmed.

**Checks.**
- Pixels changed, before | after in one run:
  - Kyoto's torii avenue 0.12% (the green specks in its maples) and Shijō 68 pixels (a lamp-lit tree's edge).
  - Aizu's Iimoriyama 0.24% (its maples' green specks) and its moat 0.02%.
  - Nara Park 28 pixels: seven art cells in its maples, dark green clump tones before, their own dark red now.
- Tokyo's Kanda night and its moat are pixel-identical.
- A-B-A flicker at 25 m/s on Akechidaira, before and after: the road 3.99% and 4.00% of its pixels, the upper frame (crowns and sky) 4.87% and 4.91%, the mountain's side 5.02% and 5.04%.
- Captures had no console or page errors.

**Still open.**
- In this frame the big maple hides most of Nantai-san's summit and the right-hand crowns hide the Nyohō range, so the repaint's layered ranges show only on the cone's flanks.
- The crowns are still denser than the repaint's open lattice of leaf clusters with sky between.
- Kyoto's and Aizu's dusk crowns keep their old light.

Tests: `tests/finish-pass-lights.test.ts`.
- Far land: the dusk haze, relief and snow by hour, with their A/B switch; every grid vertex's fall line runs downhill round the highest summit; Nara's and Aizu's land is unchanged.
- Crowns: the warm-crown window; the dusk light's defaults, valley gate and maple-only hash; the lamp glow kept out of the relight.

## Finish pass, nineteenth round — November 24, 2026 (with Codex: wet streaks, a fuller sky, lamp-lit plants, ad balloons)

The user: "keep going and improve the graphics, work with codex astra6.2 ultra". Codex (`gpt-6.2-astra`, ultra reasoning) reviewed twenty NOW | TARGET pairs from a fresh survey (`output/finish-20261124/survey/`, `pairs/`) and ranked six gaps; its critique is `output/finish-20261124/codex-critique.md`. Claude built items 1 and 2 and two of its flags, Codex wrote one sky attempt in a worktree of its own, and every change was judged on before | after | target sheets, each pair two variants of one capture run; the final sheets, every option of the round off and on across all twenty scenes, are `output/finish-20261124/final2/sheet-*.png`. Codex's ranking, for the record:
1. wet streets broken into vertical gold bands with black troughs;
2. the sky repeating in horizontal shelves;
3. building flanks without the scale of occupied floors (grouped bays, sills, casings);
4. maple crowns packed solid, hiding the branches that give them depth;
5. sunrise lighting the sky better than the ground (no broad warm patches between shadows on dry asphalt);
6. the cars' tail lamps dimmer inside the lens than the streaks they cast.
Flags: plants that read as lamps (Iimoriyama, Akechidaira), Hakone's ad balloon reading as a second moon, Iimoriyama's parked car, the roof roundels' night self-emission.

**Wet road** (`surfaces.ts`: `wetWaveStreak` 5 to 3.5, `wetStreakVariety` .5 to .2; `wetTroughMirror` added, left at 0; sheets `ab-wet*/`, the decisive one `ab-wet4/`).
- Codex's diagnosis (confirmed in the code): the composite searches up to 200 rows for the brightest reflection, and at `wetColumnFade` 3.5 a column keeps 91% of its source halfway down. Every lit window or shop interior above 0.15-0.4 stretched nearly undimmed to the frame's foot, and an unlit stone inside a column kept only the trough share (0.03): broad gold bars beside black holes.
- Its plan had three controls: higher column thresholds and a stronger fade for the road and pavements (not water), a trough mirror (an unlit stone body inside a column keeping a capped, navy share of the cell's own dy 0 reflection), and Claude added thinner streaks. All three together went into the first final capture; Codex's review of it called Tokyo's office street, Tokyo dusk and Aizu's castle moat worse, four scenes the same, Horikawa better, and asked for the controls one at a time.
- One capture run, each control alone, six scenes (`ab-wet4/`):
  - **Spacing** (3.5 cells, slow octave .2): many thin streaks. Kanda, Shijō, Aizu, Horikawa and Tokyo dusk came closer to their repaints, which all carry many thin streaks; Tokyo's office street spread more gold over its road. Kept.
  - **Thresholds** (road .25 / .7, fade 2; Codex's first .5 / 1.4 / 1.2 the same way, harder): darkened Tokyo's office street and moat toward their repaints, but stripped the dusk roads (Shijō, Aizu, Horikawa, Tokyo dusk) of gold their repaints carry, and thinned Kanda's. Dropped: the two darker Tokyo repaints are the exception, and nothing in the hour or the street tells them from Kanda's.
  - **Trough mirror** (.3): hard to see at race size, and the most road flicker of the three (below). Left in the code at 0, after Codex's review fixed two faults in it: it also fired wherever the stones' own mirror share was 0 (`wetStoneMirror` 0), and any positive share re-toned the existing gold trough navy even with a black local sample.
- Road flicker at 25 m/s (A-B-A share of road pixels; old, spacing, thresholds, trough, all three): Tokyo's office street 4.45 / 4.55 / 4.63 / 4.64 / 4.83; Horikawa 1.74 / 1.90 / 1.84 / 2.14 / 2.23; Aizu's castle 2.58 / 2.56 / 2.41 / 2.56 / 2.41; Shijō 3.02 / 3.03 / 3.22 / 3.23 / 3.27; Tokyo dusk 2.38 / 2.39 / 2.09 / 2.40 / 2.10; Kanda 3.64 / 3.53 / 3.62 / 3.74 / 3.67.
- The streak spacing is shared with open water's ripple streaks (`waveDash.z`), which thin with it.
- Tried and dropped earlier in the round: `wetReflectionWarmth` 0 and `wetStoneRamp` 0 (source hues kept: little visible change); duty .6 with one octave at 5 cells (denser gold bars).

**The sky** (`painted-sky.ts` `skyRacePopcornFill` .7, `racePopcornFill` on the sky handle; sheets `ab-sky/`, `ab-sky2/`).
- Codex's bank breakup (`skyRaceBankBreakup`, a seam-periodic field displacing and thinning whole strata; written and checked headlessly in its own worktree, 0 pixel-identical) was applied and captured at .65 and 1. It did break the bands, but it thinned the clouds, and every target has *more* cloud than ours. Not kept.
- Full-size crops showed the real gap: the repaints pack the sky with small cloudlets to the top of the frame. Ours left long open gaps between a few large strata blobs, and above about 21 degrees (where the popcorn stopped) a smooth sheet, Nikkō's "smooth pink ceiling".
- The fill lowers the popcorn's cluster gate (.35-.6 of the cluster field at 0, .16-.41 at .7), keeps more lobes per cluster (.9 to .95) and lifts the popcorn's ceiling from .36 rad to about .47, the top of the race frame. Lobes thin out over the last .06 rad below that ceiling, so it never cuts one in a straight line (Codex's review: at the cut the height envelope was still at 83%). 0 is the earlier sky exactly.
- Pixels changed, fill .7 against 0 in one run: Shijō 8.8%, Tokyo sunrise 8.1%, Tokyo dusk 7.3%, Hakone night 7.1% (faint dark lobes, invisible at a glance).
- Still open: our lobes are larger and blobbier than the repaints' cloudlets, and Aizu's repaint glows orange-red under the deck toward the low sun. Codex's second attempt (cloudlet scale) was cut off by a usage limit before it changed the shader.

**Lamp-lit plants** (`period-city/flora.ts` `floraPlantSpot` .35; sheets `probe-plants/`, `ab-plants/`).
- Isolated by switching light groups off in one run: the street lamps' spot pools (480 cd, 6 m up) lit the tawny susuki and the golden banks to the crowns' highlight cap, a cream-white clump brighter than the lamp heads. Headlights and shop lights made no difference.
- Plants other than the maples (cards with `leafCentre.w` 1: susuki, grass, bushes, conifers) take .35 of every spot light. The maples keep theirs: the repaints light the leaves round each lamp.
- Done through the spot light lookup: a macro round `#include <lights_fragment_begin>` routes `getSpotLightInfo` through `soraPlantSpotInfo`, so the include line stays in place for `spotlight-shading.ts`'s early-out.
- Pixels changed: Iimoriyama 3.3%, Akechidaira 1.7%, Irohazaka's maples 0, Nara Park by day 0.03%. Shares .2 and .55 compared in the same run: .55 left Iimoriyama's bush glowing yellow, .2 sank the lamp-side banks nearly to silhouettes.

**Ad balloons** (`period-city/sky.ts` `BALLOON_RADIUS` 2, `BALLOON_CROWN_GLOW` .05, `BALLOON_UNDER_GLOW` .6).
- At night a 6 m white globe, glowing evenly all over, hung over Hakone like a second moon. Now 4 m (real ones were about 2.5 m), lit from the roof floodlights below: the belly at .6 of the old even glow, the crown nearly dark. Geometry, so no in-run A/B: compare the survey frame with the final one.

**Seen, not changed.** Tokyo dusk's glowing white block is the Akasaka Prince (1982) in the far skyline (`skyline.ts`): five overlapping folds, each lit at 55% with floor-high bands of cool white at twice white, read as one mottled white cube with a halo. The Hotel New Otani's blue-lit sky lounge beside it is right for 1986.

**Codex's final review** (`output/finish-20261124/codex-review.md`; it reran the focused tests and `tsc`): keep the plants at .35, the balloon and the sky fill; retune the road (above). Code fixes taken from it: the trough mirror's predicate and toning (above), the sky ceiling's taper, and the balloon's world-space normal through `transformNormalByInverseViewMatrix` (`inverseTransformDirection` is deprecated in three r185+). Its next two gaps: short crosswise breaks inside the near shop reflections with distant lamp gold carried toward the camera (isolate the shop emitters with `shopSlotLimit` 0 first), and smaller warm cloud clusters over larger violet bodies with the low sun's orange-red under the deck.

Tests: `tests/finish-pass-r19.test.ts` (the streak spacing and the unchanged column thresholds, the trough mirror's predicate, cap and toning, the balloon's size and floodlit glow, the plants' spot share and its macro, the popcorn fill, its taper and its 0 path); `tests/finish-pass-lights.test.ts` (the flora material's cache key); the uniform budget test in `tests/pixel-art-surfaces.test.ts`.

## Finish pass, twentieth round — November 27, 2026 (with Codex: cloud groups, deck glow, open maple crowns)

The user: "keep going" (after round nineteen landed on master). This round took the two gaps Codex's round-nineteen review named for next time, plus its earlier item 4. Codex wrote the sky in a sparse worktree of its own (`codex/graphics-r20-sky-20261127`, checked headlessly: both new uniforms at 0 byte-identical to master at sunrise, dusk and night); Claude built the crowns and the twilight skyline fix and captured everything on the real page. Every before/after pair below is two variants of one capture run; the final sheets, all twenty scenes with the round off and on, are `output/finish-20261127/final/sheet-*.png`.

**Cloud groups** (Codex; `painted-sky.ts` `skyRaceLitGroups` 1, 0 = master; sheet `ab-sky/sheet-skies.png`).
- Codex's acceptance frame: Sarusawa at race size, the airship against several distinct warm edges with violet sky between. At round nineteen's fill the lit popcorn lobes joined into salmon islands.
- A finer lighting field (about 12 x 6 art cells an interval, against the 16 x 5-lobe cluster field that keeps the bodies together) decides which part of each cluster the low sun lights, pulled toward the winning lobe's centre so the warm marks follow the cloud's scallops; the rim light follows it. It fades as its interval nears two art cells, so nothing shimmers.
- `popcornField` now returns the winning lobe and computes its hash and cluster once, instead of for every one of the nine candidates.
- Seen: Sarusawa, Aizu's castle moat, Tokyo sunrise and Sanjō break their salmon islands into many smaller warm marks over violet bodies, much nearer their repaints. Codex's headless measure at Sarusawa: warm coverage 23.8% to 16.5%, median warm run 8 to 6 cells, high-contrast one-frame reversals in a seven-frame camera turn 0.109% to 0.031%.

**Deck glow** (Codex; `skyRaceDeckGlow` 1, 0 = master).
- Toward the low sun at dusk and sunrise only, the sky low over the horizon (to about 18 degrees) and the clouds' exposed undersides turn orange-red, as Aizu's and the Heian avenue's repaints paint them. Night (`skyRaceDay` 0) and daytime are untouched (Hakone night: 0.14% of pixels, the lobes' finer lighting).
- Seen: the Heian avenue's low sky goes orange like its repaint; Aizu's castle moat only a little warmer (its repaint's glow is stronger), Tokyo sunrise none (its sun is behind the camera).

**Open maple crowns** (`autumn-foliage.ts` `crownThin` .7, 0 = as before; both crown systems; sheets `ab-crowns/`).
- Codex's item 4: both crown systems packed every spray's inner leaves into solid pads (the roadside momiji nine large leaves round each twig tip, 1,368 leaves a tree; the flora maples' halfway pads and four filler pads), so a crown read as one red mass with pinholes where the repaints let a dark branch disappear behind one spray and reappear through the opening before the next.
- An inner leaf now carries its spray's own value in `leafCentre.w` (.05-.45; 0 an outer leaf, 1 any other plant, so every existing `w < .5` maple check still holds). The value is a golden-ratio sequence over the sprays, taking nothing from the trees' random streams, which shape them. Under `crownThin` a whole inner spray folds to its stalk in the vertex shader, so its leaves draw no fragments (the vertices are still submitted and the shadow pass still draws the full crowns; net GPU time is unmeasured); the outer tips stay. At .7 the roadside momiji fold 40 of 57 inner pads, 360 of 1,368 leaves, and keep all 855 outer ones (Codex's count).
- .45 and .7 compared in one run on seven autumn scenes: at .7 limbs show through and the sprays separate at Irohazaka's maples, Umagaeshi, the Heian avenue and Nara Park, without the crowns going sparse.
- Upper-frame flicker at 25 m/s (A-B-A, before to .7): Irohazaka's maples 5.62% to 5.87%, the Heian avenue 5.75% to 5.98%, Nara Park 4.95% to 5.18%.

**Tokyo's twilight skyline** (`skyline.ts` `skylineTwilight` 1, `skylineWindowGain` .6; sheets `probe-skyline*/`, `ab-skyline*/`).
- Round nineteen blamed Tokyo dusk's glowing white cube on the Akasaka Prince; this round's first try (fewer, warmer hotel windows) changed nothing there. Switching the skyline's lights off removed the cube (`probe-skyline/`), and Codex, projecting the skyline geometry at that lap, put it on the Kasumigaseki Building (the hotel stands behind the camera there). Hiding a landmark's group probes nothing: `PeriodSkyline.update()` resets its visibility every draw; hide its lamp mesh or the shared light material.
- The far towers are unlit silhouettes in one tint, night violet to dawn mauve. From daylight .2 a pale office tower near the twilight chapter already stood lighter than the afterglow behind it, and its lit floor bands (twice white, floor-high so a lit floor still covers an art cell kilometres away) merged over it into one glowing grid.
- Now the tint holds near the night's violet until daylight .45, and from the twilight on (daylight .1 to .3) the lights take .6 of their emission; the night keeps them whole, as the night repaints' lively far towers want. Tokyo dusk's tower reads as a violet office block with cream floors.
- Pixels changed in one run (tint alone): Tokyo dusk 0.41%, Aizu's castle moat 0.39%, Sanjō 0.44% (their far towns a little darker); every night frame and Tokyo sunrise 0. The hotel edit was reverted.

**Codex's final review** (`output/finish-20261127/codex-review.md`): fifteen scenes better, five the same (the night streets, untouched by this round), none worse; keep both sky controls at 1 and the thinning at .7, whose 0.23-0.25 point flicker rise buys branches that read at racing size. It confirmed the `leafCentre.w` tags in float32 against every reader, and the fold's order with the growth, batching and instancing. Its next two: short crosswise breaks inside the near gold reflections with cool pavement between (isolate the screen-space reflection of the shop interiors first), and broad patches of low sun between long shadows on the dry sunrise roads, judged in motion.

**Seen, not changed.**
- The wet road's remaining gap (Codex's item 1 for this round): switching the shop columns off changes under 0.7% of the night roads (`probe-shops/`), so the near shop gold is the traced reflection of the lit interiors, not the analytic shop columns Codex suspected. Left for a round of its own.
- The sunrise roads' warm patches between long shadows (Codex's item 5): a raised dawn key was tried on November 1 and blinked; a broad, filtered direct-light mask is a larger piece of work.

Tests: `tests/finish-pass-r20.test.ts` (the crown thinning's GLSL, both systems' uniform and order, the roadside spray sequence, every flora maple card's four corners sharing one tag and the inner pads spread over the range, the twilight skyline's tint and lights), `tests/finish-pass-r20-sky.test.ts` (Codex: the two sky uniforms' defaults, 0 paths and hour gates), and the updated leaf-centre and cache-key assertions in `tests/finish-pass-lights.test.ts` and `tests/finish-pass-r19.test.ts`.

## Finish pass, twenty-first round — December 1, 2026 (car parts: rear lamps, rear glass, roof emblem, plates)

The user asked for the cutscenes' detail on "parts of the cars". Seen from the chase camera a race car is its rear: about 100 cells wide, the lamps 31 × 8 cells each, the plate 27 × 14, the rear glass 80 × 22, the roof roundel 48 × 7. Codex's whole-frame critique (`output/finish-20261201/codex-critique.md`, section 4) measured the lamp faces dimmer than their own reflections on the road (0.091 against 0.108, display-relative; the Kanda repaint 0.181 against 0.137) and called the hatch glass a dark cutout. Everything below is drawn in the car stage's `carLines` draw (`pixel-art/cars.ts`, `PARTS_GLSL`) at art resolution, in each car's own frame, behind options whose 0 reproduces the frame before: no new pass, target, texture or beauty-pass light.

**What the car stage now measures per model** (`measureCarParts`, once per object, beside the plate, lamp-frame and cabin boxes):
- the rear lens of one side (the `LampCovers`, `Indicator` and `Reverse` vertices at the taillight frame's end);
- the rear glass's plane and extent (the `Windows` triangles that face the rear and the sky in the rear third of the glazing; the instrument glass faces the same way and is left out);
- the roof emblem as a function of the car-local point (the roundel decal's own uv, fitted by least squares, turned into the master circle's frame; the ring's share from `texture.userData.ring`, `sora-emblem.ts`), and the roof's profile along the centre line.

**Kept (defaults).**
- **`carLampRelief` 1.** A red lens is a lamp. Each red section holds one bulb (two a lamp where the lens is at least 18 cells wide, else one): a warm amber centre, a bright-red shoulder joined to it, the rest of the lens red over a darker lower housing, as flat steps (#6e0c12, #b8141c, #ff2c22, #ffa24e, #ffd890). Running lamps burn at 0.35 by day and 0.72 at night; braking (`group.userData.tailLamp`, set by `asset-car.ts` and `period-cars/model.ts` in `animate`) burns at 1 and widens the shoulder and the centre. Never white. Amber and reverse inserts keep their own tones, smoked lenses draw at 0.62, and a lens under 5 × 2.5 cells keeps the flat tones (farther still, the distant pair).
- **`carLampHalo` 1.** Two flat rings of red bloom round each lit lamp's rectangle, screened over dark cells only (a lit road or pale paint outshines the spill): the bezel, bumper and boot lip, and the road beside the car (the combined car-lines-and-glints draw adds it on the cells beside a car). Lamps and plates take none.
- **`carRearGlassDetail` 0.7.** In `carPaint` the cabin keeps its own contrast about its midpoint (seats and parcel shelf read as depth). In `carLines`, in the glass's own plane: a cooler, lighter lower pane; the street's lamp heads mirrored where their true mirror direction falls (the ground stage's lamp heads, the nearest eight; the pane bulges, so lamps over the pavements find its sides; wet glass draws them out down the slope) so they slide across as the car passes each lamp; rain as short runs on a lattice in the glass's frame, bright and warm only near a catch; and the parked rear wiper. A cell of margin stays with the frame's ink, and whatever lies on the glass (the club strip) keeps its cell.
- **`carEmblemCrisp` 1, `carEmblemTall` 1.** The roof's SORA emblem is drawn on the grid from the master's own geometry (`EMBLEM_MARK`, held against `branding/sora-emblem-source.png` in `tests/finish-pass-r21-cars.test.ts`: under 0.5% of the disc differs): the roundel's white ring, the red disc and the mark, two flat tones lit as the roof is. Where a bar, the gap between the bars, the connector or a leg is thinner than a cell it is drawn exactly one cell thick, with a row of disc above the top bar (`emblemMarkAt`). From behind, the roof's crown squeezes the roundel's far rows together and hides its far edge, so there the whole roundel is drawn evenly over the screen rows that show it, under the roof's lit edge line, and up to 1.35 times taller (`EMBLEM_TALLEST`) so the disc has six rows (`EMBLEM_ROWS`: disc, bar, gap, bar, two of legs). `carEmblemTall` 0 draws it exactly as it projects. One hint per car, so every cell agrees where the strokes fall.
- **`carPlateSerial` 1.** A near car's plate carries drawn lettering on its held rectangle: a class line and a four-digit serial in two pairs, dark green on white, one serial per mover slot (`PLATE_SERIALS`; 13-54 and 17-24 first, as the Kanda repaint has them), 23 × 9 units scaled by whole cells. Smaller plates keep the texture's look. The model's own plate texture still reads a five-digit serial in the clean picture (see gaps).

**Measured** (Kanda night, 1672 × 941, one capture run, parts off | on): `output/finish-20261201/cars/ab/sheet-kanda.png` and the crops beside it. The off variant matches the capture taken before any change (0.00% of the car crop's pixels differ). Uniform vectors of the car lines and glints program: 127 → 209 (conservative count; WebGL 2 guarantees 224). No new sampler, target or draw.

**Gaps.** The clean picture's AE86 plate texture; the roof vinyl's night emission (`asset-car.ts` `setDetailedCarNight`); badges, exhaust tip and mud flaps; mid-distance cars still two livery tones and a lamp pair; lamp catches on the glass need a lamp three to eight metres ahead of the car, so a still frame often has none.

## Finish pass, twenty-first round — December 1, 2026 (shops: painted shop fronts)

The user: the race should be as detailed as the cutscenes, "same with shops". NOW against the repaints (`output/finish-20261201/look/`): a lit shop was one interiors-atlas room (256 x 160) stretched across the whole opening behind bare mullions and fed to emission at 1.5 times the window gain, so merchandise and light averaged into one warm smear; an office lobby showed one room, four metres tall, in every bay; a townhouse's or inn's street floor was a flat lit pane behind modelled bars that stood as cream stripes; and tall blocks met the pavement with blank walls (Kanda's right-hand side: a patch of about 110 x 45 art cells at sRGB 7, 7, 24). Codex's whole-frame critique (`output/finish-20261201/codex-critique.md`, section 2) names the same causes and asked for one trade per shop.

**Kept: painted fronts** ([the period city](period-city.md#painted-shop-fronts-round-21-2026-12-01)). Sixty shop fronts drawn front-on in the cutscenes' pixel art by Codex's `image_gen` (five sheets, each accepted on its first generation; lettering checked at native size), packed into one 2016 x 1760 atlas and hung in the ground floors: shop-houses, tenant buildings and brick shops; machiya, kura and the lattice stretches of ryokan; every office bay (lobby tiles at 8 m x 4 m); under mansion blocks and on tall blocks' exposed flanks in the shopping districts. `shop-tiles.ts` picks the tile by the shop's fascia (one trade: board, awning, lanterns and shop agree) and lays tiles out without stretching. The material makes the painting's light parts the shop's own light, its white-hot cores (linear luminance above 0.72) at 3.4 times the lit room's level, so fixtures reach the glow stage while goods stay mid-tones between dark frames.

- **Switch:** `world.periodCity.shopArt = 0` rebuilds the chunks as before the round (the same random draws: signs, roofs and banners are vertex-identical, `tests/finish-pass-r21-shops.test.ts`). Before | after below are those two states in one capture run.
- **Light** (`shopTileLight`, live through `world.periodCity.shopLight`): own light 0.75, core boost 1.8, direct-light cut 0.6, mip bias -0.5. Between 0.62 / 1.5 and 1.5 / 3 the shops themselves change little past the tone map (`output/finish-20261201/shops/t4/levels.png`), but their light lies mirrored on the wet road: Kanda's road (lower 45% of the frame) measures OKLab L 0.401 before, 0.424 / 0.428 / 0.434 at 0.62 / 0.75 / 1.0, against its repaint's 0.394. Most of that rise is the new lit fronts where walls stood dark, not the level. Lobby tiles glow at 0.42 of a shop's level, warmed 0.7 toward amber: at a shop's level their pale stone stood as white slabs.
- **Enamel wall signs** (Codex, section 6): tin strips, tin boards and painted flank advertisements are marked in the sign material's vertex colour and keep `enamelSignGlow` 0.25 of a lit box's own light (1 as before): paint lit by the street, not a lightbox.
- **SORA lanterns** at painted shops whose trade hangs none withhold 0.6 of their light (the neon material's lantern mode, vertex blue): at a red lantern's level the white paper burnt out to a blank square.
- **Cost:** one mesh more per chunk, one texture (about 19 MB with mips), and fewer triangles: Kanda's nine visible chunks 339,056 to 329,152, Shijō's 228,532 to 213,454, the office street's 71,890 to 71,746. Frame time not measured.

## Finish pass, twenty-first round, road — December 1, 2026 (with Codex: the painted wet road)

The user: "finish up the in-game graphics ... the roads in the cutscenes have hdr and look very high detailed". This is the road area of round twenty-one (the shops, people and cars were built in other worktrees). Claude's survey and Codex's whole-frame critique (`output/finish-20261201/codex-critique.md`) agreed on the wet road: nearly every column carried a streak of one flat gold made of stacked one-row dashes with ruled edges (a mean vertical run of warm cells of 8.1 in Kanda's foreground against 2.5 in the repaint), over a purple-grey cobble haze salted with single pale cells, with the lane paint buried. Codex named three separate sources of the dash look: the stone path, `lampColumns()` and the `TailStreaks` mesh. All three are redrawn here behind one option. Every before/after pair is two variants of one capture run; sheets are in `output/finish-20261201/road/final7/` of the road worktree, with the notes beside them (`output/finish-20261201/road/notes.md`).

**The painted wet road** (`surfaces.ts` `wetPaint` 1; 0 is rounds 4-20's stone field, the same expressions; water is never painted).
- **Widening** (the spread pass, `wetPaintSpread` 6): each wet road cell also carries its brighter neighbours' mirror under a bell, so a narrow light has a core and shoulders before the composite stretches it (a neighbour's mirror is clipped to a little over a core's light first). At speed the mirror is first smeared, flat, over the cell's own sideways slide (up to 24 cells, every cell of the reach sampled: spread thin, the taps hatched the near road): a shop front's lamps and pillars otherwise swept through every column's level.
- **Level and tones** (`wetPaintFull` 6.5, `wetPaintGamma` .6, `WET_PAINT_TONES`): a streak's level is its light against a cream core's, compressed and capped a little over a core's before the breakup applies (a shop interior hundreds of times brighter kept even its gaps gold); six tones from a deep red fringe through orange and gold to cream, at exposure-scaled light .08 / .24 / .6 / 1.3 / 2.2 / 3.6 (no knee: the core is HDR-bright against the gold body). Other hues (tail lamps, neon) keep their colour, whiten a little toward the core, and keep their brightest channel under 3 (pure red at a core's luminance tone-mapped to pink). A column loses six tenths of its level over its full reach (`wetPaintFade` .6), so a streak narrows and reddens toward the camera. The mirror is even over the road in this mode: the road-anchored damp patches (a third of the mirror outside them) and the relief's facets stepped the level cell by cell.
- **Streaks** (`wetPaintStreak` 14, `wetPaintCut` .64, `wetPaintGap` .04, `wetPaintBroad` .92): a broad source breaks into streaks where a smooth field across the screen clears the cut, with nearly dark road between; a source well above both its sides keeps its streak wherever the field falls. A broad reflection tops out under the cream core's level: the core belongs to a lamp, a sign or a lantern, a lit shop front's glare is pale gold. Street lamps' analytic columns are a bell about their axis drawn in the same tones (they were a cream bar of dash rows); a wide one (a shop front's) breaks into streaks about its own centre.
- **Ripples** (`paintBand`: `wetPaintRowsNear` 3.2, `wetPaintRowsFar` 1.5, `wetPaintWobble` 2, `wetPaintCrack` .2, `wetPaintBreak` .08): screen-row bands growing toward the camera, their boundaries wandering across the screen. Each stretch (4-10 cells) shifts the reflection sideways and nudges a broad streak's edges; some band boundaries carry short one-row cracks where the body drops to a rust shoulder, and a share of stretches drop to dark road, the band deep. Screen cells, as the waves and stones were: a road-anchored ripple field (the brief's first idea) would stream through every streak at 10-30 cells a frame near the camera.
- **Dissolve** (`wetPaintDebris` .5): below its core a streak breaks into dashes, down to a few detached gold dots; the thresholds come mostly from a cluster-scale field, so a broad dim reflection breaks into clusters rather than an even dither of single dashes (this did not change the flicker figures; the hatch seen at Horikawa at speed was the smear's taps, above).
- **Between the streaks** (`wetPaintPatch` 1, `wetPaintGround` .8, `wetPaintGlitter` .2): cluster-scale wet patches in three navy and blue-grey tones of the road's own mirror (averaged over five cells of its row: cell by cell the traced sky boiled at speed), in place of the per-stone sheen; the glitter specks follow the light (the dark road keeps a fifth of them, fainter). Lane paint is never painted over and takes 1.15 of its own light (`wetPaintLine`).
- **Tail-lamp streaks** (`tail-streaks.ts` `tailPaint`, set from `PixelArtPass.wetPaintActive` in `world.ts`): the mesh under each bumper dropped whole art rows to 12% (the red ladder); painted, it is a bell in five red tones (eased thresholds) broken along its own ripple bands. Off, the earlier ladder is drawn by the same expressions.

**Seen** (Kanda, Tokyo's office street, Hakone, Yokohama, Horikawa at dusk): streaks with cream cores, gold bodies and orange-red edges stand apart on a near-black road, the double yellow line and the white lane lines read through them, and the tail lamps' reflections are red streaks with a hot core instead of barred blocks. Against the repaints the road is still busier and more golden (Codex: median road luma 59 against 41 in Kanda before the last retune), and our streaks are blockier.

**Flicker** at 25 m/s (A-B-A share of road pixels a frame; stones, painted): Kanda 3.64% / 2.91%; Horikawa 1.83% / 2.36%; Hakone 0.29% / 0.72%. The first build measured 7.33% at Kanda; the smear (4.73%), the even mirror, eased tone thresholds (`wetPaintSoft` .22; hard steps 4.68%, .15 4.10%, .3 3.71% on the build of that hour) and the densely sampled smear (3.78% to 2.99%) brought it down. What remains above the stones at Horikawa and Hakone is the wet patches' mirror of the sky and the streaks' fringes.

**Codex's review of the build** (`output/finish-20261201/road/codex/answer2.md`): taken from it are the wider streak spacing and higher cut, rust shoulders in the cracks (black, they read as punched slots), shorter breaks, darker patches, the glitter gate on the cell's own light, the wide lamp column's phase without its screen position (a three-cell pan re-rolled every stripe), a redder second tone, the dusk factor (`wetPaintDusk` .22 on broad reflections), the clamped source column, water kept on the ripple spread and the dash rows, and a salted hash in the tail streak. Left as it was: `pow(miss / width, 2.)` in `lampColumns()` (undefined for a negative base in GLSL ES; shared with the stone path, so changing it would change `wetPaint` 0).

**Codex's final review** (`output/finish-20261201/road/codex/answer3.md`, on the build before the last retune): keep `wetPaint` 1; Kanda, Tokyo's office street and Horikawa better, Hakone the same (clearer lane paint against oversized cream streaks on its left), Yokohama worse (broad cream bars across a foreground its repaint leaves dark). Taken from it: a wider shoulder on a broad streak's edge (the cut to cut + .15, was + .09), the dash that sits a tone lower made continuous in the level, and the glitter gate kept off water; and, for its Yokohama and Hakone verdicts, the limit on a broad reflection's level (`wetPaintBroad`), a stronger fade (.5 to .6) and a higher cut (.62 to .64), compared on `it12/sheet.png` and `it13/sheet.png`. Yokohama's road still carries more and broader gold than its repaint: the scene has many more lit windows than the painting. Not taken: the tail-streak mesh's additive blend also adds its opacity to the scene's alpha, which removes the asphalt's material tag under the streak (so those cells lose the relief normal); this is as it was before the round (the old ladder did the same) and is shared with `wetPaint` 0.

**Not changed.** The dry roads (Sanjō in the golden hour, Tokyo's sunrise, Nikkō): `wetPaint` leaves their road cells as they were, and their remaining gap is light, not texture: broad warm patches of low sun between long cool shadows (Codex's item 3), a lighting job of its own. Kerb and guardrail reflections and the lane paint's own faint reflection are not drawn.

Tests: `tests/finish-pass-r21-road.test.ts` (defaults and ranges, the tone table's order and light, the 0 path's uniforms and expressions, the screen-anchored ripples and the smear, the tail streaks' switch), and the spread assertion in `tests/pixel-art-surfaces.test.ts` now sets `wetPaint` 0. The wet composite uses 199 of 224 fragment uniform vectors (194 before).

## Finish pass, twenty-first round, people — December 1, 2026 (street sprites: size ladder, lit shape, repaints, crowd)

The user: the race should be as detailed as the cutscenes, "same with ... people walking around". Two causes of the smeared walkers: the atlas drew an adult 117 px tall while pavement figures are 20-70 art cells, so the cell resolve averaged about 1.6 × 1.6 unaligned texels into each cell (ties, collars and eyes dissolved); and one camera-facing normal with no ceiling bleached anyone near a shop to cream and left anyone in front of one a flat silhouette.

**`PeopleLook`** (`period-city/people.ts`, set live with `world.periodCity.configurePeople({...})`, a promise that resolves when the image it draws from has loaded; `PEOPLE_LOOK_OFF` is round twenty's picture, instance buffers identical, tested):
- **Size ladder** (`crisp`, `snap`): `scripts/build-street-sprites-r21.ts` reduces every sprite from its generated sheet at nine sizes into a per-row palette image (`public/assets/r21/people/street-people-ladder-v1.png`, 3392 × 7344, lossless: it holds palette indices); the shader samples the nearest level at the cell centre, one texel per art cell.
- **Lit shape** (`shape` .8, `ink` .7, `rim` .45, `cap` 2, `lift` .3): real lamps and shop lights light the near side and catch the edge; a ceiling keeps faces their colour after dark and stops any figure from raising a glow halo.
- **Repainted obaachan** (`painted`): adult proportions, neutral light (`art/street-sprites/obaachan-v4.png`, with an umbrella row); the shipped `obaachan.png` is kept.
- **Crowd** (`crowd`): nine own-clothes umbrella rows, standing people open umbrellas too, shoppers with bags, pairs at shop fronts. Figures in view: Kanda 198 → 316, Shijō 99 → 166, Hakone 135 → 192, Sanjō 75 → 128.
- **Exact SORA mark**: the builder stamps the approved emblem over the generated roundels (the crew's backs read 未) and the flag's own disc over every fan flag, turned with the cloth; source sheets untouched.

Prompts and sources: `docs/art-prompts/r21-people.json` (16 Codex `image_gen` sheets, 11 in use). Sheets: `output/finish-20261201/people/sheets/` in the people worktree. Flicker (A-B-A, pavements): Kanda no worse; Yokohama's right pavement +0.4 points on the same crowd. Tests: `tests/finish-pass-r21-people.test.ts`.

**Gaps.** Faces at 50-70 cells are still a few texels (only the obaachan is repainted); the shipped sheets still bake an upper-left key, so a mirrored profile flips it; crew chest badges (about 3 texels) keep the generated mark; no umbrellas below wetness 0.7 (Shijō, Hakone); nobody sits or queues inside shops.

## Round twenty-one, all four areas together — December 1, 2026

The four areas were built in parallel worktrees from one base and merged on `claude/r21-integrate` (conflicts only in `period-city/index.ts`, whose constructor now takes `emblemUrl, spritesUrl, interiorsUrl, shopfrontsUrl, spriteLadderUrl`, and in `world.ts`). All 20 standard scenes were captured with the whole round off and on as two variants of one page load each (`tmp/r21-final.sh`: off = the five car options 0, `wetPaint` 0, `periodCity.shopArt` 0, `enamelGlow` 1, `PEOPLE_LOOK_OFF`). Sheets: `output/finish-20261201/final/sheets/1-tokyo-night.png` … `5-nara.png` (OFF | ON | TARGET).

What changed on screen, by scene type:
- **Wet night streets** (Kanda, the moat, the office street, Hakone, Shijō, Horikawa, Aizu moat): lit shop fronts where there were smears and blank walls, umbrella crowds, dark asphalt between separate streaks with cream cores, red tail-lamp streaks with hot cores, lit lamp bulbs and readable plates.
- **Day and dusk roads** (Tokyo sunrise, Nikkō, Iroha, Nara): the car parts (lamps, plates, emblem, glass) and, in towns, the painted fronts and sharper people; road cells unchanged.

Flicker, the combined build at 25 m/s (A-B-A share, off → on): Kanda road 3.64 → 2.75%, left pavement 6.65 → 5.56%, right 4.50 → 3.80%; Yokohama road 0.32 → 1.00%, right pavement 0.14 → 0.65% (the painted road's cream bars shift between frames; still the lowest of the night scenes in absolute terms).

Uniform budgets (conservative fragment vectors of 224): wet composite 199, car lines and glints 209; no sampler added to the pixel pass. Tests: the 24 graphics test files, 201 of 201 pass; `npx tsc --noEmit -p .` clean.

Codex (gpt-6.2-astra, ultra) wrote the per-area critique this round started from and generated the shop-front and people art; its final review of the merged code could not run (usage limit until December 8, 2026), so that review was done by Fable 5.2 instead. It found no correctness bug in the merge and confirmed the off path; it found loading gaps, now fixed: the race waits for the shop atlas and the people ladder (loaded or failed) before warming up, the warm-up uploads the ladder (`material.userData.warmTextures`), and a ladder that failed or is taller than `MAX_TEXTURE_SIZE` keeps the people on the atlas look for good. Left as notes: a live `shopArt` toggle rebuilds every chunk in one frame; with `crowd` 1 the shop-front standers draw two values from the shipped random stream; the roof emblem is a cell-hinted redraw of the master (tested against its pixels), not a resample (`carEmblemCrisp` 0 resamples).

**Ranked gaps after the round.** (1) The wet road is still busier and more golden than the repaints, worst at Yokohama; real light peaks inside the painted shop fronts would place streaks better than the noise field. (2) Painted fronts are night-lit, so by day they read as shaded shops with lights on. (3) Mid-distance faces and the baked key light on the older sprite sheets. (4) Landmark lobbies still stretch the old interiors atlas. (5) Dry roads have no change; their gap is broad warm sun patches between long shadows. (6) Mid-distance cars are still two livery tones and a lamp pair; braking lamps are wired but uncaptured.

## Round twenty-two, cars — December 1, 2026 (parts on the cars beyond the near ones, brake lamps, plates in the clean picture)

Round 21 gave the near cars their parts; this round closes its ranked gaps and applies Codex's review of the result. Sheets and notes: `output/finish-20261201/r22/cars/`. Every change sits behind a switch whose off value restores `46965470` (Nikkō, all switches off, against the round-22 baseline: 0.01% of the car crop's pixels differ).

**Kept (defaults).**
- **`carFarParts` 1** (`pixel-art/cars.ts`). The cars beyond the near ones (28 m and on) take their parts at their own scale, all in the existing `carLines` draw:
  - a lens keeps its bulb down to 2.5 × 1.2 cells (was 5 × 2.5), as one bright-red bar round a warm centre (with the near lens's dark housing row it read dimmer than the flat lamp it replaced); smaller, the distant pair's cell is the lit bulb's warm tone, not the flat lamp red;
  - a plate too small for its lettering is a white plate with strokes (`plateCompact`, twin `plateCompactAt`): from 9 × 3 cells of face, two pairs of strokes with the serial's dash, each digit its own small cluster (a stroke that loses its top or bottom row and a cell beside it, by the digit), so no two cars' plates read alike; a class line of dots from five rows; a dark frame from 11 × 6 cells; from 5 × 2, two short dashes; smaller, a plain white plate. Before, these were the texture's grey smudge;
  - the rear glass's panes, catches and rain draw at any distance (the wiper stays near);
  - the roof roundel, where its strokes are thinner than a cell (half a cell between `EMBLEM_HINT_LIMIT` 0.125 and `EMBLEM_FAR_LIMIT` 0.3 of the master circle), is area-sampled from the master's own geometry (3 × 4 samples a cell) into three flat tones: white, the disc's red, and a pale red where the strokes cross a cell. Smaller than that, the rendered decal stays.
- **`carBrakeLamps` 1.** The brake lamp reads as one. The pale reverse insert never takes its lamp-on tone: the model lights its whole lens texture, so under braking (and wherever the exposure makes the lens an emitter, the Arcade nights) the insert drew bright white, a reversing lamp lit by the brake pedal. And the bulb's cream centre is kept for braking: round 21 drew it on every night lamp, so a braking car was hard to tell at race size (Codex). The Kanda repaint has the cream centre on cruising lamps; `carBrakeLamps` 0.5 keeps only the reflective insert and gives it back.
- **Braking, verified.** A capture with every car's `braking` set (`window.__shots.state.cars[i].braking = 1`) shows the wider, hotter brake lamp at night and by day (`r22/cars/brake-sheet.png`). `tail-streaks.ts` (the road's file, a five-line hunk) reads the same `userData.tailLamp`: a braking car's wet-road streaks run 1.3 times longer and 1.2 times wider (`tailBrake`; 1, 1 restores).
- **`carPanelShade` 0.05** (`carPaint`). Paint on upright panels (surface normal under 0.3 to 0.6 up) loses 0.05 OKLab L, so the boot lid's deck stands a step over the rear face and the roof over the doors (Codex: the red hatch read as one flat scarlet slab).
- **`carGlassTint` 0.8** (`carPaint`). The scene seen through a car's glazing is seen through glass: darker and a quarter of the way toward the cabin's navy; lamps keep their light (Codex: a white car behind merged with a rival's pane as a cream patch).
- **`carPlateShade` 1.** A lettered plate in shade falls to 0.74 by day, dusk and sunrise; at night its own lamp keeps the 0.86 floor (Codex: the plates looked self-lit against the bumpers).
- **Plates in the clean picture.** `car-plates.ts` (new) holds the per-slot serials (`PLATE_SERIALS`, moved from `cars.ts`) and the plate texture. The detailed AE86 read `群馬 55 / ね 13954` on every car, a five-digit serial; each car now carries its slot's serial in two pairs under the source's own office and kana (`asset-car.ts`; the source's normal map embossed the old digits and goes; the stock maps stay on `material.userData.stockPlate`). The procedural bodies take their slot's plate too (`period-cars/fleet.ts`; all read 19-86 before). The pixel picture and the clean picture now agree.
- **`emblemNightGlow` 0.15** (`asset-car.ts`; was a fixed 0.35). Vinyl has no light of its own. At 0 the white of a roundel on a red roof turns salmon under the street's reflected light and the mark loses its edge, so a little stays (Codex agreed: ivory at 0.15, chalky at 0.35, pink at 0).

**Tried, not adopted.** Codex proposed area-sampling the near emblem's strokes too (the hinted bars read as a ladder to it). `carEmblemCrisp` 2 does that; on the sheet the sampled emblem is a pink blur where the hinted one shows two bars and the legs (`r22/cars/c/review-kanda.png`), so the hinting stays.

**Motion.** A driven clip (`tmp/pixel-art/motion/clip.mjs` on port 5184: the production 60 Hz loop, street practice, steering left then right, 90 frames), car parts off against on: A-B-A reversals over the roofs 1.13% → 1.10%, lamps and plates 0.96% → 1.01%, the player's car while steering 1.20% → 1.09%, the wider road and cars 3.04% → 3.15%. The emblem's one-cell strokes, the plate and the lamps hold their drawing from frame to frame (`r22/cars/clip/on-strip.png`). Two runs, so the differences are within run noise.

**Cost.** Car lines-and-glints program: 209 → 211 conservative fragment uniform vectors of 224; car paint 113 → 115. No pass, target, sampler or draw added. One 512 × 256 canvas texture per plate text (at most eight in a race), set as the material's map, so it reaches the warm-up.

**Gaps.** Badges, exhaust tip, mud flaps and bumper garnish are still not drawn. The far cars' paint is still two livery tones (their parts now sit on it). Lamp catches on the glass still need a lamp a few metres ahead. The compact plates' strokes are marks, not digits.

## Round twenty-two, shops — December 1, 2026 (daylight fronts, landmark halls, side walls, shed doors)

Round 21's painted shop fronts were painted night-lit, so at sunrise and in the golden hours a front was the night painting under daylight: navy posts and a dim red room with its lights on, where the day repaints (Nikkō sunrise, Tokyo sunrise, Nara Sanjō) paint sunlit timber, paper and goods with the lamps still warm inside. Details in [the period city](period-city.md#round-22-daylight-fronts-landmark-halls-side-walls-shed-doors-2026-12-01).

**Kept.**
- **Daylight fronts.** Codex's `image_gen` repainted each night sheet in daylight, tile for tile (attach the night sheet, "the same sheet again in daytime, change only the light"; every sheet accepted first try, registering with its night sheet within 1 px in 490). The shop material takes the daylight tile as albedo with the weight `1 - cityNight` and keeps the night painting's light parts as the shop's own light: lamp cores whole, the lit room at half by full day. At night the weight is 0 and the frame is round 21's. `world.periodCity.shopDay.x = 0` restores the night painting at every hour.
- **Office halls keep the night painting by day** (`shopHall` 0). Decided on Tokyo's sunrise frame (`output/finish-20261201/r22/shops/d3/halls.png`): in the daylight painting, at full or at 0.57 / 0.43 / 0.29 of its albedo, Mitsui Bussan's halls stood lilac-white in a shaded wall; with the night painting they glow warm, as the repaint's ground floor does.
- **Landmark halls** (`landmarks.ts` `lobbyRun`): the office, bank and hotel landmarks' street-level lobby panes (Mitsui Bussan, Meiji Seimei, Yūsen, the Palace Hotel, Hotel Grand Palace, Dai-ichi, the Bund Hotel: 34 panes) show one row of lobby tiles continuing behind the piers. Theatres, stations, museums and temples keep their lit glass.
- **Side walls, car-park walls, shed doors** (tiles 60-83): up to ten metres of every flank that faces approaching drivers, a level car park's back wall, a corrugated shed's doors and a concrete store's loading bays about every ten metres.
- **Twelve more Showa shops** (tiles 84-95) and a well-mixed hash for the bays after the first: round 21's wide fronts alternated two tiles.
- **Painted clutter keeps modelled clutter away** (the builder runs muted for its draws), and a painted shop's standing board carries its own trade's word.

**Switches.** `world.periodCity.shopArt`: 0 before round 21, 1 round 21's fronts exactly, 2 (default) round 22's additions. `world.periodCity.shopDay` (x daylight painting, y the lit room's light kept by day, z albedo gain, w golden-hours cut), `world.periodCity.shopHall`, `world.periodCity.shopWall` (a side wall's edge fade, level, core share). Before | after below are `shopDay.x = 0; shopArt = 1` against the defaults, in one capture run per scene; the off variant differs from the round-22 baseline frames (a separate run) by run-to-run noise only on the street routes (0.00-2.6% of pixels: leaves, neon, walkers; two runs of one variant differ as much).

**Tried and dropped.**
- All of the shops' light scaled by day (0.5, 0.25): lanterns and bulbs dimmed with the rooms, and the shops read cooler than the repaints', which keep them lit. Replaced by Codex's split below.
- The daylight painting on office halls, whole or dimmed and warmed: see above.
- The walls' golden-hours cut on the daylight fronts (`shopDay.w` 1): on Nara Sanjō the tea shop under its awning barely changed; left at 0.
- Painted halls on every landmark lobby pane: a bank counter behind the Minami-za's or Nara Station's glass is wrong; restricted to offices, banks and hotels, and to panes whose sill is within 1.6 m of the street.

**Codex's critique of the sheets** (`output/finish-20261201/r22/shops/codex/critique.md`), and what was done with it:
- *Fade the lit room by day, keep the lamp cores* (Nikkō's cream panes and lantern "jump forward"): done. `shopDay.y` now scales the room only; at 0.5 the lantern stays luminous and the paper screens show their timber (`c1/day-light.png`: 1, 0.5, 0.25; 0.25 greys the fronts).
- *Side walls end at a ruled line; Kanda's white rack pulls focus from the shop* (its one regression): the wall's lit plaster now fades toward the tile's edges and is held at 0.5 (`c1/walls.png`), its cores take 0.4 of the lamp boost (`c2/cores.png`), and the vending-machine row is drawn half as often. Kanda's row of machines is calmer but is still the brightest thing beside the souvenir shop.
- *Nara's tea shop carries a そば board*: boards now take the shop's own word.
- Not done: a light patch carried onto the cladding and apron round a lit door (real light, or a lit skirt on the wall material), and more life at the Tokyo sunrise entrance (the landmark's piers and empty pavement dominate). Both are in the gaps.

**Numbers.**
- Flicker (`--drive 40 --keep 8`, A-B-A share, round 21 → 22; left wall, right wall, road): Nikkō sunrise 0.05 → 0.05, 0.11 → 0.11, 0.05 → 0.05; Nara Sanjō 5.26 → 5.24, 3.15 → 3.02, 2.47 → 2.47; Yokohama's start 0.10 → 0.09, 0.52 → 0.53, 1.01 → 1.01.
- Triangles in the nine visible chunks: Kanda 329,152 → 329,376; Nikkō 171,573 → 172,007; Tokyo sunrise 144,600 → 144,760; Nara 158,428 → 158,484; Yokohama's start 237,279 → 237,703; Yokohama's sheds 112,908 → 113,378.
- Changed pixels, round 21 against 22 in one run: Nikkō 3.74%, Tokyo sunrise 3.97%, Nara 3.05%, Aizu dusk 4.66%, Kyoto dusk 6.01%, Yokohama's start 4.03%, its sheds 4.63%, Kanda 1.62%, Hakone 1.31%, the office street 0.24%, Tokyo dusk 0.04%.
- Textures: two atlases of 2016 x 2816 (about 30 MB each on the GPU with mips) in place of one of 2016 x 1760 (19 MB): about 42 MB more. One more sampler on the shop material; none in the pixel pass. Frame time not measured.

Tests: `tests/finish-pass-r22-shops.test.ts` (the day sheets and new sets, the slice and row layout, the bay spread, level 1 against level 2 with the lots' draws unchanged, the muted builder, the landmark halls and the landmarks that keep their glass, the material's day weight and loading), and round 21's file updated for the new atlas and default.

**After Codex's review of the merged round** (`output/finish-20261201/codex-r22/review.md`, items 7, 9 and 12):
- **A 1988 game on the game centre's screen.** Both paintings of tile 92 showed a falling block over stacked blocks on the left cabinet. Codex's `image_gen` redrew the tile with a generic vertical shooter there; `scripts/patch-r22-arcade-screen.ts` takes from that edit only the screen's glass (3,463 pixels of the night sheet, 3,405 of the day sheet, inside one 59 x 59 rectangle; the bezel and every other pixel are the originals'). New sheets `r22-shops-h-v2.png` and `r22-shops-h-day-v2.png`, new atlases `shopfronts-v3-{night,day}.webp`; the v2 pair is kept. All 96 night tiles were looked over again at twice atlas size, and the day tiles that show machines (televisions, hi-fi, vending machines, telephones, the securities board, the travel agency): nothing else later than 1986 was found.
- **Shed name boards** hang above the canopy where the doors are painted (`world.periodCity.shedSign`, 0 as before): before | after in one run, `output/finish-20261201/r22/shops/fix/sheets/shed-sign.png` (Yokohama's sheds at p 810 and p 1040).
- **The daylight atlas** is sampled under a branch on the day weight, which only uniforms decide. Night frames are unchanged with the daylight painting on or off (0.00% of pixels at Kanda and both shed scenes, one run); Nikkō's sunrise still differs by 3.51%.

## Finish pass, twenty-second round, road — December 1, 2026 (streaks from the light that stands out)

The user: "keep going". Claude's review of the merged round twenty-one: the painted wet road was clearly better at Kanda, Tokyo's office street and Horikawa, but still a gold carpet beside the repaints at Yokohama and on Hakone's left, and on the combined build Yokohama's road flicker had risen (0.32% to 1.00%), its cream bars shifting frame to frame. This round answers both with one idea: a streak belongs to a light that really stands out, and a mirror moves with its source. Sheets and notes: `output/finish-20261201/r22/road/` of the road worktree (`final2/`, `notes.md`); every before/after pair is two variants of one capture run, before being round twenty-one's painted road (`wetPaintPeaks` 0, `wetPaintSmear` 0).

**Peaks** (`surfaces.ts` `wetPaintPeaks` 1; 0 with `wetPaintSmear` 0 is round twenty-one's painted road by the same expressions).
- Round twenty-one stretched every mirrored light above the column threshold toward the camera at nearly the same strength (a column kept four tenths of its level over its whole reach), so every lit window anywhere up the street laid a streak across the foreground, and a broad lit front was cut into streaks by a noise field wherever the field happened to fall.
- Now the spread pass measures each mirrored cell's HDR light against the mean of its own row, `wetPaintPeakSpan` (12) cells to each side, the brighter side counting (the mean of the square roots, squared, so one lamp does not hide the sign beside it; a floor, `wetPaintPeakFloor` .15 of a core's clip light, so a dim window alone on a dark wall is no peak). From `wetPaintPeakStart` (1.3) times that mean a mirror starts to count as a peak, at `wetPaintPeakFull` (2.4) fully: a lamp, a lantern, a sign, a painted front's bright core, a lit front under about sixteen cells wide. The measure rides out of the pass as the size of the trace's alpha (1 + 0..1; only its sign was read before).
- The composite's column search fades each candidate by that measure: a peak's column loses `wetPaintPeakFade` (.45) of its level over its full reach and runs to the camera; a broad mirror (a lit room, a window grid, a pale wall) loses `wetPaintBroadFade` (1.5), so it dies out near its own foot. Between its noise-field streaks a broad mirror keeps `wetPaintBroadKeep` (.16) of its level. Every candidate's measure is read, the cell's own mirror included, so a lamp's foot is a peak too. The brightest surviving streak wins the cell, so a near dim mirror is no longer overwritten by a far bright one that has faded more.
- At dusk (the column thresholds' day factor at 3) the broad fade eases to the peak's (`wetPaintDuskRun` 1): the dusk repaints (Shijō, Aizu's castle moat) carry broad gold to the camera. Round twenty-one's `wetPaintDusk` level cut is not applied with the peaks on.
- Tried first and replaced: the mean of both sides together (the rim of every broad lit front counted as a peak, a cream slab down the road under each end of a shop); the clipped light (lamps and lit windows both sat at the clip and nothing stood out in the far street); a window of 18 cells (12 leaves a little more dark road at Yokohama and Hakone; 9 loses real streaks).

**The blur at speed follows the source** (`wetPaintSmear` 2.5 cells; 0 is round twenty-one's smear).
- Round twenty-one spread each mirror, at its full light, over the sideways slide of the road cell under it. Near the camera that slide is two dozen cells a frame, so every streak fattened into a bright bar at the frame's foot, and the bar jumped.
- A mirror moves on screen with what it mirrors. The trace now writes each hit's own sideways slide (cells per frame, from the camera's travel; cars travel with the camera and count as still) as the size of its alpha, and the spread pass spreads each mirror over that: a far lamp's streak, which barely moves, stays crisp down to the camera; a shop front sweeping past is spread over its slide, keeps `wetPaintSmear / (wetPaintSmear + slide)` of its light, and goes out altogether between three and eight times `wetPaintSmear` (left at a fraction it lay on the near road as rows of dim dashes that blinked: Kanda 2.90% against 2.84% with the fade-out).

**Seen.** Yokohama, Hakone and Tokyo's office street lose the gold carpet: separate streaks under the real lights, dark asphalt between them to the frame's foot, the tail lamps' red streaks standing alone. Kanda keeps its bright centre and clears at the sides; Horikawa changes least. Against their repaints Kanda, Horikawa and Aizu's castle moat now carry *less* gold across the road than painted (below).

**Flicker** (A-B-A share of road pixels a frame, `--drive 40 --keep 8`; stones, round twenty-one, now): Yokohama 0.63% / 1.00% / 0.30%; Hakone 0.29% / 0.70% / 0.26%; Kanda 2.98% / 2.75% / 2.88%; Horikawa 2.24% / 2.55% / 2.04%; Shijō 3.12% / 2.69% / 2.89%; Aizu's castle moat 1.91% to 2.12% (round twenty-one to now, two runs). On the two arcade tracks the smear changed no pixel in this harness (smear alone and round twenty-one drew identical frames; why was not looked into), so their figures are the peaks' alone, and the smear at arcade race speeds is not captured.

**Dusk** (goal 3). `wetPaintDusk` 0 against .22 on round twenty-one's road changes 4-6% of the road's pixels at Shijō and Aizu's castle moat and nothing a person sees at race size (`dusk/sheet.png`); with the peaks on it is replaced by the eased fade (`dusk2/sheet-big.png`: a little more gold toward the frame's sides with it, for 0.05 to 0.14 points of flicker). Both repaints are far more golden than either; Codex puts that on the scene's lighting (Aizu's repaint lights street lamps whose heads are dark in the capture), not on the road shader.

**Codex's critique** (`output/finish-20261201/r22/road/codex/answer1.md`, one run, on the build before the last changes): keep both defaults; Yokohama, Hakone, Tokyo's office street, Tokyo dusk and Tokyo's moat better, Shijō the same, Kanda, Horikawa and Aizu's castle moat worse (the cleared road loses the amber the repaints scatter between the streaks). Taken: `wetPaintBroadKeep` .1 to .16 for that (its first ranked change; .25 began to rebuild the carpet), every candidate's peak read, only taps on the image in the row mean and a guarded mean, the smear's fade-out reached within the slide the pass reads, both switches tied to the painted road's spread pass, the slide taken back out of water cells' alpha. Not taken: finer foreground ripples (`wetPaintRowsNear` 2.3: hard to see, 0.03-0.05 points more flicker, and the stepped tail-lamp streaks it points at are the mesh's own bands), a higher cream threshold (the tone table is not a live option), and centring the row mean on the neighbour that wins a cell (a mean per candidate).

**Not done.** The lane paint's own reflection and a crisp mirror of kerbs and guardrails (a lit rail already casts a dim orange band as a broad mirror; a faithful mirror of unlit things would need the damp-patch cap lifted for near hits, which the trace does not tell from far ones). Dry roads were not touched.

**Tried after the merge and dropped: the smear following the camera's turn and the rivals' own motion** (Codex's review of the merged round, item 6: the slide is measured from the camera's travel alone, and a car's mirror counts as still). Two variants behind one switch, neither kept: the camera's smoothed, stepped yaw added to each mirror's slide; and each hit projected through last frame's camera, a car's hit through its own transform of last frame (the trace then needs the movers' transforms: 109 fragment uniform vectors against 36). Judged on a driven clip on the production frame loop (`tmp/pixel-art/motion/clip-5181.mjs`, Tokyo street from the start line, steering left for 50 frames and right for 50; `output/finish-20261201/r22/road/turn/` of the road worktree, the patch beside it).
- Road flicker over the 150 frames (A-B-A share of road cells a frame; as merged, the same again, smoothed yaw, last frame's transforms): 3.83% / 3.79% / 3.87% / 3.81%; over the right-hand turn 4.46% / 4.44% / 4.58% / 4.53%. No gain: within a tenth of a point, the yaw variant a little worse.
- The look in the turn (`turn/sheet-turn.png`): both variants spread and dim every streak, the far lamps' included, so the cream cores go while the camera turns and the rest of the frame pans past crisp. The smear exists for near mirrors that jump many cells a frame *against* the scene at speed; in a turn the whole frame moves together and nothing jumps.
- A spun rival was not in the clip. A car's mirror is mostly its tail lamps' streak, which is a separate mesh that rides with the car.

Tests: `tests/finish-pass-r22-road.test.ts` (defaults and ranges; each switch's uniforms, apart and together, and round twenty-one's expressions on the 0 path; the trace's slide and its sign, the row mean, the smear's light law, the column search's fade). The wet composite uses 201 of 224 fragment uniform vectors (199 before), the spread pass 39 (36), the trace 36 (34).

## Finish pass, twenty-second round, people — December 1, 2026 (with Codex: neutral-light repaints, a ladder within 4096, crowd casting, suit cloths, shop light)

The user said "keep going". Round 21 left the people with a baked upper-left key on most rows, a ladder image taller than some GPUs' textures, SORA fans walking as ordinary pedestrians, no umbrellas on the damp roads under 0.7, and +0.4 points of flicker on Yokohama's right pavement. Baseline: `PEOPLE_LOOK_R21` (round 21 exactly; `PEOPLE_LOOK_OFF` is still round 20). The default `PEOPLE_LOOK` adds `ladder: 2, crowd: 2, snap: 0, tint: 1, shopRim: 1`, each switchable live through `world.periodCity.configurePeople({...})`.

- **Repaints in neutral light** (`ladder: 2`): salaryman, office lady, schoolgirl, schoolboy, trench coat, housewife, the two youths and five umbrella rows are cut from new Codex `image_gen` sheets with no key side, so a mirrored profile no longer flips the light; the schoolboy's gakuran is charcoal with gold buttons, not a black shape. The reduced levels count dark source pixels more (`LADDER2_LINES` 2), so eyes and lapel lines survive at 40-80 px. A first prompt that asked for bolder faces produced five-heads-tall figures and was rejected: the proportions are pinned to the shipped sheets.
- **A ladder within 4096 texels** (`scripts/build-street-sprites-r22.ts`): `public/assets/r22/people/street-people-ladder-v2-a.png` (3072 × 4032, level 0) and `-b.png` (4096 × 3864, levels 1-8 and the palettes), 53 rows with room for 56. The shader reads each level's place, its blocks of rows and its texture from uniforms (`spriteLadderLayout(1 | 2)` in `street-sprites.ts`), so both ladders draw through one program; a ladder that fails or exceeds `MAX_TEXTURE_SIZE` gives way to the other, and only with neither does the atlas look return. `build-street-sprites-r21.ts` still reproduces round 21's image byte for byte.
- **Crowd 2** leaves the shipped crowd's random stream alone (every shipped figure keeps its place, tested) and draws everything of its own from a second stream. Walkers cast as SORA fans or crew wear street clothes away from the start line and the kerb. Each umbrella opens at its own wetness between 0.45 and 0.65: none of the captured scenes has rain falling, the wetness is the mood's damp value (Kyoto 0.55, Hakone 0.60), so about half are up at Shijō and three quarters at Hakone, all from 0.65. The onsen town's yukata strollers carry the inn's paper umbrellas (two new rows). Passers-by, shoppers and shop-front pairs join the shopping streets: figures in view, round 21 → 22: Kanda 316 → 332, Shijō 166 → 192, Hakone 192 → 204, Sanjō 128 → 173, Yokohama 148 → 147.
- **Suit cloths** (`tint`; after Codex's critique of twin salarymen at Sanjō): a salaryman or office lady wears navy, charcoal, brown, grey or moss. The shader dyes the sheet's saturated blues (suit and umbrella, not the blue-black hair, the shirt or the skin); the cloths step by two from one 6 m station to the next and by one along a station's suits, so neighbours never match. The cloth, the shop fronts' bearing and their glow ride in `spriteB.w` (0 with the switches off).
- **The shop fronts' warm side** (`shopRim` 1; Codex's first gap): after dark the half of a figure that faces the shop fronts takes a share of its own colour in amber and its rim there is lit, not inked, by the district (shopping streets full, residential and office a third) and under round 21's ceilings.
- **Flicker** (A-B-A, 25 m/s): Yokohama's right pavement 0.83 → 0.52% (round 21 → 22; the old look on the round-22 crowd 0.26%), its road box 1.01 → 0.86%; Kanda pavements 4.84 → 4.85% and 3.65 → 3.54%, road box 2.75 → 2.87% (the fuller umbrella crowd mirrored in the wet road). The foot snap was half of round 21's added flicker and is off by default.

Prompts and sources: `docs/art-prompts/r22-people.json` (18 sheets, 15 in use). Sheets and notes: `output/finish-20261201/r22/people/` in the people worktree. Tests: `tests/finish-pass-r22-people.test.ts` (8), `tests/finish-pass-r21-people.test.ts` (8); the graphics set 210 of 210. Sprite program: 6 samplers of 16.

**Gaps** (Codex's ranking of what remains, `output/finish-20261201/r22/people/codex/critique.md`): umbrella canopies of people walking together cross each other's faces; nobody browses at a counter with their back to the road (needs a three-quarter-back pose); the nearest figures want a jaw shadow, a cuff and an elbow fold at native size; foot contact on bright wet paving. Not repainted: obaachan's neighbours (old man, tourist, yukata, bosozoku, police, dock, drunk, sukeban, fans, crew, cyclists).

**Review fixes (people), after Codex's review of the merged round.**
- **Canopies** (`canopy` 1; 0 is the merged picture, instances identical): on Kanda's left pavement two pale umbrellas read as one cream blob over the heads. One was a navy umbrella dyed pale grey with its owner's suit: the dye now stops at the canopy (the top 27-31% of an umbrella row's cell, by the row's kind in `spriteB.w`), so umbrellas keep their drawn colour. The other was clear vinyl lit to cream by the shop: after dark its pale, cool texels are dimmed (panels to 0.3, ribs to 0.55) under a rim that is left as drawn and not inked, so it reads as vinyl with the night behind it. Leaving the panels out altogether (a see-through dome) was tried and dropped: rim and rib fragments scattered over the counter. Flicker unchanged (Yokohama's right pavement 0.28 → 0.29%, Kanda's left 4.92 → 4.92%).
- **`ready()`** hands out a ladder's load in flight before looking at `failed`, so a waiter that arrives after one image has failed and before the other has settled still waits for the fallback's own load.
- **Fallback order**: round 22's ladder gives way to round 21's and that to the atlas; round 21's, asked for by name, gives way to the atlas only, as in round 21, so `PEOPLE_LOOK_R21` is that round's picture on a 4096-texel GPU too.
- **Memory**: a look switch disposes the GPU copies of what the new look does not draw from (the other ladder, both while the atlas draws, the atlas while a ladder draws), and their samplers hold an empty stand-in so three.js does not upload them again; switching back uploads from the kept image. GPU textures across round 22 → round 21 → round 20 → round 22 on Kanda: 191, 190, 190, 191.

## Finish pass, twenty-second round, daylight — December 1, 2026 (with Codex: the dry roads tested for sun; the rail beam's day finish)

The user: "keep going ... finish up the in-game graphics". This is the daylight area of round twenty-two: the ten dry day, dawn and golden-hour scenes, which round twenty-one left with one named gap, "broad warm sun patches between long shadows". Claude's survey and Codex's critique (`output/finish-20261201/r22/daylight/codex/answer1.md` in the daylight worktree) both ranked that first. It was tested before anything was built, and it does not hold: four probes, each two or more variants of one capture run, none kept. One small change was kept, to the guard rail. Notes, probes and sheets: `output/finish-20261201/r22/daylight/` (`notes.md`, `sheets/`).

**The dry roads, tested** (probe switches were removed again; their diff is `dropped-probes-1-3.patch`).
- **More of the key light on the road at dawn: nothing to amplify.** With the key's diffuse on the road, kerbs and pavements multiplied by six, 0.18% of Tokyo's sunrise frame and 0.86% of Nikkō's changed: a sliver of far road beyond the shadow map, two slits and a wedge by a kerb at Nikkō, and the airship. At the sun's 11 degrees the near road lies wholly in the buildings' shade. The repaints' sun patches on the near dawn road are not light this sun makes there, and a pixel-pass lift read from the same shadow map (Codex's first proposal, which its final review withdrew) would find the same shade.
- **The same in the golden hours: the road is already as light as its repaint.** At Sarusawa twice the key changed 24% of the frame and moved the near asphalt from OKLab L .356, hue 27, chroma .052 to L .454, hue 57, chroma .082, against the repaint's L .324, hue 23, chroma .034.
- **A lower golden-hour key** (30 degrees now; 25 and 21 tried): car and post shadows lengthen, and Sarusawa's asphalt moves toward its repaint (L .355, .339, .316 against .317), but Sanjō's moves away (L .356, .335, .321 against .348; hue 27, 15, 5 against 27), and Nara Park's warm sun patches thin at 25 degrees and are gone at 21, where its repaint has more of them than the frame. This extends the earlier finding at 8-20 degrees.
- **A larger open share in the crowns** (`CANOPY_GAP_SHARE` .5; .7 and 1 tried): with the crowns casting no shadow at all, 16% of Nara Park's near road and 20.5% of Wakakusa's change. The repaints' dense dapple does not come from the crowns alone; what else shades those roads was not established.

**The rail beam's day finish** (`src/game/three/rail-finish.ts`, new; `world.railDay` 1, 0 for A/B).
- What was wrong: the posts and the W-beam shared one dark, mostly metallic steel (`#727b80`, metalness .65, roughness .55). The beam took its tone from the dim environment: a bright band where its upper fold mirrors the sky toward the camera (Irohazaka), one flat dark bar everywhere else, where the dry repaints separate a lighter upper fold from the trough and the lower fold.
- Now: by day the beam has its own material, a lighter half-metallic grey as smooth as the steel (`RAIL_DAY` `#8d9399`, metalness .5, roughness .5), by a share that follows the golden hours or a dawn (`railDayShare`). The posts keep the steel.
- Seen (sheets `01-rail-wakakusa-sarusawa.png`, `02-rail-dawn-irohazaka.png`, `03a-full.png`, `03b-full.png`; before and after are two variants of one capture run per scene): Wakakusa's sunlit near rail reads as a folded beam, its upper fold a shade paler than the trough; the rails at Tokyo's sunrise, Nikkō, Sarusawa and Nara Park are a little lighter; Sanjō's backlit rail is about the same; Umagaeshi and the maples keep their bright band. The change touches 1.8-3.7% of a frame's pixels and is hard to see at full-frame size; Codex's final review (`codex/answer2.md`) says the same and to keep it.
- **Dropped on the way: a matte beam** (`#7f868c`, metalness .3, roughness .7). It shaded the folds as well, but removed the bright band at Umagaeshi and on the maples' left rail, the most visible rail difference of the set at full-frame size (`sheets/dropped-matte/`). Paler (`#a9adb2`) the lit fold went near-white, and on any lighter finish the posts' broad faces turned to pale slabs.
- **With no share the beam mesh uses the posts' own material** (`setRailBeam`). three.js orders opaque draws by material first and by depth only within one, so a second material, even with the steel's exact values, changed the order the posts and the beam draw in: 2 to 7 art cells a frame where they meet, by up to 17 levels (counted against the shared material in one capture run; a summed 6-level threshold had reported 0.00%). Sharing the material, the switch's 0 and the night are the frame as built: counted at threshold 0, off after on equals off (0 pixels below the airship at Nara Park, Sarusawa, Sanjō and Tokyo's sunrise).
- Night and dusk, switch on against off in one run, whole frame at threshold 0: Kanda 0 of 1,573,352 pixels, Yokohama 0 of 1,572,411, Akechidaira 0, Iimoriyama 0. Hakone: 0 outside the airship's column; inside it the differences between on and off (airship box 1,524-2,072 pixels, the column below 12-88) are those between two captures of one setting (1,748-2,168 and 40-96).
- Flicker at 25 m/s (A-B-A share, steel to day finish): Wakakusa's road box 4.66% to 4.65%, its left rail box 4.84% to 4.81%; Umagaeshi's road 4.10% both, rail 6.14% to 6.05%; Sarusawa's road 2.69% to 2.76%, rail 3.71% to 3.92%.
- Cost: no new draw, texture, uniform or program. The beam's material takes the posts' program: on its first draws through the race's render path at night the program count stayed 157 and both materials held the same program object. (Compiled directly with `renderer.compile`, before the renderer's first-draw hook in `spotlight-shading.ts` had run on it, it took a program of its own; the race never does that.) The transition's per-material setup was not timed.

**Method, for later rounds.**
- Only two variants of one capture run compare exactly: repeats of one configuration differ in 0 pixels, apart from the airship (Sanjō, Nikkō, Hakone), which eases between captures.
- Against a baseline image from another page load, Sarusawa differed in 108-420 pixels with unchanged code, and Tokyo's sunrise in 158,000 between two runs of the same configuration (the sky's phase). With a change that is on by default, the earlier variant's cars still reflect it (the reflection probe's lag): about 13,000 pixels of car paint at Sarusawa.
- A share above a summed threshold can read 0.00% while art cells differ; count at threshold 0 (`tmp/pixel-art/r22d/count.mjs`).
- A measuring box fixed in the frame does not land on a thin object in both the frame and its repaint; the rail was judged on crops.

**Still open, ranked.** (1) Dry asphalt: the repaints' longer cracks, clustered aggregate and worn paint edges; anything anchored in the world must survive 25 m/s. (2) The dawn roads (Tokyo's sunrise, Nikkō) stay one even shade: their repaints' sun patches are not available from the true sun at those positions, which is a decision for the art direction rather than a rendering gap. (3) Verge depth at Wakakusa and Nara Park. (4) Kerb and paving: one ochre strip where the repaints part a lit stone lip, a darker riser and slabs. (5) Nara Park's and Wakakusa's sun dapple, and what shades those roads besides the crowns. (6) The rail's posts keep the steel and read a little browner than the beam; the repaints' rails also carry leaf shadows and bolt heads.

Tests: `tests/finish-pass-r22-daylight.test.ts` (the beam on the posts' own material at share 0, the finish's values and ranges, the day share, the wiring in `world.ts`). The 25 graphics test files: 206 of 206 pass; `npx tsc --noEmit -p .` clean. Pixel-pass uniform budgets unchanged (wet composite 199 of 224).

## Round twenty-two review fixes, cars — December 1, 2026 (the far roundel from the master, glazing over another car, neutral hues)

Codex's review of the merged round (`96018a3b`) named three faults in the car stage. Sheets: `output/finish-20261201/r22/cars/fix/`.

- **The far roof roundel is the master artwork's own coverage.** Its first sampler took 3 × 4 point samples of the fitted outline (`emblemMark`); the review found a cell one sample off the master, white where it should be pale red. `scripts/build-emblem-mask.mjs` now builds a 32 × 32 coverage table from `public/assets/branding/sora-emblem-source.png` (`pixel-art/emblem-mask.generated.ts`: the share of each texel that is the artwork's white), and a far cell's tone is the table's box integral over the cell (`emblemCover` in the shader, twin `emblemCoverOver`). Measured against the artwork's true area over 5,828 far cells: twelve point samples miss the three-tone class in 21.7% of cells with the outline and 21.6% with the artwork itself, so the fault was the point sampling as much as the outline; the integral misses 2.5%. A test rebuilds the table from the PNG and fails when the file and the artwork disagree. `carFarParts` 0.5 keeps the first sampler for a before | after.
- **The near emblem keeps the fitted outline.** It differs from the artwork at 0.11% of points inside the disc (a 128 × 128 mask of the artwork differs at 1.14%, ten times farther), and its strokes are moved to whole cells where they are thinner than a cell, which a table cannot do. The test now holds the outline within 0.2% of the artwork.
- **`carGlassOver` 1: glazing over another car is recorded.** A car seen through a rival's rear window owns its cells by its own opaque depth, so the mask returned before testing the glazing in front and `carGlassTint` never reached it. The mask's alpha now carries the car whose glazing lies in front of a car cell (0 none; with the option off the alpha stays 1, as before). Those cells take the tint, draw none of their own lines, lamp tones or plate over it, take the front pane's own detail, and sit inside the front car's outline.
  - What the review took for the white rival was mostly something else: on the Nikkō frame only about 80 cells are the rival seen through the glass. The cream wedge is the blue car's own pane, the low sun mirrored in it, bright enough to count as a lamp, so the glass drawing skipped it. With `carGlassOver`, a glare seven cells or more of the 5 × 5 round a cell is drawn as glass (58% of the way to the pane's tone); a lamp seen through the glass, a few cells, keeps its light.
- **No hue of a neutral.** A zero-chroma glass midtone reached `atan(0, 0)`, and the later product with zero chroma keeps a NaN. A neutral seen through glass now stays neutral, a neutral cabin cell takes the glass's hue, and every `atan` over a colour in the car programs sits behind a chroma test (a test walks the shader text for that).

**Motion** (Nikkō, `--drive 40 --keep 8`, A-B-A share, before → after): the blue car 0.02% → 0.01%, its rear glass 0.01% → 0.00%, the far cars 0.08% → 0.06%.

**Cost.** Car lines-and-glints stays at 211 conservative fragment uniform vectors of 224 (the table is a shader constant, not a uniform); the car mask 129 → 130. The mask now tests every car cell for glazing in front (eight box tests, the enclosure search only where another car's box is crossed). No pass, target, sampler or draw added.

## Round twenty-two, all five areas together — December 1, 2026

The user said "keep going". The four round-21 agents continued in their worktrees, fast-forwarded to the merged round, and a fifth agent took the day and golden-hour scenes. All five were merged on `claude/r21-integrate`, with conflicts only in this document, `period-city/index.ts` and `world.ts`. The `PeriodCity` constructor now takes `emblemUrl, spritesUrl, interiorsUrl, shopfrontsUrl, spriteLadderUrl, shopfrontsDayUrl, spriteLadder2Urls`.

**Decided at the merge** (same-run A/B):
- `carBrakeLamps` 0.5, not 1. Cruising night lamps keep their cream centre, as the Kanda repaint has them, and the reverse-insert fix stays.
- `wetPaintPeakStart` 1.1 and `wetPaintPeakFull` 2.0, instead of 1.3 and 2.4. The peak test let too few lights through, which left Kanda and the moat emptier than their repaints. With more peaks they carry more streaks with dark asphalt kept between them; Yokohama is unchanged. Kanda's road flicker rose from 3.10 to 3.45%, against round 20's stones at 3.64%.

**Codex review** (`output/finish-20261201/codex-r22/review.md`, gpt-6.2-astra ultra, of the merged diff). Fixed by the owning agents and merged:
- The arcade tile showed a falling-block game, which reached Japanese arcades in December 1988. Its screen became a generic vertical shooter in both atlases: `public/assets/r22/shops/shopfronts-v3-*.webp`, with v2 kept.
- Harbour shed boards no longer cover the painted doors (`periodCity.shedSign`).
- The daylight atlas is fetched only by day, under a uniform branch.
- The far roof roundel is integrated from a 32 × 32 coverage table of the master emblem (`scripts/build-emblem-mask.mjs`); tone errors over 5,828 far cells fell from 21.7% to 2.5%.
- Glass over another car takes the glass tint (`carGlassOver`). A sun glare seven or more cells wide inside a rear pane is drawn as glass, so the cream wedge on Nikkō's blue car is gone.
- `atan(0, 0)` is guarded in the car programs.
- In the people code: the ladder `ready()` race is fixed; ladders a look does not draw from are released; round 21's ladder falls back to the atlas as it did; and umbrellas no longer take their owner's suit dye. After dark the vinyl panels dim under a light rim (`canopy`), which removed the cream blob over Kanda's left pavement.

Tried and dropped: a wet smear that follows camera rotation and rival motion. It made no flicker difference within a tenth of a point on a driven turn clip, and it dimmed every streak in turns.

**Known gaps in the round-21 | round-22 comparison** (they do not affect the game):
- `shopArt` 1 samples the re-encoded v3 night atlas rather than round 21's `shopfronts-v1.webp`, so its 60 tiles differ in their pixels.
- The new plate textures (`car-plates.ts`) are always on.
- With braking, the tail streaks' `tailBrake` scale stays on.
Night frames with the whole round off still match round 21's within the run-to-run noise (Kanda 0.42% of pixels).

**Checks:** the 29 graphics test files, 237 of 237 pass, and `npx tsc --noEmit -p .` is clean. Final sheets are `output/finish-20261201/r22-final2/sheets/*.png` (ROUND 21 | ROUND 22 | TARGET).

**Ranked gaps after the round:**
1. Dusk roads (Shijō, Aizu castle) are far less golden than their repaints. Codex puts this on lighting: Aizu's repaint lights street-lamp heads that are dark in our frame.
2. Dawn roads stay one even shade. The true sun at 11° cannot make the repaints' sun patches there, so adding them would be an art-direction call.
3. Faces of the older sprite rows and the nearest figures; walking pairs' umbrellas still overlap.
4. Tokyo sunrise's landmark ground floor lacks the repaint's open eatery and kerbside people.
5. Far cars' paint is two tones, and badges, exhaust and mud flaps are not drawn.
6. Dry asphalt detail, kerb stones and verges.

## Round twenty-three — December 2, 2026 (global illumination and speed, with Codex)

The user: "see how the target has global illumination? work with codex astra6.2 ultra in parallel to quickly improve the image rendering and make it faster and look more like the cutscenes".

**What the repaints have and our frames lacked** (`output/finish-20261201/gi/now-vs-target-crops.png`):
- facades that read as tile, brick and timber in a dim blue-violet light instead of black;
- light from lit windows and shop fronts spilling onto the surrounding wall, the pavement and the guard rail;
- street lamps lighting the embankment wall and nearby tree crowns;
- darks lifted to deep blue.

Three workers ran in parallel from `7b75fd5f`:
- Codex gpt-6.2-astra (ultra): screen-space GI at art resolution.
- A Fable 5.2 agent: world-anchored bounce light.
- A Fable 5.2 agent: speed.

Both Fable agents hit the account's Fable limit before committing. Claude reviewed their work, checked that each off switch reproduces round 22, and committed it.

**World-anchored GI** (`world-gi.ts`, `world.giWorld` 1; 0 is round 22, the original facade topology included):
- **Night fill:** every world material gets a night fill on its own albedo.
- **Window spill:** each lit window throws spill onto its own wall. It is carried in the period city's wall geometry (`buildings.ts` `wallSpillReach`), so it costs nothing per pixel.
- **Street spill:** nearby lit shop fronts and lamp heads light the ground, stone, rails and crowns. They are held in a 12-emitter texture, fade in by persistent identity, and use fixed course stations across streaming boundaries.
- **Stability:** the light is fixed in the world and cannot shimmer.

**Screen-space GI** (`pixel-art/gi*.ts`, between `reflect` and `grade`; `giBounce` .75, `giAmbient` .8; 0 skips every GI draw):
- **Pyramid:** a five-pass radiance pyramid keeps small lamps alive through the resolve's peak sample luminance. Mixed cells emit in proportion to their lamp coverage.
- **Gather:** a depth-aware fine and broad gather carries emitter colour onto walls, pavement, rails and foliage. It rejects depth gaps and leaves sky, cars, water and wet reflections alone.
- **Fill:** a blue-violet ambient fill scales with each receiver's own colour.
- **Cost:** about 1.4 pyramid taps per art cell, plus 8 radiance and up to 8 depth taps per eligible receiver; no GI draw by day.

**Both together** came closest to the targets in a same-run A/B of world only, screen only and both (`output/finish-20261201/r23-combo/sheet-crops.png`). Kanda's tiled tower reads blue as in its repaint, and Hakone's timber walls glow warm around their windows.

**Dusk** (Claude, `world.giDuskFill` 1): at the full fill, Tokyo dusk's tower turned pale slate where the repaint keeps it near black under the bright sky. Both fills now follow `smoothstep(night, .5, .9)` of the city's night:
- the dusk scenes (night .61–.63) keep about a fifth;
- Iimoriyama (.73) keeps .6;
- full night keeps all of it (Kanda 0.00% of pixels changed).

Sheet: `output/finish-20261201/r23-dusk2/sheet.png`.

**Speed** (paired in-page method, a b b a every drawn frame, median of paired differences, 95% bootstrap):
- **Coupe detail levels** (`asset-car.ts` `CAR_DETAIL`, `world.carDetail` 1): screen-space index ranges over the same vertices, each within half a scene pixel. Hakone drops from 8.6 M to 4.7 M triangles, saving 11.2 ms [7.0, 14.7] and 12.7 ms [9.0, 15.7]. Crops identical.
- **Sky ahead of the scene pass** (`painted-sky.ts` `beginArtCells`, `world.skyCells` 2): the painted sky is drawn with its own samples outside the multisampled pass. Kanda is pixel-identical; the saving is 16.4 ms [14.3, 18.6] at Hakone (46%). The depth-tested path is kept for aerial views.
- **Round 23 against round 22, everything on:**
  - Kanda: 26.0 → 17.5 ms GPU, saving 10.4 ms [8.7, 12.5] (40%).
  - Hakone: 46.9 → 22.1 ms, saving 17.4 ms [14.6, 23.8] (37%).
  - Both GI systems together cost nothing measurable (0.2 ms [−0.2, 1.0] and 0.4 ms [−0.9, 1.7]).
- **Not taken, user's call** (they change edges): scene MSAA 4 → 2 saves 15–19 ms at Hakone.

**Flicker** (Kanda, `--drive 40 --keep 8`, GI off → on): road 3.46 → 3.39%, left wall 5.67 → 4.61%, right wall 4.31 → 3.79%. Hakone is flat.

**Codex review of the merged round** (`output/finish-20261201/codex-r23/review.md`). Codex fixed the following and Claude committed them after 269 of 269 tests passed:
- dark facades now take their own colour into the window spill;
- lamp emitters are stable across switchback streaming;
- with detail levels off, the rear-glass fit and the shadow baker see the original index range;
- the reflection probe recaptures when world GI changes;
- small lamps' screen spill scales with their coverage;
- the MSAA target is published through the frame;
- the aerial view keeps the depth-tested sky;
- `giWorld` 0 builds the original facade topology;
- emitter data is uploaded once per change;
- the GI programs compile during daytime warm-up.

Kept on purpose: both GI systems lighting the same receivers, which is the stacked look judged closest.

**Gaps:**
1. Replacing the 13 spot lights with the bounce light, the bigger speed lever, whitened rails by day in the first try, so the spots stay.
2. Interiors seen through shop fronts are still painted tiles, not the repaints' lit rooms with people.
3. Dawn and day are unchanged (the true sun makes no extra light there).

## Round twenty-five — December 5, 2026 (light, cars, nature, city, wet road, forest; Opus 5.5 agents with Codex)

The user: "make the in-game graphic look beautiful just like the custscene artwork with amazing details and beautiful rendering and use of light and details in the right places".

Six Opus 5.5 agents each took one area in a worktree of their own (the city had a second pass), with Codex gpt-6.2-astra (ultra) ranking the gaps from NOW | TARGET sheets and reviewing the diffs. Codex was out of usage for part of the day; the nature diff was reviewed by an independent Claude reviewer instead. Each area has its own document, with its switches, evidence and dropped ideas. Every change sits behind a switch whose 0 is the frame before the round.

| Area | Document | On by default | Built, off by default |
| --- | --- | --- | --- |
| Light | [light.md](graphics-r25/light.md) | A warm low dawn sun with soft, texel-snapped shadows (`world.dawnSun`, `world.shadowSnap`); haze toward the painted sky's own horizon colour (`aerial`, `nightAerial`); white-hot lamp centres with halation (`glowPractical`) | The finish-light stage: value framing and warm car edges (`FINISH_LIGHT_CANDIDATE`) |
| Cars | [cars.md](graphics-r25/cars.md) | Lens-wide tail-lamp reflections (`carTailReflect`); a contact shade under each car (`carGround`); satin rims (`carWheelFinish`); sparks, smoke and the boost flame drawn as pixel art (`carFxPaint`) | Wet-road shoulder strokes (`wetFineShoulder`) and tyre spray (`carFxSpray`): both blink in motion |
| Nature | [nature.md](graphics-r25/nature.md) | A painted crown tile in world space on the Arcade and forest banks; willow strands at Sarusawa | Water light columns (`waterColumns`): they change under 1% of a full frame |
| City | [city.md](graphics-r25/city.md) | Rooms with customers behind the painted shop fronts (`periodCity.shopRoom`); hanging and standing kerb boards (`kerbSigns`); whole tenant names (`tenantWords`); warm light pools before lit fronts at night, laid on the drawn kerb and bay by bay (`shopPools` 2, `poolBays`); upper floors lit in runs of two to four windows on a ladder of room lights, with a dusk lift (`windowSuites`, `windowLook`); one continuous snow line on the far mountains (`snowLineCut`) | A sill and reveal boost was dropped: not visible |
| Wet road | [road.md](graphics-r25/road.md) | Lit wet asphalt between the reflections at night and dusk (`wetRoadGlow`) | |
| Forest | [forest.md](graphics-r25/forest.md) | Massed sugi and broadleaf crowns on Hakone's wooded banks, lit by the street lamps (`forestMass.enabled`); six instanced draws in three levels of detail | The forest on Nikkō and the street routes (they keep their own verges) |

**Decided at the merge** (each on a labelled before | after | target sheet):
- `wetRoadGlow` is on. It is the clearest full-frame gain of the round at Kanda and Yokohama. Kanda's road flicker in motion rises from 1.64 to 1.78% (A-B-A, `--drive 40 --keep 8`).
- The glow's strength stays at its defaults (`wetRoadGlowCap` 0.2). A cap of 0.12 calms the orange dabs in Tokyo dusk's right lane but dims Kyoto's road, which is closer to its target at 0.2 (`output/dec05/final/glow-tune/`).
- The finish-light stage stays off. With `FINISH_LIGHT_CANDIDATE` the frame's edges and foreground darken slightly and nothing else changes at sheet size (`output/dec05/final/sheet-candidate.png`).
- Water columns stay off, and the forest stays off on Nikkō, as their agents judged.

**Codex review of the merged round** (`output/dec05/review/triage.md`, one row per finding; gpt-6.2-astra ultra, five chunks and a seams pass). Fixed and merged, each with a test that failed before:
- The road glow's two programs compile with the scene (`road-glow.ts` `prepare`, called from the `reflect` stage in `surfaces.ts`), so the first wet night frame of a race does not compile shaders.
- In the city: the pool is decided bay by bay, so a lone shutter gets none and a barber beside a shutter gets its own; the room's back-wall gradients come from first derivatives; the optional customers strip loads outside the managed downloads, so a missing file leaves the rooms empty instead of stopping the loading cover; two city tests no longer pass on a broken tree.
- Outside the renderer: the race ending is played once, a story race that ends on the player's own step still plays its ending, the showdown margin counts the third car, and the garage's oil-grip line is judged on the grip it shows.

**The palette** (`scripts/build-pixel-palette.mjs`): the round's three corrected story paintings joined the palette's inputs. A cold rebuild changed 30 of the 128 entries and broke the livery ramps, so the builder now starts from the committed palette's own core (`--fresh` restores the cold start). Six entries changed, five by 3–4 RGB steps, with every renderer anchor and livery step unchanged; old and new frames differ in at most 0.38% of pixels (`output/dec05/review/palette/sheet-old-new-target.png`).

**Checks** (on `claude/dec05-integrate`): `npx tsc --noEmit -p .` is clean and `npm run build` passes. The full unit suite passes 1100 of 1102 before the palette merge; the two failures were the palette's input list, since fixed (the 14 palette-reading files pass 102 of 102), and the native-source check, which fails only in a worktree path. A browser pass on the built game (practice race, story race, an equal-cars story race, the pit and results screens) showed no console errors.

**Final sheets:** `output/dec05/final/sheets-merged-db233af0-base/` (BEFORE master | AFTER | TARGET, twelve scenes in four sheets, 600 px cells), captured before the palette and canopy-seam merges, which change under 0.4% of a frame.

**Known gaps** (ranked; none blocks play):
1. Day scenes (Irohazaka, Nara) are almost unchanged by the round. The gain is at night and dusk, with a modest one at dawn.
2. Tokyo dusk's right lane shows the glow as separate orange dabs.
3. Large blocky cream reflections at the bottom of the dusk frames are older than the round.
4. The forest's near crowns read as low-polygon lumps without leaf detail.
5. Hakone's far mountain is still a snow-capped cone, while the corrected course painting no longer shows Fuji. (The dark notch in its snowfield is fixed.)
6. A brown wedge crosses the bottom of Hakone's countdown frame. It is on master too (countdown camera only).
7. Lit windows cover less of the frame than in the targets: Kanda 6.3% against 13.9%, Kyoto 15.5% against 21.3%. The lever is window size in `buildings.ts`, not shading. Tokyo dusk's tower is the other way (10.6% against 9.0%) and its tube-lit rooms read pale cream.
8. A cropped shop window still shows its room wider than the opening (review row C3); standing the walls at the jamb needs a new per-vertex attribute.
9. From the review, for the owner to decide: the wet mirror culls at grazing angles and on climbs, a fading car keeps its ground shade, distant cars keep their paint through the haze, and scenery between 470 and 600 m loses its haze (rows L1–L4 and L7–L9).
