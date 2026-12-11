# The real picture: the cars (round 26, CARS)

In the real picture the world is drawn as a photograph and the cars, and the people, cats and bikes on the
pavements, are chunky pixel art on purpose. This is how the cars are drawn and handed to the real pipeline.

## The car layer (`src/game/three/real/car-layer.ts`)

- **A private pixel-art pass in layer mode.** `createPixelArtPass(renderer, { grid })` (pixel-art/pass.ts) gained an
  optional layer mode: its own grid, no drawing-buffer resize, no upscale to the canvas, no debug handle, no query
  options. The pixel picture never passes it, so its frame is unchanged. The car layer configures the instance with
  only the car stages (`LAYER_PIXEL_OPTIONS`): resolve, normals, carMask, a neutral grade, carPaint, quantize, carLines
  with the glints, then the layer's own export stage. Every approved car part is kept: the mask, flat paint bands,
  outline and panel lines, lamp blocks with bulbs, held plates with serials, the master SORA roof emblem.
- **A cars-only view.** The layer draws its own drawables only: the movers, the objects tagged
  `userData.pixelInhabitant` (today the street people's instanced mesh) and the scene's shown lights, borrowed into a
  scene of its own each frame (`cars.ownScene`; at 0, the A/B path, it hides every other object in the scene itself,
  descending only into groups that hold a light or a kept object). The plan of lights and inhabitants is re-read when
  the scene's child count, the period city's attachment count (`period-city/attachments.ts`: a streamed chunk attached
  beneath the city's group, Codex review 1 #5) or the people switch changes (`planCurrent`), and when the movers
  change (a new fleet or build, `setMovers`); not on a timer (critique 2 F3: the every-30-frames traverse showed as p95
  spikes). Shadow maps are not re-rendered (the cars sit in the world's shadows); the scene's background is not drawn. The
  rear glass catches the nearby street lamps (`glassLampHeads`: the world's nearest lamps from `realFrame.lamps` at
  LIGHT's lamp intensity, review #19); the pixel rim light from lamps is faint (`carRimLamp` .6, see below; the real lamps light
  the bodies). A restored WebGL context draws the palette lookup and the histories again (review #6).
- **The grid.** `carLayerGrid(w, h, rows)`: square cells of a whole number of output pixels,
  `cell = round(min(w, h) / rows)`, anchored at the output's top-left (the last column and row may run past the
  output). The scene render uses the camera's projection followed by a clip-space affine (`gridClipAffine`) that maps
  the output into the grid's extent.
- **Snapping.** With `cars.snap` the affine also shifts the image (at most half a cell) so the player's car anchor sits
  on a cell centre: the car moves across the screen in whole cells and its cells do not crawl while it drives.
- **Back to HDR.** The layer finishes its cells under the pipeline's own tone map (`pipeline.tone`: Neutral, ACES or
  AgX) at the pipeline's exposure (LIGHT's mood exposure x `pipeline.exposure`; `cars.exposure` overrides), and the
  export stage inverts exactly that curve (Neutral in closed form, ACES through the RRT/ODT fit's quadratic, AgX by
  bisection of its contrast polynomial), then the pipeline's grade (`realGradeInverse` of `REAL_GRADE_GLSL`:
  `pipeline.contrast`, `pipeline.saturation`, `layerGrade`) and divides by the exposure: the frame's one grade and
  tone map land every car cell on its finished palette colour (white balance and bloom aside) while the car sits in
  the world's light (`layerToneAndExposure`).
- **Cost.** The cars are drawn from a scene of their own (`cars.ownScene`): the cars, the inhabitants and the shown
  lights borrowed each frame (never re-parented) at the world pass's matrices, so three no longer walks the hidden
  city for the cars' camera nor updates its matrices again (`cars.reuseMatrices`). One scene sample per cell with
  4x MSAA (`cars.supersample` 1, `cars.msaa` 4: 2 x 2 samples cost 1.7 ms of the layer's 2.1 ms GPU at tokyo:0:0.95
  for cells a 3x crop barely tells apart). Each mesh's level of detail is chosen for the art cells (`cars.lodCells`,
  `DETAIL_VIEW` in detail-levels.ts) instead of for its samples.
- **Only the cells its objects cover** (`cars.scissor`, critique 2 F3). Each frame every mover's box (its meshes'
  bounds in its own frame), every street figure (a sphere of `INHABITANT_REACH` round its feet: people.ts sizes the
  sprite in its vertex shader, so the instanced geometry's own bounds are too small) and every other kept object is
  projected, cut at the near plane (a box half behind the camera still bounds what shows of it), padded by
  `scissorPad` (8) cells and marked on `scissorTile` (16) cell tiles (`LayerTiles`). The layer draws this frame's
  tiles and the two frames' before (the stages' ping-pong images are two deep, so a cell an object left still gets
  its empty value written twice), merged into a few rectangles: the scene pass is scissored to their bounds and every
  stage draws one mesh of the rectangles instead of a full-grid quad (pixel-art/pass.ts `cells`, layer mode only;
  the pixel picture never passes it). After a reset, a grid change or a compile, or when every tile is marked, the
  whole grid is drawn. Proof: the layer's three outputs read back after each of 25 driven frames (cars at different
  speeds), tiled against a full run: bitwise identical at tokyo:0:0.95, 0:0.62 and 1:0.9 with 78 %, 61 % and 60 % of
  the cells drawn (output/r26/cars/shots/f3e; 8-cell tiles drew 1 % fewer for twice the rectangles), and over 91
  frames at 0:0.25 (people cut by the screen's edge) and 0:0.95 with 77 % and 60 % drawn (shots/f3edge). Measured
  (exclusive, paired, 320 frames, tokyo:0:0.95): the tiles save 0.25 ms GPU [-0.00, 0.57] (2.7 % of the
  frame) at no measurable CPU (0.00 ms [-0.80, 0.90]); the whole layer costs 4.0 ms [3.1, 4.9] GPU and 1.6 ms CPU, so
  most of it is the layer's scene draws, not its stages' fill (output/r26/cars/perf/f3-final). The plan is no longer
  re-read every 30 frames: that frame cost 2.5 ms more CPU (7.6 against 5.2 ms over a 1500-frame drive; after, no frame
  phase stands out).
- **The cars' own light.** Car cells but the lamp clusters leave the layer x `cars.lift` at night (`liftDay` by day),
  their reflections' radiance too: under the frame's exposure the cream car's trunk sat at #594536 where the pixel
  picture finishes it #d5966b; with it the sprite reads bright cream and red, hard cells, as the target's.
- **The car's night tones** (`layerBodyTone`, faded in over the night's last half like the rain beads, so dusk, dawn
  and day draw as before). A pale livery's painted body takes `bodyLift` (2.15) x the night lift and a warmth
  (`bodyWarm` 2: red up and blue down at the same luminance); its rain beads take the same lift. The share is set by
  how pale the livery is (`paleLivery`, linear luminance .25 to .6) and how unsaturated the cell is, so a deep red
  keeps today's paint and the roof emblem keeps its red. Only a warm paint takes the warmth (`warmLivery`, linear red
  over blue: cream, pearl, beige, champagne, pink); a silver, sky blue or mint car takes the light and keeps its
  colour (warmed, all three read as cream: output/r26/fix/cars/body/lineup/sheet-lineup-rows.png). The plate's
  background takes `plateLift` (.27) x the night lift and sits just under the boot. The rear glass's dark pane takes `paneLift` (1), and the lit lens's red cells
  round the bulbs darken by `lensDeep` (0) x the night. The lettering, the plate's border, the glass's catches and
  the club strip keep the body's lift. Codex critique 3 D proposed the plate, pane and lens shares. At
  tokyo:0:0.95 they alone took the plate from 245 down to 209 at most and left the boot at 140, against the target's
  boot 197 and plate 199. Round 26's body experiment set the defaults (output/r26/fix/cars/body/adopt: before, after
  and target sheets). The cream boot's luma went from 144 / 133 / 117 to 202 / 194 / 181 at tokyo:0:0.95 / 0.25 /
  0.62; the target's boot is 197. The plate went from 245 to 196 (the trial's .21 gave a dull grey-green 178; .33
  out-shone the boot at 208). The red rival's boot (169,49,50), the lenses, the
  glass and the emblem kept their colours, and tokyo:1:0.9 and nara-1986:0:0.5 by day stay within the frame's grain.
  All five are live options; `bodyLift` 1, `bodyWarm` 0 and `plateLift` 1 give the look from before.
- **Lamps.** Rear-lens cells (car feature 1) keep the colour the finish drew (deep red housings, one or two hot bulb
  cells), lifted a little under braking. Lamp light lives in the radiance output and around the car, not in the
  cells: `lampRadiance` (tail 6 at night, brake 25, a share by day; bulbs `lampBulb` times that) drives the
  reflections, the glow and the spray.
- **Night rain on the cells** (critique 2 D; the approved parts, mask, bands, outline, plate and emblem, untouched;
  cell size unchanged). The lens's bulb cells (its warm centre and cream core) burn `1 + bulbLift` (.5; at 1.5 they
  went pale yellow-white) over the lens. Rain beads catch the lamps at night in the rain (`layerBeadShares`: x rain x
  night, none by day): single pale cells (`rainBeadLevel` .6 of near white; at 1 the glass read as a starfield) on the
  body's upper surfaces (feature 0, world normal up past .55: roof, boot, bumper top; `rainBeads` .015 of them) and on
  the rear glass's dark pane (feature 3 darker than .25 in display, `rainBeadsGlass` .04, about the target's count),
  on a car-local lattice (`rainBeadSize` .03 m, an octave coarser while a box spans under two cells) whose lit boxes
  are one point each, drawn by the one cell whose ray passes within half a cell of it, so they ride with the car and
  never grow into blobs (`layerToLocal`: the layer runs no surface stage, so its anchors are unset). No bead lands on
  a marked cell (the pass's marks: ink, the roof emblem, the glass's own catches and rain runs, glows) or on the club
  strip across the glass. The rear glass is darker and nearly neutral on the cabin's darker cells
  (`LAYER_PIXEL_OPTIONS` carGlassFloor .03, carGlassKeep .4, carGlassChroma .01, carGlassMax .2: (39, 38, 56) against
  the target's (37, 30, 40); the pixel picture's values gave indigo (37, 40, 82); at its carGlassMax .32 the darker
  remap took the club strip and its emblem to a murky grey), and the nearest lamps put a modest warm edge on the upper
  surfaces (`carRimLamp` .6: the cream roof warms by about 7 levels, its bands stay flat). The black band under the
  bumper is already the layer's dark undertray rows; a ground band added past them (contact shadow out to .3 m) read
  as a detached stripe across the road, so it was left out.
- **Output** (`CarLayerOutput`, car-contract.ts): `color` premultiplied linear HDR + coverage, `radiance` the cell's lit
  radiance before the pixel finish (smooth HDR body and lamps, for reflection rays), `depth` r = positive view depth
  along the camera axis in metres (glass takes the depth of the body around it), g = car slot + 1, b = kind. A glass
  cell whose search (`glassDepthReach` cells in four directions) finds no opaque cell of its car takes the car's own
  depth (its box's centre, per mover slot, `layerCarDepth`), and a cell with no depth at all stays empty (Codex review
  3 #6: a covered cell at depth 0 drew over a rail in front of the car while bloom, the reflections and the rain took
  the pixel for the world).
- **Composite** (`CAR_LAYER_GLSL`, `bindCarLayer`): `carLayerAt(fragCoordPx, worldViewZ)` per OUTPUT pixel, nearest
  cell, depth-tested against the world by `carLayerInFront` (2 % + 5 cm bias): a rail in front of a car covers part of
  a chunky cell. The bloom's car mask, the trace's stored distance and the late layer's depth use the same test and
  its kept distance (`carLayerFrontDepth`), so glare, reflections and rain agree with what the composite shows
  (review #8).
  `carLayerRadianceAt` and `carLayerDistanceAt` serve the reflection trace: the layer's GLSL defines
  `CAR_LAYER_RADIANCE`, and the pipeline's trace buffer then takes the cars' pre-quantization radiance (smooth body
  light; the lamps at their finished colour, or at `lampRadiance` x `cars.lampReflect` when that is above 0) where
  they cover it.

## Around the cars (world pass and late layer)

- **Contact shadows** (`real/car-shadows.ts`, joined to the movers' scene before its first world draw, the
  warm-up's included, review #12): one instanced draw per frame on the road under the cars: four tight
  tyre contacts at each model's own tyre positions (`userData.tyreContacts`) blended into a softer undertray over the
  body's footprint (measured once from its visible opaque meshes, `measureShadowShape`). It multiplies the colour, and
  the undertray's visibility takes the wet film's gloss (alpha = 1 - gloss) under the chassis (`cars.shadowGloss`):
  the mirror under a car sees its dark floor, so the pipeline's reflections no longer add the street's light back over
  the shadow. While the pipeline's reflections are off, a soaked film also darkens where its mirrored view ray meets
  the car's body box (`wetMirrorAt`, `cars.mirror`); while they run they mirror the car itself. "Off" is the frame's
  effective state the pass hands over (`hideForWorld(reflections)`: the lowest ladder rung runs no trace, review #9).
- **Lamp reflections** (`tail-streaks.ts`, real branch): each lamp a finite source at its model's own mount
  (`measureLampMounts`: the 'LampCovers' vertices inside the 'TailightFrame' box, the head lamps at the nose; the
  AE86's mounts where a model has none), on the car's own road plane (a banked road tilts it), aimed after the final
  camera placement. Under each lamp a narrow, hard-edged track about the lens wide (the half vector to the camera and
  to the lens's nearest point, across the view: `streakAcross`), from a small dark gap under the bumper (critique 2
  B3: none under the car until `streakGap` (-.7) metres from the lamp's plane, rising over `streakRise` (.2),
  `realStreakRise`; the race camera sees the film under the rear overhang just below the layer's dark undertray rows,
  the target's black band, so the track starts a third of that band's height below it, as the target's; at 0 the gap
  was three times the target's) a long way down the screen (`streakLength`), deep red: the peak is held softly under
  `streakPeak` (`realStreakGain`: about .94 for a tail lamp, under 1.3 braking; .63 and .9 were about half the
  target's energy, B3) so the tone map never turns it orange-white. ROAD's film breaks it into short sharp dashes: the
  water film's undulations (`soraRealUndulationSlope`; not the rain rings, which stamped big rings into the track)
  read along the track's centre line, so each row lights or not across the narrow track (`streakRagged` off the line
  for ragged ends), along the view against `streakAlong`, a little across (`streakFilmAcross`). ROAD's bands fade by
  the pixel's narrow side (`streakSpeck` 1), so the aggregate's grain breaks the track into one-row specks and short
  dashes; the track spans `streakWidth` of the lens, its centre line denser, brighter and a little warmer than its
  edges (`streakCore`). Two tracks per car with a dark gap. The track reads the film as it stands
  (`soraRealUndulationSlope(xz, footprint, vec2(0.))`), not ROAD's moving read: its dashes are the film's finest bands
  read along the track, which runs along the camera's travel, and ROAD's motion filters fade exactly those (m7c: the
  multi-tap average; m8a: the analytic filter, the along component gone by half a wavelength of travel, so even a .02
  share of the travel made solid bars at 150 km/h). A world-anchored dash in motion is a lamp's reflection in a film
  that moves under it, as on a real road; the m7c test runs the streak's own film read through ROAD's GLSL in WebGL2
  at 0, 63, 150 and 250 km/h. Its green tints (`streakTintG` .008, `streakCoreG` .07) stay under the per-channel
  grade's .03 and .14 raised to PIPELINE's 1.2 (the ratio-keeping grade, m7c), and its blue (`streakTintB` .03,
  `streakCoreB` .07) leans the brighter B3 tracks toward the target's crimson instead of orange (red pixels (208, 47,
  45) at tokyo:0:0.95, green and blue .23 and .22 of red, against the target's (182, 49, 41), .27 and .23; at peak 1.6
  with the old tints (213, 74, 53); the critic's hotter core went orange-pink).
  `streakAlong` .024 makes them as dense as the target's columns (red pixels .46 of the track's box against .475).
  The mirror track is the reflection in ROAD's film, so it follows ROAD's own
  filmed-share curve (`ROAD_FILM`, `realStreakWet`; pinned to road.ts's asphalt shader): it lies only on the filmed
  patches (none to wetness .45, a sixth of the road at .6, three quarters at .7, all from .85), shorter while the road
  is damp; on the bare asphalt the lamp keeps a short faint red glow right behind it (`streakGlowDry`, about 15 cm,
  fading as the film spreads; at night only, and by day a faint one under braking: `realStreakGlowShare`). `streakMirror` 1 brings back the mirror's own geometry
  along the view (dark under the bumper, brightest at the mirror point). Cars facing the camera lay white head-lamp
  reflections the same way (`lampHead`). One owner of the lamp's light per receiver: the streak, added on the late
  layer (depth-tested, before bloom); the reflection trace mirrors the lens at its finished colour x `lampMirror`
  (`lampReflect` 0). PIPELINE's first rule (`streakAlpha` 1: the streak x DST_ALPHA, the frame's alpha 1 - the
  receiver's car share, the trace mirroring the lamp at `lampReflect`) erased the streak across the car's whole mirror
  image, since the share counts any hit on the car: the band from the bumper down stayed dark and the tracks
  reappeared as pools at the foot of the frame (m3a).
- **Lamp glow**: a tight soft red halo hugging each lit tail lens on the late layer (`cars.lampGlow`), wider than tall,
  dim over the lens cells themselves so they stay readable and off the body.
- **Effects**: tyre marks stay in the world; tyre smoke, the new soft wet-road spray (lit by the hour and, near the
  car, by its tail lamps), crash sparks, smoke and fire are drawn on the pipeline's late layer (`REAL_LATE_LAYER`),
  after the pixel cars.
- **People** are drawn in the layer (crisp cells, lit by the scene, at the layer's supersample per cell); their
  existing contact shadows stay in the world pass.
- **Garage**: the turntable and part viewers show the pixel car in the real picture too.

## Round 27 (CARS; sheets in output/r27/cars)

- **Cells.** `gridRows` 360: 3 px cells at 1080p and 4 px at 1440p, the same 360 rows at both (470 drew 540 and 480 rows).
  No row count between gives another whole cell at 1080p. Beside the target the 3 px car reads as its chunky pixel car
  and costs about 0.3 ms less at the hero. Plates too small for the full lettering keep the serial in 3 x 5 figures
  (`carPlateSerial` 2 in the layer; the pixel picture keeps 1).
- **Tail-lamp tracks** (`streakFragments` 1, tail-streaks.ts): a column as wide as the lens (`streakColumn`) broken into
  world-anchored lumps (`streakLump`, `streakLumpFloor`) and one-cell specks (`streakSpeckSize`, `streakDensity`, read
  along the camera ray so a stretched frame keeps them square), widening down the road (`streakStretch`) with a soft
  scatter (`streakScatter`) and tapering at its end (`streakTaper`). Its tint runs deep red, then orange, then a pinkish
  white core where it is brightest (`streakDeep*`, `streakMid*`, `streakHot*`, `streakHotAt`), hottest just under the
  lamp (`streakNear`, `streakNearLength`); braking pushes more of it into the hot core. Hero track box: red share .39,
  hot share .05, 3.3 runs a row (target .35, .04, 2.7; before .36, .001, 1.35). By day a track keeps `streakDay` (.35)
  of its night light. `streakFragments` 0 is round 26's streak.
- **Glass.** Rain beads hand over between the two lattice octaves around the cell's size one at a time
  (`LAYER_BEAD_GLSL`), so no frame swaps them all as a car's distance changes. A glass cell over a figure or another car
  keeps the glass's depth. The pixel rim light from lamps (`carRimLamp`) never lights the cabin seen through the glass.
  Dark body cells with cabin glass left and right of them (seats, headrests, the driver) are treated as cabin. At night
  the dark pane sits near black (`paneLift` .6, `paneWarm`: median 23, 22, 35 against the target's 26, 24, 37) so its
  beads stand out; by day it mirrors the sky (LIGHT's haze) by Fresnel at the screen's slope (`glassSky`). (A faint
  night glow on the club strip was tried and dropped: decided when the car was built, a car carried over a picture
  switch kept the other picture's material, and the switch proof failed on it.)
- **Plate** at night: `plateWarm` toward the target's warm white (214, 197, 176 against 215, 197, 175).
- **Procedural bodies.** The layer measures the plate box from the rear plate alone (`carRearPlate` 1): the union of
  the front and rear plates ran the car's length, darkening the bumper and outlining the seats behind the glass.
- **Deep paints** (`deepLift` 2, `deepLivery`): a dark, strongly coloured livery (star-night blue, wine, aurora green)
  keeps its hue under the sodium lamps; black and gunmetal stay black.

## Round 27, second pass (sheets in output/r27/cars/pass2)

- **Tracks** narrower and deeper red (`streakColumn` .45, `streakDeep*`, `streakMid*`), the pink-white core only near
  the lamp (`streakHot` 1.4 at `streakHotAt` 2, `streakNear` 1.4 over `streakNearLength` .35). The lumps are world
  anchored: on a motion strip they scroll with the road and do not sparkle.
- **Cars by day under any light** (after LIGHT's golden hour and dusk). The export reads each car's light under 32
  points riding on its body box at door height (`LEVEL_POINTS`, placed on the CPU each frame): its own painted cells
  only, against the livery's albedo, a trimmed mean in log terms (a white stripe on a red car does not count). A grid
  fixed on the screen found three or four body cells and stepped the gain on a motion strip; an 8 x 1 pass of its own
  cost 2-4 ms on the M1 Ultra (a stall between the stages), so the read is done in the export. By day a
  car under weak light is raised toward `bodyFloor` (1.2, at most `bodyFloorMax` 3.5 times), in display terms so the
  paint keeps its hue, held under white; a pale body takes a cream tone as it is raised. Nothing reads LIGHT's numbers,
  so the floor follows any exposure. Light read while tuning: exposure 3.6 (Irohazaka 0:0.3), 3.58 (Nara 0:0.5),
  1.23 (Aizu 0:0.45), 1.16 (Kyoto 0:0.5), 1.8 (Tokyo 1:0.3); sun 2.8, 2.8, 0, 0, 2.3. Measured levels: Aizu white car
  0.2 (raised 3.5x), Irohazaka white car 0.77 (1.6x).
- **No speckle on a body by day** (`despeckle`): a lone body cell of the same paint against five or more of its eight
  neighbours takes their tone, so tree shadows land as a few shapes. **Lenses stay red by day** (`lensHold`): a lens
  cell washed toward orange-white keeps its red (amber and the reverse lamp are left). The day rear screen mirrors a
  cool grey of the haze at a lower share (`glassSky` 1.2, `GLASS_SKY_TINT`): smooth, not green.
- **Parked cars** (real/parked-cars.ts, parked-spots.ts; world.ts adds the group and calls `update` after the city).
  Period cars of invented marques fill the street-front car parks' bays (60%, most reversed in): family saloons,
  hatchbacks, kei cars, a coupe now and then, taxis in two tones with a roof sign. Lamps off, no driver, no flag. They
  are pixel art in the car layer. (Second pass: they borrowed far race cars' slots; the third pass gives them a pass of
  their own, below.) The old pictures draw none.
- **Spray and exhaust** (driving-effects.ts, the real programs only). The wet-road mist now catches the four nearest
  street lamps gold (`sprayLamp` 6; at 1 the night mist was invisible) and the tail lamps red near the car (`sprayTail`
  .04), its puffs taller so they join behind the car, and it shows only once clear of the car's tail (never over the
  pixel car). More puffs the faster the car; none under 14 m/s, none from a parked car. On a dawn (world.ts passes its
  `dawn`) an idling car (under 3 m/s) breathes a faint exhaust wisp behind it (`EXHAUST`). (Third pass: one plume.)
- **Street people in whole texels** (period-city/people.ts, real picture only). A crisp figure in the car layer is drawn
  at its ladder level's own size, one texel to one art cell (it was resampled up to 19% either way, so texels were
  dropped or doubled), its foot on the grid. A figure therefore grows in the ladder's steps (about 1.4x) as the car
  nears it, as period sprite games did. `world.periodCity.people.wholeTexels`: 3 (default, third pass: blended near a
  change of level), 2 the level's size only, 1 the foot snap only, 0 as round 26. Umbrella rims keep their light.
- **Dark paints at night** (`darkLine` .22, export). A black or midnight-blue car (livery luminance under .1) catches
  the street lamps in one warm line of cells where its body turns from its sides up to its top (the cell whose normal
  passes 45 degrees up over the one below: the boot lid's and bumper's edges, the shoulder) and on the roof's edge over
  the rear screen. Only those cells change; the drawn marks and the rest of the paint stay. The top contour already has
  linework's lit rim. Faint by design: on the kakeru, whose edges the car stage already lights, it adds little.
- **Head-lamp tracks** (tail-streaks.ts, real program). Seen on a rival turned to face the camera 25 m ahead at
  tokyo:0:0.95: its tracks were two white specks under the bumper (a fixed 2.5 m reach spans a few pixels that far off)
  in one even warm white. Now a facing car's track spans (distance / `headGrow` 8 m)^2 of the tail's length, stopping
  4 m short of the camera, reaches `headReach` 2.2 times as far, and runs warm gold where faint, warm white, then
  white-hot where the specks merge under the lamp (`headCore` 1). Tail tracks are unchanged.

## Round 27, third pass (sheets in output/r27/cars/pass3)

- **Parked cars have slots of their own** (`parked` 1). A second pixel-art pass of the layer (same programs, grid and
  camera, its own tiles, target and uniforms) draws up to `PARKED_SLOTS` 6 parked cars; the export merges its cells by
  depth. No lamps lit, no streaks, spray or motion blur. Race slots are never lent any more, so a racer
  is never drawn smooth in the world pass and never wears a parked car's paint. The cabin-glass rule in layerFeature is
  off for parked cars (`layerCabinGlass` 0): a van's dark side panel stays body. Quality ladder: rung 1 and lower drop
  the parked pass with the occlusion (`parked: false` in real/scale.ts). Cost: about 9 ms of GPU frame at the hero
  (perf tool, still camera: 16.5 ms off, 25 ms on). Nearly all of it is the second pass's render, which costs about as
  much as the race pass whatever it draws; the merge in the race export costs nothing measurable. An earlier
  wall-clock probe gave 0.8 ms and was wrong. The old pictures draw no parked cars.
- **Bodies** (real/parked-bodies.ts): kei truck with a drop-side bed, delivery van (a wagon with three side windows a
  side and a rubbing strip), scooter / cub, besides the taxi, saloon, hatch, kei and coupe (the race bodies repainted).
  Work paints for the trucks and vans, five scooter paints.
- **Where** (real/parked-spots.ts): car parks as before, forecourts and yards that follow the ground (nose and tail
  heights from `groundHeightAt`, pitched to the slope, none steeper than `FRONT_GRADE` 8%: Nara's lots rise .4-1.4 m
  and had none), and side-lane mouths (`mouthSpots`: a car nosed into the gap between two neighbouring street-front
  lots, `MOUTHS`). Lay-bys are not done. At the hero four to six are within 70 m; Kyoto 0.5:0.453 has no street-front
  lot ahead (the open torii approach), so none there.
- **Spray as one plume** (`plume` 1, driving-effects.ts `PLUME`, real programs only). In rain each rear tyre lays
  overlapping sprites stretched along their drift on screen, densest at the tyre, lifting (0.7 m/s) and widening as they
  thin out over 0.8 s (about 10 m behind at 30 m/s), lit gold by the street lamps and red by the tail near the car.
  Its own ring of 288 slots. On a strip it reads as one low wedge of mist where the puffs were separate blobs.
- **Exhaust has its own ring** (72 slots after the spray's): eight idling cars at a dawn grid no longer evict a
  drift's smoke from the smoke ring (review 8).
- **Street people blend between two sizes** (period-city/people.ts `wholeTexels` 3, `WHOLE_BLEND` .15). At 2 an
  approaching figure grew by a whole ladder level (1.4x) in one frame; at 1 its texels go uneven all the way. At 3 it
  stands at its level's size, a texel to a cell, most of the way and blends over the last 15% of a level's span
  before the change (at most 6% a step on the test's fine approach). Chosen over 1 because it keeps whole texels most
  of the time and over 2 because it does not pop.
- **Draw count** (`coverSingle` 1): two-sided transparent lamp covers draw in one pass in the real picture (three draws
  them twice, back then front); set per draw in the cover's onBeforeRender, so the old pictures keep two. The lamps'
  cells match on a crop. A tyre's sun shadow draws its coarsest detail level in the real picture (`coarseTyreShadow`
  from asset-car.ts). Not done: one material per seated driver (its seven are textured alpha-tested cards: it needs an
  atlas) and one shadow proxy per car (the shadow pass copies the camera's layers, so a proxy needs its own path).
- **Review fixes**: the cabin and small-plate rules no longer sit as dormant branches in the shared pixel programs:
  they are written into the program text only when the layer's options ask (`carRimCabin`, `carPlateSerial` 2), so
  the pixel and clean pictures compile the base text. A braking lamp by day keeps its hot core (lens hold weighted by
  1 - braking). Despeckle needs all eight neighbours the same unmarked paint with the same normal (`DESPECKLE_NORMAL`
  .98), so door handles and panel gaps stay. A dark cell turns to cabin glass only with glass above it as well as on
  both sides, so B and C pillars stay. The head-lamp track's span is capped at `HEAD_SPAN_MAX` 3.5 tail lengths.
- **Dark paint line**: `darkLine` .26 against .22 changed about 500 pixels on the kakeru and hibari at the hero, with
  no visible gain; it stays .22.

## Round 27, fourth pass (sheets in output/r27/cars/pass4)

- **Where the parked pass's 9 ms went.** Not pixels: on the M1 Ultra each stage of a pixel-art pass is a render pass of
  its own, and each costs about 0.35 ms of measured GPU frame whatever it draws. Fourteen clears of 4 x 4 targets added
  4-5 ms; the second pass's scene render alone was about 1 ms, its 22 or so stages the rest. Skipping half the stages
  saved 2 ms. So no scissor or lighter program could bring a second pass near 0.5 ms.
- **Parked cars draw in the race pass** (`parkedPass` 0, the default). The shown parked cars join the race pass's own
  scene as its scenery cells, the street people's path: no car slot, no car stages, no second pass. Their tiles are
  marked by their boxes. The look is the scenery's pixel art with world outlines, close to the third pass's at game
  scale (sheet `parked/sheet-parked-before-pass-after.png`). At night the scenery path has no car-stage night lift, so
  a white van read slate blue under the lamps. A parked paint now gives off `parkedGlow` .2 of its own colour times the
  night (parkedCars.glow, set by the layer, applied by setParkedGlow). The ladder still drops them from rung 1, and
  `inhabitants` 0 drops them too. `parkedPass` 1 keeps the third pass's second pass as a measurement switch.
- **Cost** (perf tool, still camera, 1080p, rain, n = 160 pairs, load average 4-8 from other agents): paired on-minus-off
  at the hero is -0.24 to +0.22 ms, inside the tool's noise. Six parked cars in view (showcase) cost -0.02 ms, against
  8.12 ms for the second pass. With none in view (Kyoto 0.5:0.453) the draws are identical and the difference is 0.02 ms.
  CPU is +0.3-0.6 ms (56 more draws for six cars). `parked` is 1 again. (That CPU figure was too low: FRAME's
  fifth-pass sweep on a quiet machine read 0.45-1.83 ms a frame in motion, most at Nara. The fifth pass below cuts it.)
- **Aizu did not hang.** My third-pass captures named the route `aizu-1986`, which does not exist, and the tool waited
  for it until it timed out. That happens with parked cars off too. `aizu-wakamatsu-1986:0:0.45` loads in about 1 s
  with them on, and plans its 537 spots in 3 ms. tests/real-picture-cars-parked-routes.test.ts plans Tokyo, Kyoto,
  Nara, Aizu and Irohazaka as the game does and holds every parked car's footprint at least 0.3 m beyond the road's
  edge (the driven width).
- **A still frame's reflection probe captures again when the real sky relights** (reflections.ts `sky`, passed by
  world.ts). On a fresh load the probe began its capture while LIGHT's sky was still rebuilding for the scene's hour.
  The sky swaps and fades in through the same environment texture, so the probe kept the old sky until the clock or the
  car moved, which a still frame never does. In Tokyo's rainy dawn (1:0.3425) the white car read near black, too dark
  for the day body floor to lift (it fades out on cells that dark), and cream once another scene had been shot. The
  probe now starts a capture again when the sky's rebuild count or fade state moves on, and keeps the last one bound
  meanwhile. Fresh and later shots agree at Tokyo 1:0.3425, Irohazaka 0:0.3 and Aizu 0:0.45 (`fresh/`). The body floor
  itself was measured every frame all along: its light points and plan were the same in both cases.
- **Where they stand: not changed.** Ten slots and a customer's car at shop fronts with room changed a few distant
  pixels on the town sheet (`town/sheet-town-before-after.png`) and cost CPU, so they were dropped. Why the cars barely
  register: the shop rows, CITY's moat-road frontage included, stand 3.3-3.6 m from the road's edge. A car along a
  facade needs 3.5 m with the 1.6 m of pavement kept for the walkers, and nosed in it needs 6.2 m. There are no
  lay-bys, and the bus-stop boxes are painted on the carriageway, inside the driven width. Aizu's left-hand car park
  already holds the mock-up's two saloons. Cars that register at game scale need set-back forecourts (CITY) or lay-bys
  (ROAD).

## Round 27, fifth pass (output/r27/cars/pass5)

- **What the parked cars cost.** Each shown car drew its 11 to 20 meshes in every pass that saw it: the race pass, the
  sun's shadow map and the reflection probe's face. Each draw is about five GL calls plus three's own work (setProgram,
  projectObject, the matrix uploads). That cost CPU on the main thread, which is what bounds this machine's frame. The
  shadow map and the probe drew every shown car, also those behind the camera or long passed.
- **One draw per material for all of them** (parked-cars.ts). At the course's start the parts of every kind it parks are
  grouped by material (program, maps, settings, side). Each group is merged per kind into one `THREE.BatchedMesh` with a
  slot for each of the six cars: ten batches at Nara, Tokyo and Aizu (all eight kinds). A car's paint and lower tone
  are its slot's colour; the night glow multiplies the emissive by that colour (`|sora-parked-glow-v1`). Parts with their
  own roughness or metalness read them from a small finishes texture. Double-sided opaque parts are merged as both faces,
  one-sided. Matrices are set once when a car arrives; the batches and stand-ins keep them (`matrixAutoUpdate` false).
  An opaque batch skips three's per-pass instance cull, sort and draw-list upload (`perObjectFrustumCulled` and
  `sortObjects` false): its shown cars are already only those in view. The glass batches still sort by distance.
- **Stand-ins in the slots.** `parkedCars.objects` hold each shown car's stand-in: its frame, its tyre contacts (for the
  contact shadow) and two boxes (body and glass) that the car layer measures to mark the car's cells. They draw nothing.
  Only the slots' stand-ins are in the scene, so the frame's matrix walk visits at most six of them and the batches.
  `parkedCars.drawn` holds the batches. The race pass draws it once as scenery; the world pass never draws it.
- **None drawn when none is in view.** The car layer keeps each frame's view (`parkedCars.view`). The next frame shows
  only the cars whose bounding sphere, widened by `PARKED_VIEW_MARGIN` (6 m), is in it. The margin covers a low sun's
  shadow, a car's image in a race car's paint, and the camera's turn in one frame. With none in view the batches are
  hidden, so the shadow map, the probe and the race pass draw nothing for them. `parked` 0 now draws none anywhere:
  before, the shadow map and the probe still drew them.
- **The old pictures make nothing more.** The batches' group and the stand-ins' two materials are made with the first
  batches, not at load: each three object made takes four of Math.random's numbers for its uuid, and the pixel and clean
  pictures (no parked car) should draw from the same numbers as before. A course with parked cars makes them at its
  start. Captures of the pixel and clean pictures at Nara and Tokyo night (`old/`) differ between before and after by no
  more than two captures of the old code do (pixel: 0-1914 px at Nara, 347-8941 at Tokyo, on lit signs and a race
  car's highlight; clean: 2-4% of pixels, up to 152 levels between two of the old code, 16-18 between before and after
  taken one after the other). The switch proof at Tokyo passes (`switch/`).
- **Program order.** The batches are made so that those compiling to one program follow each other in three's
  material-id sort (`batchOrder`): at Nara the two body batches and the two plate batches draw together, five program
  switches a pass instead of seven.
- **Draws and GL calls** (deterministic; the parked cars as shipped minus none placed). Draws in the frame that ends a
  block (`renderer.info`), before -> after: Nara standing +55 -> +8, moving +108 -> 0 (its cars shown but out of view:
  the old code still drew them in the shadow map and the probe); Tokyo dawn 1:0.3 +65 -> +8 and +56 -> +8; Aizu +62 ->
  +8 and +83 -> +9; the hero (Tokyo night rain 0:0.9) +110 -> +9 and +92 -> +9. GL calls a frame moving through the
  first 40-50 m: Nara 405 -> 261, dawn 599 -> 271, Aizu 660 -> 332, the hero 911 -> 318. What is left is the batches'
  own setup: each batch draw binds its matrix, order and colour textures and, on a program switch, the lights' uniforms
  (about 30 calls a draw against 8 for a part that shared its neighbour's program). In view at Nara the layer draws 7
  batches a frame, the probe 1.9 and the sun's shadow 0.4; at the hero 9 and 2.5.
- **Unthrottled frame time** (`timing/final2.txt`: frames back to back, ABBA on one page, 3 blocks each; ms saved by
  placing no parked car; load average at the start of each run). These swing 1-3 ms between blocks of one state, so
  they do not show whether the 0.3 ms target is met; the draws and GL calls above are what the change is judged by.

  | scene | load | before standing | before moving | after standing | after moving |
  |---|---|---|---|---|---|
  | Nara 0:0.5 | 220 / 209 | 0.36 | 2.87 | 1.30 | 2.17 |
  | Tokyo dawn 1:0.3 | 206 / 180 | 1.77 | 1.84 | 0.53 | 0.18 |
  | Aizu 0:0.45 | 185 / 144 | -0.42 | 1.45 | -3.01 | 0.39 |
  | hero 0:0.9 rain | 115 / 117 | 2.68 | -2.39 | 0.20 | -0.28 |

  The car layer's own render time for the parked cars fell in those runs from 1.3-1.7 ms to 0.4-0.7 ms or less at
  Aizu, the hero and dawn. At Nara moving it stayed about 0.5 ms there; a later profile there gave 0.15 ms for the
  layer, 0.53 ms of frame, and no parked-car function above the noise (`timing/prof-nara-after.txt`, load 305).
- **FRAME's question.** The scene census walks the parked cars only within its shared step, now at most six stand-ins
  of three objects each plus the batches' group (before: about 320 meshes). They are not static shadow casters, so the
  static-shadow signature and `sphereIn` never see them. Nothing of theirs updates a matrix in a frame.
- **Why Nara cost four times the hero.** Not the number of cars: Nara plans 172 spots and shows 0.8 cars on average
  over the 240 m from 0:0.5 (4 at most; none in view on 89 of 121 steps), the hero 147 spots and 6 shown, 5.3 in view.
  Before this pass the hero's parked cars made more GL calls a frame than Nara's (911 against 405). Nara's drive starts
  with 3-4 cars beside the camera and passes them, so they leave the view while still shown: the old code drew them in
  the shadow map and the probe all the same. Under the load other agents made (load average 60-1000 through this
  pass) the wall times swing 1-3 ms between rounds, so I could not confirm the 4x itself (`timing/`).
- **Plume.** At the hero moving in rain, the driving effects' whole update is 0.012 ms a frame with the plume on and
  off; its sprites add no draw (one instanced draw holds every puff). The frame medians, 9.84 on and 9.86 ms off, are
  inside the blocks' 8.3-11.4 ms spread (ABBA, 6 blocks of 120 frames each, load 112-119; `timing/plume.txt`). Nothing
  to cut.
- **Look unchanged at game scale.** Before and after differ in under 0.04% of pixels at Nara, Tokyo night and Aizu, and
  0.5% at Kyoto, nearly all by 1 to 15 levels. 3 to 27 pixels a scene differ by more: single cells on a parked body, or
  a race car's paint where a parked car behind the camera no longer reflects, a step of the palette each. Two captures
  of the old code agree exactly at Nara and within 5 levels at Kyoto and Aizu. Tokyo's dawn moves its light over the
  whole frame between two captures of the same code (13-35% of pixels), so it says nothing either way there (`ident/`,
  `sheet-identity-game-scale.png`, zoomed `sheet-identity-zoom.png`). The final code (`final3-`) against the old code
  captured just after it (`before3-`): Nara 638 px (7 by more than 24 levels), Aizu 1253 (9), the same few cells; two
  captures of the old code an hour apart differ by 1730 and 2272 px over the whole frame.
- **Left.** 7-9 batch draws a frame where cars are in view, each about 30 GL calls. Next, in order of what they would
  save: merge each cast/no-cast pair of batches (a no-cast part would then cast: a small shadow change); leave the
  parked cars out of the probe (their images in the race cars' paint would go); one program for the opaque parts. The
  cull uses the previous frame's view, so after a camera cut a car can be missing for one frame. The 0.3 ms target
  needs a quiet machine to confirm.

## Options (`window.__soraReal.configure('cars', {...})`)

See `CARS_DEFAULTS` in car-layer.ts: gridRows, supersample, msaa, lodCells, snap, reuseMatrices, ownScene, lampTail,
lampBrake, lampBulb, lampDay, lampReflect, lampMirror, lampGlow, lampHead, exposure, lift, liftDay, bodyLift,
bodyWarm, plateLift, paneLift, lensDeep (the car's night tones), inhabitants,
glassDepthReach, shadow, shadowGloss, mirror, streaks, streakReflect, streakPeak, streakAlpha, streakAlong,
streakAcross, streakFilm, streakFilmAcross, streakRagged, streakLength, streakMirror, streakGlowDry, streakSpeck,
streakWidth, streakCore, streakTintG, streakTintB, streakCoreG, streakCoreB, streakGap, streakRise, bulbLift,
rainBeads, rainBeadsGlass, rainBeadSize, rainBeadLevel, spray, sprayNight, sprayDay, sprayTail; round 27's
streakFragments, streakSpeckSize, streakDensity, streakLump, streakLumpFloor, streakStretch, streakScatter, streakTaper,
streakColumn, streakBase, streakDeepG/B, streakMidG/B, streakHotG/B, streakHot, streakHotAt, streakNear,
streakNearLength, streakDay, plateWarm, paneWarm, glassSky, deepLift, bodyFloor, bodyFloorMax, despeckle, lensHold,
sprayLamp, darkLine, headReach, headCore, headGrow, coverSingle, plume, parked, parkedPass, parkedGlow (the people's `wholeTexels` is on
`world.periodCity.people`);
measurement switches
farCells (far cars' sub-cell parts left out), layerLights and layerScene; scissor, scissorPad and scissorTile (the
drawn tiles).
The layer's pixel pass is reachable for inspection as `window.__soraCarLayer.pass` (configure, inspectViews); a
disposed layer removes the handle while it is still its own (Codex review 3 #5). Only a layer-mode pass holds the
tile rectangles' buffers, and only the real picture's tail streaks the room for head-lamp reflections (review 3 #12).
