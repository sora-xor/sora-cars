# The real picture: the road (round 26, ROAD)

The ground you drive and walk on in the real picture (`?picture=real`): photoreal wet asphalt that PIPELINE's
screen-space reflections mirror, the paint and iron set into it, kerbs, pavements and guard rails. Everything here is
built only while `isRealPicture()` holds (constant for a race world); the pixel and clean pictures build exactly as
before.

## Files

| File | What |
|---|---|
| `src/game/three/real/road-glsl.ts` | Shared GLSL and uniforms (`realGroundUniforms`): rain rings, the asphalt's undulations, the basin field and water level, and `soraRealGroundSlope(world, footprint[, gloss])`, which PIPELINE's reflection rays bend by (registered with `setRealGroundSlope`). Pure math, GLSL 3 safe. |
| `src/game/three/real/road.ts` | `decorateRealAsphalt` (the road), `decorateRealCover` + `REAL_COVERS` (gutter, kerb with tactile blocks, frontage paving), `setRealRoadCrossings`, `updateRealGround`, the `road` options. |
| `src/game/three/rail-finish.ts` | `decorateRealRail`: galvanized W-beam and posts. |
| `src/game/three/infrastructure.ts` | `guardrailGeometry(rolled)`: the W-beam with welded (round-shaded) folds; the kerb cover. |
| `src/game/three/street-pools.ts` | In the real picture every receiver takes the lamp and shop pools through the full BRDF (diffuse and GGX specular). |
| `src/game/three/period-city/street.ts`, `index.ts` | Zebra flats skipped in the real picture; `PeriodCity.zebraCrossings()` for the road's painted crossings. |
| `public/assets/r26/road/` | `manhole-cover-v1.webp` (512², 98.7 KB), `drain-grate-v1.webp` (512x256, 45.4 KB): Codex `image_gen`, prompts in `docs/art-prompts/r26-road.json`. |

## The asphalt

- Road space from the ribbon's UVs (lateral and progress metres) plus a `roadWidth` attribute (half width) added to the
  road ribbon in the real picture only.
- `asphalt_02` at its authored 3 m (3.2 m across), sampled twice at two scales/offsets blended by a 7 m world field, so
  its cracks do not repeat in a grid. Albedo: scan x `albedo` (.82) — linear mean about .085 dry.
- Water: a film from the road wetness. A damp road (wetness .4-.7) is filmed in patches (a 3 m world field against a
  threshold that falls with the wetness, its edge filtered to the pixel): each place is either bare darkened aggregate or
  film, never one averaged sheen. Standing water where `basin + wheel tracks + gutter - crown` rises over the water level
  (shared `soraRealBasin`, `soraRealWaterLevel`): none on a damp road, about a quarter of a soaked road in rain, mostly in
  the wheel tracks, low basins and the gutter, with long calm filmed stretches between. Paint, manholes, grates part it.
- Where it rains the road is soaked: `updateRealGround` takes max(race weather, LIGHT's rain in the picture) and wets
  the road to at least 1.25 x that.
- Roughness (perceptual): dry .6-.92 by the scan minus tyre polish in the wheel tracks (damp bare aggregate .8-.9); film
  .25-.45 damp, .06-.14 soaked; standing water .05 (+ unresolved rings). Far off, the share of the aggregate the water
  does not fill turns its tilts into roughness (no sparkle). Gloss = 1 - roughness (x (1 - .6 metal)). F0 .04 dry, .02
  under water.
- Albedo: damp bare aggregate x .72, under a film x .42, under standing water x .33; oil drip lines in the lane centres;
  lighter polished tracks by day. Repairs: in some 31 m stretches a patch of newer (darker, or old and paler) asphalt
  over part of a lane with tar-sealed cut edges; in some 47 m stretches a crack sealed with tar wandering along a lane
  (tar: near-black, roughness .38 dry).
- Normal: the scan's aggregate, flattened under water; the film follows 2-15 mm undulations; rain rings on standing water
  (faint on the film); 6 mm wheel-track ruts and the gutter's running water in rain as road-space slopes turned into world
  slopes with the screen Jacobians. Every band fades by the pixel's footprint before it can alias.
- Markings in the shader (box-filtered, no ribbons, no z-fight): 15 cm edge lines at .945 w, the 5 m / 5 m dashed divider
  at .48 w, the yellow double centre line; 1986 ladder crossings (梯子型: bars plus rails across their ends, as Japan painted
  them before 1992) and stop lines from `PeriodCity.zebraCrossings()` through a 16 m bucket table (row 0), and the diamond
  marks (横断歩道あり, a 1.5 x 5 m rhombus outline) 30 and 50 m before each crossing in the approaching lanes (traffic keeps
  left: lateral > 0 runs toward +progress; row 1). Paint is worn by the wheel tracks and the aggregate, stands proud of
  standing water, and keeps a rougher film (.3) than the asphalt. The dash filter integrates the square wave exactly at
  any footprint (no .5 shortcut), on the phase only.
- Manhole covers (in 42% of 23 m stretches, in a lane) and drain grates (70% of 15 m stretches, each side, at the kerb)
  from the generated decals, looked up with explicit gradients.

## Covers, kerb and rail

`decorateRealCover`: wet only where the face looks up (vertical risers and the poles sharing the kerb's material stay
matte), filmed in patches while drying like the asphalt, own film roughness (gutter .22 with its running water, kerb
granite .32, flags .3), porous darkening, faint undulation and rings. The kerb's walkway gets yellow warning blocks (two rows of 30 cm, 5 x 5 domes) at each crossing.
`decorateRealRail`: zinc as metal (.82), spangle and white-rust patches, grime low, a rain film on faces that look up and
beads on the rest; gloss at most .45.

## Live options (`window.__soraReal.configure('road', {...})`)

`puddles` (1), `ripples` (1), `film` (1), `albedo` (.82), `filmF0` (.02), `wetBias` (0), `debugGloss` (0: 1 shows gloss
as a false colour), `ssrPreview` (1: sets PIPELINE's `realSsrOn` while the stub pass draws).

## Contracts

- Gloss only through PIPELINE's `decorateRealGloss(material, 'soraRealGroundGloss')` (rule F2: the probe reflection steps
  aside by the gloss while the pipeline's reflections run).
- `setRealGroundSlope(REAL_GROUND_GLSL, realGroundUniforms)` once, in the RaceWorld constructor.
- `updateRealGround(wetness, rain, time)` per frame from `world.ts`; it also reads the rain LIGHT registers with the
  pipeline (`realLight().rain`, last frame's), so no swap is needed at merge.
- PIPELINE's reflection rays may call the 3-arg `soraRealGroundSlope(world, footprint, gloss)` (pooled = gloss > .9:
  level water with rings; film: the undulations and faint rings) or the 2-arg form (basin-only estimate).
- NATURE's water uses `soraRealRipples` (rings: density ramps in from zero rain, the `ripples` option scales height).
