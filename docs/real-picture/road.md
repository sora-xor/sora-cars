# The real picture: the road (round 26, ROAD; round 27 below)

The ground you drive and walk on in the real picture (`?picture=real`): photoreal wet asphalt that PIPELINE's
screen-space reflections mirror, the paint and iron set into it, kerbs, pavements and guard rails. Everything here is
built only while `isRealPicture()` holds (constant for a race world); the pixel and clean pictures build exactly as
before.

## Files

| File | What |
|---|---|
| `src/game/three/real/road-glsl.ts` | Shared GLSL and uniforms (`realGroundUniforms`): the baked noise texture (`soraRealNoise`, 256², mipmapped: value noise, its gradient, a second noise; baked on first real use, `realGroundNoise`), rain rings, the asphalt's undulations, the basin field and water level, and `soraRealWaterSlope` / `soraRealGroundSlope(world, footprint, gloss)`, the one slope the materials shade with and PIPELINE's reflection rays bend by (registered with `setRealGroundSlope`). GLSL 3 safe. |
| `src/game/three/real/road.ts` | `decorateRealAsphalt` (the road), `decorateRealCover` + `REAL_COVERS` (gutter, kerb with tactile blocks, frontage paving), `setRealRoadCrossings`, `updateRealGround`, the `road` options. |
| `src/game/three/rail-finish.ts` | `decorateRealRail(material, finish = 'zinc')`: galvanized W-beam and posts; `'paint'` (round 27) the pipe rail's pale paint. |
| `src/game/three/infrastructure.ts` | Round 27: `PedestrianRails`, `pedestrianRail(district)`, `pedestrianRailGeometry()`, `pedestrianPostGeometry()` (the shopping streets' pipe rail, real picture only). `guardrailGeometry(rolled = isRealPicture())`: the W-beam with welded (round-shaded) folds in the real picture only (world.ts's construction line is unchanged; the pixel and clean pictures keep the faceted beam, A/B at output/r26/road/shots/rail-pixel-ab-sheet.png); the kerb cover. |
| `src/game/three/street-pools.ts` | In the real picture every receiver takes the lamp and shop pools through the full BRDF (diffuse and GGX specular); the lamps' distribution is LIGHT's (`streetLampProfile`, a road luminaire's batwing). |
| `src/game/three/period-city/street.ts`, `index.ts` | Zebra flats skipped in the real picture; `PeriodCity.zebraCrossings()` for the road's painted crossings. |
| `public/assets/r26/road/` | `manhole-cover-v1.webp` (512², 98.7 KB), `drain-grate-v1.webp` (512x256, 45.4 KB): Codex `image_gen`, prompts in `docs/art-prompts/r26-road.json`. |

## The asphalt

### Painted asphalt and reflected street lights

On dry roads, broad cool shadow patches deepen toward the kerb and finer flecks pick out the aggregate.
On soaked streets, an indigo wash holds the darker values between the lamps. Paint wears away in small chips
across both surfaces. The marks follow the ribbon in metres, so they stay on the asphalt through camera turns.

The soaked street picks up broken reflections from up to twelve street lamps and five lit shop windows ahead.
`updateRealRoadLamps` projects their bearings from the race camera after it moves. The shader draws the amber
reflection and its narrow red rim together. The shops also contribute their own colours. The strokes blend
between sizes as the road recedes, with less variation at speed.
The shader limits this effect to the race view so the car's local reflection probe never sees the camera's glints.
The aerial view skips the effect. The reflections use the existing road material and noise texture.

The reflection trace gives less weight to the bright horizon where the film is seen from a low angle. Open water
and the standing water in puddles keep their own reflection strength. For a live comparison, set
`window.__soraReal.configure('road', { lampScatter: 0 })` to switch off the lamp and shop glints.
Set `strokes` (default 1) to 0 to remove the pigment treatment independently.

### Surface

- Road space from the ribbon's UVs (lateral and progress metres) plus a `roadWidth` attribute (half width) added to the
  road ribbon in the real picture only.
- `asphalt_02` at its authored 3 m (3.2 m across), sampled twice at two scales/offsets blended by a 7 m world field, so
  its cracks do not repeat in a grid. Albedo: scan x `albedo` (.82) — linear mean about .085 dry.
- Water: a film from the road wetness. A damp road is filmed in patches (a 3 m world field against a threshold that
  falls with the wetness, its edge filtered to the pixel): each place is either bare darkened aggregate or film, never
  one averaged sheen. The filmed share: none up to .45, 2% at .55, 17% at .6 (the arcade's clear mountain night and
  the damp street moods keep a few wet patches, not a mirror), 73% at .7, 93% at .75, all from .85 (Tokyo's damp
  default; before: 35% at .55, 58% at .6, all from .75). Standing water where `basin + wheel tracks + gutter - crown` rises over the water level
  (shared `soraRealBasin`, `soraRealWaterLevel`): none on a damp road, about a quarter of a soaked road in rain, mostly in
  the wheel tracks, low basins and the gutter, with long calm filmed stretches between. Paint, manholes, grates part it.
- Where it rains the road is soaked: `updateRealGround` takes max(race weather, LIGHT's rain in the picture) and wets
  the road to at least smoothstep(.02, .3, rain) (a drizzle of .2 soaks it to .7; .3 and over to 1), so the dawn arc's
  lowered wetness never leaves tan damp patches under rain.
- Roughness (perceptual): dry .6-.92 by the scan minus tyre polish in the wheel tracks (damp bare aggregate .8-.9); film
  .25-.45 damp, .08-.14 soaked; standing water .045-.07 (with unresolved rings). Soaked film and standing water do not
  overlap, so the gloss alone tells them apart (the shared slope below). Far off, the share of the aggregate the water
  does not fill turns its tilts into roughness (the glints are the sparkle's, below). Gloss = 1 - roughness (x (1 - .6 metal)). F0 .04 dry, .02
  under water.
- Albedo: damp bare aggregate x .72, under a film x `wetAlbedo` (.21; was .42: critique2 B1, the near wet road was a
  lamp-lit brown sheet, median luma 62 at tokyo:0:0.95 against the target's 33; at .21 it is 40, at .14 31), under
  standing water x .78 of that. The paint keeps .84 of its own under a film, so wet lines stand out more than dry
  (paint against asphalt at 0:0.95 3.6 -> 5.3 times, 0:0.62 10 -> 17, 0:0.25 15 -> 25, the rainy dawn 3.3 -> 3.7;
  the paint itself unchanged); oil drip lines in the lane centres;
  lighter polished tracks by day. Repairs: in some 31 m stretches a patch of newer (darker, or old and paler) asphalt
  over part of a lane with tar-sealed cut edges; in some 47 m stretches a crack sealed with tar wandering along a lane
  (tar: near-black, roughness .38 dry).
- Normal: the scan's aggregate, flattened under water; then the water's slope from the final gloss through
  `soraRealWaterSlope` (rain rings on standing water and, at .35, on the film; under a film: the aggregate's grain, 1-2
  mm over 1.6 and 2.5 cm on lattices turned 37 degrees apart; the fine break-up band at the pixel's own scale (two
  octaves of the noise either side of three footprints, power-of-two wavelengths from 4 cm cross-faded like mip levels,
  each world-anchored, at a 1.6% slope: every lamp column and tail-lamp track breaks into a stack of short dashes with
  dark gaps a few pixels tall, finer toward the horizon, about a tyre's width at 10 m); and a slow wander, 4 and 10 mm
  over 0.7 and 1.7 m, slopes about half a percent, which bends whole streaks but never folds them. No band is fixed at
  the 10-20 cm cell scale: a fixed 9-22 cm band (round 26 m3c) folded the cars' reflections close up into a cellular
  net of loops. Rain rings: two sparse layers (to 4.5 and 7 cm, each drop its own size, anywhere in its cell, at most a
  third of the cells a period, about 0.4 s) and, in heavy rain, a dense one (`dense`: 1.4-2.5 cm in 8 cm cells, each drop in
  its cell's middle half, six in ten firing a period, each gone in .15 s, nine frames; a drop near its cell's edge
  splashes smaller, so no ring is cut by its cell). Each ring is filtered by the pixel's footprint along its own radius (a box f wide adds f^2 / 6 to the
  crest's w^2 and takes its slope down by (w / w')^3): on the grazing road a ring's arcs that run toward the eye stay
  sharp and those facing it blur, as a ring seen low does, so the rings show close up instead of fading wherever the
  pixel's long axis cannot hold them (the asphalt passes its footprint as two vectors; PIPELINE's rays, the covers and
  NATURE's water the isotropic form)), exactly what PIPELINE's
  reflection pass computes from the gloss it reads back; plus the material's own 6 mm wheel-track ruts and the gutter's
  running water in rain (road-space slopes turned into world slopes with the screen Jacobians). Every band fades by the
  pixel's footprint before it can alias; the noise is the baked texture, read at the footprint's mip.
- In motion, each band's filter is also anisotropic: the pixel's footprint plus the camera's travel over one 60 Hz
  frame (`soraRGTravel()`: half the paving joints' per-tick travel, `soraPavingTravel`, which world.ts sets from the
  player's speed; 1.16 m at 250 km/h) along the direction of motion, applied analytically to each band's one read
  (`soraRGNoiseMoving`, the critic's zero-cost form; no extra samples). The gradient's component along the travel
  fades as the travel nears the band's wavelength (`soraRGKeep(t, 1.)` in wavelengths), so a band the camera crosses
  within a frame no longer boils; across the travel the band keeps what averaging it over the travel would leave of
  its spread, about sqrt(.45 / t) (a tenth of the grain at 250 km/h). The stones' facet share narrows about its mean
  the same way (the square root of the stones in the footprint over those crossed); the rain rings fade once a
  frame's travel nears their size (their slope becomes roughness); the gutter's flow too. The dashes smooth into the
  lamp's column and the tail-lamp track (CARS's streak reads the same undulations, so it follows), and come back as
  the car slows. Standing, every read is the standing one, bit for bit. PIPELINE's reflection rays bend by the same
  slope, so they follow without a change of their own. The first version sampled along the travel (textureGrad, 16
  anisotropic taps a read): calm, but 1.6-1.8 ms a frame at speed (paired, p10), so it was replaced.
- Markings in the shader (box-filtered, no ribbons, no z-fight): 15 cm edge lines at .945 w, the 5 m / 5 m dashed divider
  at .48 w, the yellow double centre line; 1986 ladder crossings (梯子型: bars plus rails across their ends, as Japan painted
  them before 1992) and stop lines from `PeriodCity.zebraCrossings()` through a 16 m bucket table (row 0), and the diamond
  marks (横断歩道あり, a 1.5 x 5 m rhombus outline) 30 and 50 m before each crossing in the approaching lanes (traffic keeps
  left: lateral > 0 runs toward +progress; row 1). Paint is worn by the wheel tracks and the aggregate, stands proud of
  standing water, and keeps a rougher film (.3) than the asphalt. The dash filter integrates the square wave exactly at
  any footprint (no .5 shortcut), on the phase only.
- The player steers by the lines, so they must read in every mood and weather. 1986 paint carries glass beads: it is
  retro-reflective. `soraRealPaintDirect` wraps `RE_Direct` (after the road finish's wrapper, before main), so every
  direct light (three's head-lamp spots, the street pools' lamps and shops) also returns `paintRetro` (3) times its
  perpendicular illuminance toward its source in a lobe about 4 degrees wide (exp(-a^2 / 2(.07)^2), a the observation
  angle seen from the paint), in the paint's own colour, blunted to .7 under a film. Game-tuned above a wet bead's
  physical .1-.3 because the race's head lamps are dim beside its street lamps. A lane line 15-30 m ahead lights up in
  the player's lamps; the asphalt beside it gets nothing. And a sky-glow floor on the paint alone (`paintGlow` .5,
  irradiance): a line with no lamp in reach still reads as a pale band, while the wet asphalt (albedo about .04) stays
  as dark as the scene's own light leaves it. On a soaked road (wetness .6 to .95) the two fall to `paintRetroSoaked`
  (1) and `paintGlowSoaked` (.2): a film drowns most of the beads' return, so the lines fall in and out of the lamps'
  light as in the target, where at 3 and .5 the double yellow beyond the cars turned white (Codex's critique 3, B2).
- Sparkle: the aggregate's glinting stone tops as a white-noise mask (`soraRealFacets`: one in four 7 mm cells, a
  512-cell tile of 3.58 m turned 23 degrees to the world, mipmapped and anisotropy filtered), so each pixel reads the
  share of glinting tops in its own footprint: pin-point glints and gaps close up, evening out with distance as a pixel
  takes in more stones, with no scale of its own and no crawl (world-anchored, texture filtered). Each direct light's
  specular on the asphalt (lamps, shops, head lamps: the `soraRealPaintDirect` wrapper) takes that share over its mean
  (up to 4); where a pixel holds more tops than its mean they also rough the film's mirror (gloss down by up to .45),
  so reflections break into dashes. Not on paint, covers or standing water.
- Glints (`glints`): where a second, coarser draw of the same stones (turned 48 degrees, 1.37 times the size) meets the
  first, 1 in 16 of the close film is a tilted top; only a pixel mostly on one glints (smoothstep(.35, .8) of the
  joint share), so they are sparse points, not a glitter, and a pixel holding many tops (far off, or moving) averages to
  none. Each lamp reaches them through a lobe of roughness .2 (wider than the film's), 8 times the film's reflectance,
  in the same light wrapper: a lamp's mirror column breaks into points with a few about it. World-anchored, filtered
  like the sparkle (in motion along the travel too). The rain rings' ridges glint through the same lobe, on the film
  and on standing water: `soraRealRipples` also returns each ridge's share of the pixel (all of a ridge wider than the
  pixel, its width over the pixel's otherwise; by the ring's fade), at 3 times a top's (`ridges`: water's ridges are
  smoother mirrors than stone), so arcs of points come and go round each drop where a lamp is in reach. Filtering a ring's slope alone left the dense rings invisible: averaged over a pixel a
  ridge's tilt is a few degrees, while its slopes in fact sweep through every tilt and so mirror any lamp in reach.
- Manhole covers (in 42% of 23 m stretches, in a lane) and drain grates (70% of 15 m stretches, each side, at the kerb)
  from the generated decals, looked up with explicit gradients.

## Round 27 (ROAD)

Sheets (BEFORE | AFTER | TARGET) under `output/r27/road/` (`item1/`, `item3/`, `item5/`, `item6/`, `item7/`).

- **Soaked film = water pockets between the stones** (`road-glsl.ts` `soraRealPockets`, `soraRGPocketOctave`). Where the
  film is soaked (gloss .9-.97) its slope takes a mosaic of shallow dishes, each tilted its own way (tilt .048, dish
  .056): Voronoi cells at the pixel's own scale (2.5 cm x 2^k from three footprints, two octaves cross-faded like mip
  levels, four cells searched about the nearer corner, not nine), world-anchored. Across a rim the water's slope runs
  from one pocket's to the next (continuous surface). In motion the cells are drawn long along the travel (stretch up
  to 32), so a still at speed stays fragmented and frame to frame the pattern holds instead of boiling; what the travel
  crosses beyond that fades into roughness (`lost`, which also widens the lamp lobe). The tops between pockets (their
  rims, close up only) are rough (.34) and paler wet stone. A lamp's mirror column and the shop signs' reflections
  (PIPELINE's rays bend by the same slope) break into bright fragments over dark ground. Option `pockets` (1).
- **The lamp lobe on soaked film and standing water** (`soraRealPaintDirect`): a short-tailed Beckmann lobe as wide as a
  1986 mercury lamp's lens (`LAMP_LOBE` .007), the water's roughness and the pockets' unresolved slope, in place of
  GGX, whose long tail laid a smooth glare round each point lamp (intensity 420 against a lens LIGHT draws at ~40),
  softly capped at `lampMirror` (6, scene-linear, hue kept). Where a pixel is all film, `RE_Direct` is skipped (its GGX
  would be thrown away) and three's diffuse added with the same Fresnel share: the lobe costs less than the GGX it
  replaces. Option `filmLobe` (1; 0 = plain GGX for A/B). Standing water's roughness .012-.024 (was .045-.07); the
  kerb puddles .018 (so they stay above the .97 standing-water gate).
- **Rain rings** 7.5 and 12 cm (cells .7 and 1.1 m), on the soaked film at half height too, and kept whole until the
  frame's travel is 4.5 times their size (gone at 11): at the target's 63 km/h the near rings stay; round 26 had none
  above about 50 km/h, so the stills (taken at about 159 km/h) never showed one. The stills' speed: the shots tool's
  travel is about 1.47 m per 30 Hz tick; `configure('road', { motion: .4 })` emulates 63 km/h.
- **Covers**: wet cast iron keeps .3 of its albedo (was .7: a pale dry disc), grates .4; the cover's recesses take the
  film's lobe, a dark seam at the frame's joint, a darker 12 cm collar of the asphalt laid round the frame.
- **The Second Irohazaka one way uphill** (`realRoadOneWay(route)`, `soraRealOneWay`, set by `setRealRoadCrossings(crossings,
  route)` each course build). Verified: the Second Irohazaka (Umagaeshi to Akechidaira) opened in 1965 as the uphill
  road, one way, two lanes, when the old road became the First Irohazaka downhill; the stretch beyond Akechidaira to the
  lake stayed two-way until 2019 (outside the course). Not found: the exact 1986 lane paint (white dashed lane line or a
  yellow no-lane-change line in the hairpins). Painted: the standard two-lane one-way layout, white edge lines and a
  white dashed lane line down the middle (5 m on 5 m off), no yellow centre line; the wheel tracks follow the two lanes.
  The pixel picture and the driving rules are unchanged (the owner's mock-ups still show a yellow centre line).
- **Pipe rails on shopping streets** (`PedestrianRails`): districts kanda, town, nikko, onsen, residential, office and
  government take two 48 mm pipes (0.8 and 0.45 m) on capped posts every 2.5 m, painted pale cream, chipped to rust and
  grimed low, filmed in rain; open roads (forest, park, moat, harbour, rural, the mountain climb) and arcade courses keep
  the W-beam. Visual only: collision unchanged, so no gaps at shop doors or crossings (a gap would show a way off the
  road the cars cannot take). Made on the first real frame and out of the scene in the other pictures.
- **Dry kerb strip**: by day the outer metre is dusted pale in drifts and the edge line half dusted over (gone by a
  wetness of .4); the last 25 cm stained dark; the wheel tracks smoother (-.18) and paler (+14%).
- **Second pass** (sheets under `output/r27/road/p2/`):
  - The sun and moon (three's directional lights, told apart in the wrapper by their direction uniform) keep GGX on
    soaked film; only lamps take the lamp-wide lobe. The dusk scenes' duller road after integration is LIGHT's new
    sky, not the road: the round 26 road files on the integrated build give the same frame (`p2/dusk/sheet-r26road.png`).
  - Sheen (`sheen` 2, `sheenRough` .3, `sheenCap` .05): the street's environment (`getIBLRadiance` at the rough share's
    roughness) with water's Fresnel on soaked film and standing water, added after PIPELINE's gloss rule took the
    mirror's share away; softly capped at a scene-linear luminance so a day or dawn sky adds almost nothing on top of
    the mirror that already returns it. At night it carries the deck's violet glow into the gaps and the far road.
  - Pocket tail (`pocketTail` 4): a pocket's tilt grows by 1 + 4 m^8 with its hash's radius m, so about one in twenty
    cells tilts past .12 (the stone tops' wet faces) while the median stays near the first pass's.
  - Wet flags and gutter: soaked, a third of their albedo (`darken` .36/.45) and roughness .11 (gloss .89, just under
    the pocket band: no pocket cost on pavements, in the materials or the rays). CITY's shop pools (period-city
    shop-light.ts) lay diffuse light over the wet flags and hide most of their mirror (`p2/pave/sheet-crop2.png`).
    Seventh pass: soaked to about the soaked asphalt's albedo, see below.
  - Quality ladder: `scale.ts` rung 2 (full scale, after the occlusion) and every later rung set `pockets: false`;
    pass.ts reports each rung to `setRealGroundRung` (ground-detail.ts), which sets `soraRealPocketRung` for the
    materials and the reflection rays at once.
- **Third pass** (sheets under `output/r27/road/p3/`):
  - Long columns: PIPELINE's reflection composite adds, on soaked receivers only (gloss .9-.97), the stretch
    pyramid's longest level (about 64 trace rows), softly capped in luminance (`soakedTailCap` .5) so lamps and car
    lenses, whose columns are analytic (the road's lobe, CARS's streaks), add only a faint glow; the ownership alpha is
    untouched. Gain `soakedTail` 2, through `realSoakedTail` (ground-detail.ts), bound in pass.ts.
  - A soaked receiver's missed ray reads the environment at least `missRough` (.15) rough
    (`soraRealGroundMissRoughness`, part of the ground-detail contract; the flat default returns 0).
  - Lines touched in PIPELINE's files: pipeline-glsl.ts (the reflection fallback line, the `soakedTail` uniform, the
    composite's soaked block after its reflection line); pass.ts (the ground-detail import, `soakedTail: realSoakedTail`
    in the composite's uniforms).
  - Pocket cost: the reflection rays take one octave (`soraRealPocketsRay`, the nearest), the material cross-fades
    over a fifth of each doubling.
  - `oneWay` (1): the Second Irohazaka's one-way paint as a live option.
- **Fourth pass: period paint and furniture** (sheets under `output/r27/road/p4/`; option `periodPaint`, 1):
  - `real/road-marks.ts` plans each course once, the same every time, from its line, districts, zebra crossings and
    bridges (`planRoadMarks`; world.ts calls `setRealRoadMarks` after `setRealRoadCrossings`). Corners are peaks of
    the heading change over 30 m (40 m clusters); |turn| ≥ 1.75 is a hairpin. The courses have no side streets, so
    止まれ and its stop bar go in each approach to a town corner (13 m before the peak), never near a crossing or a bridge;
    40 in town and 30 on the mountain go every ~400 m per direction (both lanes one way); バス boxes stand on straight town
    kerbs at least 450 m apart, never on a bridge or near a corner or crossing. A 192 m cell picks the centre line
    (double yellow, single, passing allowed from one side, white dashed), forced double near corners, crossings and
    bridges. Shopping districts (kanda, town, onsen, nikko) get a dashed yellow edge and yellow kerb paint. Mountain
    stretches get cat's-eyes every 8 m. Narrow town streets get concrete 側溝 lids (50 cm, lifting slots, one in eleven
    steel grating) with the edge line moved in.
  - The asphalt was at 16 texture units: the marks share the crossings table (RGBA float, 5 rows: crossings,
    diamonds, left and right lettering, the zone), and the glyphs (止まれ, 40, 30, バス, drawn per course from the
    page's font, `drawRealWords`) are the green channel of the facet texture (now RG). Lettering wears in the wheel
    tracks and flakes with the asphalt; 45% of it shows an older coat beside it; 57 m stretches are repainted.
    Soaked paint drops to roughness .1 (gloss .9) and joins the film lobe, so the pockets and long columns run over it.
    At .075 a white sky washed the yellow out (`p4/crop-wetpaint-gloss.png`). Fifth pass: .35, see below.
  - `real/road-furniture.ts`: one static, shadow-casting mesh per course (vertex colours and a per-course canvas
    atlas, the last course's disposed). It holds bus-stop poles with timetable boards, delineators on the rail posts
    (orange on the right one way), chevron boards round the outside of mountain bends, curve mirrors at hairpins where
    CITY has none, and kilometre posts. Visual only; no collision.
  - Dry road by day: square utility patches with tar seams, steel finger expansion joints at bridge deck ends
    (left lettering row, fourth channel), chipped kerb stones, a paler crown, grit on the last 40 cm of mountain asphalt.
  - Pipe rails: static shadow casters (`markStaticCaster`). The world refills their window only every 100 m
    (`begin(course, key)`), so the cached static map takes them.
  - Tests: `tests/real-picture-road-marks.test.ts`.
- Fifth pass (dry road by day, soaked paint, review fixes); sheets in `output/r27/road/p5/`:
  - Why the road was black: the scan's mean linear albedo is .114 (`asphalt_02/color.jpg`), times `albedo` .82 gives
    .093 (.08 in the oiled lane centres), under aged asphalt's .10-.18. On top of that the scan's own aoMap (mean .72)
    took 30% off the fill light on a flat road that PIPELINE's occlusion already shades. At irohazaka:0:0.3 the road is
    mostly fill-lit: LIGHT's `fill` x2 lifted it 1.8x, `environment` x2 1.2x, SSAO off nothing.
  - Now: `dryLift` 1.4 (about .13 in town, slightly warmer, 1.03/1/.95), `mountainAge` 1.12 on the zone row's mountain
    stretches (about .15), all of it given way to `wetAlbedo` under a film, so a soaked road keeps its albedo. The
    mountain paint is worn (`paintWear` .86, .53 albedo). The scan's AO is at `dryAo` .45 of itself on a dry road (all
    of it at the wetness of a soaked road). It is done with a `#define aoMapIntensity` around three's chunk, undefined
    after it, so no list of materials is kept. The paint's sky-glow floor drops to `dayGlow` .15 by day (LIGHT's
    `night` share; with no light published it stays whole). A warm bounce, `bounce` .08 (seventh pass: .04) of the key's irradiance by day,
    is added to the indirect diffuse (before the occlusion). The wheel tracks are +30% paler (+14% before).
  - Frames, linear luminance (sRGB). Irohazaka 0:0.3: road .049 (61) became .133 (100), shade .027 (46) became .109
    (92), the line .70 became .67. Nara 0:0.5: .09 became .15. Tokyo 1:0.3 dry: .11 became .19, shade .049 became
    .093. The paint-to-road albedo ratio was 6.7:1 and is now 4.7:1 in town and 3.6:1 on the mountain. The night hero
    (soaked) is unchanged: road mean 82.3 against 82.8 sRGB, frame 78.0 against 78.2.
  - Soaked paint: `paintSoakedRough` .35 (a thin film over the bead surface; it was a .1 mirror like the road's),
    `paintSoakedBase` 1 (albedo whole under the film; it was .84), `paintSheen` 0 (none of the road's sheen, which lifted
    road and lettering alike). At tokyo:1:0.3425 in rain the bus-stop box and the lane lines read again
    (`p5/crop-bus-wet.png`). The paint's diffuse barely counts there: 3x its albedo moved a numeral +4 sRGB, because
    the reflected sky outshines LIGHT's diffuse fill about 30 to 1. The lamp-wide lobe still runs over the paint.
  - Review fixes: the composite draws the soaked columns only while the pass redraws the stretch pyramid
    (`updateRealSoakedTail`; with `stretch` 0 the longest level was an old frame's). The two-argument
    `soraRealGroundSlope` (it guessed gloss .95, inside the soaked band) is gone. The water bands are one set of numbers
    (`WATER_BANDS` in `ground-detail.ts`, read by road-glsl.ts and the composite), with CPU mirrors (`soakedShare`,
    `pooledShare`, `missRoughness`, `soakedColumn`) tested against the GPU's miss rule.
  - Tried and not kept (not plainly better at aizu:0:0.118 and kyoto:0:0.148 in rain, or on a drying road): wet tactile
    blocks, the kerb's wet lip, water running to and standing at the grates.
- Sixth pass (texture units, wet-film onset); sheets in `output/r27/road/p6/`:
  - Texture units. FRAME's count put the real asphalt with AO at 16 of 16, the WebGL 2 minimum. The scan's aoMap and
    roughnessMap are the same texture (its ARM), but three bound one sampler each. When they are the same, the
    asphalt `#undef`s USE_AOMAP and applies the occlusion itself from the roughness map's red channel: three's chunk,
    with the material's `aoMapIntensity` times the `dryAo` share. FRAME's AO and the vehicle occlusion follow
    unchanged. That leaves 15 units.
    - `activeSamplers` in the r27 test resolves the program as the road builds it (FRAME's AO, LIGHT's canyon, street
      pools, vehicle ambient). It pins 15 or fewer; the base gives 16, the same list as FRAME's.
    - Identity (`identity-*.png`): the road matches within 2 levels. The only larger differences are the pixel-art
      cars' own pixels and, in rain, the falling streaks.
    - A second unit is still available: the manhole and the grate could share one texture.
  - Wet-film onset (`wetOnset` .5 s). The road's wetness follows its target with that time constant. The target is
    soaked from a third of the rain, so it used to reach soaked within about 14 frames, and the soaked band
    (gloss .895-.905) switched on in one frame. At tokyo:1:0.3, as the race's rain eased in (`strip-wet-onset.png`),
    the largest step in the ground was 11.6 levels; it is now 1.8, while the road darkens. The steps at frames 42 and
    103 (2.5 and 2.3 now, 3.2 and 2.0 before) are environment refreshes, present before as well. The road settles
    with the sky, in about 2.3 s. A frozen, rewound or jumping clock (stills, seeks) takes the target at once.
- Seventh pass (the hero's pale wet pavement, FRAME's trace; LIGHT's warm fill); sheets in `output/r27/road/p7/final/`:
  - Why it was pale. On the kerb flags at tokyo:0:0.95 FRAME found about 70% of the light was direct diffuse from the
    shop spots and street lamps (street-pools.ts), about 30% the world GI's shop spill and fill, and 3-6% specular.
    The soaked flags kept .054 albedo against the soaked asphalt's .018. The world GI lights `max(albedo, floor)` with
    the kerb's floor at .06, so darkening the albedo alone could not reach the spill. The pixel picture dims wet paving
    at night (road-finish.ts `NIGHT_ROAD_POOL_DIM`), but the real picture turns the road finish off, so nothing did.
  - Albedo. A full film now keeps `darken` of each cover's albedo: kerb .06 (flags about .15 dry, so about .009),
    frontage paving .12 (scan about .055, so .007), gutter strip .15 (about .068, so .010). The asphalt's gutter lids
    keep .07 under the film (they were at .5). Soaked stone and concrete darken about as asphalt does.
  - Spill. The cover saves the emissive before `lights_fragment_end` and hands the bounce light the dry albedo. Before
    `aomap_fragment` it scales what was added by the same share (`soraRealCoverKeep`), then restores the wet albedo. This
    works in both decorator orders: the kerb takes the world GI before the cover, the gutter strip and paving after it.
    So the spill falls past the floor; a soaked kerb flag's spill albedo goes from .06 to about .009.
  - Band. The film stays at gloss .89, outside the soaked band (.895-.905 rising). At .92, inside it, the long columns
    laid a uniform glow over the pavement: +14 levels at the hero (81.6 to 96.0), and the shop fronts read less, not
    more (`p7/exp/sheet-band.png`). Outside the band the film takes the reflection composite and the short-range
    reflection at full gloss. The debug view shows the railing, the vending machines and the dark shop bases mirrored in
    it. The flags' tilt and the wander break them up. The pockets' cost does not apply.
  - Joints. A wet joint is grit in a groove: it is .4 as bright, and the groove takes .75 of the film's mirror away,
    both the pipeline's gloss and its own specular (`specularColor`, `specularF90`). It keeps its roughness, because a
    rough groove caught the broad lamp lobe and read lighter. The kerb-to-flag joint reads as a darker wet line. The
    flag joints across the walkway fade below a pixel at the hero's distance. Sunken flags and low spots still stand
    in water (.018).
  - Results, left pavement medians in sRGB luma, BEFORE to AFTER: the hero's near flags went from 152 / 138 / 127 to
    77 / 75 / 56; FRAME's bound (cover output black) was 61. Kyoto 0:0.145 at dusk went from 49 to 17. Aizu 0.5:0.118
    in rain went from 97 to 41. At tokyo:0:0.62 and 0:0.3 the change is small. The yellow kerb paint and the tactile
    blocks keep .8 of their albedo under the film. The steel grates are unchanged.
  - Dry by day: identical. Largest difference outside the car cells is 1 at tokyo:1:0.3, 2 at tokyo:1:0.6314, and 1 at
    irohazaka 0:0.3.
  - Option `coverSoak` (1; 0 the second pass's covers, the GI floor and the standing-water joints). It is a uniform,
    so the A/B is live. Paired cost at the hero: -0.05 ms [-0.50, 0.74], noise level.
  - Concern: wet by day at Irohazaka 0:0.3 the walkway beside the wall goes near black, because it mirrors the dark
    wall.
  - `bounce` .04 (was .08). LIGHT's fifth pass warms the golden-hour fill itself, so the road-only bounce on top of it
    turned the shaded road at Irohazaka 0:0.3 brown. The sRGB values were 103/88/82 at .08, 94/84/80 at .04 and 85/79/79
    with none. At Nara 0:0.5 the road moves by 1-3 levels. `p7/bounce/sheet-bounce-iroha.png`.
- Debug: `debugGloss` 2 the water bands (red pockets, green standing water, blue tops), 3 lamps' specular, 4 environment
  specular, 5 lamps' diffuse, 6 the slope.
- Tests: `tests/real-picture-road-r27.test.ts` (GPU runs of the pockets and the rings through REAL_GROUND_GLSL in
  headless Chromium, and the rest).

## Covers, kerb and rail

`decorateRealCover`: wet only where the face looks up (vertical risers and the poles sharing the kerb's material stay
matte), filmed in patches while drying like the asphalt, own film roughness (gutter .22 with its running water, kerb
granite and flags .2, so the film mirrors the shop lights in fragments), porous darkening, the shared water slope from its gloss. Pavements are wet grey 1986 flags
(`slabs`): the kerb's walkway granite kerb stones (.9 m) then 45 cm concrete flags (decorateKerb's running-bond tone off),
the frontage urban-paving's own flags; each flag its own tone and a 0.4 degree tilt (reflections break flag by flag),
joints that hold water first, sunken flags (a fifth) standing in water in a downpour, faded to their average where a
flag spans few pixels (or the joints fade at speed); and worn low spots across the flags (1-2 m, no grid, about a
tenth of the walkway) standing in water at any speed, gloss over .97 (round 27: puddle roughness .018), so rain rings land on them. The kerb's walkway gets yellow warning blocks (two rows of 30 cm, 5 x 5 domes) at each crossing.
`decorateRealRail`: weathered zinc (albedo about .42) as metal (.75), spangle and white-rust patches, grime low, the
folds that face down darker; wet, a film on the faces that look up (roughness .08-.2, still varied by the spangle) and
beads on the rest; gloss .45 x (1 - roughness) up, .2 x on the faces toward the road.

## Live options (`window.__soraReal.configure('road', {...})`)

`puddles` (1), `ripples` (1), `film` (1), `albedo` (.82), `filmF0` (.02), `wetBias` (0), `debugGloss` (0: 1 shows gloss
as a false colour), `paintRetro` (3) and
`paintGlow` (.5): the paint's glass beads and its sky-glow floor (0 and 0 for the A/B), `paintRetroSoaked` (1) and
`paintGlowSoaked` (.2) theirs on a soaked road; `sparkle` (1, 0-1) and `fine`
(1): the stones' glints and the fine break-up band (0 skips their fetches; `fine` sets the shared
`soraRealFineGain`, so PIPELINE's reflections and CARS's streaks follow it); `motion` (.42, 0-1: the shutter, as a share
of a 60 Hz frame; 0 ignores the travel, the A/B's before); `wetAlbedo` (.21), `dense` (1, 0-1), `glints` (1: the tops' and the ridges', 0
skips the second facet fetch) and `ridges` (3: a ring's ridge against a glinting top; 1 barely showed, 6 read as
glitter). The wet film uses `pockets` (1), `pocketTail` (4), `lampMirror` (6), `lampScatter` (1), `filmLobe` (1, 0-1), `sheen` (.24), `sheenRough`
(.3), `sheenCap` (.05), `soakedTail` (.46), `soakedTailCap` (.5), `missRough` (.15), `oneWay` (1), `periodPaint` (1: the
fourth pass's paint, furniture and dry-road detail; 0 the BEFORE); `debugGloss` 2-6 (above). Fifth pass: `dryLift`
(1.4), `mountainAge` (1.12), `paintWear` (.86), `dryAo` (.45), `dayGlow` (.15), `bounce` (.04 since the seventh pass), `paintSoakedBase` (1),
`paintSheen` (0), `paintSoakedRough` (.35); the BEFORE is 1, 1, 1, 1, 1, 0, .84, 1, .1. Sixth pass: `wetOnset` (.5 s; 0 snaps).
Seventh pass: `coverSoak` (1; 0 the second pass's covers).

## Contracts

- Gloss only through PIPELINE's `decorateRealGloss(material, 'soraRealGroundGloss')` (rule F2: the probe reflection steps
  aside by the gloss while the pipeline's reflections run). `realSsrOn` is PIPELINE's alone, set only during its world
  draw: the road never sets it (it did once, as a preview before the pass existed, and the local cube capture then lost
  its environment specular).
- `setRealGroundSlope(REAL_GROUND_GLSL, realGroundUniforms)` once, in the RaceWorld constructor.
- The road and the guard rails follow the picture course by course (world.ts `useRoadPicture`): the asphalt material
  (the legacy one with the pixel finish, the real one with the finish off under the wet asphalt), the road ribbon's
  `roadWidth`, the legacy lane ribbons and the rails' steel, beam and folds are picked together in `setCourse`. A
  world keeps the picture family it was built with (round 27, [pipeline](pipeline.md) "Switching"): a Settings change
  between real and not real builds a fresh world, and `setCourse` with the same course does nothing. Each picture's
  materials are made once, on first use, and kept (neither road material is disposed with a course).
- `updateRealGround(wetness, rain, time)` per frame from `world.ts`; it also reads the rain LIGHT registers with the
  pipeline (`realLight().rain`, last frame's), so no swap is needed at merge.
- PIPELINE's reflection rays should call the 3-arg `soraRealGroundSlope(world, footprint, gloss)` with the gloss they
  read (round 27: standing water gloss > .97: rings; film .45-.97: the aggregate's grain, the fine band, the slow wander
  and rings at .35, plus, soaked (gloss .9-.97), the pockets and rings at .5 more; NATURE's calm water .88 takes no
  pockets; under .45, e.g. rails: none): that is the material's
  own slope. The pass calls it; the 2-arg form is gone (round 27 review). The bands are `WATER_BANDS`.
- NATURE's water uses `soraRealRipples` (rings: density ramps in from zero rain, the `ripples` option scales height).
- `realGroundUniforms.soraRealTravel` is the paving joints' own `soraPavingTravel` uniform object (per 30 Hz tick, set
  by world.ts each frame); every program that shares the ground uniforms (the materials, PIPELINE's reflection pass,
  CARS's streaks, NATURE's water) reads it with them.
- The film's slope comes in two forms: `soraRealUndulationSlope(xz, footprint)` is the travel-averaged one the
  ground itself draws (in motion each band is averaged over the frame's travel); callers that want the world-anchored
  pattern as it lies, whatever the camera does (CARS's tail tracks), call the 3-arg form with no travel,
  `soraRealUndulationSlope(xz, footprint, vec2(0.))`, the film at rest. Standing still on the grid the travel is
  exactly zero (`soraPavingTravel` 0 from world.ts), so the two forms agree there.
- `soraRealRipples(xz, footprint)` (2-arg, isotropic) stays for NATURE's water and the reflection pass; the asphalt
  calls the 5-arg form with the screen derivatives of world xz, which filters each ring along its own radius, and
  takes the ridges' share (`out float crest`) for its glints; the 4-arg form drops the share.
