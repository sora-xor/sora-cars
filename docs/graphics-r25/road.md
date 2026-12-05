# Round 25 — the wet night road's middle values (GFX-ROAD, 2026-12-05)

The cutscene paintings and race mockups (`art/reference/mockups/kanda-night-l095-v2.png`, `tokyo-dusk-l040-v1.png`,
`yokohama-night-v2.png`, `hakone-night-v2.png`, `aizu-castle-moat-l450-v2.png`) cover the whole wet road with lit
asphalt: rust, orange, gold and red-violet strokes of middle value between a few brilliant marks, the lane lines still
readable. The game's wet night road was a black mirror with a few narrow, saturated light columns.

GFX-CARS's `wetFineShoulder` (round 25, `docs/graphics-r25/cars.md`) laid strokes from the traced per-column
reflections, which change from frame to frame, so the strokes spread that blink over the road; driven by the steady
analytic lamp columns they held still but barely showed. It stays as it was (off).

## What: `wetRoadGlow`, a low-frequency mirror laid as strokes on the asphalt

`src/game/three/pixel-art/road-glow.ts`, wired into `surfaces.ts` (reflect stage and the wet composite's fine road).

1. **Gather** (a quarter of the art grid each way, 209 x 118 at 835 x 470): each block is the mean of its 4 x 4 wet road
   cells' traced mirror (the raw wet trace), soft-clipped at 2 exposed (a lamp hundreds of times the street's light
   does not carry its own glow past the shop fronts beside it), mirrors that never stretch (sky, canopies) at
   `wetRoadGlowSky`; alpha the share of wet road cells.
2. **Glow** (same size plus one settings row): a wide weighted mean over the 24 block rows above (96 art rows, where
   the lights whose streaks reach the block stand; weight (1 - j/25)^1.5) and 2 blocks to each side (tent), divided
   by the road share (sparse road counts for less), times `wetRoadGlowGain` and the night gate, eased with last frame's
   glow (`wetRoadGlowHold`). A wide average cannot blink cell to cell the way a per-column pick does.
3. **Strokes** (the wet composite, fine wet road cells between the streaks): one bilinear sample of the glow, eased to
   `wetRoadGlowCap` (`cap * (1 - exp(-light / cap))`), laid on a lattice anchored to the asphalt: along the road from
   the camera's accumulated travel (`createRoadTravel`, carried in the settings row as whole metres + fraction) and
   across from the lateral anchoring the ground dashes use (`groundAcross`). Like those dashes the lattice lives in the
   camera's level frame: driving straight a stroke stays on its patch of asphalt; when the camera yaws the lattice turns
   about the camera, so in a bend far strokes slide sideways a little (no blink: they move as a whole). Stroke cells are
   power-of-two sizes (from 1/64 m) near `wetRoadGlowCells` cells across and `wetRoadGlowRows` rows along at rest; each
   coarser cell splits at its own point as it nears the camera, so strokes change size one by one. At speed a stroke is
   at least `wetRoadGlowStretch` 60 Hz frames of the camera's travel long and never splits below that, so a stroke and
   the gap after it each cover three or more 30 Hz frames: they stream past as speed lines, never strobe. Each dab covers
   its own 40-100% stretch of its cell (separate marks with asphalt between, not abutting bricks). `wetRoadGlowDuty` of
   the strokes are lit (level x 0.75-1.2), the rest keep `wetRoadGlowFloor` of it. Each dab takes the nearest of the
   painters' low tones (rust, red-orange, orange-gold: `WET_PAINT_TONES` 1-3 through `paintTone`), its edges dithered by
   the dab's own hash, so neighbouring dabs under one light mostly share a tone; a first-tone dab fades in over the
   bottom of its band (a wavering light never switches it fully on and off). Pale light takes the street lamps' gold at
   night (as the composite's own reflections do: `reflectionWarmth x fleckSplit.w`); a cool hue keeps its colour at the
   first tone only, x0.6 (mirrored pale and blue, the first version laid a lavender cobble carpet over Yokohama). Never
   through a car's mirror (`carGroundMirror`), never on lane paint (the fine road excludes markings), never darker than
   what was there (`max`); the contact shade still darkens it.

Gates: only where the fine wet road is laid (a wet painted road, wetness or rain over 0.3), and by night and dusk
(`roadGlowNight`: smoothstep 0.05-0.4 of the larger of the night level and, where the course has lamp heads, the lamps'
night strength `fleckSplit.w`: at dusk the night level is still 0 while the lamps burn; nothing by day or at sunrise).
A dry road returns before the reflection code as before.

## Switch and defaults

`wetRoadGlow` (a `SurfaceOptions`, so a `PixelArtOptions` field; live via `window.__soraPixelArt.configure`). 0 is
round 25's frame: the glow passes stop drawing and the composite's sampler is bound to a 1 x 1 zero texture, so
`roadGlowStrokes` returns on its first fetch (duty 0) and `between` is untouched. (A one-time clearing draw was tried
first: the pass's compile frames skip draws, a lost clear left the last glow on the road, and the first capture run's
"off" was secretly on.) The same holds by day, at sunrise and on a road not wet enough. Defaults (`ROAD_GLOW_DEFAULTS`):
on, gain 2, cap 0.2, duty 0.5, floor 0.1, sky 0, hold 0.5, 5 cells x 1.5 rows, stretch 6.

## Cost

- Two new draws per wet night or dusk frame at a sixteenth of the art grid's cells (24.7 k): gather 16 trace + 16
  field fetches per block, glow 26 x 5 = 130 fetches per block plus one of history (about 4 M fetches a frame, a small
  fraction of one art-grid pass of the composite's column search). Three new half-float targets of 209 x 118-119 and a
  1 x 1 zero texture.
- Wet composite: one sampler (a texture unit: 14 of 16), no new uniform vectors (still 220 of 224: the settings ride in
  the glow texture's last row). Per fine wet road cell: two texel fetches and one bilinear sample, a road-coordinate
  reconstruction and two lattice hashes.
- Off, by day or on a dry road: no draws; the composite's extra work is one texel fetch per fine wet road cell.
- Not pre-compiled: the two small programs compile on their first wet night or dusk frame if `prepare` ran by day or
  on a dry road (a one-off hitch; the other optional stages have a `prepare` hook for this).
- Frame time: unmeasured (no paired in-page run).
