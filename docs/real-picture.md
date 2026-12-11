# The real picture (rounds 26 and 27)

The real picture draws the race as a photograph of 1986 Japan with the cars, and the people on the pavements, kept as
chunky pixel art on purpose. It is the third race picture beside `pixel` (the default) and `clean`.

- Choose it in Settings → Picture, or load with `?picture=real`.
- The pixel and clean pictures are unchanged by the round: every change sits behind `isRealPicture()` or inside
  `src/game/three/real/`, and a world is built for one picture family (real, or pixel and clean), so a Settings change
  across the two builds a fresh world. The final sweep found two changes that had reached them and put both back (see
  Known gaps, Old pictures); their draw calls, triangles and frames now equal the round's base on every course checked.
- Renderer: three.js on WebGL 2. No engine change was needed.
- Round 26 built it around one night-rain photograph of Tokyo. Round 27 took it across the five 1986 courses and their
  hours (dawn, golden hour, dusk, blue hour, rain by day) against the per-course mock-ups in `art/reference/mockups/`,
  and closed most of round 26's known gaps. Each area's doc has a section per pass.

## What it draws

| Area | What the player sees | Code | Details |
|---|---|---|---|
| Pipeline | The frame: HDR world, pixel-car composite, wet-road reflections, ambient occlusion, rain layer, bloom, film tone with halation, grain | `real/pass.ts`, `real/pipeline-glsl.ts`, `real/scale.ts`, `real/shadows.ts`, `real/ao.ts`, `real/scene-census.ts`, `real/thin-wires.ts` | [pipeline](real-picture/pipeline.md) |
| Cars | Pixel-art cars and street people in whole-pixel cells, broken tail-lamp and head-lamp tracks on the wet road, rain beads, spray plumes, contact shadows, parked period cars | `real/car-layer.ts`, `real/parked-*.ts`, `tail-streaks.ts` | [cars](real-picture/cars.md) |
| Road | Wet asphalt as water pockets between the stones, rain rings, 1986 paint and street furniture, covers, kerbs, pipe rails and guard rails | `road.ts`, `real/road*.ts`, `real/ground-detail.ts` | [road](real-picture/road.md) |
| City | Glass offices, tiled and stuccoed blocks in a 1986 palette, lit and furnished rooms, shop fronts in their trades' light, signs, neon and street clutter | `period-city/*`, `real/city*.ts` | [city](real-picture/city.md) |
| Light and air | Per-course moods, physical sky with three cloud layers, sun shadows, haze and ground mist, lamp halos and lit rain cones, rain, stars | `real/light*.ts`, `real/rain.ts` | [light](real-picture/light.md) |
| Nature | Street trees, cedar and maple forest, ground cover, fallen and falling leaves, pines, water | `real/nature-*.ts`, `forest-mass.ts` | [nature](real-picture/nature.md) |

## The frame

Shadow maps → world (RGBA16F, linear HDR, alpha = 1 − gloss, capped near 1080p) → car layer (pixel-art cells at
640×360: the racing cars, the street people and the parked cars in one pass) → anti-aliasing and car composite →
reflection trace with ambient occlusion → reflections on wet ground → late layer (rain, spray, lamp glow) → bloom →
output (exposure, grade, halation, ACES, grain, dither, vignette). The table of stages and the 28–30 render passes of
a frame are in [pipeline](real-picture/pipeline.md).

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
- **Art.** New files only, under `public/assets/r26/<area>/` and `public/assets/r27/<area>/`; approved art is never
  replaced. Round 26's prompts and build commands are in `docs/art-prompts/r26-*.json`; round 27's four atlases are
  built by `scripts/build-r27-nature-*.mjs` with no generator.
- **A lamp has two levels** (round 27): `realLight.lamps.intensity` is the light it throws, `lamps.lens` the glow at
  its lens. Through the golden hours the first is 0 and the second is not; halos, lenses and the cars' glass glints
  read `lens`.
- **Nothing compiles after GO** (round 27). Every program a course can draw is built during the countdown
  (`shader-warmup.ts`); a new material joins the scene at `setCourse`, hidden if need be, so the warm-up sees it.
- **A switched or restarted world equals a fresh load** on every course: draws, triangles, programs, uniforms and
  pixels (`scripts/real-picture-switch.mjs --mode proof --scene <scene>`). Two exceptions stand, both in the old
  pictures (Known gaps, Old pictures): arcade 0's trunk-shadow count, as on the base, and an intermittent one at Kyoto.
- **A change that costs more than 0.3 ms comes with a saving or a rung** on the quality ladder (`real/scale.ts`).
- **On Apple GPUs, judge speed by frames drawn back to back**, not by the GPU timer: ANGLE Metal's `TIME_ELAPSED` is
  a span, not GPU work ([pipeline](real-picture/pipeline.md), "Timing on the M1 Ultra").

## Speed

### Round 27 (Apple M1 Ultra, 1920×1080, Chrome 160 on ANGLE Metal)

On this machine the GPU timer does not measure GPU work, and a frame is bound by the main thread and by the GPU
process's work on the draws, not by the world's pixels. Speed is read from frames drawn back to back ("unthrottled")
and from the intervals of paced drives. Round 27 was measured twice against round 26's tree (`c69e000`):

- **Before the round's speed pass**, on a quiet machine (load average 2-5, 2026-12-10): round 27 cost 1.0-3.3 ms a
  frame more than round 26 in motion; Nara and both Irohazaka points missed 60 Hz and Aizu was marginal.
- **On the merged tip** (`da57346`, 2026-12-11), with other sessions' simulators, renders and builds on the machine
  (load average 208-307). Base and tip were alternated so both saw the same load; the differences are firm, the
  absolute times are loaded ones.

| Scene (moving at 100 km/h) | Unthrottled frame, round 26 → 27 | 27 − 26 | Before the speed pass | Paced drive on the tip: interval p50, over 20 ms |
|---|---|---|---|---|
| Tokyo night rain (`tokyo:0:0.95`) | 5.71 → 7.00 ms | +1.30 | +1.80 | 16.6 ms, 0.0% |
| Tokyo night rain drive (`tokyo:0:0.25`) | 5.99 → 7.03 ms | +1.04 | +2.22 | 16.7 ms, 0.0% |
| Tokyo dawn (`tokyo:1:0.3`) | 6.65 → 7.23 ms | +0.58 | +2.85 | 16.7 ms, 0.0% |
| Irohazaka (`0:0.3`) | 8.97 → 9.13 ms | +0.16 | +1.12 | 16.7 ms, 0.3% (round 26: 20.4 ms, 53%) |
| Irohazaka (`0:0.45`) | 9.95 → 9.98 ms | +0.03 | +1.01 | 16.7 ms, 0.3% (round 26: 19.8 ms, 47%) |
| Nara (`0:0.5`) | 9.60 → 10.82 ms | +1.23 | +3.33 | 16.7 ms, 0.4% |
| Aizu (`0:0.45`) | 6.42 → 7.22 ms | +0.81 | +2.64 | 16.6 ms, 0.5% |
| Kyoto (`0:0.262`) | 5.08 → 6.64 ms | +1.56 | +1.11 | 16.7 ms, 0.0% |

- **60 Hz** holds on the paced drives in every scene measured (stretches of 124-264 m at 50-95 km/h, the quality
  ladder off, as captures run). Round 26's tree misses at both Irohazaka points in the same runs.
- **Not confirmed.** The final tip was never timed on a quiet machine. With the ladder on, as players have it, the
  longer and faster drives at Irohazaka (77 km/h) and Nara (67 km/h) still miss under that load (18.9-23.5 ms p50,
  on rungs 1-4); whether that is the speed or the ladder's own timer is open, because the load swamped both check
  drives. Tokyo's dawn stays on rung 0 at 16.7 ms. Kyoto's gap did not shrink.
- **What the speed pass cut.** The real picture culls the city's flora once per view instead of plant by plant every
  render (1.7 ms of main thread a frame at Nara, 0.4-0.7 at Irohazaka); the parked cars draw as one batch per
  material and only when in view (55-110 more draws a frame became 8-9); the static shadow bookkeeping fell from 0.53
  to 0.13 ms a frame.
- **What is left.** The parked cars are the largest single addition where they stand (1.13 ms at Nara, 0.45 at dawn).
  Drawing the ground cover costs about 0.7 ms at Nara in motion. At Irohazaka the static shadow map's redraws cost
  0.3-0.4 ms and the cars' reflection probe 0.5-0.7 ms.
- **The quality ladder** (`real/scale.ts`; on for players, off in automated captures) now drops what costs the CPU first: rung 1 the
  parked cars and half the leaves, rung 2 the ambient occlusion and the wet film's pockets, then world resolution and
  reflection steps. A step that saves less than half of what it predicted is undone, so a CPU-bound scene no longer
  falls to half resolution for nothing. The pixel cars and the HUD never change resolution.

The full tables, the per-area costs and the method are in [pipeline](real-picture/pipeline.md) ("Fifth pass",
"Sixth pass", "Final state").

### Round 26 (Apple M4 Max)

Measured on an Apple M4 Max at 1920×1080 with paired in-page frames (`scripts/real-picture-perf.mjs`) on
2026-12-08, merge `322f5f77`, before round 27. Other builds were running on the machine, so only the paired differences are firm.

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

GPUs without float render targets: half-float only gets the clean picture; none gets the 2D compatibility renderer.

## Looking and measuring

- Frames: `node scripts/real-picture-shots.mjs --url <dev server> --scene tokyo:0:0.95 --rain 1 --out <dir>`
  (scenes are `<route>:<chapter>:<lap>`, comma-separated; routes `tokyo`, `irohazaka-1986`, `nara-1986`,
  `aizu-wakamatsu-1986`, `kyoto-1986`, `arcade0`–`arcade2`).
- Sheets: `node scripts/real-picture-sheet.mjs --out sheet.png --row "BEFORE=a.png,AFTER=b.png,TARGET=c.png"`.
- Timings from more than one checkout at once: run them under `scripts/lib/capture-lock.sh`.
- Cost: `node scripts/real-picture-perf.mjs --url <dev server> --scene tokyo:0:0.95 --toggles null,post,ssr,bloom,cars,scale75 --rain 1`
  (alternates baseline and variant every drawn frame in one page; only paired numbers mean anything on a busy machine:
  under heavy load the same chain after the world read 3.2 ms instead of 1.0).
- Live switches: `window.__soraReal.configure('<area>', { ... })`; each area's doc lists its options.

## Known gaps

As of round 27 (2026-12-10). Each area's doc lists its own leftovers in full.

**Closed in round 27** (they were on this list after round 26): the near walls at the Tokyo start (glass offices over
a boutique and showa shops), the wet asphalt's smooth gold columns (water pockets between the stones), the tail-lamp
tracks' missing hot core and comb sides, guard rails past the shops (pipe rails), one honey colour from every shop
(pools and spots by trade), unfurnished office floors, rain beads that popped, lamp light reaching the cabin, the
cool plate, no ambient occlusion by day, the cedars, the clouds, windows stamped flat at dawn, Irohazaka painted
two-way, the clean picture's slower start, and the code findings #8, #9, #11's rescans, review 3's #8 and #16, cars
never disposed, and a glass cell taking a figure's depth.

Against the target photograph (night rain, Tokyo):

- **Pavements.** Soaked paving is as dark as the road now and mirrors the rail and the vending machines, but shop
  windows do not mirror in it at the hero's camera height, and the yellow kerb paint, tactile blocks and steel grates
  stay bright when soaked.
- **Tail-lamp tracks.** Measured on the first pass (red share .39, hot share .05, 3.3 runs a row; the target .35, .04,
  2.7); the column was narrowed afterwards and not measured again.
- **The cars.** The body's night tone is still judged on the stock hatch; the other five bodies were not captured at
  night. One material per seated driver and one shadow proxy per car are not built.
- **Parked cars barely register at game scale.** Tokyo's shop rows stand 3.3–3.6 m from the road's edge, too close
  for a car beside the pavement; they need set-back forecourts (city) or lay-bys outside the driven width (road).
  The planner and its test are ready for both.

The other courses and hours, against the mock-ups:

- **Foliage edges flicker in motion.** Leaf cards are alpha-tested and the world pass has no multisampling; the cure
  is a multisampled world pass with alpha-to-coverage. A few crown cards seen edge-on at Irohazaka `0:0.5` draw as
  dashes.
- **Fallen leaves** strew the road near the car; beyond about 15 m they are sparser than the mock-ups, and the open
  ground between Irohazaka's legs reads brown.
- **Dusk skies** are deeper than they were but still short of the mock-ups' crimson. Kyoto `0:0.5` stays a twilight
  by design.
- **Rain by day.** The deck is held darker, but the road's middle distance still mirrors the bright band low in the
  sky, and Irohazaka's walkway goes near black when wet.
- **Kyoto's canal side** (`0.5:0.453`) has no houses on the right and no planting between the rail and the water.
- **Not built:** entrance steps, door mats and side-wall air conditioners; a kissaten and a tobacco window on the
  Tokyo dawn frontage; box hedges along the pipe rails; moss, ferns and ivy on walls; Nara's and Aizu's verges; gaps
  in the pipe rails at doors (they are visual only).
- **Sun shadows.** Crown shadows keep the last step's pose between redraws of the static map; the penumbra does not
  widen with distance; the street canyon's sky share ignores eaves (tried, not adopted), crowns and side streets. The
  shadows' cost was cut (enclosed car parts no longer cast; 169 → 123 redraws in a dawn drive) but not measured again
  against its 0.3 ms target.
- **Irohazaka's paint.** Second Irohazaka is painted one-way uphill (two lanes, a white dashed line), which is our
  reading of the road since 1965; the 1986 pattern itself is not verified and the mock-ups show a yellow centre line.
  `configure('road', { oneWay: 0 })` puts the two-way paint back. The pixel picture and the driving rules are
  unchanged.

Speed (the numbers are under "Speed" above):

- The merged tip has not been timed on a quiet machine, and with the ladder on the longer drives at Irohazaka and
  Nara miss 60 Hz for a cause not yet separated (the speed, or the ladder's own timer).
- **Parked cars** still cost 7-9 batch draws of about 30 GL calls each where they are in view. Their cull uses the
  previous frame's view, so a car can be missing for one frame after a camera cut.
- **Levers named and not pulled:** a static shadow map that shifts by whole texels and redraws only its uncovered
  edge; fewer nodes in the race cars (1,800 of the 2,600-2,900 nodes walked a frame are the eight coupes, hidden or
  not); one draw for the ground cover's five tuft meshes and one program for fallen and falling leaves; a cache for
  the tree batches' per-frame walk.
- The switch proof builds its worlds dry, so it does not cover rain.

Old pictures:

- Checked against the round's base (`c69e000`) in the final sweep, with the switch proof's pixel chain served from
  both trees: draw calls and triangles equal at arcade 0, Tokyo `0:0.95`, Irohazaka `0:0.3`, Nara `0:0.5`, Aizu
  `0:0.45` and Kyoto `0:0.262`; the rebuilt frames differ in at most 16 pixels. Two leaks were found on the way and
  fixed: every painted townhouse front also built the plain lattice front behind it (an `else` that became the wrong
  `if`'s in CITY's fifth pass; 0.06% of arcade 0's pixels), and the coupe's cabin and brakes had stopped casting sun
  shadows in every picture (91 draws fewer at arcade 0, same frames). `tests/real-picture-old-geometry.test.ts` pins
  every lot of a street through all the districts to the base's geometry in both pictures.
- Arcade 0's pixel and clean worlds fail the switch proof on one count: a rebuilt world's trunk shadows draw 40,840
  triangles against a fresh load's 41,820. The base of round 27 (`c69e000`) fails the same way; no pixel differs.
- At Kyoto `0:0.262` a pixel world built on a page that began in the real picture sometimes differs from a pixel
  page's own in two spots low on the wet pavements (the pixel picture's lamp columns): 0.4% of pixels, 0.02% by more
  than 12 of 255 (356 pixels), which fails the switch proof. It comes and goes between runs of the same code, and a
  second rebuild on that page keeps it. Without the final shadow fix it failed 1 run in 6 (the others within the proof's
  tolerance); with the fix, 5 in 7, before and after the townhouse fix alike. The fix only reads the real picture's batches'
  spheres every frame, so it likely shifts the real race's timing and the cause depends on it; it was not found. The
  worlds' draw counts, triangles and recorded material values are equal, the lamp and shop lists the columns read are
  sorted with a tie-break, and a page that only ever draws the pixel picture matches to the pixel. Players switching
  from real to pixel mid-race at Kyoto could see this; a fresh load cannot.
- Under heavy machine load the switch proof sometimes records a fresh pixel or clean page's frozen frame as 0 draws
  though its image matches; the same proof run on its own passes.
- The old pictures' shaders keep two `smoothstep` calls with reversed edges (`tail-streaks.ts`,
  `period-city/materials.ts`), left because a change would alter their programs.

Code:

- Many tests still pin source or GLSL lines (review 2 #10), and round 27 added more.
- A frame allocates about 330 KB, mostly inside three.
- Three programs use 15 of the 16 texture units: the city's frontage, the asphalt and the cars' line stage.
- `cars.parkedPass 1` (the parked cars' second pass, kept as a measuring switch) can go.

Owner decisions. Open: whether `real` becomes the default picture (it is opt-in; `pixel` stays the default). Taken
in round 27 on the owner's behalf, each to confirm or reverse:

| Decision | To reverse |
|---|---|
| Glass-walled offices over a boutique and showa shops on the Tokyo start lots | no switch |
| Invented shop, tenant and sign names (ホテル 湯の花, 旭光石油 and the rest) | `city.signage 0`, `city.streetKit 0` (build time) |
| Shop-houses on the Tokyo dawn frontage at 1990–2215 m, where the lawns were | no switch |
| Thinner crowds on rainy evenings | `city.crowd 4` |
| Car cells at 360 rows (was 470) | `cars.gridRows 470` |
| Parked cars with invented period marques, on | `cars.parked 0` |
| One-way paint on Second Irohazaka | `road.oneWay 0` |
| Yellow kerbs, lettering and street furniture of the period | `road.periodPaint 0` |
| Pipe rails on the shopping streets | no switch |
| Tokyo's dawn as a sunrise (sun 1.5° up); golden hours with the sun 2° up | `light.keyAim 0` for the golden hours |
| Fallen leaves up to 1.5× life size | `nature.roadLeaves 0` |

`area.option value` is short for `window.__soraReal.configure('area', { option: value })`.
