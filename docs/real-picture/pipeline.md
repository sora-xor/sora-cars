# The real picture: pipeline (rounds 26-27)

The real picture (`?picture=real`) draws a photorealistic world with the cars kept as pixel art on purpose. This
section covers the frame the pipeline builds around every other area's work: `src/game/three/real/pass.ts` and its
modules (`pipeline-glsl.ts` shaders, `fullscreen.ts` targets and triangle, `pass-math.ts` and `scale.ts` tested pure
parts, `car-fallback.ts`, and the contracts other areas use).

## Frame order

| # | Stage | Target | Notes |
|---|---|---|---|
| 0 | Shadow maps | three's | Drawn inside a top-level render through a camera that sees nothing (a 1 x 1 frustum 10,000 km ahead, the main camera's layers), with the cars VISIBLE, so they cast into the world; the world and car passes then reuse them (three keeps light state only inside `render()`, so `shadowMap.render` cannot be called on its own). A light that gives no light (intensity x colour 0: Tokyo's overcast night key) keeps its last map undrawn once it has one (`shadowUnlit`, `skipUnlit`); `castShadow` stays, so no program changes, and the first frame it gives light again draws it before any receiver reads it. |
| 1 | World | RGBA16F + DEPTH24 texture at the largest world `maxWorldPixels` allows (a 4K canvas keeps a ~1080p target), drawn in a scaled viewport from its corner | The scene without the cars (`carLayer.hideForWorld()`), single sample, linear HDR, alpha = 1 - gloss (`gloss.ts`). `realSsrOn` is 1 only during this pass, and so is the ambient occlusion's strength (`real/ao.ts`, round 27: the last frame's estimate, reprojected, on the indirect light only; see below). |
| 2 | Car layer | CARS' `real/car-layer.ts` (picked up by `import.meta.glob`), else `car-fallback.ts` | Unjittered camera, art grid of whole output pixels, premultiplied HDR + coverage, smooth radiance for the trace; GLSL `carLayerAt` / `carLayerDistanceAt` (/ `carLayerRadianceAt`). Preparation calls only the layer's own `prepare`. |
| 3+4 | World anti-aliasing and car composite | output size, one pass | `aa` 1 (default): FXAA-class edge filter on display-referred luma, combined with the upscale from the world viewport, inside the car composite. `aa` 2: temporal upscaling first (Halton jitter, depth reprojection, YCoCg variance clip, Catmull-Rom history; the two output-size histories are allocated on the first temporal frame and stay 1 x 1 otherwise). Then the nearest art cells, depth-tested per output pixel against the world (a rail in front cuts a cell); depth is read where the (jittered) world shows each pixel. |
| 5 | Reflections | output / a whole divisor, at most `ssrRows` (720) rows (½ at 1080p and 1440p, ¼ at 4K) | Trace buffer (two targets, ping-ponged: the second holds the ambient occlusion estimated in the same pass, round 27; the pass runs whenever the reflections or the occlusion are on) (radiance of world + the cars' smooth radiance, nearest car of each texel's output footprint, combined view distance); one ray per wet receiver (perspective-correct march, half the steps on rough films, bisection, a recheck at the refined point; car texels launch none); the ground's slope from ROAD's `soraRealGroundSlope(world, footprint, gloss)` bends the receiver's own depth normal (level within 3.6 degrees); Fresnel (F0 .02) applied once, mixed by the hit's confidence (edge, distance and toward-camera fades; open sky only where the ray leaves over sky) with the miss light: the local street probe (`reflections.ts`, sphere-parallax lookup about the followed car) or else `scene.environment`. The trace stores the car-or-world decision as the distance's sign (negative: a car shows there by CARS's `carLayerInFront`, tested per output pixel against that pixel's world depth); the march reads it (no ray from a car texel; a hit on one is a car hit) and never re-decides it. Car hits are flagged (negative alpha). Then a three-level vertical-only pyramid (H/4, H/16, H/64 of the trace; skipped when `stretch` is 0); the composite takes the receiver's own reflection as a receiver-weighted bilinear of its 2 x 2 trace texels and picks the level from the image-space footprint (film roughness, receiver-to-hit distance, eye distance), so lamps make long columns down a wet road. The composite writes HDR alpha = 1 - the share of the receiver's reflection that mirrors a lit car lens (see the lamp rule below). |
| 6 | Late layer | output size, depth rebuilt from world + cars | Objects on `REAL_LATE_LAYER` (4): rain, spray, sparks. After AA and reflections, so they never ghost or mirror twice. Drawn from a scene of their own (`lateScene`): the outermost objects on the layer (from the scene census, and a full census when the scene gains or loses a child), shown only while they and their ancestors are, held without re-parenting at the world pass's matrices; no lights (none is on that layer), the scene's fog and environment. Preparation still renders the whole scene. |
| 7 | Bloom | six levels from the output / a whole divisor nearest `bloomRows` (540) rows | A down chain only: 13 taps (Karis average and the soft knee `bloomKnee` on the first level, whose taps spread when it skips octaves). No up chain: the output samples the levels bicubically (B-spline, four bilinear taps), a core lobe (levels 0-2) and a wide lobe (3-5, `bloomWide` x the core). Over the pixel cars (in front of the world) only level 0 (`carGlare` 0): a lamp's haze lies on the street around a car, never over its cells. |
| 8 | Output | canvas | The lens's veiling glare (`veil` x the frame's mean light from the smallest bloom level, added evenly and without colour; not over the pixel cars), exposure x white balance (LIGHT's `useRealLight`) x `exposure`, the grade (`REAL_GRADE_GLSL`: `contrast` about mid grey on Rec. 709 luminance, colour ratios kept, and `saturation` about luminance; `realGradeInverse` undoes it exactly for the car layer's export), the chroma toe (below `chromaToe` the darks lose their colour toward black, the cars excepted), one tone map (ACES default; Neutral, AgX), sRGB, film grain (`grain`: a 256 x 256 tile of Gaussian noise blurred to clumps 2-3 px across, the channels 90% shared, fetched at a new offset each frame, strongest in the low mid-tones and nearly absent in black and the highlights; `grainClump` 0: the old per-pixel white noise), vignette. |

The race canvas follows the display up to 4K in the real picture (`real/canvas.ts`); the world stays at about 1080p
(`maxWorldPixels`) and the output-size stages run at display size. A device-pixel-ratio change alone (a window moved
between displays) resizes the backing store (`main.ts`, a re-armed `matchMedia` resolution query); the DPR cap of 2
stays.

## Which picture draws, switching, start-up (Codex review 1 #2, #3, #11, #12)

- Support: `RaceWorld` probes every framebuffer attachment layout the three pictures draw with before it reads the
  picture (`picture-support.ts`: a 4 x 4 target each, `checkFramebufferStatus`). Clean needs RGBA16F colour + depth
  (and its multisampled form); pixel also RGBA32F and the three-attachment cell resolve; real also the RGBA16F depth
  texture and the three-target HDR layout. `graphics.ts racePicture()` draws the chosen picture where it renders, else
  pixel, else clean; with none the race uses the 2D compatibility renderer. `getPixelFinish` and `isRealPicture`
  follow that effective picture (so do the real light rig and rain); `getPicture` keeps the player's choice. Half
  floats only: clean. No float targets: the 2D renderer. The race canvas's `data-drawable-pictures` lists the result.
- Switching: road and city materials, the light rig and the warm-up are built for one picture family, so a Settings
  change between real and not real disposes the canvas's world and builds a fresh one (`getRaceWorld`), as a fresh load
  would; pixel and clean share a world. Round 27 removed the last in-place family switch (`useRoadPicture`'s rail
  half; review 2 #9): a world keeps the family it was built with, and `setCourse` with the same course does nothing.
- Disposal (round 27, review 2 #8): a disposed world disposes its cars (`CarFleet.dispose`: stock, built and finished
  cars once each, a car still loading when it arrives), so they leave `asset-car.ts`'s night registries, and
  `releaseRendererHolds(scene)` (`shader-warmup.ts`) dispatches dispose on every material, geometry, texture and
  instanced mesh of its scene before the renderer goes: three's own dispose listeners on module-level assets kept each
  disposed world's renderer reachable. The objects stay usable; the next renderer uploads and compiles its own.
- The opt-in frame governor (`race-governor.ts`, pixel picture only) lets its steps go on a frame drawn without the
  pixel pass (`leave()`, Codex review 3 #8): back from clean it starts at full quality, as on a new course.
- Start-up: a pixel or clean world never creates the real pass or the real light rig (`RaceWorld.real` and the rig are
  created on first real use).
- Warm-up: `prepare` runs the exact frame with each draw replaced by an asynchronous compile of what that draw can show
  (the meshes, points, lines and sprites on its camera's layers, without the cars, which the car layer prepares), with
  the scene's lights for that camera. Round 27: one hidden hazard tree (`userData.soraWarm`, finished like the first
  street tree in every picture) stands in the scene so its programs compile and its 13.7 MB of textures upload with the
  course; in the real picture no other tree wears its materials, and the first hazard in range stalled the race 53-389
  ms (now 14 ms). `materialTextures` counts a `soraWarm` subtree although it is hidden.
- Start-up (round 27 re-measure, this M1 Ultra, dev server, other leads' servers running): time to a ready race, two
  loads each after a cold one: clean 6.40 / 6.04 / 6.15 s, pixel 6.35 / 6.41 / 6.26 s (cold 8.9 and 8.3 s;
  `output/r27/frame/startup/`). Clean is no slower than pixel now; round 26's +0.9 s against its base was not re-run
  against a pre-26 build (that needs a second build and server).
- Proofs: `scripts/real-picture-switch.mjs` (`mask`: hides the float extensions from `getExtension`; `switch`: a
  switched frame against the destination picture drawn in the same page, `--to rebuild,real,pixel`; `startup`: the old
  pictures' ready time and program/draw counts against another build; `proof`: fresh loads of each picture, each
  switch both ways and a rebuilt world after each). Judge a switched world's pixels against a rebuilt world of the same
  picture (`rebuild`), never against the page's first world: that one's pixel pass carries the live race's ground
  scroll and history (8.67% of the pixel frame at threshold 12 against any newly built pixel world, with no real world
  between; real 6.1%: rain and the grain's phase; clean 0.00%). Two newly built worlds of one picture differ below
  threshold 12 (clean about 5% of pixels by 1 to 2 levels), so the switch is judged there: 0.00%. Draw calls, triangles
  and programs are judged against a fresh load: equal, but for one program fewer in every later world (a fresh page
  compiles the painted plaster's source once before ArchitectureAmbient's bake replaces it). The harness fails by
  itself (exit code 1) on a shader compile or link error in any step, an unlinked program, a draw with one, an undrawn
  mesh (shown, in the camera's layers and frustum, neither drawn nor holding a linked program), and in `proof` on any
  count unequal to the fresh load's or a switched frame unequal to its rebuilt one. Before the frozen draws the chase
  camera's eased envelopes are reset and every LOD shows all its levels (the switches have hysteresis: a fresh page's
  trees keep the live race's levels), and every `proof` page draws the first page's frozen race state (`--raw`,
  `--views` for digging). Review 2 added three checks, each failing on what a switch leaves behind: a chain's picture
  may carry a mood (`pixel@0=real,pixel@1`: night, a real world, then dawn), and every world is also judged against the
  rebuilt world of a page that only ever drew its picture and mood (frame at threshold 12, and the uniform values each
  material's program reads); and every linked program's shader text must be one the fresh load compiles (hashed;
  differing lines and both texts go to `<scene>-sources/`). Tokyo's moat stretch (`--scene tokyo:0:0.25`, `--expect
  pixel=-3,clean=-3`: the live drive leaves three more programs there) caught the moat water bound to the first world's
  road ceilings (fixed); the source check fails on the global fog and sky-view edits a real world leaves in three's
  chunks and libraries (LIGHT's review 2 #4).

## Contracts for the other areas

- Gloss: `decorateRealGloss(material, glsl)` (`real/gloss.ts`): writes `1 - gloss` into the HDR alpha (opaque
  materials) and removes `gloss x realSsrOn` of the material's environment specular, which the reflections replace.
- Ground slope for the reflection rays: `setRealGroundSlope(glsl, uniforms)` (`real/ground-detail.ts`); the GLSL must
  define `vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss)`.
- Light inputs: `useRealLight({ exposure, white, bloom, haze })` (`real/frame.ts`).
- Frame snapshot (read only): `realFrame` (`real/frame.ts`), published by `RaceWorld.draw` just before the pass.
- Late layer: `REAL_LATE_LAYER` (`real/late.ts`).
- Lamp reflections, ONE owner (agreed after m3b): CARS's analytic streak owns a lamp's light on the wet film (its shape,
  its break-up, its clamp); the trace mirrors the body and the world with the lens at its finished colour
  (`cars.lampReflect` 0), and a traced car cell eases off above `lensKnee` toward `lensCeiling` (hue kept). The HDR
  frame's alpha after the reflections still holds 1 - the receiver's lit-lens share (a car cell with red above
  `lampRadiance` and 4x its green and blue), for a streak blended `src x DST_ALPHA + dst` (`cars.streakAlpha` 1); it
  must stay unused while `lampReflect` is 0, since the finished lens colour passes that test. Evidence:
  `output/r26/pipeline/sheets/g2-band.png` (the m3b band is the streak: ssr 0 keeps it, streaks 0 removes it).
- Grade inverse: `realGradeInverse` in `REAL_GRADE_GLSL`, for layers that must land on finished colours (the cars).
- Local street probe: `useRealLocalProbe` / `realLocalProbe` (`real/frame.ts`), registered by `reflections.ts`.
- Static against moving sun-shadow casters (`real/shadows.ts`), one light (LIGHT's key light, no new shadow-casting
  light): `markStaticShadowLight(light)` caches its static casters, `markStaticCaster(object)` marks scenery that never
  moves (it keeps its own layers and adds `REAL_STATIC_CASTER_LAYER`, 5; `castShadow` as before). The static casters
  are drawn into a cached depth map only when the light's shadow frame changes (the light's or its target's position,
  the shadow camera's box, the map size), when the static casters shown change (added, removed, shown, hidden, cast
  turned off, an instanced batch's count) or when the owner sets `light.shadow.needsUpdate` (scenery changed in place).
  Every frame the light's own map takes the moving casters (the static ones held back) and the cached depth is merged
  in (one fullscreen depth pass, nearer wins); the materials sample the one map as before. The cache pays only if the
  frame moves in steps: today's per-texel snap (`snapShadowTarget`) moves it every frame the car moves, so the owner
  must snap the light and its target coarsely (whole texels in a coarse grid, the along-light distance too) with a
  shadow box wide enough for the car's travel within a step. Other casting lights draw everything every frame; point
  lights are never cached.
- Car layer: `CarLayerModule` (`real/car-contract.ts`). Its `carLayerInFront` / `carLayerFrontDepth` are the one
  car-or-world test of the composite, bloom, trace and late layer (Codex review 1 #8).

## Options (`window.__soraReal.configure('pipeline', {...})`)

See `pipelineOptions` in `real/pass.ts`: `scale` (0 = dynamic: the default for players; automated browsers get 1),
`maxWorldPixels`, `aa`, `feedback`, `ssr`, `ssrRows`, `bloomRows`, `ssrSteps`, `ssrDistance`, `stretch`, `gatherRough`, `gatherSharp`, `bloom`, `carGlare`,
`bloomWide`, `bloomKnee`, `cars`, `tone`, `exposure`, `contrast`, `saturation`, `veil`, `chromaToe`, `probe`, `carRadiance`, `grain`,
`grainClump`, `vignette`, `halation`, `dither`, and `debug` (1 gloss, 2 reflections alone, 3 ray results: green hit, blue a lit car lens, red miss; 4 ownership: red lamp share, green gloss; 5 the ambient occlusion, white open), `lampRadiance`,
the ambient occlusion's `ao` (strength, 0 off), `aoRadius` (m), `aoIntensity`, `aoBias` (m per m of distance), `aoBlend` (the new estimate's share
of the running blend) and `aoMaxPixels` (widest reach, trace texels),
`lensKnee` / `lensCeiling` (a traced car cell's light, hue kept), and the CPU switches: `probeEvery` (2: the local
probe renders a face every second frame in the real picture), `shadowCasters` (1: the shadow maps from the cached
shadow-casting lights inside an empty render; 0 walks the whole world for a camera that sees nothing, for A/B) and
`skipUnlit` (1: a light that gives no light keeps its last shadow map; 0 draws it every frame, for A/B) and `lateScene`
(1: the late layer from its own scene; 0 walks the whole world on that layer, for A/B).

## Frame budget and slow GPUs (the quality ladder)

Players get `scale: 0`: the controller in `real/scale.ts` walks `QUALITY_LADDER` against a 16.7 ms budget (60 Hz),
reading the whole WebGL frame's `EXT_disjoint_timer_query_webgl2` GPU time when the browser has it (Chrome, Firefox:
from `RaceWorld.draw`'s `real.beginFrame()`, after the frame's CPU placement work and before its first draw (the local
probe, then the sky, world, cars and post), to the pass's last draw; Codex review 1 #4, review 2 #12; a lost
context drops the timer until the restored one, frame intervals meanwhile, review 2 #6), frame intervals otherwise
(Safari). The ladder's job is holding a 60 Hz frame: 8 ms is the
full-quality design target on the M4 Max, not a downshift threshold, so the thresholds below stay. Automated browsers (`navigator.webdriver`: captures, the perf harness) keep `scale: 1`.

| Rung (`controller.index`) | World scale (linear, within the 1080p cap) | Reflection steps | Parked cars (CARS), half the leaves (NATURE) | Ambient occlusion | Soaked film's pockets (ROAD) | Modelled cost |
|---|---|---|---|---|---|---|
| 0 | 1.0 | 28 | on | on | on | 1.00 |
| 1 | 1.0 | 28 | off | on | on | 0.95 |
| 2 | 1.0 | 28 | off | off | off | 0.88 |
| 3 | 0.9 | 28 | off | off | off | 0.77 |
| 4 | 0.8 | 24 | off | off | off | 0.66 |
| 5 | 0.7 | 20 | off | off | off | 0.56 |
| 6 | 0.6 | 16 | off | off | off | 0.47 |
| 7 | 0.5 | 12 | off | off | off | 0.40 |
| 8 | 0.5 | reflections off | off | off | off | 0.31 |

- What drops first (round 27 sixth pass): the CPU losses, since the frames on the M1 Ultra are bound by the CPU: the
  parked cars (`parked: false`, parked-spots.ts setParkedRung) and half the leaves (`leaves: false`; NATURE reads
  `realQualityRung.current`, scale.ts, which the pass sets each frame; until it moves them they halve with the pockets on
  rung 2). Then the two small GPU effects at full scale: the ambient occlusion and ROAD's soaked-film pockets (road-glsl.ts,
  ground-detail.ts setRealGroundRung). Then the world's resolution (the world pass, its anti-aliasing input and its
  depth), 10% linear per rung; from rung 4 also the reflection march's steps; last the reflections themselves (the
  materials then keep their environment specular). The car layer, the reflection trace, bloom and the output stay at
  their output-anchored sizes: the pixel cars and the HUD never change resolution. scale.ts says what each rung drops.
- Down: after 12 frames whose smoothed GPU time (or frame interval) exceeds 16.7 ms, one rung at once; then it waits 12
  frames (the old rung's queued work) before judging again.
- An ineffective step goes back (sixth pass): when the controller would step down again, it first judges its last step.
  If the mean cost of the frames over budget fell by less than half what the rungs' modelled costs predicted, the step
  is undone and the rung above held for 600 frames, then tried again, the hold doubling each time up to 3600. Steps
  predicted to save under 6% (rung 1: CPU savings that a GPU timer cannot see) are never judged. A frame bound by the CPU
  stops on rung 1 instead of walking to half resolution (Irohazaka 0.3, below).
- Up (GPU timer): after 120 consecutive frames whose cost predicted one rung up (measured cost x the rungs' modelled
  ratio) stays under 82% of the budget (13.7 ms). Up (frame intervals): after 120 frames on budget it probes one rung
  up; a probe that drops frames goes back and doubles the wait before the next.
- The model (`rungCost`: 60% of the frame scales with world pixels, 15% with reflection steps, the occlusion 4%, the
  pockets 3%, the parked cars 3% and half the leaves 2%) is a little optimistic:
  on the merged tree at 1080p world 75% saved 1.83 ms of 8.7 ms (about 48% of the frame scales with world pixels), so a
  frame far over budget may take two steps where one was predicted.
- On an M4 Max the 1080p frame is about 8.2-10.5 ms GPU at night in the rain (tokyo:0:0.95, the null floor's medians on
  the final tree 010a6c67, a loaded machine): the ladder stays on rung 1 unless the GPU is shared. It is for slower GPUs
  and Retina-size canvases.

### Stage costs (round 26 final)

Paired savings with each stage off, ms GPU, 1080p, tokyo:0:0.95, rain 1 (each run 80 pairs; [95% bootstrap]; load
average 10-32, so read the intervals, not the medians' second digit). The e35f5b06 columns are the same harness on that
tree (before B2's grade and veil, the clumped grain, the late scene and the car tiles).

| Stage off | final 010a6c67 | e35f5b06 |
|---|---|---|
| post (aa, reflections, bloom, grain, vignette) | 0.99 [0.52, 1.50]; 1.42 [0.59, 1.94] | 1.07 [0.72, 1.35]; 0.95 [0.67, 1.14] |
| reflections | 0.86 [0.50, 1.40]; 1.06 [-0.08, 1.80] | 0.64 [0.28, 0.97]; 0.83 [0.58, 1.09] |
| bloom (with B2's veil, which reads it) | 0.46 [0.20, 0.90]; 0.19 [-0.78, 1.32] | 0.12 [-0.13, 0.48]; 0.20 [0.05, 0.35] |
| world edge filter (aa) | -0.09 [-0.32, 0.36]; -0.38 [-0.81, 0.48] | 0.05 [-0.37, 0.20]; 0.12 [-0.23, 0.32] |
| car layer (CARS) | 3.95, 4.09, 4.12, 4.57 (one run 5.46) | 3.19, 3.68, 3.93, 3.93 |
| world at 75% linear | 2.22 [1.42, 2.75]; 3.00 [1.92, 3.34] | 1.95 [1.60, 2.21]; 1.63 [1.41, 2.02] |

Inside the output pass nothing is measurable on its own (final tree, one run): grain and vignette 0.23 [-0.17, 0.59],
the clumped grain 0.21 [-0.37, 0.39], veil and chroma toe 0.31 [-0.09, 0.62], the ratio-keeping grade 0.03 [-0.34,
0.58], the late scene's own pass -0.03 [-0.36, 0.51]. Post did not measurably grow since e35f5b06 (the reflections and
bloom by about 0.2-0.3 ms each at most, inside the intervals). The car layer is the largest stage: drawing the cars
and people into its cells is about 1.0 of it (0.94 / 1.01 / 1.03; e35f5b06 1.48 / 1.35), their lights 0.64 [0.35,
0.94]; the other 3 ms are the layer's stages and the pipeline's reads of it, whatever it draws. A static sun map drawn
again costs 3.38 [2.57, 4.56] ms at tokyo:1:0.9 and 1.56 [0.74, 2.72] at irohazaka-1986:0:0.5 (the frames where it is
due). At 1440p the real frame's null medians are 9.1-9.3 ms (post 1.67, reflections 1.37, car layer 4.71; world 75%
saves nothing there, the 1080p world cap already holds it), the pixel picture's 15.0-16.4 ms. Moving night replay at
100 km/h (tokyo:0:0.25 to 0.35, 1515 frames): GPU median 9.93, p95 17.57, 5.9% over 16.7 ms, CPU median 4.40 (load
15). Evidence: `output/r26/pipeline/final5/perf/`.

## CPU

The CPU is the pacing risk once the GPU fits: `--cpu real,pixel` with `--drive` times every phase of the frame in the
page (performance.now around the world's methods, its sub-objects', each kind of render and the 2D hand-off), first in
the game's own frame (`advanceTime`: the game step, HUD) and then in the moving replay, with sampled self time;
`--cpuBefore` / `--cpuAfter` run each drive under two conditions; `--matrices` is the rigid-subtree census. Moving
replay at 1080p (pipe-cpu-h, before the cuts): real 11.3 ms median / 15.0 p95, pixel 10.0 / 16.1 in the same run;
the local probe 2.9, scene matrices 1.3, world pass 1.9, shadow pass 1.7 (0.9 of it the shadow maps), the car layer
about 1.5, late layer 0.3, all fullscreen passes 0.4, the 2D hand-off 0.04. Cuts in: probe face every second frame
(real picture), shadow maps without the walk, the instanced batches as rigid scenery (`RaceWorld.rigidBatches`).

Round 27 (the night drive's tail, `output/r27/frame/tail/`): on this shared GPU the timer is not a pacing measure, so
the tail was attributed on the CPU side, per frame, with GL upload and compile wrappers, traversal stacks and sampled
allocations. Found and removed: the hazard tree's mid-race compile and texture upload (above), and the real pass's
whole-scene walks (2.0-3.4 ms each: the shadow lights' and casters' scan every 120 frames, the late roots' every two
seconds). `real/scene-census.ts` replaces them: one walk of the scene shared by the shadow lights, the static casters
and the late roots, spread over frames (at least 512 objects or 1/90 of the last walk's count a frame; a new scene, a
newly static light, a new top-level child or preparation walk it whole at once), its lists swapped in place with no
allocation. Left for their owners: CARS's `car-layer.ts` hide plan and LIGHT's `light-casters.ts`
`StaticShadowCasters.mark` still walk the whole scene (11 times each in a 1500-frame drive; a frame with two reaches
11-14 ms of CPU), and about 280 KB a frame is allocated, most of it three's uniform setters boxing numbers, then
CITY's period-city geometry (44 KB), `detail-levels.ts levelForView` (8 KB), `tree-batch.ts` (7.8 KB), `people.ts` (7 KB),
`world.ts` poses, LIGHT's mood mix and the car layer's finish. The second pass (below) moved both walks onto the census.

## Final grade additions (round 27)

- Halation (`halation`, 3): the 1/4 and 1/8 bloom levels the core glare reads anyway, again in the emulsion's red (linear
  1, .3, .12) at that share of the core's strength, scaled by the glare's spread (0 over the pixel cars): a warm rim
  about lamps and bright signs at night; by day nothing visible. No new lookups; paired GPU at the hero -0.30 [-1.50,
  1.43] ms (no measurable cost).
- Dither (`dither`, 1): a triangular dither of one 8-bit step after the curve, new each frame. The grain fades to nothing
  in black, so a dry night sky still quantized in rings (longest flat run in the sky 14 -> 9 px).
- The grain (both kinds) and the dither leave the pixel cars' cells alone, as the veil and the chroma toe do: their
  finished colours stay exact.
- Sheets: `output/r27/frame/grade/` (`sheet-hero.png`, `sheet-hero-crop.png`: before, halation 2, halation 4).

## Car sun shadows (round 27, item 4)

The cars are the only moving casters at dawn and by day (Tokyo's night key gives no light, so its map is kept). At
Tokyo dawn they drew 238 shadow draws and 385k triangles: tyres 85k, interior plastic 57k, trim 43k, rims 41k, interior
40k. The coupe's cabin and brakes (`ENCLOSED_SHADOW` in `asset-car.ts`) lie inside the body's and wheels' own shadow:
they keep receiving it but cast none (the period bodies' interiors already cast none): 147 draws, 228k triangles, frames
unchanged beyond frame-to-frame noise. On this M1 Ultra with other leads' GPU work the paired saving is not resolvable
(-0.02 [-0.46, 0.27] ms; every car shadow off -0.05 [-0.33, 0.34]): the round-26 0.7-0.9 ms is the static map's
redraws in a drive more than the cars. The shadow map's texel is 6.8 cm (104 m over 1536), so a car's footprint is
the same 62 x 24 texels at any distance: a distance LOD buys nothing; a coarser shadow index for the tyres and rims
(CARS's `shadow-indices.bin`) is the next step.

## Ambient occlusion (round 27)

`real/ao.ts`. The world's sky and ambient light (three's `reflectedLight.indirectDiffuse`, the clearcoat's and sheen's
indirect light, the environment's specular through three's `computeSpecularOcclusion`) loses what nearby geometry hides:
walls meeting pavements, eaves and canopies over walls, window reveals, crowns over trunks, a kerb's foot. Never the
sun's or a lamp's light (direct light is untouched), so a lamp-lit wet road at night keeps its light.

- Estimate: inside the reflection trace pass (no pass of its own: round 26 measured a fixed 2.4-3.0 ms for three
  added passes on ANGLE Metal, see `refs/archive/r26-pipeline-ao-attempt`). Each trace texel (half the output at 1080p)
  takes 6 samples of the scalable ambient obscurance estimator (McGuire et al. 2012) on a spiral about its depth normal,
  `aoRadius` metres wide (at most `aoMaxPixels` trace texels), turned per texel (interleaved gradient noise) and per
  frame; the world depth is read at whole texels (a half-size texel's centre falls between two world texels, and a
  nearest lookup there drew rows of false occlusion on flat ground). It blends with the other target's estimate
  reprojected by the camera (`aoBlend` 0.2 the new share; a texel whose stored distance disagrees starts afresh) and
  writes occlusion and view distance into the trace's second target.
- Use: the next frame's world pass, in every opaque lit built-in program (three's `aomap` chunks are patched while a real
  pass lives, counted by `holdRealAo`, as LIGHT patches fog and light; the pixel and clean pictures compile three's
  stock chunks). A depth-aware bilinear lookup of the map at the fragment's place in the map's frame; strength 0 outside
  the world pass (probe, car layer, shadow maps). The uniforms are shared through `ShaderLib` (each value clones to
  itself); the map is a `THREE.ExternalTexture` around the trace target's GL texture, because three will not clone a
  render target's texture. One frame late is invisible: the world pass holds no cars, so its depth moves only with the
  camera. The cars are not occluders here (CARS's contact shadows and the baked AE86 visibility on the road do that).
- Texture units: a material whose fragment stage already binds 16 textures (ANGLE's limit) defines `SORA_NO_REAL_AO`;
  the real road needed none of that: its scanned metalness map is dropped (its metalness is 0 and real/road.ts sets
  the metalness itself), which frees the unit.
- Cost (paired, 1080p, ao off against on): tokyo:0:0.95 rain 1 0.19 [-0.06, 0.40] (250 pairs; another run 0.36 [-0.19,
  0.76]); nara-1986:0:0.5 0.21 [-0.45, 0.65]. Frame throughput with vsync off: no change (the frame is CPU bound on the
  M1 Ultra). The ladder drops it first.
- Evidence: `output/r27/frame/ao/` (`v2/` night and day, `v3/` radius sheets, `strip/` motion, `perf/`).

## Second pass (round 27): frame time and stability in motion

- Whole-scene walks: `censusOf(scene)` publishes each real pass's census, which also keeps every light, the car layer's
  inhabitants (`userData.pixelInhabitant`) and the casting or instanced meshes, and counts the walks begun. CARS's
  `hidePlan` takes them from it (no walk; the same plan in the same order, checked live at Tokyo dawn and night: 15
  lights, 1 inhabitant group, 460 hidden); LIGHT's `StaticShadowCasters.mark` marks from `casterMeshes` once a walk begun
  after the change has completed (a streamed chunk casts through the moving map for that second or so, as before it was
  marked). The census writes its lists and stack by index and trims them once a walk completes: emptying an array with
  `length = 0` drops its store, so every walk had grown them again.
- The static sun map by day: a 100 km/h dawn drive redrew it on 169 of 1500 frames, 106 for the light's frame stepping
  (LIGHT's snapped key, about every 6.6 m) and 63 for the casters' signature alone: world.ts's rails, posts and lamps
  rewritten every few metres (the instances near the car unchanged) and far chunks shown, hidden or added.
  `createBoxedSignature` (shadows.ts) counts only casters whose world bounding sphere reaches the light's box, and an
  instanced batch by its instances inside the box, order-free; on the merged frame 123 redraws remain (106 frame steps,
  17 for changes inside the box: held trees refilled, a chunk arriving). Membership and shares are kept per caster, so a
  frame reads four numbers a caster and allocates nothing. The rest is LIGHT's step: a static cache drawn over a wider
  box than the moving map and merged at a whole-texel offset would cut the frame-step redraws (a 2048 cache for the 1536
  map: about 2.6 times fewer) at the price of a larger redraw.
- The moving map at dawn is the cars: 147 draws (8 coupes, about 18 each) and 228k triangles, about 0.45-0.5 ms of CPU a
  frame. Tyres are 85k of the triangles: their baked shadow index is 3,052 triangles a tyre against their coarsest
  detail level's 2,170 (2.3 cm error, under the 6.8 cm texel), a 29% cut as a draw-range swap in asset-car.ts's
  `onBeforeShadow`; the rims' baked index (1,452) is already below any level. Draws, not triangles, are the cost: a
  per-car merged shadow proxy (CARS) is the larger step. ROAD's pedestrian pipe rails are not static casters yet (2
  draws a frame).
- The car layer's fixed cost is CPU: at the hero night it renders 105 draws for two coupes and their drivers (0.83 ms:
  0.18 before the first draw, 5 µs inside each draw, 1.2 µs around it) and its stages and hooks 0.2 ms. Inside its pass
  set-up nothing identity-preserving is left: program-sorted order is bit-identical but saves no CPU (useProgram 65 ->
  36), its stages already draw only the cars' tiles, scissor and MSAA cost no measurable time in a tight loop, and a
  race always has a car on screen. The coupe's two-sided transparent lamp covers draw twice with a program lookup each
  (10 draws, 90 µs: 9 µs each against 5); drawing them in one pass changes 3,174 output values, so it is an art choice for
  CARS, as is merging each seated driver's seven materials (14 draws) and the trim parts.
- Allocation per frame at the hero night (sampled over a 140 m drive): the frame's own share 15 KB -> 1.7 KB (census
  4.8, `levelForView`'s iterator 8.1, the shadow frame key and the published lamps 1.3); the whole frame 337 -> 330 KB,
  most of it three's uniform setters boxing numbers (about 90 KB) and its program lookups (22 KB).
- Stability (`output/r27/frame/strip/`, 12-frame strips at 0.46 m a frame and still-camera strips): window grids, guard
  rails, lane paint, far wet road, halation and the area behind the cars are steady; the still-camera strips change
  only where rain, people, signs and foliage move. Infrastructure's 2.4 cm cable tubes broke into crawling dashes past
  about 25 m (no MSAA in the world target; the edge filter cannot join samples never drawn): `real/thin-wires.ts` grows
  them in the vertex shader until their narrowest width is 1.2 world pixels (`sheet-wires-iroha*.png`). Crown shadows
  on the world under the golden sun are the same with AO off and with the static cache off (`speckle/`): the cars'
  blotches are the car layer's.

## Third pass (round 27): a switched world is a fresh one, and nothing compiles mid-race

- Reset parity. A world rebuilt mid-race (a picture switch, a restart) drew 343 calls at irohazaka-1986:0:0.3 where a
  fresh load drew 394. The fresh page had come from the start and seeked: the census-driven static marks (second pass)
  waited for a census walk, so the chunks streamed in at the seek drew through the moving map for ~40 frames. A reset in
  world.ts (`player.p` jumped, or `lastProgress` unset) now asks the census for a whole walk on the next frame
  (`requestWhole`), and LIGHT's `StaticShadowCasters` and CARS's `hidePlan` act on it at once; on a streamed change
  they still wait one walk. Fresh and rebuilt now draw 353 and 353 calls, with the same triangles and programs.
- The census's counters: `begun` counts walks begun, `walks` is the `begun` number of the last walk completed. A reader
  that read `begun` at a change holds a walk begun after it once `walks > begun-then`; a walk dropped by a whole walk
  (`full()`) delays no reader (review 1: `walks++` let each dropped walk cost the readers one more).
- The pass's frame counter (the AO's turn, the jitter, the grain, the dither) restarts in `resetHistory`: the AO turned
  by a history-dependent frame put 9.7% of crown pixels more than 12 levels apart between a fresh and a rebuilt world
  (0.04% with AO off); now 0.03%.
- The static casters held back from a static light's own map are saved and restored by `holdBackStaticCasters` /
  `restoreStaticCasters` (shadows.ts), the restore in reverse order: an object listed twice keeps casting (review 2).
- The switch proof (`scripts/real-picture-switch.mjs`): uniform values no draw reads are not judged (`rcWallLamps` slots
  its shader skips at `w == 0`, `farPixels` while no object of the material was drawn: it is refitted before each
  draw); programs are judged by key, not count (a rebuilt or switched world must hold no program its fresh load does
  not; the fresh load's extras are its history: the period city keeps the chunks it built at the course's start, so
  Irohazaka's fresh page holds 8 town materials' programs and an awning's shadow program a world rebuilt at 0.3 never
  builds); `arcade<0-2>` scenes run a practice race.
- Nothing compiles mid-race (a lap per course in real, dry and rain, programs logged inside draws after GO): 28 before,
  0 after. The real pass draws its shadow maps inside a render of an empty scene, so three builds them with no lights
  and `shadowMapEnabled` off; the warm-up compiled its shadow stand-ins against the race scene's lights, programs the
  real shadow pass never used. `compileFor(..., { lights: false })` compiles them in that state (the course warm-up's
  and a streamed chunk's, in the real picture). Every parked car kind present waits hidden in the scene from the start
  (Kyoto's first saloon), and one hazard sign joins the warm hazard tree (its plaster foot, which nothing else wears).
- Texture units (`programsNearUnitLimit`, reported in development after each course warm-up): the real asphalt's program
  samples 16 textures with the AO (the fragment stage's limit, the WebGL 2 minimum, so it links on every WebGL 2 GPU,
  but nothing more fits), "SORA concrete frontage and rear soil" 15, the pixel-art car lines 15. One shadowed light in
  every mood.
- A BatchedMesh let go of a disposed world's renderer stays drawable: its matrices, indirect and colour textures are
  released, not disposed (`releaseRendererHolds`; three 0.186's `BatchedMesh.dispose()` nulls them).
- Switch proof on the merged tree (`output/r27/frame/p3/proof2/`, `proof3/`): Tokyo 0.95, Irohazaka 0.3, Nara 0.5,
  Aizu 0.45 and Kyoto 0.262 pass. Arcade 0 passes in real; its pixel and clean rebuilt worlds draw one tree trunk fewer
  in the shadow map than their fresh loads (980 triangles in `Shadow instances: BezierCurve002_2`; the same calls,
  frames equal to the switched worlds), so the old pictures' tree shadow selection keeps some history there.
- Soak (`output/r27/frame/p3/soak/`, a headless page per course): load, race, real → pixel → clean → real three times
  mid-race, restart, three round trips to another course. No GL error, console error or warning; listeners, intervals
  and timeouts back to their first counts (a pixel or clean world adds its own context-loss pair while it draws);
  geometries, textures and programs equal on every return to a course (Irohazaka 453 / 260 / 220 three times) and
  per picture across the cycles; the heap flat after the first trip. A clean world reached from pixel keeps the pixel
  pass's programs and the materials' pixel variants (clean 335-363 programs against a fresh clean load's ~157): three
  releases a material's programs only when it is disposed; bounded, not growing.

## Fourth pass (round 27): three traces

- A difference the old pictures already had: arcade 0's pixel and clean worlds rebuilt mid-race draw one tree trunk
  fewer in the shadow map than a fresh load (`Shadow instances: BezierCurve002_2`, 41820 → 40840 triangles, the same 2
  calls; tree-batch.ts `TreeBatch.update`). Base c69e000 shows the same 980 triangles in the same mesh, in pixel and
  in clean (`output/r27/frame/p4/base-arcade/`). It is not from this round, and the old-picture code stays as it is.
  The base build also failed 20 more checks there: tree_small_02's programs kept from the other family after a
  switch. This round fixed those; the merged tree has only the 10 trunk checks (`p4/merged-arcade/`). The base's and
  the merged tree's rebuilt pixel frames are equal (0 pixels differ). The merged pixel frame draws 156,604 fewer
  shadow-depth triangles than base: the detailed coupe's interior, brakes and steering wheel no longer cast.
- LIGHT's re-arm in `StaticShadowCasters.update` (light-casters.ts, `waitingFor = counted && again ? census.begun :
  -1`) keeps the reset contract:
  - A reset (`wholeWanted`) still marks at once from a whole walk.
  - A reset clears both the wait and a queued re-arm.
  - A streamed change waits one walk.
  - A change that arrives during a wait is marked after one more walk, begun after the first marks. That walk can
    start later than the second change, so the marks may come one walk later than needed, never earlier.
  - Pinned in real-picture-reset-parity.test.ts. That test fails if a reset keeps the re-arm.
- The hero's pale left pavement (tokyo:0:0.95 in rain). It comes from the kerb cover itself, not from this pass.
  - Light measured from the world HDR target, on the cover's own pixels:
    - about 70% is direct diffuse: the five shop spots aimed at the pavement and the street lamps, through
      street-pools.ts's physical gather;
    - about 30% is world-GI shop spill and fill;
    - 3-6% is direct specular.
  - Its wet albedo is 0.054, three times the soaked asphalt's 0.018. The spill's albedo floor (0.06,
    infrastructure.ts) holds the spill against any wet darkening.
  - The pixel picture's wet-paving pool dim (road-finish.ts) would cut it, but it is off in real with the road finish
    (world.ts `useRoadPicture`).
  - These do not write it:
    - the reflection composite (its rays on the band hit, debug 3, and the band stays pale with SSR off);
    - AO;
    - fog and mist;
    - exposure.
  - These add little: CITY's pools (2%), lamp cones (8%) and bloom.
  - Routed to ROAD. Sheets: `output/r27/frame/p4/sheet-1a-band-suspects.png`, `sheet-1b-band-terms.png`,
    `sheet-1c-band-fix.png`.
- The dashed line at Irohazaka 0.5 (second pass):
  - It belongs to the flora, not the cables: with the trees hidden the sky there is clean.
  - On the merged tree the new maple crown covers that spot.
  - With the crowns hidden, the bark's twig tips break into dashes: cylinders thinner than a pixel, in a world target
    with no MSAA, the same as the cables were.
  - A few still show past the crowns at the frame's top left (`p4/sheet-2a-iroha-dash-place.png`,
    `sheet-2b-iroha-twigs.png`). Routed to NATURE (real/nature-trees.ts).

## Fifth pass (round 27): the final sweep and the timing

- The switch proof's two new failures were a fresh page's history, not objects missing from rebuilt worlds:
  - Irohazaka 0:0.3, 1 call and 12 triangles: the real sky's cloud-drift redraw, one strip of its hidden cube ('Real
    sky cube', a box). The freeze set off a sky rebuild on the fresh page (generation 7, 0.18 s before the measured
    frame) and the whole-cube redraw after it was 10 of 12 strips in; a new world's sky draws once and idles under the
    frozen clock. The proof now starts every world's sky over (`RealSky`'s restored-context path: drawn whole at the
    next frame, then idle). Irohazaka's fresh-page pixel gap fell from 33.7% to 12.2% of pixels with it.
  - Arcade 0 in real, 6 triangles: one kerb weed. The ground cover lays its tufts again only once the camera has
    moved 1.5 m (nature-ground.ts `RELAY`); the fresh page's were faded for the camera before the envelopes' reset
    moved it. The proof clears its last relay place in every world.
  - Tokyo 1:0.6's 11,304 triangles (LIGHT's run) did not show on the final tree, but its mechanism is real: the pond
    edges (nature-pond.ts `PondEdges.update` / `waterTriangles`, lines 207 and 251) plant from every water mesh
    under the city's group, the hidden chunks the city keeps for the next lap included (period-city `RETAINED_CHUNKS`;
    a fresh page holds the course start's 10), and draw as one instanced mesh. On the final tree those hold one water
    mesh of 4 triangles that plants nothing. `traverseVisible` in both would plant what a rebuilt world plants (and the
    reeds of a streamed chunk would appear with its water). Routed to NATURE.
  - Kyoto 0.262, the pixel picture: worlds that drew 25 and 26 frames before the freeze put 0.02% of pixels (the wet
    road's reflection streaks) more than 12 apart; the pre-change script fails the same way on the final tree. Proofs
    now draw 60 frames in every world before the frozen ones (`--frames`, worlds are ready after 7 to 34 here); Kyoto
    passes with it.
- Nothing compiles mid-race on the final tree (8370e85, parked cars on as shipped): a dry and a rain lap on Tokyo,
  Irohazaka, Nara, Aizu, Kyoto and arcade 0, no program built inside a draw after GO, no GL or console error or
  warning (`output/r27/frame/p5/compile/`). Nara's and Kyoto's program counts grow by 2 and 1 through the streamed
  chunks' warm-up (compiled before the chunk shows, outside any draw).
- Texture units: no program at 16 on any course. At 15: CITY's "SORA concrete frontage and rear soil" (not at
  Irohazaka or the arcade), the asphalt (ROAD dropped its aoMap) and the pixel-art car lines.
- Soak (Tokyo in real, three round trips to pixel and clean, one course change to Irohazaka and back): no GL or console
  error or warning, one canvas, two intervals, no timeouts; real worlds hold 217-221 programs and 245 textures, the heap
  350-392 MB in real (`output/r27/frame/p5/soak/`).

### Timing on the M1 Ultra (2026-12-10, tip 8370e85 + this pass, base c69e000)

Apple M1 Ultra, Chrome with ANGLE Metal, 1920x1080, the governor off (scale 1) unless said; load average 2-5, nothing
else of ours running (`output/r27/frame/p5/timing/`, `throughput/`, `move/`, `attr/`, `x10/`, `ladder-*`).

**Read the GPU timer as a span, not as GPU work.** On this machine ANGLE Metal's TIME_ELAPSED is not the GPU's busy
time:
- Frames drawn back to back (no vsync wait, a readPixels round trip before and after) finish every 5.9 ms at
  Kyoto. The timer reads 23.5 ms for the same frames.
- Ten 4x4 clear passes inserted before the world's main render read +7.4 ms on the timer, at the hero and at Kyoto
  alike. The frame intervals do not move (16.7 ms p50; 0.3% of intervals over 20 ms against 1.3% shipped), and the
  back-to-back frame time grows 0.26 ms. The same ten passes after the frame read +0.2-0.7 ms on the timer.
- Paired toggles (a b b a per frame) carry ±1-5 ms of noise from it, except at Aizu and Kyoto (±0.4 ms).

So the frame's real cost here is the **unthrottled frame time**: frames drawn back to back. Its wall time per frame is
the slowest of the page's CPU, the GPU process and the GPU. It is measured standing, and moving at 100 km/h over the
same 55 m stretch, warm. The **frame intervals** of the paced drive say whether 60 Hz holds. The quality ladder now
ignores a timer reading longer than its frame's interval (below).

**Render passes per frame** (target binds with a draw, clear or blit; 12 frames at 100 km/h):

| Scene | tip | base |
|---|---|---|
| tokyo:0:0.95 / 0:0.25 rain (night) | 28.25 / 28.25 | 28.25 / 28.25 |
| tokyo:1:0.3 (dawn) | 30.4 | 29.3 |
| irohazaka 0.3 / 0.45 | 30.3 / 30.4 | 29.3 / 29.5 |
| nara 0.5 | 30.25 | 29.25 |
| aizu 0.45 / kyoto 0.262 | 29.25 / 29.25 | 28.25 / 28.25 |

- At the hero, 28 passes per frame:
  - the world (one pass, about 183 draws);
  - CARS' pixel-art chain at 640x360, 13 passes: the car scene, its MSAA resolve blit, cell resolve, normals, car ids,
    car mask, OKLab grade, car tone (8x1), car paint, image, car lines, finish light and the real car layer export;
  - the composed HDR;
  - the reflection trace with AO;
  - the reflection march and its 3 stretch levels;
  - the lit HDR (the reflection composite and the late layer, one pass);
  - 6 bloom levels;
  - the canvas.
- By day, add the sun's shadow map (1.0-1.2 per frame) and LIGHT's sky cube strips (1.0 per frame, the cloud drift's
  redraw; base had none).
- The probe faces add about 0.25 per frame. No pass is clear-only; no readPixels, mipmap or copy runs per frame.
- Base drew the pixel-art chain at 960x540.
- Merging passes is not a lever here. A pass costs about 0.02-0.03 ms of real frame time (the ten-pass test).
  Removing the 3 stretch levels or the 6 bloom levels saves 0.23 / -0.07 and 0.35 / 0.05 ms at Aizu / Kyoto (paired,
  timer, ±0.4 ms).
- CARS' 0.35 ms a pass is the timer's span: it shows when passes are inserted mid-frame, not as GPU work.
- Candidates if a slower GPU ever pays per pass:
  - CARS: normals and car ids both read only the cell resolve, so they could be one two-target pass
    (pixel-art/stages.ts:364, cars.ts:2079).
  - FRAME: the last two stretch levels (960x34, 960x9) and the three smallest bloom levels (120x68 and under) could be
    drawn from their parents into one atlas pass each.

**The table.** The timer columns and intervals come from four runs per scene (ABBA, base and tip):
- standing: 160 frames creeping ±12 m;
- drive: 900 frames at 50 km/h (the hero drive 0.25 → 0.45 at 100 km/h).

Unthrottled frame times are wall ms per frame drawn back to back: standing at the scene, then moving at 100 km/h
(the hero moving from 0:0.9). Passes are per frame.

| Scene | Side | Timer GPU med / p95 | CPU med | Draws | Triangles | Drive timer med / p95 | Drive CPU | Interval p50 / p95 / p99 | Timer > 16.7 ms | Intervals > 20 ms | Unthrottled standing / moving | Passes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| tokyo:0:0.95 rain | base | 13.47 / 33.99 | 3.80 | 322 | 1.21M | 13.13 / 34.86 | 3.55 | 16.6 / 18.3 / 18.5 | 7.1% | 0.0% | 5.37 / 5.47 | 28.25 |
| | tip | 16.17 / 27.41 | 4.70 | 402 | 1.27M | 15.89 / 23.51 | 4.50 | 16.7 / 18.7 / 20.1 | 40.4% | 1.2% | 6.98 / 7.27 | 28.25 |
| tokyo:0:0.25 → 0.45 rain, 100 km/h | base | 12.38 / 27.29 | 4.15 | 309 | 1.03M | 12.73 / 33.58 | 3.70 | 16.7 / 18.5 / 18.7 | 9.1% | 0.0% | 5.17 / 5.34 | 28.25 |
| | tip | 16.30 / 24.08 | 5.05 | 425 | 1.04M | 14.84 / 26.99 | 4.35 | 16.7 / 19.1 / 20.9 | 27.3% | 2.5% | 7.30 / 7.56 | 28.25 |
| tokyo:1:0.3 dawn | base | 11.33 / 37.48 | 4.70 | 559 | 1.35M | 12.11 / 38.46 | 4.30 | 16.6 / 18.1 / 18.3 | 17.3% | 0.0% | 4.42 / 4.73 | 29.3 |
| | tip | 14.22 / 28.98 | 5.80 | 575 | 1.24M | 14.28 / 31.66 | 5.45 | 16.7 / 17.6 / 17.8 | 30.4% | 0.0% | 7.25 / 7.58 | 30.4 |
| irohazaka 0:0.3 | base | 12.81 / 24.31 | 4.80 | 436 | 2.84M | 14.47 / 22.20 | 6.30 | 18.9 / 23.4 / 25.7 | 27.5% | 38.8% | 4.74 / 6.97 | 29.3 |
| | tip | 16.46 / 32.55 | 5.70 | 366 | 3.10M | 19.97 / 33.55 | 7.20 | 21.2 / 27.0 / 29.8 | 64.9% | 60.5% | 5.60 / 8.09 | 30.3 |
| irohazaka 0:0.45 | base | 13.66 / 29.48 | 5.60 | 530 | 4.92M | 15.80 / 24.73 | 6.20 | 18.5 / 24.4 / 27.8 | 40.5% | 29.3% | 5.22 / 7.84 | 29.5 |
| | tip | 19.26 / 37.02 | 6.40 | 504 | 5.10M | 22.86 / 35.12 | 7.05 | 21.3 / 28.6 / 31.3 | 79.0% | 64.8% | 6.13 / 8.85 | 30.4 |
| nara 0:0.5 | base | 12.79 / 21.23 | 6.80 | 486 | 1.64M | 12.61 / 22.14 | 6.50 | 16.7 / 19.2 / 21.0 | 18.6% | 2.2% | 7.64 / 7.53 | 29.25 |
| | tip | 16.76 / 29.70 | 7.70 | 487 | 1.75M | 16.54 / 29.71 | 7.40 | 20.2 / 25.5 / 27.2 | 48.0% | 51.2% | 12.33 / 10.86 | 30.25 |
| aizu 0:0.45 | base | 13.56 / 32.48 | 4.35 | 342 | 0.86M | 13.36 / 32.07 | 4.00 | 16.7 / 17.8 / 18.1 | 16.0% | 0.0% | 4.89 / 5.05 | 28.25 |
| | tip | 15.27 / 26.03 | 5.00 | 427 | 1.10M | 15.29 / 25.55 | 4.90 | 17.6 / 21.0 / 22.1 | 33.8% | 11.2% | 7.50 / 7.69 | 29.25 |
| kyoto 0:0.262 | base | 12.97 / 33.71 | 3.80 | 253 | 0.88M | 13.15 / 32.21 | 4.10 | 16.7 / 18.1 / 18.5 | 7.1% | 0.2% | 4.85 / 4.87 | 28.25 |
| | tip | 15.08 / 25.61 | 4.70 | 332 | 1.08M | 14.26 / 24.86 | 4.85 | 16.7 / 18.8 / 19.8 | 17.6% | 0.4% | 5.93 / 5.98 | 29.25 |

- With the ladder off, 60 Hz holds at the hero, dawn and Kyoto; Aizu is marginal. Nara (base held it) and both
  Irohazaka scenes (base missed it too) miss.
- Unthrottled, the tip costs +1.0-3.3 ms a frame over base in motion: Nara +3.3, dawn +2.9, Aizu +2.6, the hero
  +1.8-2.2, Irohazaka and Kyoto +1.0-1.1.
- Those frames are bound by the page's CPU, not the GPU: main-thread CPU in the loop is 7-10 ms against 7.3-10.9 ms of
  wall.
- A CPU profile at dawn (`move/cpu-dawn-*`) puts the tip's main thread at 8.50 ms against base's 5.88 per frame. Of
  the growth:
  - three's renderer for more objects (+0.92 ms);
  - more uniform uploads (+0.6 ms: matrices, vec4s);
  - FRAME's static-shadow cache and census (+0.5 ms: `renderShadows`, `boxedCasterSignature`, `sphereIn`,
    `SceneCensus.step`).

**What each lead's round-27 work costs**, in motion, unthrottled. Each column is ms saved with that lead's options
off (one page per scene, states in ABBA order):
- CARS: parked, plume.
- NATURE: road and air leaves, crown shade, the ground-cover group hidden.
- ROAD: pockets, period paint, cover soak.
- CITY: signage, clutter, street kit.
- LIGHT: cones, clouds, AO weight.

| Scene | CARS | NATURE | ROAD | CITY | LIGHT | FRAME AO | named | tip - base |
|---|---|---|---|---|---|---|---|---|
| tokyo:0:0.9 rain | 0.45 | 0.07 | 0.09 | 0.02 | 0.06 | 0.04 | 0.73 | 1.80 |
| tokyo:0:0.25 rain | 0.48 | 0.01 | 0.09 | 0.00 | 0.06 | 0.05 | 0.69 | 2.22 |
| tokyo:1:0.3 | 0.73 | 0.05 | 0.05 | 0.03 | 0.02 | 0.02 | 0.90 | 2.85 |
| irohazaka 0.3 | -0.04 | 0.27 | 0.04 | 0.02 | -0.02 | 0.00 | 0.27 | 1.12 |
| irohazaka 0.45 | 0.06 | 0.20 | 0.05 | -0.01 | 0.04 | 0.04 | 0.38 | 1.01 |
| nara 0.5 | 1.83 | 1.06 | 0.18 | -0.02 | 0.01 | 0.02 | 3.08 | 3.33 |
| aizu 0.45 | 0.64 | 0.17 | 0.10 | 0.04 | 0.05 | 0.01 | 1.01 | 2.64 |
| kyoto 0.262 | 0.01 | 0.08 | 0.03 | 0.00 | 0.09 | 0.19 | 0.40 | 1.11 |

- Repeats agree within about 0.1 ms.
- The parked cars are the largest single cost (CPU: 2.6 ms of the hero's main thread). Standing, at dawn they cost
  2.05 ms.
- The rest of each gap has no switch: about 80 more draws per course (parked cars apart) and their per-object CPU, and
  FRAME's shadow bookkeeping above.
- The paired timer toggles (`attr/`) cannot resolve these on this machine.

### The quality ladder on the M1 Ultra

The governor on (`pipeline.scale` 0), with the pass's own GPU timer live (the perf tool's outer query held back). One
drive per scene (1200 frames; the hero drive 2400), the tip with this pass (`ladder-after/`) and with the old
controller (`ladder-before/`):

| Scene | Rungs drawn (share of frames) | Changes | Last rung | Interval p50 / p95 | > 20 ms |
|---|---|---|---|---|---|
| tokyo:0:0.25 → 0.45 rain | 0: 100% | 0 | 0 | 16.8 / 19.7 | 3.7% |
| tokyo:0:0.9 rain | 0: 100% | 0 | 0 | 16.7 / 19.1 | 2.7% |
| tokyo:1:0.3 | 0: 100% | 0 | 0 | 16.7 / 17.4 | 0.0% |
| irohazaka 0.3 | 0: 12%, 1-6: 2% each, 7: 76% | 7 | 7 | 20.7 / 26.2 | 58.8% |
| irohazaka 0.45 | 0: 3%, 1-5: 2% each, 6: 4%, 7: 83% | 8 | 6 | 17.1 / 24.9 | 20.6% |
| nara 0.5 | 1: 3%, 2: 11%, 3: 19%, 4: 67% | 4 | 3 | 17.5 / 23.4 | 20.0% |
| aizu 0.45 | 0: 100% | 0 | 0 | 17.0 / 20.8 | 8.5% |
| kyoto 0.262 | 0: 100% | 0 | 0 | 16.7 / 19.0 | 0.7% |

- **The governor fix.** A GPU time longer than its frame's interval (1 ms of jitter allowed) now counts as none, and
  the interval decides (scale.ts, `createScaleController`). A GPU cannot finish more than an interval's work per
  interval for long.
- With the old controller Aizu stepped down to rung 3 at frame 739, its frames still at 17.0 / 20.7 ms; now it stays
  on rung 0 with the same intervals. The hero, dawn and Kyoto stay on rung 0 either way. Nara walks to rungs 3-4
  either way.
- Rung 0 holds at the hero, dawn, Aizu and Kyoto, steady.
- Nara holds 17.5 ms p50 at rungs 3-4. Those draw world scale 0.9-0.8, 24 steps, no AO, no parked cars, no pockets
  and half the leaves. It went back up one rung once in 1200 frames: not hunting, but not settled either.
- Irohazaka 0.45 reaches 17.1 ms p50 at rungs 6-7 (half scale, 12-16 steps).
- Irohazaka 0.3 cannot hold 60 Hz at any rung: it walks to rung 7 (scale 0.5, 12 steps) and its intervals stay at
  20.7 ms. That frame is bound by the CPU and submission, not by the world's pixels.
- **Proposals.**
  - A step that does not lower the measured cost (smoothed, after the cool-down) by about half its predicted saving
    should go back up and hold. Irohazaka 0.3 gives up half its resolution for nothing.
  - Here the cheap losses that pay are on the CPU side: the parked cars (0.45-1.83 ms) and NATURE's leaves and cover
    (up to 1.06 ms at Nara), against at most 0.25 ms for the AO and 0.18 ms for the pockets. Halving the leaves could
    join the parked cars on rung 1 (it rides with the pockets on rung 2 now, nature-litter.ts:60-63).

## Measuring

`scripts/real-picture-perf.mjs` (paired in-page GPU timing, a b b a every drawn frame, each frame's WebGL draw and the
game's 2D `drawImage` hand-off inside one timer query; see its header). Built-in toggles switch each stage off; a
comparison with the pixel or clean picture is a fresh page of that picture (an in-page switch across real and not real
builds a new world), and `--cpu` refuses pictures across the page's family. Wrap every run in the capture lock.
