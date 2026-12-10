# The real picture (round 26)

The real picture draws the race as a photograph of 1986 Japan with the cars, and the people on the pavements, kept as
chunky pixel art on purpose. It is the third race picture beside `pixel` (the default) and `clean`.

- Choose it in Settings → Picture, or load with `?picture=real`.
- The pixel and clean pictures are unchanged by the round: every change sits behind `isRealPicture()` or inside
  `src/game/three/real/`, and a world is built for one picture family (real, or pixel and clean), so a Settings change
  across the two builds a fresh world.
- Renderer: three.js on WebGL 2. No engine change was needed.

## What it draws

| Area | What the player sees | Code | Details |
|---|---|---|---|
| Pipeline | The frame: HDR world, pixel-car composite, wet-road reflections, rain layer, bloom, film tone, grain | `real/pass.ts`, `real/pipeline-glsl.ts`, `real/scale.ts`, `real/shadows.ts` | [pipeline](real-picture/pipeline.md) |
| Cars | Pixel-art cars and street people in whole-pixel cells, tail-lamp tracks on the wet road, rain beads, contact shadows | `real/car-layer.ts`, `tail-streaks.ts` | [cars](real-picture/cars.md) |
| Road | Wet asphalt with a broken water film, rain rings, paint, covers, kerbs, guard rails | `road.ts`, `real/road*.ts`, `real/ground-detail.ts` | [road](real-picture/road.md) |
| City | Tiled and stuccoed blocks, lit rooms behind windows, photographed shop fronts, signs that emit | `period-city/*`, `real/city*.ts` | [city](real-picture/city.md) |
| Light and air | Per-course moods, physical sky, sun shadows, haze and ground mist, lamp halos, rain, stars | `real/light*.ts`, `real/rain.ts` | [light](real-picture/light.md) |
| Nature | Street trees, forests, banks, fallen leaves, water | `real/nature-*.ts`, `forest-mass.ts` | [nature](real-picture/nature.md) |

## The frame

Shadow maps → world (RGBA16F, linear HDR, alpha = 1 − gloss, capped near 1080p) → car layer (pixel-art cells) →
anti-aliasing and car composite → reflections on wet ground → late layer (rain, spray, lamp glow) → bloom → output
(exposure, grade, ACES, grain, vignette). The table of stages is in [pipeline](real-picture/pipeline.md).

## Rules that hold across the areas

- **The old pictures do not change.** A pixel or clean world never creates the real pass, the real light rig or any
  real program, and one built after a visit to real compiles what a fresh load compiles: the real fog and sky-view
  patches to three's shader chunks are undone when the last real world is released. Proofs:
  `scripts/real-picture-switch.mjs` (`startup`, `switch`, `mask`, `proof`). `proof` fails by itself on shader errors,
  unlinked programs, undrawn meshes, and draws, triangles, programs, uniform values or program sources that differ
  from a fresh load.
- **Materials shared across worlds are kept per picture family** (the city's sets, the moat water's road ceilings, the
  overhead wires).
- **Lane markings stay readable in every mood.**
- **One owner for a lamp's reflection.** The cars' analytic streak owns a lamp's light on the wet film; the traced
  reflections mirror the body and the world. The streak reads the road's film as it stands (zero travel), so its
  dashes stay broken at speed.
- **One car-or-world test.** `carLayerInFront` / `carLayerFrontDepth` decide it for the composite, bloom, trace and late
  layer.
- **Gloss travels in the HDR alpha** (`decorateRealGloss`); a material gives up the share of its environment specular
  that the reflections replace.
- **Units.** Pre-exposed scene-linear; street lamps in candela with inverse-square fall; exposure locked per mood.
- **Static sun shadows are cached.** Scenery is drawn into the key light's map once per step of the light's snapped
  frame; trees' shadow batches are held between steps (`holdTrees`), so their level-of-detail changes do not redraw it.
- **Art.** New files only, under `public/assets/r26/<area>/`; approved art is never replaced. Prompts and build
  commands are in `docs/art-prompts/r26-*.json`.

## Speed

Measured on an Apple M4 Max at 1920×1080 with paired in-page frames (`scripts/real-picture-perf.mjs`) on
2026-12-08, merge `322f5f77`. Other builds were running on the machine, so only the paired differences are firm.

| Scene | Whole frame, GPU |
|---|---|
| Tokyo night rain, standing (`tokyo:0:0.95`) | 8.3–9.1 ms (the pixel picture at the same spot: 13.4–14.0 ms) |
| Tokyo night rain, 100 km/h over 1.4 km (`tokyo:0:0.25` → `0.45`) | median 7.9 ms, p95 15.5 ms, 4.3% of frames over 16.7 ms; CPU median 3.8 ms, p95 5.2 ms |
| Tokyo dawn, dry (`tokyo:1:0.9`) | 8.4–9.1 ms |
| Nara day (`nara-1986:0:0.5`) | 9.6–11.3 ms (read under heavier load) |

What each part costs at night (ms saved when it is switched off, 95% interval):

| Part | Saving |
|---|---|
| Everything after the world pass and car layer | 0.99 [0.52, 1.31] |
| Reflections | 0.70 [0.50, 1.29] |
| Bloom | 0.18 [−0.28, 0.67] |
| Cars: meshes, layer, composite, head lamps, shadows | 4.09 [3.71, 4.32] |
| World at 75% linear resolution | 1.98 [1.44, 2.40] |

By day the chain after the world costs 1.2–1.3 ms, the cars 2.1–2.3 ms, the sun shadows 0.7–0.9 ms and the street
canyon's sky share 0.18–0.25 ms.

The target was about 8 ms of GPU time for the whole frame at 1080p. The night drive's median meets it; standing
frames sit just above it. A second run of the same drive read a median of 9.9 ms with p95 17.6 ms and 5.9% of frames
over 16.7 ms, so the tail is not yet inside a 60 Hz frame; its spikes (up to 27–34 ms) are not attributed.

Of the cars' 4.1 ms, drawing the cars and people into the layer's cells is about 1.0 ms and their lights 0.64 ms; the
other 3 ms or so are the layer's own stages and the pipeline's reads of it, whatever it draws. That fixed cost is the
largest lever left.

At 2560×1440 the real picture reads 9.1–9.3 ms (the world stays capped near 1080p) and the pixel picture 15.0–16.4 ms.

The quality ladder (`real/scale.ts`) holds a 60 Hz frame on slower GPUs: world resolution drops first, then
reflection steps, last the reflections themselves; the pixel cars and the HUD never change resolution.

GPUs without float render targets: half-float only gets the clean picture; none gets the 2D compatibility renderer.

## Looking and measuring

- Frames: `node tmp/pixel-art/shots.mjs --url <dev server> --scene tokyo:0:0.95 --query picture=real --out <dir>`.
- Cost: `node scripts/real-picture-perf.mjs --url <dev server> --scene tokyo:0:0.95 --toggles null,post,ssr,bloom,cars,scale75 --rain 1`
  (alternates baseline and variant every drawn frame in one page; only paired numbers mean anything on a busy machine:
  under heavy load the same chain after the world read 3.2 ms instead of 1.0).
- Live switches: `window.__soraReal.configure('<area>', { ... })`; each area's doc lists its options.

## Known gaps

Against the target photograph (night rain, Tokyo):

- **Near walls at `tokyo:0:0.95`.** The blocks beside the start are panel and brick with few windows; the target's are
  glass-walled offices and a boutique. Changing the lots is an owner decision.
- **Wet asphalt.** A lamp's reflection is one smooth gold column with black road beside it; the target's breaks into
  bright fragments on dark aggregate. Codex's critique 3 ranks this first at night (leave the highest stones rough
  when soaked).
- **Tail-lamp tracks** are as bright and red as the target's now, but lack its pinkish hot core, and their sides read
  as a comb of full-width strokes.
- **The street.** Guard rails line both kerbs past the shops, every shop spills the same honey colour, and the office
  floors above the lobby at `tokyo:0:0.62` show ceiling lights but no furniture.
- **The cars.** Rain beads can pop when their lattice changes size with distance, and the lamps' warm edge can light
  cabin cells through the glass. The plate is as bright as the target's beside the boot but a cooler white
  (199,197,185 against 215,197,175). The body's night tone was judged on the stock hatch in nine paints at
  `tokyo:0:0.95`; the other five bodies were not captured.

Daylight:

- It reads as a good game picture, not yet as a photograph. There is no ambient occlusion: the screen-space pass cost
  2.4–3.0 ms at any resolution against a 0.4 ms budget and was dropped (kept on `claude/r26-pipeline-ao-attempt`).
- Sun shadows cost 0.7–0.9 ms against a 0.3 ms target; a car shadow level of detail would cut about half.
- Tree crowns' shadows keep the last step's levels and wind pose between redraws of the static shadow map.
- The street canyon's sky share ignores eaves, canopies, crowns and side streets.
- Kyoto `0:0.5` is a twilight (sun 1.24° under the horizon), not a sunlit golden hour (`sunElevationAt`).
- Codex's critique 3 names the cedars as the first giveaway by day (bare poles and hanging strips against the sky),
  then clouds that read as brush marks and windows stamped flat on the Tokyo façades at dawn.
- Irohazaka is painted as a four-lane two-way road; Second Irohazaka has been uphill-only since 1965. The 1986
  paint pattern is not verified. The outer stone wall that hung in mid-air there is gone from the real picture; the
  pixel picture still draws it.

Old pictures:

- The clean picture's time to a ready race read 0.9 s longer than the round's base on the dev server (5.6 s against
  4.6–4.7 s; earlier runs +0.3 to +2.1 s, one none) with identical programs, draws, geometries and textures. The cause
  was not found. The pixel picture's is equal.

Code, from the independent review (`output/r26/codex/review2-opus.md`; #1–#7 and #12 are fixed), left for the owner:

- #8 each disposed renderer stays reachable through three's `dispose` listeners on shared materials (unmeasured).
- #9 the in-place road switch between picture families can no longer run but is kept, with tests that pin its text.
- #10 many tests pin source or GLSL lines; behaviour tests would serve better.
- #11 two whole-scene rescans every 120 frames and small per-frame allocations.

Code, from Codex's review of the merged round on December 8 (`output/r26/codex/review3/answer.md`: no high-severity
finding, the merge with the December 7 work found sound, 7 medium and 14 low findings). All 7 medium and 12 of the low
ones are fixed with tests that failed first. Left:

- #8 the opt-in frame governor keeps its reduced level across a clean round trip (December 7's work, not round 26's).
- #16, the sky half: a sky rebuild's GPU work (dawn, a weather change) is drawn before the frame timer begins, so the
  quality ladder does not see it; a clean fix runs the sky's GPU steps from one call after `beginFrame()`.
- Found while fixing, not fixed: a disposed world never disposes its own cars (their materials stay in
  `asset-car.ts`'s night registries); a glass cell with a street figure behind it takes the figure's depth; the old
  pictures' shaders keep two `smoothstep` calls with reversed edges (`tail-streaks.ts`, `period-city/materials.ts`),
  left because a change would alter their programs.

Owner decisions: whether `real` becomes the default picture (it is opt-in; `pixel` stays the default), glass-walled
offices and a boutique on the Shibuya lots, parked cars in the real picture, the umbrella crowd's density, the car
cell size (470 rows; the critic suggested 360), and deleting the unused `public/assets/r26/city/shops-v1.webp`.
