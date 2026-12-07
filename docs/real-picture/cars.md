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
- **A cars-only view.** For its scene render the layer hides every scene object except its own (the movers, and
  objects tagged `userData.pixelInhabitant`, today the street people's instanced mesh) and the lights: it descends
  only into groups that hold a light or a kept object, so light counts and program variants never change. Shadow maps
  are not re-rendered (the cars sit in the world's shadows); `scene.background` is cleared for the render.
- **The grid.** `carLayerGrid(w, h, rows)`: square cells of a whole number of output pixels,
  `cell = round(min(w, h) / rows)`, anchored at the output's top-left (the last column and row may run past the
  output). The scene render uses the camera's projection followed by a clip-space affine (`gridClipAffine`) that maps
  the output into the grid's extent.
- **Snapping.** With `cars.snap` the affine also shifts the image (at most half a cell) so the player's car anchor sits
  on a cell centre: the car moves across the screen in whole cells and its cells do not crawl while it drives.
- **Back to HDR.** The layer finishes its cells under the pipeline's own tone map (`pipeline.tone`: Neutral, ACES or
  AgX) at the pipeline's exposure (LIGHT's mood exposure x `pipeline.exposure`; `cars.exposure` overrides), and the
  export stage inverts exactly that curve (Neutral in closed form, ACES through the RRT/ODT fit's quadratic, AgX by
  bisection of its contrast polynomial) and divides by the exposure: the frame's one tone map lands every car cell on
  its finished colour (white balance and bloom aside) while the car sits in the world's light
  (`layerToneAndExposure`).
- **Lamps.** Rear-lens cells (car feature 1) keep the colour the finish drew (deep red housings, one or two hot bulb
  cells), lifted a little under braking. Lamp light lives in the radiance output and around the car, not in the
  cells: `lampRadiance` (tail at night, brake, a share by day) drives the reflections, the glow and the spray.
- **Output** (`CarLayerOutput`, car-contract.ts): `color` premultiplied linear HDR + coverage, `radiance` the cell's lit
  radiance before the pixel finish (smooth HDR body and lamps, for reflection rays), `depth` r = positive view depth
  along the camera axis in metres (glass takes the depth of the body around it), g = car slot + 1, b = kind.
- **Composite** (`CAR_LAYER_GLSL`, `bindCarLayer`): `carLayerAt(fragCoordPx, worldViewZ)` per OUTPUT pixel, nearest
  cell, depth-tested against the world (2 % + 5 cm bias): a rail in front of a car covers part of a chunky cell.
  `carLayerRadianceAt` and `carLayerDistanceAt` serve the reflection trace: the layer's GLSL defines
  `CAR_LAYER_RADIANCE`, and the pipeline's trace buffer then takes the cars' pre-quantization radiance (smooth body
  light) where they cover it. One owner per receiver: with `cars.lampReflect` 0 (default) the trace sees a lens at its
  finished colour and the analytic streak owns the lamp's return from the wet road, so a lamp is never mirrored twice.

## Around the cars (world pass and late layer)

- **Contact shadows** (`real/car-shadows.ts`): one instanced draw per frame on the road under the cars: four tight
  tyre contacts at each model's own tyre positions (`userData.tyreContacts`) blended into a softer undertray over the
  body's footprint (measured once from its visible opaque meshes, `measureShadowShape`). It multiplies the colour, and
  the undertray's visibility takes the wet film's gloss (alpha = 1 - gloss) under the chassis (`cars.shadowGloss`):
  the mirror under a car sees its dark floor, so the pipeline's reflections no longer add the street's light back over
  the shadow. While the pipeline's reflections are off, a soaked film also darkens where its mirrored view ray meets
  the car's body box (`wetMirrorAt`, `cars.mirror`); while they run they mirror the car itself.
- **Lamp reflections** (`tail-streaks.ts`, real branch): each lamp a finite source at its model's own mount
  (`measureLampMounts`: the 'LampCovers' vertices inside the 'TailightFrame' box, the head lamps at the nose; the
  AE86's mounts where a model has none), on the car's own road plane (a banked road tilts it), aimed after the final
  camera placement. A road point lights where its normal mirrors the lamp into the camera: the half vector between the
  directions to the camera and to the nearest point of the lens, against the film's tilt from ROAD's ground slope
  (`soraRealGroundSlope`, the field PIPELINE bends its reflection rays by, times `cars.streakFilm`), in an anisotropic
  lobe (`streakAlong` along the view, `streakAcross` across it). So each car lays two separate tracks with a dark gap,
  dark right under the bumper where the mirror would need a steep tilt, brightest round the lamp's mirror point and
  broken where the film tilts away; plus a short soft spill on the road behind the lamp (`streakSpill`). Brightness is
  the lamp's radiance times the road's reflectance (`streakReflect`); cars facing the camera lay white head-lamp
  reflections the same way (`lampHead`).
- **Lamp glow**: a soft red halo round each lit tail lens on the late layer (`cars.lampGlow`), dark over the lens cells
  themselves so they stay readable.
- **Effects**: tyre marks stay in the world; tyre smoke, the new soft wet-road spray (lit by the hour and, near the
  car, by its tail lamps), crash sparks, smoke and fire are drawn on the pipeline's late layer (`REAL_LATE_LAYER`),
  after the pixel cars.
- **People** are drawn in the layer (crisp cells, lit by the scene, at the layer's supersample per cell); their
  existing contact shadows stay in the world pass.
- **Garage**: the turntable and part viewers show the pixel car in the real picture too.

## Options (`window.__soraReal.configure('cars', {...})`)

See `CARS_DEFAULTS` in car-layer.ts: gridRows, supersample, snap, lampTail, lampBrake, lampBulb, lampDay,
lampReflect, lampGlow, lampHead, exposure, inhabitants, glassDepthReach, shadow, shadowGloss, mirror, streaks,
streakReflect, streakSsr, streakAlong, streakAcross, streakFilm, streakSpill, spray, sprayNight, sprayDay, sprayTail.
The layer's pixel pass is reachable for inspection as `window.__soraCarLayer.pass` (configure, inspectViews).
