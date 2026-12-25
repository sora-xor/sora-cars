# The real picture: pipeline (rounds 26-27)

The real picture (`?picture=real`) composites the car layer and scenery in linear HDR before camera exposure. This
section covers the frame the pipeline builds around every other area's work: `src/game/three/real/pass.ts` and its
modules (`pipeline-glsl.ts` shaders, `fullscreen.ts` targets and triangle, `pass-math.ts` and `scale.ts` tested pure
parts, `car-fallback.ts`, and the contracts other areas use).

## Direct car rendering and street light

The default `cars.linear` path uses the existing depth and part mask, preserves material highlights and
runs the plate, lens and wheel computations at the output grid. Set `cars.linear` to zero to compare the
older illustrated export. Pixel and Clean retain their existing settings.

The world pass reads diffuse return from the last trace alongside ambient visibility. The same six
directions test depth and sample the nearby surfaces facing the receiver. The two colour bands capture
the warmth of a shop and the cooler light from the open street. The lookup rejects mismatched depth.
`pipeline.bounce` controls this contribution from zero to one, with a default of 0.65. It follows the
ambient occlusion quality setting. Sources outside the view still depend on the existing scene lights
and probe.

On wet surfaces the reflection march checks the smaller depth interval after bisection. Where the
filter footprint crosses a foreground edge, the colour comes from the hit surface. The broad reflection
uses a bounded share of the local return and stays weak close to a wheel or railing. Water over
porous stone uses the local dirt and roughness maps, while standing water fills the grooves.

## Frame order

| # | Stage | Target | Notes |
|---|---|---|---|
| 0 | Shadow maps | three's | Drawn inside a top-level render through a camera that sees nothing (a 1 x 1 frustum 10,000 km ahead, the main camera's layers), with the cars VISIBLE, so they cast into the world; the world and car passes then reuse them (three keeps light state only inside `render()`, so `shadowMap.render` cannot be called on its own). A light that gives no light (intensity x colour 0: Tokyo's overcast night key) keeps its last map undrawn once it has one (`shadowUnlit`, `skipUnlit`); `castShadow` stays, so no program changes, and the first frame it gives light again draws it before any receiver reads it. |
| 1 | World | RGBA16F + DEPTH24 texture at the largest world `maxWorldPixels` allows (a 4K canvas keeps a ~1080p target), drawn in a scaled viewport from its corner | The scene without the cars (`carLayer.hideForWorld()`), single sample, linear HDR, alpha = 1 - gloss (`gloss.ts`). `realSsrOn` is 1 only during this pass, and so is the ambient occlusion's strength (`real/ao.ts`, round 27: the last frame's estimate, reprojected, on the indirect light only; see below). |
| 2 | Car layer | CARS' `real/car-layer.ts` (picked up by `import.meta.glob`), else `car-fallback.ts` | Unjittered camera, art grid of whole output pixels, premultiplied HDR + coverage, smooth radiance for the trace; GLSL `carLayerAt` / `carLayerDistanceAt` (/ `carLayerRadianceAt`). Preparation calls only the layer's own `prepare`. |
| 3+4 | World anti-aliasing and car composite | output size, one pass | `aa` 1 (default): FXAA-class edge filter on display-referred luma, combined with the upscale from the world viewport, inside the car composite. `aa` 2: temporal upscaling first (Halton jitter, depth reprojection, YCoCg variance clip, Catmull-Rom history; the two output-size histories are allocated on the first temporal frame and stay 1 x 1 otherwise). Then the nearest art cells, depth-tested per output pixel against the world (a rail in front cuts a cell); depth is read where the (jittered) world shows each pixel. |
| 5 | Reflections | output / a whole divisor, at most `ssrRows` (720) rows (½ at 1080p and 1440p, ¼ at 4K) | Trace buffer (alternating targets with three attachments for scene radiance, ambient occlusion and volumetric lighting. The pass runs whenever reflections, occlusion or volumetric lighting are on) (radiance of world + the cars' smooth radiance, nearest car of each texel's output footprint, combined view distance); one ray per wet receiver (perspective-correct march, half the steps on rough films, bisection, a recheck at the refined point; car texels launch none); the ground's slope from ROAD's `soraRealGroundSlope(world, footprint, gloss)` bends the receiver's own depth normal (level within 3.6 degrees); Fresnel (F0 .02) applied once, mixed by the hit's confidence (edge, distance and toward-camera fades; open sky only where the ray leaves over sky) with the miss light: the local street probe (`reflections.ts`, sphere-parallax lookup about the followed car) or else `scene.environment`. The trace stores the car-or-world decision as the distance's sign (negative: a car shows there by CARS's `carLayerInFront`, tested per output pixel against that pixel's world depth); the march reads it (no ray from a car texel; a hit on one is a car hit) and never re-decides it. Car hits are flagged (negative alpha). Then a three-level vertical-only pyramid (H/4, H/16, H/64 of the trace; skipped when `stretch` is 0); the composite takes the receiver's own reflection as a receiver-weighted bilinear of its 2 x 2 trace texels and picks the level from the image-space footprint (film roughness, receiver-to-hit distance, eye distance), so lamps make long columns down a wet road. The composite writes HDR alpha = 1 - the share of the receiver's reflection that mirrors a lit car lens (see the lamp rule below). |
| 6 | Late layer | output size, depth rebuilt from world + cars | Objects on `REAL_LATE_LAYER` (4): rain, spray, sparks. After AA and reflections, so they never ghost or mirror twice. Drawn from a scene of their own (`lateScene`): the outermost objects on the layer (from the scene census, and a full census when the scene gains or loses a child), shown only while they and their ancestors are, held without re-parenting at the world pass's matrices; no lights (none is on that layer), the scene's fog and environment. Preparation still renders the whole scene. |
| 7 | Bloom | six levels from the output / a whole divisor nearest `bloomRows` (540) rows | A down chain only: 13 taps (Karis average and the soft knee `bloomKnee` on the first level, whose taps spread when it skips octaves). No up chain: the output samples the levels bicubically (B-spline, four bilinear taps), a core lobe (levels 0-2) and a wide lobe (3-5, `bloomWide` x the core). Over the pixel cars (in front of the world) only level 0 (`carGlare` 0): a lamp's haze lies on the street around a car, never over its cells. |
| 8 | Output | canvas | The lens's veiling glare (`veil` x the frame's mean light from the smallest bloom level, added evenly and without colour; not over the pixel cars), exposure x white balance (LIGHT's `useRealLight`) x `exposure`, the grade (`REAL_GRADE_GLSL`: `contrast` about mid grey on Rec. 709 luminance, colour ratios kept, and `saturation` about luminance; `realGradeInverse` undoes it exactly for the car layer's export), the chroma toe (below `chromaToe` the darks lose their colour toward black, the cars excepted), one tone map (ACES default; Neutral, AgX), sRGB, film grain (`grain`: a 256 x 256 tile of Gaussian noise blurred to clumps 2-3 px across, the channels 90% shared, fetched at a new offset each frame, strongest in the low mid-tones and nearly absent in black and the highlights; `grainClump` 0: the old per-pixel white noise), vignette. |

The race canvas follows the display up to 4K in the real picture (`real/canvas.ts`); the world stays at about 1080p
(`maxWorldPixels`) and the output-size stages run at display size. A device-pixel-ratio change alone (a window moved
between displays) resizes the backing store (`main.ts`, a re-armed `matchMedia` resolution query); the DPR cap of 2
stays.

## Sky, street lighting and the chase camera

The sky cube supplies both the visible sky and the light reflected in paint and glass. At sunrise the
cloud shader samples the nearby wisp and a broader bank along the solar ray. Thin edges catch the sun
while a bank behind them can still put the folds in shadow. The warm band narrows away from the sun.
At night the cloud undersides pick up the lights below. The broadcast airship shares the rooftops'
directional haze and its shading follows the key light as the hull banks.

In the output pass the course palette contributes colour to midtones in proportion to their existing
chroma. Neutral paper and concrete retain the colour of their illumination. As the peak channel falls,
dark areas lose saturation at constant luminance. Looking at the peak keeps a bright red streak out of
the shadow adjustment. On rainy nights a second adjustment to the existing bloom meter keeps brightly
lit mist from washing out the road. The `nightLens` and `splitTone` switches control these responses.

The road fixture uses [a Blender model of pressed glass](../../art/rosen/README.md). The housing and
glass keep their two instanced draws. The lens samples a mirrored quarter of the model's emission map
and returns to the mean as the prisms become smaller than a pixel. Kyoto's six-pane lanterns share the
material and use their original UVs. The air halo falls away within seven metres of the camera.

A passing car may obscure the player. `world.ts` shares the resulting opacity with the tyre shadows,
the underside of the car and its wet-road occlusion. The car pass uses a 4 × 4 screen-door pattern so
the player behind it remains visible. During a fade, `real/chase-fade.ts` checks the nearest surviving
cell against the world depth and the vehicle ID. At the affected pixels the output pass integrates a
full period in linear light before tone mapping. This takes nine filtered reads at native resolution,
or sixteen when each art cell spans several output pixels. Fully visible cars keep their edge filter.

## Volumetric lighting and HDR

Real draws sunlight and moonlight through the local shadow map. The player's low beams pitch with the road
and scatter more light toward a camera facing the bulbs. At night up to seven nearby rivals also light the mist.
Their beams follow the measured left and right lenses, including raised pop-up lamps and yellow bulbs.
The cars' lens glows and wet-road reflections use these same mounts. Scattering from rivals fades between
24 and 46 metres from the camera. It has no separate shadow map per vehicle.

The wind moves banks of low mist through the headlights and under the streetlights. Both read the same
3D noise texture as the sky, in world coordinates on the replay clock. Reduced motion holds the mist still.
On wet asphalt
the slope and roughness of the surface shape the bright streaks under lamps and shop windows. Braking
brightens the moving reflections and smoked lenses dim them. Set `road.nightGlints` to 0 to compare the
street reflections with the original treatment.

The trace integrates light up to the nearest visible surface. It takes 20 samples along the view ray for
the sun or moon, out to 52 metres, and 10 along the stretch that crosses the player's headlights. Only
rays crossing a rival's light cones take five more samples per pair of lamps. Seven samples capture the
cool light in the low mist. Up to six street lamps illuminate the length of the view ray inside their
pools, clipped at the nearest surface. The second RGBA16F attachment stores visibility, stationary
depth and two bands of diffuse light. Those bands cost four additional bytes per trace texel on each
of the two history targets. A third stores linear RGB light and combined vehicle and scenery depth in
RGBA16F. A depth-aware 3 × 3 filter uses one
texture read per tap to smooth the shafts before bloom. The light fades in over the nearest 6–14 metres
on vehicles so the player's paint and lettering stay clear.

At 80% and 70% on the automatic quality ladder, the trace keeps the sun or moon and the player's beams at
10 and 6 samples respectively with a 2 × 2 filter and smooth height mist. Low banks of mist and rival beams
fade out over a quarter second when entering these levels. Below 70% the trace fades the remaining light
out over a quarter second, then skips the calculations.

The finish rolls off bright highlights together across all three channels, keeping the colours of signs and wet
reflections. The car layer stores lamp emission in its depth texture's alpha channel. Only lit lens cells use
extra display range, so braking brightens the lamps without changing the car's paint or number plate.
On an HDR display, Real can carry highlights up to four times reference white through an RGBA16F WebGL
buffer and a float16 HUD canvas in extended sRGB. The game checks display support when it creates the HUD. If either
canvas lacks support, it maps highlights to SDR. The 2D canvas format is fixed on first use, so moving from an SDR
display to an HDR display may require a page reload.

For a comparison, use `window.__soraReal.configure('pipeline', { volumetric: 0, hdr: 0 })`.
Both options default to 1. `volumetric` scales the light scattered by the air. Setting `hdr` to 0 restores the
previous highlight curve and SDR output. To measure the lighting cost, run `scripts/real-picture-perf.mjs` with
`--toggles null,volumetric`.

## Which picture draws, switching, start-up (Codex review 1 #2, #3, #11, #12)

- Support: `RaceWorld` probes every framebuffer attachment layout the three pictures draw with before it reads the
  picture (`picture-support.ts`: a 4 x 4 target each, `checkFramebufferStatus`). Clean needs RGBA16F colour + depth
  (and its multisampled form); pixel also RGBA32F and the three-attachment cell resolve; real also the RGBA16F depth
  texture and both three-attachment layouts for the cars and trace. `graphics.ts racePicture()` draws the chosen picture where it renders, else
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
- Lamp reflections: the image of the lens in the water (`cars.streakOptics` 1, `real/lamp-image.ts`) owns every lit
  lens. `cars.lampReflect` is 0 and `pipeline.lampRadiance` is out of reach, so the trace hands no lens over and cuts no
  hole in the red. The model, its switches and the older two-owner arrangement are in [wet-lamps.md](wet-lamps.md).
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
`maxWorldPixels`, `aa`, `feedback`, `ssr`, `ssrRows`, `bloomRows`, `ssrSteps`, `ssrDistance`, `stretch`, `sideScatter`, `gatherRough`, `gatherSharp`, `bloom`, `carGlare`,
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

Rungs count from 0, the full frame, as `controller.index` and `QUALITY_LADDER` do, everywhere in this file. Round 26's
table counted from 1, so its rung 1 is rung 0 here.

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
  parked cars (`parked: false`, parked-spots.ts setParkedRung) and half the leaves (`leaves: false`; NATURE halves its
  road and air leaves with the parked cars, nature-litter.ts `updateRealLitter` reading `parkedCars.ladder`, the same
  rung). Then the two small GPU effects at full scale: the ambient occlusion and ROAD's soaked-film pockets (road-glsl.ts,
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
  the final tree 010a6c67, a loaded machine): the ladder stays on rung 0 unless the GPU is shared. It is for slower GPUs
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
unchanged beyond frame-to-frame noise. In the real picture only: the rule first applied in every picture, and the final
sweep found the pixel and clean worlds drawing 91 fewer shadow draws than the round's base at arcade 0 (same frames);
it is now behind `isRealPicture()`, so the old pictures draw what they drew before the round. On this M1 Ultra with other leads' GPU work the paired saving is not resolvable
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
controller (`ladder-before/`). The rungs are the fifth pass's ladder, counted from 0. It had the same nine rungs, except
that rung 1 dropped the occlusion with the parked cars and rung 2 added the pockets (the sixth pass moved the
occlusion to rung 2):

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

## Sixth pass (round 27): FRAME's own bookkeeping, the ladder, the unnamed gap, Irohazaka

### The static shadow bookkeeping (shadows.ts, scene-census.ts, pass.ts)

- **Before**: every frame the boxed signature read every static caster (1791 at dawn): a WeakMap entry, its matrix, its
  cast flag and its parents. The pass then held all of them back from the moving map and restored them.
- **Now**: each caster keeps its world spheres and share until it moves.
  - Every caster is judged only when the light's frame moves, when the census list changes with other casters, or
    just before the cached map is drawn (`settle`).
  - A frame in between reads only the `held` casters: those within 8 m of the box, and any never culled.
  - Only those are held back. Three culls the rest in the moving map. It also draws there any caster that comes into
    the box between judgements (Kyoto's relocated parked cars), so that shadow shows at once.
  - LIGHT's held tree copies (on the static layer alone) are read only when near, and never held back.
  - A `THREE.BatchedMesh` (the period city's flora) is placed by its own bounding sphere, as three's culling places it.
    Its geometry's sphere is a template's at the origin. Irohazaka's identity strips caught it: three drew three
    "Period flora leaves" into the moving map as well, and a few pixels on the car changed.
  - The frame key is kept in its own array.
- **The census**: its least share falls from 512 objects a frame to 128 (Tokyo's 15.7k in 90 frames, as meant).
  - A reader that starts a wait (reads `begun`) drops the walk under way, unless another reader waits for it. The walks
    then go at a 30th of the scene a frame until one begun after the read completes.
  - A first version dropped the walk on every read. The car layer's plan, stale every frame while chunks stream in,
    would then have stopped every walk (a test now reads `begun` every frame and needs a walk every 31 frames).
- **Cost**: FRAME's bookkeeping at dawn in motion went from 0.534 to 0.134 ms a frame (CPU profile over 1170 frames;
  the census's start-up walk is 0.007 of it). Three's own shadow walk (`renderObject`, `intersectsObject`, about
  0.25 ms) is outside this.
- **Identity** (strips against the integrate tip, 25 frames rolling 0.46 m, every 4th kept):
  - Aizu is identical. Nara matches the tip's own capture-to-capture noise.
  - The hero (rain), Irohazaka and dawn differ in a few pixels on and about the hero car, which the census's new timing
    shifts: the hero by up to 8 in at most 131 pixels.
  - After a 900-frame settle the hero is identical (one pixel by 1), and so is Irohazaka. Dawn then differs only in a
    patch of the sky at the top, where two captures of the tip differ by up to 65, and by 1-2 on the car's roof.

### The ladder (scale.ts)

The rule and the new order are under "Frame budget and slow GPUs" above. Governed drives (`pipeline.scale` 0, the
fifth pass's harness, 1200 frames, rung/world height recorded each frame). The machine was shared with other
sessions' simulators and renders throughout (load average 200-900), so the intervals are slower than the fifth pass's;
what the drives show is where the ladder stops:

| Scene | Rungs drawn (frames of 1200) | Lowest world height | Interval p50 | Fifth pass |
|---|---|---|---|---|
| irohazaka 0.3 | 0: 153, 1: 997, 2: 50 | 1080 | 24.6 ms | rung 7 (540 rows) for 76% of frames, 20.7 ms |
| irohazaka 0.45 | 0: 864, 1: 122, 2: 214 | 1080 | 16.9 ms | rung 7 (540 rows) for 83% of frames, 17.1 ms |
| tokyo:1:0.3 | 0: 923, 1: 251, 2: 26 | 1080 | 16.7 ms | rung 0 throughout, 16.7 ms |

- Irohazaka 0.3 steps to rung 1 at frame 153 and tries rung 2 at frames 180 and 825 (24 and 26 frames each). Each
  time the frames are no cheaper, so it goes back to rung 1 and holds, 600 frames and then 1200. It no longer drops to
  half resolution.
- Irohazaka 0.45 holds rung 0 for 864 frames, at full resolution and the fifth pass's interval. It then steps to rungs
  1 and 2 in the drive's last third, whose CPU median rose to 19.5 ms (the other sessions' load; 8.7 ms in the third
  before).
- Dawn began the drive on rung 1, having stepped down while the page stood before the drive. It tried rung 2 for 26
  frames and came back, then climbed to rung 0 at frame 277 and stayed there.

### Uploads, matrices and draws: counted against base (dawn, tokyo:1:0.3, frames rolling 0.46 m)

The counts are of GL calls made, wrapped in the page (`uniforms-eval`, `progs-eval`, `unicost-eval`). They do not
depend on the machine's load.

| Per frame | base c69e000 | tip + sixth pass |
|---|---|---|
| draws | 556 | 594 |
| program switches | 140-145 | 174-179 |
| `uniformMatrix4fv` calls (modelView / model / projection / view) | 608 (266 / 170 / 74 / 69) | 849 (334 / 255 / 90 / 85) |
| time inside `uniformMatrix4fv`, frames back to back | 0.17 ms (0.28 µs a call) | 0.24 ms (0.28 µs a call) |
| time inside the uniform calls and `useProgram` | 0.38 ms | 0.53 ms |

- **The uniform uploads cost about +0.15 ms, not +0.6.** A call costs the same in both trees (0.28 µs inside a frame,
  0.08 µs alone). The CPU profile's `uniformMatrix4fv` (0.06 → 0.47 ms) counted the main thread waiting there for the
  GPU in frames drawn back to back.
- **Where the extra calls come from:**
  - Most are the parked cars' GLB materials (CARS): `Shadow` 15 switches a frame, `Trim1` 9, `LicensePlate` 8,
    `Primary` 9 (base 5), `Secondary` 4, `Windows` 2. That is about 70 more draws (`ParkedLens` 14, `Shadow`,
    `LicensePlate`, `Interior` 7 each, ...).
  - The program switches and the per-object matrices follow those draws: `modelMatrix` is uploaded for every draw whose
    program reads it.
  - A shared uniform block would not remove the per-object matrices. Three's own camera and light uniforms cannot go
    in one without patching three's shader chunks.
  - FRAME's own AO uniforms (`soraRealAoReproject`, 53 a frame) cost about 0.015 ms.
- **Other draws added:**
  - CITY's far towers: `period-skyline-lights` and `-silhouettes`, 19 draws each against 7 (skyline.ts:383, one group
    of two meshes per tower cluster, placed about the camera every frame). CITY's neon (+3.7) and awnings (+3.6).
  - NATURE's: conifer crowns +11 and ground cover +9, against mountain crowns −11.
  - Three's depth draws of the race coupes fell by 104.
- **The matrix walk** (world.ts `updateSceneMatrices`, 0.47 ms of the dawn profile against base's 0.31):
  - 400 of about 470 top-level roots are already rigid (skipped while they stay put). The rest, 2.6-2.9k objects a
    frame, take 0.16-0.19 ms warm.
  - 1.8k of them are the eight race coupes' models (CARS: 225 nodes each, 49 meshes, walked while hidden too).
  - Then the period city's group (CITY, 300-500), the real parked cars (CARS, 133-305) and LIGHT's held copies (111,
    already `matrixAutoUpdate` off).
  - `matrixWorldAutoUpdate = false` would not help: three r186 still walks the children and composes their matrices.
    The lever is fewer nodes: static GLB nodes baked or set `matrixAutoUpdate = false` by CARS, and CITY's static chunk
    groups made rigid.
- **The pixel-art chain (CARS' car layer) costs more CPU than base's, but not because of its size.** Measured at dawn:
  - CPU: 1.31 ms a frame at base (960×540) and 2.22 ms at the tip (640×360), with everything the car layer calls
    (CPU profiles, frames back to back).
  - The car scene's own render goes from 0.70 to 1.26 ms. The art stages after it go from 0.17 to 0.38 ms: new passes
    for lines, glints and the finish light.
  - Draws in the car scene: 105 at base and 158 now; program switches 54 and 75; uniform calls 440 and 672.
  - At Irohazaka 0.3 the car scene's draws are the same as base's (95 and 91), so it is what dawn's car layer draws
    there, not the resolution. CARS, real/car-layer.ts `draw` (line 1751).
- **Merging static meshes into fewer draws: not done.**
  - CITY's largest added group is the far towers. They are placed about the camera every frame, so they are not
    static.
  - The rest are a few draws each, under different materials. Merging them changes their draw order and culling, so it
    would need each owner's look checked.
  - The merges belong with the owners: CARS' parked-car GLB materials (about 70 draws), CITY's skyline.ts:383 (+24),
    neon and awnings (+7), NATURE's crowns and ground cover (+20).

### Hiding one group at a time (unthrottled frames standing, three runs ABA, the median)

Each top-level group of the scene is hidden in every render of the world scene (world, shadows, probe), or a frame
stage is turned off. Measured at 22:21-22:25, load average 250-400. The three runs of the shipped frame differ by up to
1.5 ms, and so does hiding a coupe that the world never draws. **Only savings above 1.5 ms mean something.**

| Saving, ms (shipped frame) | dawn (9.2) | hero, rain (7.8) | Aizu 0.45 (11.0) | Nara 0.5 (15.3) | Irohazaka 0.3 (6.7) | Owner |
|---|---|---|---|---|---|---|
| pixel-art car layer off (`cars` 0) | **4.8** | **2.3** | **5.8** | **7.3** | **2.3** | CARS |
| ground: urban ground tiles and kerbs; Aizu's forest banks; Nara's and Irohazaka's switchback hillside (64-170 meshes) | **3.1** | **2.5** | **4.0** | **6.5** | 0.9 | ROAD |
| period city (chunks, flora, far towers) | **1.9** | **1.6** | -2.0 | **8.9** | 0.1 | CITY |
| instanced trees (beauty and shadow batches) | 0.5 | 0.9 | **2.1** | 1.3 | 0.8 | NATURE |
| LIGHT's held shadow copies of the trees | -0.6 | 0.1 | **1.6** | 0.1 | 0.0 | LIGHT |
| parked cars | -0.1 | 0.3 | -1.4 | 1.4 | - | CARS |
| ground cover, fallen leaves, leaves in the air | -0.3 | 0.1 | 0.7 | 1.3 | -0.7 | NATURE |
| understory, forest mass, pond edges | - | - | 1.4 (pond) | 1.4, 0.3 | -0.1, 0.3 | NATURE |
| SSR off | 0.3 | 1.3 | **1.6** | 0.6 | 1.3 | FRAME |
| bloom off | 0.4 | 0.9 | **1.7** | **1.6** | 1.1 | FRAME |
| AA off | -0.1 | 0.6 | **1.6** | 0.8 | 0.8 | FRAME |
| shadows off | 0.0 | 0.8 | 1.5 | 0.6 | 0.8 | LIGHT |

- **The pixel-art car layer is the largest named cost everywhere**: 2.3-7.3 ms of an unthrottled frame. Its CPU at dawn
  is +0.9 ms on base (above), and its GPU cost grows with the screen it covers.
- **ROAD's ground** comes next in town (2.5-6.5 ms).
  - It is 54-56 `Urban ground` tiles and two kerbs: 64 draws and 199k triangles at dawn. Aizu adds 100 forest-bank
    pieces, Nara 36 hillside pieces.
  - Hiding it saves more than its draws cost on the CPU, so much of that is its fragment shading across the frame.
- **CITY's period city** costs 8.9 ms at Nara, and 1.6-1.9 ms in Tokyo.
- **FRAME's own stages** (SSR, bloom, AA) cost about 1.5 ms each at Aizu and less elsewhere. Their CPU is a few passes
  each; they shrink with the ladder's scale.

### Irohazaka moving against standing (CPU profiles, 960 frames back to back, 0:0.3 and 0:0.45)

The machine's load was 250-500, so every figure runs high, but moving and standing were profiled back to back:

- Unthrottled frame, standing → moving: 7.85 → 10.24 ms at 0.3, 7.80 → 10.69 ms at 0.45.
- Main-thread CPU p50: 6.6 → 9.3 ms at 0.3, 7.0 → 10.1 ms at 0.45.

What moving adds (ms a frame):

| Cost added by moving | 0.3 | 0.45 | Owner, place |
|---|---|---|---|
| three's per-render cull and sort of every instance in a `BatchedMesh` (the period flora's leaves: 17 batches, 20.7k instances; each render of each batch walks them all) | 0.61 → 1.41 | 0.88 → 2.38 | CITY, period-city/flora.ts:650-676 |
| the cars' reflection probe redrawing faces (reflections.ts `update` → tree-batch.ts `renderReflectionFace` → a world render) | +0.52 | +0.70 | CARS (probe), tree-batch.ts:167 |
| the static shadow cache redrawn (about every 8 frames, 116-173 draws each) | +0.28 | +0.38 | FRAME, pass.ts `drawStaticDue` |
| the boxed signature judging every caster when the light steps | +0.11 | +0.11 | FRAME, shadows.ts `judgeAll` |
| fallen leaves laid out per chunk (`place`, `planLeafChunk`) | +0.23 | +0.27 | NATURE, nature-leaves.ts:405-436 |
| ground cover laid out again every 1.5 m: all five meshes, every plant in 190 m, matrices and colours uploaded whole | +0.21 | +0.19 | NATURE, nature-ground.ts:225-244 (`RELAY` 1.5) |
| tree batches refilled (`update`, `appendTree`) | +0.07 | +0.21 | NATURE, tree-batch.ts:128 |
| terrain heights and scenery placement (`ground`, `heightAt`, `placeScenery`, `groundAt`) | +0.32 | +0.32 | ROAD and NATURE, terrain.ts:685/739, world.ts:2268/2300 |
| undergrowth patches | +0.09 | +0.05 | NATURE, undergrowth.ts:138 |
| the key light and the sky view | +0.09 | +0.04 | LIGHT, light.ts:318, light-skyview.ts:241 |

- **The largest is three's `BatchedMesh` culling (CITY).** Counted inside the page (`batched-eval`):
  - At 0.3, onBeforeRender runs 9 times a frame moving and takes 1.85 ms, plus 0.09 ms in the shadow maps.
  - At 0.45, 11 times: 2.10 ms plus 0.17 ms.
  - With `perObjectFrustumCulled` and `sortObjects` off on those batches, it takes 0.37 ms and 0.51 ms: about 1.6 ms
    saved a frame. Then every instance of a shown chunk is drawn in every render. That is GPU work, and CITY's call.
  - Dawn has 220 such instances, so it is negligible there.
- **The static shadow cache redraws:** 29 in 240 moving frames at both places, and 27 at dawn.
  - 21-22 of them come when the key light steps (about every 11 frames, 5 m). The other 7-8 come when casters stream
    into the light's box.
  - A redraw walks the whole scene in three's shadow walk and draws 116 (0.3) or 173 (0.45) casters.
  - Avoiding the light-step redraws would need the cached map shifted by whole texels as the box steps, drawing only
    the uncovered edge. That is a larger change, proposed for a later round.
- **Per metre, FRAME's share is about 0.4-0.5 ms** of the 2.4-2.9 ms. Most of the rest is CITY's culling (0.8-1.5 ms),
  the probe (0.5-0.7) and NATURE's relays (0.6-0.7).
- **No far-forest triangle budget on the ladder.**
  - Hiding Irohazaka's understory (1.55M triangles) or forest mass (0.21M) saves nothing measurable unthrottled.
  - The fifth pass's drop to 540 rows did not shorten the paced interval either.
  - So the frame is not held up by triangles or by pixels. The paced interval (20-25 ms) is about the main thread's CPU
    plus the GPU process's work on the draws. The CPU above is the lever.

## Final state (round 27)

The merged tip da57346 (FRAME's six passes, NATURE's sixth, CARS' fifth) against the round's base c69e000, timed
2026-12-10 23:47 to 2026-12-11 00:48; the soundness checks ran until 02:25 (`output/r27/frame/final/`). Apple M1 Ultra, Chrome 160 with ANGLE Metal,
1920x1080, the governor off unless said.

**The load.** Other sessions' simulators, renders and builds shared the machine throughout. The load average was 208-307
for the timed sweep and 300-400 after it; the fifth pass had 2-5. So base and tip were alternated:
- the unthrottled runs in ABBA blocks (base, tip, tip, base; one page per weather, all scenes);
- the paced drives in base/tip pairs, the order alternating from scene to scene.

The counts do not depend on the load. The times do: base's unthrottled frames ran 0.4-1.9 ms slower than on the fifth
pass's quiet machine. Some single laps were hit by spikes of up to three times their length. Those are left out below,
and the text says where.

**What holds 60 Hz** (the merged tip, 1080p, this machine, the governor off):
- **Re-confirmed:** the hero, dawn and Kyoto hold. Governed, dawn stays on rung 0.
- **Changed:** Aizu (marginal in the fifth pass) and Nara and both Irohazaka points (which missed) hold on the paced
  drives' stretches at 50-58 km/h: 16.7 ms p50, at most 0.5% of intervals over 20 ms, at load 265-307. Base still
  misses both Irohazaka points beside them (19.8-20.4 ms, 47-53%).
  - The tip's main thread there is 7.2-7.5 ms against base's 8.9-9.0.
  - The tip's unthrottled gap to base shrank (below).
  - That fits the cuts merged since the fifth pass: NATURE's batch cull, CARS' batches and FRAME's bookkeeping.
- **Not confirmed:**
  - That Nara and Irohazaka hold over the longer, faster governed drives. Those miss (18.9-23.5 ms p50), and tonight's
    load did not allow separating the speed from the governor (below).
  - Any absolute number on a quiet machine. Under this load base ran 0.4-1.9 ms slower unthrottled than in the fifth
    pass, so every margin here is a loaded one.
  - The per-lead times at Kyoto and in the rain.

**Counts and unthrottled frames.**
- The counts are GL calls wrapped in the page, over 60 frames moving at 100 km/h.
- The times are wall ms per frame drawn back to back, the median of 3 rounds per run: standing at the scene, and
  moving at 100 km/h.
- tip − base is the mean of the two ABBA blocks' differences (each block's in brackets).
- The dry rows ran at load 217-277, the rain rows at 219-259.

| Scene | Draws | Triangles | Program switches | Uniform calls | Unthrottled standing, ms | tip − base | Unthrottled moving, ms | tip − base | Main-thread CPU moving, ms |
|---|---|---|---|---|---|---|---|---|---|
| tokyo:1:0.3 dawn | 568 → 541 | 1.46M → 1.43M | 141 → 157 | 1324 → 1665 | 6.00 → 6.47 | +0.46 [+0.23, +0.70] | 6.65 → 7.23 | +0.58 [+0.28, +0.89] | 6.35 → 6.90 |
| irohazaka 0:0.3 | 438 → 402 | 2.96M → 3.34M | 128 → 138 | 959 → 1135 | 6.25 → 5.86 | -0.38 [+0.06, -0.83] | 8.97 → 9.13 | +0.16 [+0.40, -0.08] | 8.70 → 7.40 |
| irohazaka 0:0.45 | 610 → 602 | 6.19M → 6.64M | 134 → 148 | 993 → 1177 | 6.62 → 6.14 | -0.48 [-0.46, -0.50] | 9.95 → 9.98 | +0.03 [-0.07, +0.14] | 9.50 → 8.85 |
| nara 0:0.5 | 506 → 466 | 1.86M → 2.15M | 150 → 169 | 1208 → 1497 | 8.96 → 11.26 | +2.31 [+2.54, +2.07] | 9.60 → 10.82 | +1.23 [+1.56, +0.89] | 9.45 → 9.60 |
| aizu 0:0.45 | 366 → 413 | 0.96M → 1.34M | 151 → 168 | 1407 → 1723 | 5.52 → 6.37 | +0.84 [+0.83, +0.86] | 6.42 → 7.22 | +0.81 [+0.57, +1.05] | 6.15 → 6.80 |
| kyoto 0:0.262 | 276 → 300 | 1.03M → 1.31M | 128 → 144 | 1173 → 1438 | 4.88 → 5.85 | +0.98 [+1.03, +0.92] | 5.08 → 6.64 | +1.56 [+1.20, +1.91] | 4.95 → 6.10 |
| tokyo:0:0.95 rain | 352 → 371 | 1.37M → 1.49M | 144 → 154 | 1340 → 1563 | 5.94 → 6.91 | +0.97 [+1.69, +0.25] | 5.71 → 7.00 | +1.30 [+1.59, +1.01] | 4.95 → 5.50 |
| tokyo:0:0.25 rain | 324 → 408 | 1.11M → 1.19M | 140 → 151 | 1323 → 1700 | 5.45 → 6.58 | +1.13 [+1.17, +1.09] | 5.99 → 7.03 | +1.04 [+1.01, +1.07] | 5.80 → 6.50 |

- The tip draws fewer objects than base at dawn, Irohazaka and Nara (8-40 fewer). It draws more at Aizu, Kyoto and
  in the rain. Its triangles are 0.08-0.45M more everywhere but dawn. It switches programs 10-19 times more a frame and
  makes 176-377 more uniform calls.
- In motion the tip is now +0.0-1.6 ms over base, unthrottled. The fifth pass measured +1.0-3.3 ms (dawn +2.85, Nara
  +3.33, Aizu +2.64, Irohazaka +1.0-1.1, Kyoto +1.11, the rain +1.80/+2.22). Kyoto's gap did not shrink (+1.56; the
  blocks +1.20 and +1.91).
- The tip's main thread is cheaper than base's at both Irohazaka points (-1.3 / -0.65 ms). It is level at Nara and up
  0.5-1.2 ms elsewhere.
- Standing at Nara, the tip's wall time is 2.3 ms over base while its main thread is 1.6 ms under. That cost is in the
  GPU process or the GPU, not in our CPU.

**Paced drives** (vsync; the perf tool's drive, 600 frames at most; the load average before and after each run in
brackets):
- Each cell gives the interval p50 / p95 / p99, the share of intervals over 20 ms, and the main-thread CPU median.
- Every stretch is the fifth pass's. With 600 frames at most, three drives go faster than they did then: Aizu (58 km/h
  against 50), Kyoto (95 against 63) and the hero drive. That one covers 0.25 → 0.45 (1403 m) in 600 frames, 505 km/h,
  a streaming test; the fifth pass drove it at 100 km/h.

| Scene, stretch | base | tip | Fifth pass tip (load 2-5) |
|---|---|---|---|
| tokyo:0:0.95 rain, 140 m at 50 km/h | 16.7 / 16.9 / 17.1, 0.0%, 5.0 ms (219, 223) | 16.6 / 18.2 / 18.6, 0.0%, 5.9 ms (223, 215) | 16.7 / 18.7 / 20.1, 1.2% |
| tokyo:0:0.25 → 0.45 rain, 505 km/h | 16.7 / 17.8 / 18.0, 0.3%, 5.9 ms (208, 255) | 16.7 / 18.2 / 18.6, 0.0%, 7.0 ms (215, 208) | (100 km/h) 16.7 / 19.1 / 20.9, 2.5% |
| tokyo:1:0.3 dawn, 140 m at 50 km/h | 16.7 / 18.5 / 18.8, 0.3%, 6.1 ms (255, 290) | 16.7 / 17.8 / 18.0, 0.0%, 7.3 ms (290, 292) | 16.7 / 17.6 / 17.8, 0.0% |
| irohazaka 0:0.3, 143 m at 52 km/h | 20.4 / 27.1 / 33.4, 53.0%, 8.9 ms (307, 306) | 16.7 / 18.3 / 18.5, 0.3%, 7.2 ms (292, 307) | 21.2 / 27.0 / 29.8, 60.5% |
| irohazaka 0:0.45, 143 m at 52 km/h | 19.8 / 28.7 / 38.3, 47.2%, 9.0 ms (306, 302) | 16.7 / 18.3 / 18.6, 0.3%, 7.5 ms (302, 283) | 21.3 / 28.6 / 31.3, 64.8% |
| nara 0:0.5, 124 m at 50 km/h | 16.7 / 18.4 / 18.7, 0.6%, 9.0 ms (269, 266) | 16.7 / 18.4 / 18.6, 0.4%, 7.4 ms (283, 269) | 20.2 / 25.5 / 27.2, 51.2% |
| aizu 0:0.45, 161 m at 58 km/h | 16.7 / 18.1 / 18.7, 0.0%, 5.9 ms (266, 265) | 16.6 / 18.5 / 19.9, 0.5%, 7.0 ms (265, 268) | 17.6 / 21.0 / 22.1, 11.2% |
| kyoto 0:0.262, 264 m at 95 km/h | 16.7 / 18.1 / 18.6, 0.3%, 5.6 ms (266, 253) | 16.7 / 18.4 / 18.6, 0.0%, 6.5 ms (268, 266) | 16.7 / 18.8 / 19.8, 0.4% |

**The governed drives** (the ladder on, `pipeline.scale` 0, the sixth pass's harness, 1200 frames on the fifth and sixth
passes' stretches):

| Scene, stretch | Rungs drawn (frames of 1200) | Lowest world height | Interval p50 / p95, > 20 ms | Load |
|---|---|---|---|---|
| tokyo:1:0.3 dawn, 421 m at 76 km/h | 0: 1200 | 1080 | 16.7 / 17.4, 0.0% | 265 |
| irohazaka 0:0.3, 430 m at 77 km/h | 0: 145, 1: 626, 2: 405, 3: 24 | 972 | 23.5 / 29.7, 84.2% | 253 |
| irohazaka 0:0.45, 430 m at 77 km/h | 0: 30, 1: 1122, 2: 48 | 1080 | 19.4 / 29.8, 44.6% | 230 |
| nara 0:0.5, 373 m at 67 km/h | 1: 615, 2: 214, 3: 265, 4: 106 | 864 | 18.9 / 25.2, 35.9% | 242 |

- Dawn stays on rung 0 at 16.7 ms.
- Irohazaka 0.3 holds 16.7 ms on rung 0 for its first 145 frames. Then its intervals rise and it steps to rung 1. It
  tries rung 2 twice and rung 3 once (24 frames), and each step is undone as ineffective. It never goes lower.
- Irohazaka 0.45 stays on rung 1.
- Nara starts on rung 1 (it stepped down while the page stood) and walks rungs 1-4. Its frames on rung 3 run 16.9 ms
  p50.
- **Open:** these drives miss where the paced drives above hold. On the same stretch, lap 0.30-0.32 at Irohazaka, the
  governed drive's frames ran 22.5 ms p50 against 16.7 ungoverned. The governed drive goes at 77 km/h against 52, with
  the governor and its timer on. Two drives were run to tell those apart (`diag/`): the ungoverned drive at the
  governed speed, and the governed drive on the paced stretch. They ran at load 305-396 and were swamped (43.7 and 28.9
  ms p50; the second's main-thread CPU median was 28.5 ms). The question stays open.

**What each lead's round-27 options cost on the tip.** The fifth pass's states, except that NATURE's no longer hides
the ground cover (its road and air leaves and crown shade only). One page per weather, each state twice in ABBA order,
in motion; FRAME is the occlusion. First what they save in draws, triangles and uniform calls per frame (no load in
these):

| Scene | CARS | NATURE | ROAD | CITY | LIGHT | FRAME | Shipped |
|---|---|---|---|---|---|---|---|
| tokyo:1:0.3 dawn | 13 / 0.12M / 85 | 0 / 0 / 0 | 2 / 0.00M / 17 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 26 | 541 / 1.43M / 1665 |
| irohazaka 0:0.3 | 0 / 0 / 0 | 3 / 0.22M / 37 | 2 / 0.05M / 16 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 21 | 402 / 3.34M / 1135 |
| irohazaka 0:0.45 | 0 / 0 / 0 | 3 / 0.22M / 38 | 2 / 0.06M / 17 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 22 | 602 / 6.64M / 1177 |
| nara 0:0.5 | 13 / 0.14M / 87 | 3 / 0.22M / 38 | 2 / 0.03M / 17 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 28 | 466 / 2.15M / 1497 |
| aizu 0:0.45 | 11 / 0.10M / 100 | 3 / 0.22M / 37 | 2 / 0.01M / 17 | 0 / 0 / 0 | 2 / 0 / 4 | 0 / 0 / 27 | 413 / 1.34M / 1723 |
| kyoto 0:0.262 | 10 / 0.08M / 101 | 3 / 0.22M / 38 | 1 / 0.01M / 17 | 0 / 0 / 0 | 1 / 0 / 4 | 0 / 0 / 25 | 300 / 1.31M / 1438 |
| tokyo:0:0.95 rain | 10 / 0.09M / 84 | 0 / 0 / 0 | 1 / 0.00M / 16 | 0 / 0 / 0 | 1 / 0 / 4 | 0 / 0 / 23 | 371 / 1.49M / 1563 |
| tokyo:0:0.25 rain | 10 / 0.06M / 100 | 0 / 0 / 0 | 1 / 0.00M / 16 | 0 / 0 / 0 | 1 / 0 / 3 | 0 / 0 / 23 | 408 / 1.19M / 1699 |

Then the unthrottled ms saved moving, where the load allowed (the dry scenes ran at load 259-299, the rain at
299-374). The laps are kept only where the shipped laps were within 15% of the scene's moving time in the table above:

| Scene | CARS | NATURE | ROAD | CITY | LIGHT | FRAME | Laps | Fifth pass: CARS / NATURE (with the cover) |
|---|---|---|---|---|---|---|---|---|
| tokyo:1:0.3 dawn | +0.45 [+0.47, +0.42] | +0.04 [-0.07, +0.15] | +0.12 [+0.00, +0.25] | +0.45 [+0.69, +0.20] | +0.43 [+0.59, +0.27] | +0.33 [+0.41, +0.24] | both | 0.73 / 0.05 |
| irohazaka 0:0.3 | -0.22 | +0.05 | +0.07 | -0.02 | +0.01 | -0.01 | the second (the first ran into a spike) | -0.04 / 0.27 |
| irohazaka 0:0.45 | -0.01 [-0.07, +0.04] | -0.05 [-0.13, +0.03] | +0.03 [-0.01, +0.07] | -0.05 [-0.11, +0.01] | +0.02 [-0.09, +0.13] | -0.18 [-0.45, +0.08] | both | 0.06 / 0.20 |
| nara 0:0.5 | +1.13 [+1.24, +1.02] | +0.09 [+0.23, -0.04] | -0.14 [-0.18, -0.11] | -0.06 [+0.01, -0.13] | +0.02 [+0.06, -0.03] | +0.00 [-0.04, +0.04] | both | 1.83 / 1.06 |
| aizu 0:0.45 | +0.27 | -0.13 | -0.03 | -0.30 | -0.29 | -1.05 | the first (the last shipped lap ran 17.85 ms) | 0.64 / 0.17 |

Kyoto and both rain scenes are left out: their shipped laps ran 17.7-23.7 ms against 6.6-7.0 (load 299-374).

- The parked cars are still the largest lead cost where they stand: 1.13 ms at Nara (1.83 in the fifth pass) and
  0.45 at dawn (0.73). Their counts are 10-13 draws, 0.06-0.14M triangles and 84-101 uniform calls.
- NATURE's leaves and crown shade cost nothing measurable: 0.09 ms at Nara, nothing at Irohazaka. The fifth pass's
  1.06 ms at Nara also hid the ground cover, so the two are not the same state. These switches save 3 draws and 0.22M
  triangles on every course outside Tokyo.
- CITY's switches change no count at all, LIGHT's 0-2 draws. Dawn's +0.43-0.45 ms for each sits within its laps'
  spread (0.2-0.7).
- The occlusion saves 21-28 uniform calls.

**Main-thread CPU profiles** (dawn and Nara, base and tip, moving, load 338-398; `prof/`). The profiles say little
tonight. 75-83% of the laps' main-thread time went to two places:
- readPixels, waiting for the GPU process: 35-39%;
- three's geometry update (`WebGLGeometries.update`, which uploads changed attributes): 39-45%, against about 2.5% in
  the fifth pass's profile. Most likely its uploads waited for the GPU process too.

So they give no per-owner shares. Two things still show:
- three's `BatchedMesh` per-instance cull (`onBeforeRender`, 2.1% of base's laps at Nara) is gone on the tip.
- NATURE's `batch-cull.ts` takes 0.5% in its place.

**Soundness on the merged tip.**
- Nothing compiles mid-race (`compile/`). Each course had a dry and a rain lap: Tokyo, Irohazaka, Nara, Aizu, Kyoto,
  arcade 0, and Tokyo with the parked cars on. No program was built after GO, and there was no GL or console error or
  warning. Programs from countdown to the end: Tokyo 229 → 222, Irohazaka 233 → 223, Nara 235 → 231, Aizu
  232 → 228, Kyoto 232 → 229, arcade 227 → 219.
- Texture units: no program at 16. At 15: CITY's concrete frontage (not at Irohazaka or the arcade), the asphalt and
  the pixel-art car lines, as in the fifth pass.
- The switch proof (`proof/`, load 340-480, three proofs at a time):
  - Pass: Irohazaka 0:0.3, Tokyo 0:0.95, Aizu 0:0.45 and Kyoto 0:0.262. The proof's worlds are dry: the switch script
    builds them with rain 0, so Tokyo 0.95 was proved without rain.
  - Tokyo 1:0.6 passes on a second run (`proof-rerun/`). In the first run one fresh clean page measured 0 draws in its
    frozen frame, though its image matched the rebuilt worlds'.
  - Its real worlds, the fresh load among them, all draw 432 calls and 1,036,636 triangles: the pond gap stays closed.
  - NATURE's cull broke no proof.
- **Found, and fixed after the sweep (below): CARS' parked batches and FRAME's boxed signature.** Nara 0:0.5 failed
  with 18 violations, all one thing. Arcade 0 fails with 30: its 10 old trunk-shadow counts, 18 of the same thing as Nara, and 2 pixel differences
  (below).
  - A fresh real page draws CARS' parked batches into the moving shadow map in every frame: 4 at Nara, 79,360
    triangles; 2 at the arcade, 664 triangles.
  - Every rebuilt or switched real world draws them in none. It holds them back from the moving map, so their shadow
    comes from the cached map.
  - The same holds with 240 frames drawn before the frozen one (`proof-nara240/`), and in a probe 240 frames into each
    world (`parkedwhy/`). In both worlds the batches are static casters, visible and in the world's scene.
  - No pixel differs at the parked car: Nara's fresh and rebuilt images differ in 0.01% of pixels, all in foliage.
  - The arcade's two 0.01% pixel violations are in a world that needed 65 frames to be ready. The proof notes such a
    world's frame counters as differing.
  - The cause is in shadows.ts. The boxed signature places a `THREE.BatchedMesh` by its own bounding sphere and keeps
    that sphere "until it moves", where moving means its matrix (`moved`). The parked batches never move: CARS'
    `ParkedCars.bound` changes their spheres in place as cars are shown and hidden.
  - So a fresh page keeps the sphere it judged before the frozen place's cars were shown. It judges the batch outside
    the box, never holds it, and three draws it into the moving map. A rebuilt world is judged with that place's cars
    already shown, so it holds the batch.
  - Either way the shadow is drawn, by the moving map or by the cached one; the cost is up to 4 draws a frame. A batch
    held with a stale sphere could miss a newly shown car's shadow until the cached map's next redraw (about 11 frames
    in motion).
  - **The fix** (shadows.ts, made by the integrator after the sweep; the test is "final sweep: a batched mesh whose own
    sphere changes in place" in tests/real-picture-boxed-signature.test.ts, failing before it):
    - a caster with a sphere of its own is moved when that sphere is written in place or dropped (four numbers read);
    - its share carries the sphere, so the cached map is drawn again when other cars are shown or hidden inside the box
      (before, a held batch kept the shadows of the cars it showed at the last redraw);
    - an empty sphere (a batch showing nothing) is outside every box;
    - such casters are read every frame wherever they stand (a few dozen: the flora's and the parked cars' batches),
      because a page standing still has no other judgement to find a car shown since the last one.
  - **After the fix** (`output/r27/final/proof/`): Nara 0:0.5 passes, its fresh real load drawing the rebuilt worlds'
    415 calls and 1,755,130 triangles (419 and 1,834,490 before). Arcade 0 is back to its 10 old trunk-shadow counts
    alone, in the pixel and clean pictures (980 triangles fewer after any rebuild, as on the round's base); the 18
    parked-batch violations and the two pixel differences are gone.
- **Old pictures against the round's base** (after the sweep, by the integrator; `output/r27/final/proof/oldpics/`, the
  proof's pixel chain served from c69e000 and from the tip with the same tool). The arcade 0 frames had moved by 0.06% of
  pixels and the pixel world drew 91 calls and 156,604 triangles fewer than the base's. Two causes, both fixed:
  - machiya() (CITY's fifth pass): the evening-trade line stood between `if (painted)` and its `else`, so every painted
    townhouse front built the plain lattice front behind it, in every picture. Of 918 lots on a street through all the
    districts, the 65 townhouses' geometry differed from c69e000's in the pixel and clean pictures; none does now
    (`tests/real-picture-old-geometry.test.ts`, failing before the fix).
  - `ENCLOSED_SHADOW` (item 4, above) applied in every picture: the coupe's cabin and brakes, 91 shadow draws at arcade 0.
    Now in the real picture only.
  - After both: equal draw calls and triangles to the base at arcade 0 (825 and 4,398,383 fresh) and at Tokyo 0:0.95,
    Irohazaka 0:0.3, Nara 0:0.5, Aizu 0:0.45 and Kyoto 0:0.262; rebuilt frames within 16 pixels of the base's. Arcade 0
    keeps its 10 old trunk-shadow counts, as the base does.
- **Kyoto 0:0.262, open** (`output/r27/final/proof/kyoto-*`): a pixel world built on a page that began in real sometimes
  differs from a pixel page's own in two spots of the pixel picture's lamp columns on the wet pavement (0.4% of pixels,
  0.02% by more than 12), and a second rebuild on that page keeps it. 1 run in 6 without the parked-batch fix, 5 in 7
  with it, before and after the townhouse fix alike; equal draws, triangles and recorded materials. The doc's known
  gaps carry it.
- Soak (`soak/`: Tokyo in real, three round trips to pixel and clean, a restart, three course changes to Irohazaka and
  back): no GL or console error or warning, one context, two intervals, no timeouts. Real worlds hold 229-238
  programs and 250-283 textures; the heap is 391 MB.

## Measuring

`scripts/real-picture-perf.mjs` (paired in-page GPU timing, a b b a every drawn frame, each frame's WebGL draw and the
game's 2D `drawImage` hand-off inside one timer query; see its header). Built-in toggles switch each stage off; a
comparison with the pixel or clean picture is a fresh page of that picture (an in-page switch across real and not real
builds a new world), and `--cpu` refuses pictures across the page's family. Wrap every run in the capture lock.


For a moving Arcade replay, start Vite and run the following from the project root. Replace the URL
with the actual development server address. Use the same viewport and route when comparing builds.

```sh
sh scripts/lib/capture-lock.sh node scripts/real-picture-perf.mjs \
  --url http://127.0.0.1:5173 --size 1440x810 --scene arcade0@0.012 \
  --toggles null --drive 0.04:135 --driveFrames 220 --cpu real --out output/arcade-profile
```

The replay measures renderer cost along a fixed path. To measure displayed gameplay separately, use
the live race loop with automatic quality. A replay omits part of the game loop and its frame pacing.
