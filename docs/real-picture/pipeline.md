# The real picture: pipeline (round 26)

The real picture (`?picture=real`) draws a photorealistic world with the cars kept as pixel art on purpose. This
section covers the frame the pipeline builds around every other area's work: `src/game/three/real/pass.ts` and its
modules (`pipeline-glsl.ts` shaders, `fullscreen.ts` targets and triangle, `pass-math.ts` and `scale.ts` tested pure
parts, `car-fallback.ts`, and the contracts other areas use).

## Frame order

| # | Stage | Target | Notes |
|---|---|---|---|
| 0 | Shadow maps | three's | Drawn inside a top-level render through a camera that sees nothing (a 1 x 1 frustum 10,000 km ahead, the main camera's layers), with the cars VISIBLE, so they cast into the world; the world and car passes then reuse them (three keeps light state only inside `render()`, so `shadowMap.render` cannot be called on its own). |
| 1 | World | RGBA16F + DEPTH24 texture, output size, drawn in a scaled viewport | The scene without the cars (`carLayer.hideForWorld()`), single sample, linear HDR, alpha = 1 - gloss (`gloss.ts`). `realSsrOn` is 1 only during this pass. Without renderable half floats the pass falls back to the cinematic frame. |
| 2 | Car layer | CARS' `real/car-layer.ts` (picked up by `import.meta.glob`), else `car-fallback.ts` | Unjittered camera, art grid of whole output pixels, premultiplied HDR + coverage, smooth radiance for the trace; GLSL `carLayerAt` / `carLayerDistanceAt` (/ `carLayerRadianceAt`). Preparation calls only the layer's own `prepare`. |
| 3 | World anti-aliasing | output size | `aa` 1 (default): FXAA-class edge filter on display-referred luma, combined with the upscale from the world viewport. `aa` 2: temporal upscaling (Halton jitter, depth reprojection, YCoCg variance clip, Catmull-Rom history). |
| 4 | Car composite | output size | Nearest art cells, depth-tested per output pixel against the world (a rail in front cuts a cell). Depth is read where the (jittered) world shows each pixel. |
| 5 | Reflections | ½ x ½ output | Trace buffer (radiance of world + the cars' smooth radiance, nearest car of each 2 x 2 footprint, combined view distance); one ray per wet receiver (perspective-correct linear march, bisection, a recheck at the refined point; car texels launch none); the ground's slope from ROAD's `soraRealGroundSlope(world, footprint, gloss)` bends upward receivers; Fresnel (F0 .02) applied once, mixed with `scene.environment`'s PMREM at the film roughness by the hit's confidence (edge, distance and toward-camera fades; open sky only where the ray leaves over sky). Then a seven-level vertical-only pyramid (H/2 .. H/128 of the trace); the composite picks the level from the image-space footprint (film roughness, receiver-to-hit distance, eye distance), so lamps make long columns down a wet road. |
| 6 | Late layer | output size, depth rebuilt from world + cars | Objects on `REAL_LATE_LAYER` (4): rain, spray, sparks. After AA and reflections, so they never ghost or mirror twice. |
| 7 | Bloom | ½ .. 1/64 | Threshold-free, 13-tap down (Karis average on the first level), tent up. |
| 8 | Output | canvas | Exposure x white balance (LIGHT's `useRealLight`), one tone map (ACES default; Neutral, AgX), sRGB, grain, vignette. |

The race canvas follows the display up to 4K in the real picture (`real/canvas.ts`); the world stays at about 1080p
(`maxWorldPixels`) and the output-size stages run at display size.

## Contracts for the other areas

- Gloss: `decorateRealGloss(material, glsl)` (`real/gloss.ts`): writes `1 - gloss` into the HDR alpha (opaque
  materials) and removes `gloss x realSsrOn` of the material's environment specular, which the reflections replace.
- Ground slope for the reflection rays: `setRealGroundSlope(glsl, uniforms)` (`real/ground-detail.ts`); the GLSL must
  define `vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss)`.
- Light inputs: `useRealLight({ exposure, white, bloom, haze })` (`real/frame.ts`).
- Frame snapshot (read only): `realFrame` (`real/frame.ts`), published by `RaceWorld.draw` just before the pass.
- Late layer: `REAL_LATE_LAYER` (`real/late.ts`).
- Car layer: `CarLayerModule` (`real/car-contract.ts`).

## Options (`window.__soraReal.configure('pipeline', {...})`)

See `pipelineOptions` in `real/pass.ts`: `scale` (0 = dynamic), `maxWorldPixels`, `aa`, `feedback`, `ssr`, `ssrSteps`,
`ssrDistance`, `stretch`, `bloom`, `cars`, `tone`, `exposure`, `grain`, `vignette`.

## Frame budget and slow GPUs

With `scale: 0` the controller in `real/scale.ts` walks `QUALITY_LADDER`: the world's scale (within the 1080p cap)
1 .. .5, then fewer reflection steps (28 .. 12), last the reflections off (the materials then keep their environment
specular). It steps down after 12 frames over budget and climbs only after 120 consecutive frames whose predicted
cost one rung up fits 82% of the budget. It reads `EXT_disjoint_timer_query_webgl2` when the browser has it, frame
intervals otherwise (Safari: it probes one rung up and doubles the wait after a probe that drops frames).

## Measuring

`scripts/real-picture-perf.mjs` (paired in-page GPU timing, a b b a every drawn frame, each frame's WebGL draw and the
game's 2D `drawImage` hand-off inside one timer query; see its header). Built-in toggles compare the real picture with
the pixel and clean pictures and switch each stage off. Wrap every run in the capture lock.
