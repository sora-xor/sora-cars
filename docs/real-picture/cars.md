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
- **Lamps.** Rear-lens cells (car feature 1) get real radiance (`lampRadiance`: tail at night, brake, a share by day;
  bulbs hotter), graded by the tone the finish drew (the lit lens tone full, its shade tone about a third), so a lamp
  block keeps its drawn inner structure in the bloom.
- **Output** (`CarLayerOutput`, car-contract.ts): `color` premultiplied linear HDR + coverage, `radiance` the cell's lit
  radiance before the pixel finish (smooth HDR body and lamps, for reflection rays), `depth` r = positive view depth
  along the camera axis in metres (glass takes the depth of the body around it), g = car slot + 1, b = kind.
- **Composite** (`CAR_LAYER_GLSL`, `bindCarLayer`): `carLayerAt(fragCoordPx, worldViewZ)` per OUTPUT pixel, nearest
  cell, depth-tested against the world (2 % + 5 cm bias): a rail in front of a car covers part of a chunky cell.
  `carLayerRadianceAt` and `carLayerDistanceAt` serve the reflection trace: the layer's GLSL defines
  `CAR_LAYER_RADIANCE`, and the pipeline's trace buffer then takes the cars' pre-quantization radiance (smooth body
  light, the lamps' real HDR red) where they cover it, so the wet road mirrors the lamps as light, not as palette.

## Around the cars (world pass and late layer)

- **Contact shadows** (`real/car-shadows.ts`): one instanced draw of soft rounded-rectangle occluders on the road under
  the cars, multiplying the colour and leaving the gloss alpha untouched (`cars.shadow`).
- **Tail-lamp reflections** (`tail-streaks.ts`, real branch): smooth HDR streaks (gaussian across, long falloff toward
  the camera, road-fixed ripple bands) whose brightness is the lamp's radiance times the wet road's reflectance, less
  the share the pipeline's screen-space reflections already carry. Never both at full strength: `ssrLampCarry` hands a
  lamp to the reflections while it is on screen and its lens is big enough for the half-resolution trace to land on
  (none under ~3 output pixels, all from ~10), so the player's lamps are the reflections' alone and a far rival's
  (or a lamp just off the frame's edge) are the analytic streak's (`cars.streakSsr` trusts the carry, 0 ignores it).
- **Effects**: tyre marks stay in the world; tyre smoke, the new soft wet-road spray (lit by the hour and, near the
  car, by its tail lamps), crash sparks, smoke and fire are drawn on the pipeline's late layer (`REAL_LATE_LAYER`),
  after the pixel cars.
- **People** are drawn in the layer (crisp cells, lit by the scene, at the layer's supersample per cell); their
  existing contact shadows stay in the world pass.
- **Garage**: the turntable and part viewers show the pixel car in the real picture too.

## Options (`window.__soraReal.configure('cars', {...})`)

See `CARS_DEFAULTS` in car-layer.ts: gridRows, supersample, snap, lampTail, lampBrake, lampBulb, lampDay, exposure,
inhabitants, glassDepthReach, shadow, streaks, streakReflect, streakSsr, spray, sprayNight, sprayDay, sprayTail.
The layer's pixel pass is reachable for inspection as `window.__soraCarLayer.pass` (configure, inspectViews).
