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

1. **Gather** (a quarter of the art grid each way, 209 x 118 at 835 x 470): each block is the mean of its 4 x 4 wet
   ground cells' traced mirror (the raw wet trace; open water is skipped, so a moat's mirror of the sky does not light
   the asphalt beside it), soft-clipped at 2 exposed (a lamp hundreds of times the street's light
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
   the gap after it each cover three or more 30 Hz frames: they stream past as speed lines, never strobe. The length
   target is at least twice that minimum, so both candidate sizes satisfy it and a change of speed changes strokes one
   by one too (at exactly the minimum every row took the larger size in the same frame). The columns wrap with the
   lateral anchoring's 4096 m travel. Each dab covers
   its own 40-100% stretch of its cell (separate marks with asphalt between, not abutting bricks). `wetRoadGlowDuty` of
   the strokes are lit (level x 0.75-1.2), the rest keep `wetRoadGlowFloor` of it. Each dab takes the nearest of the
   painters' low tones (rust, red-orange, orange-gold: `WET_PAINT_TONES` 1-3 through `paintTone`), its edges dithered by
   the dab's own hash, so neighbouring dabs under one light mostly share a tone; a first-tone dab fades in over the
   bottom of its band and every dab slides into the next tone over the top 30% of its band (a wavering light never
   switches a dab on and off, or between two tones). `wetRoadGlowCap` limits the eased light that picks the tone, not
   the tone itself: a lit dab (x0.75-1.2 of it) can reach the third tone (0.6), as the paintings' brightest
   mid-value strokes do. Pale light takes the street lamps' gold at
   night (as the composite's own reflections do: `reflectionWarmth x fleckSplit.w`); a cool hue keeps its colour at the
   first tone only, x0.6 (mirrored pale and blue, the first version laid a lavender cobble carpet over Yokohama),
   blended from the warm tones over warmth 0.4-0.6 (a hue that wavers never switches a dab's tone); a neutral light has
   no hue (no atan(0, 0)) and takes the pale rule. Never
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
"off" was secretly on.) The same holds by day, at sunrise and on a road not wet enough. Switching it on or off resets
the pass's colour history and accumulation (as the wet fine width does), so no lit stroke survives into an off frame.
History is valid only on consecutive frames of the surface stage's own count, and the surfaces' `resetHistory` (a cut)
drops it.

Defaults (`ROAD_GLOW_DEFAULTS`): **on**, gain 2, cap 0.2, duty 0.5, floor 0.1, sky 0, hold 0.5, 5 cells x 1.5 rows,
stretch 6. On is the coordinator's decision (2026-12-05): the brief's bar was no rise in motion flicker, and the glow
adds about a tenth of a point of A-B-A on the wet night road (below); it is the clearest full-frame gain of the round
(black mirror to lit wet asphalt at Kanda and Yokohama, obvious without zooming), and that price was accepted.
`wetRoadGlow: 0` gives the frame without it.

## Cost

- Two new draws per wet night or dusk frame at a sixteenth of the art grid's cells (24.7 k): gather 16 trace + 16
  field fetches per block (and up to 16 coverage fetches), glow 26 x 5 = 130 fetches per block plus one of history (about 4 M fetches a frame, a small
  fraction of one art-grid pass of the composite's column search). Three new half-float targets of 209 x 118-119 and a
  1 x 1 zero texture.
- Wet composite: one sampler (a texture unit: 14 of 16), no new uniform vectors (220 of 224 on this branch; 221 on the merged round, where the nature work's water columns add one: the settings ride in
  the glow texture's last row). Per fine wet road cell: two texel fetches and one bilinear sample, a road-coordinate
  reconstruction and two lattice hashes.
- Off, by day or on a dry road: no draws; the composite's extra work is one texel fetch per fine wet road cell.
- Gather: one more texel fetch per wet cell (the material coverage, to skip open water).
- With `wetFine` 0 on a wet night the two passes still draw though no fine road consumes them (the draw list must not
  depend on the fine width: round 24's road test compares it); a non-default setting, so left as it is.
- Not pre-compiled: the two small programs compile on their first wet night or dusk frame if `prepare` ran by day or
  on a dry road (a one-off hitch; the other optional stages have a `prepare` hook for this).
- Frame time: unmeasured (no paired in-page run).

## Evidence (final code, 2026-12-05)

Stills: `output/dec05/road/f1` (Kanda `tokyo:0:0.95`, Tokyo dusk `tokyo:0.5:0.4`, Yokohama `arcade1`, Hakone
`arcade0`) and `output/dec05/road/f2` (Aizu `aizu-wakamatsu-1986:0.45:0.45`, Kyoto Shijo `kyoto-1986:0.262:0.262`,
Tokyo `tokyo:0.85:0.8` and sunrise `tokyo:0.95:0.8`), off and on in one run each. Sheets (labelled BEFORE | AFTER |
TARGET): `output/dec05/road/sheets/final-stills.png` (full frames), `final-crops.png` (the road, lower 45%),
`dry-checks.png`. Look at the road between the gold columns: black before, rust and orange dabs after.

Foot-of-frame luma, 80th percentile (Rec.601, 0-255; `strip` the central 800 x 20 px at the bottom, `foot` the bottom
fifth); and the share of road pixels (lower 45%) brighter by more than 8 (none darker):

| Scene | strip off -> on (target) | foot off -> on (target) | road pixels brighter |
|---|---|---|---|
| Kanda night | 46 -> 50 (91) | 46 -> 83 (123) | 11.2% |
| Tokyo dusk | 34 -> 35 (65) | 70 -> 92 (74) | 7.6% |
| Yokohama night | 68 -> 84 (75) | 54 -> 75 (61) | 12.5% |
| Hakone night | 29 -> 29 (63) | 35 -> 44 (113) | 5.6% |
| Aizu moat dusk | 41 -> 45 (107) | 43 -> 69 (113) | 8.1% |
| Kyoto Shijo dusk | 53 -> 58 (99) | 102 -> 143 (149) | 11.2% |

Toward the targets everywhere except Tokyo dusk's and Yokohama's foot, which now overshoot (their targets keep a navy
road between narrower bands of light); Kanda, Hakone and Aizu stay well short.

Motion (`--drive 40 --keep 8`, `flicker.mjs`: road pixels in A-B-A reversal per frame, box 0,.55-1,1; off and on in
one run, `output/dec05/road/f3`):

| Scene | off | on |
|---|---|---|
| Kanda night | 1.64% | 1.78% |
| Yokohama night | 0.18% | 0.19% |
| Hakone night | 0.22% | 0.24% |
| Nara Sarusawa (dry dusk) | 2.78% | 2.78% |

Earlier runs of the code before the review fixes gave Kanda 1.74% and 1.79% on (run-to-run noise about 0.05 point).

Dry and dawn: dry dawn (`arcade2`) differs only in the moving airship (2988 pixels in its box); dry dusk (Nara) still
off and on are identical; Tokyo sunrise (`tokyo:0.95:0.8`, lamps at the sunrise level) 0 pixels differ. Before
sunrise (`tokyo:0.85:0.8`: a pink dawn sky while the street lamps still burn at night strength on a wet road) the glow
does show (10.4% of road pixels brighter, mean road luma 65.6 -> 68.5): it follows the same lamp level as the lamp
flecks and the grade's plum night. Telling dawn from dusk needs a morning signal the surfaces do not have (world.ts);
left for the owner.

## Codex (gpt-6.2-astra, ultra), 2026-12-05

**Critique** of off | on | target for Kanda, Tokyo dusk, Yokohama, Hakone and Kyoto Shijo (`output/dec05/road/codex/`):
the dabs read as wet asphalt where they cluster around a reflection, as a carpet in the foreground, most at Tokyo dusk
(an amber patch right of the red car), least at Kyoto Shijo (the most convincing). The targets keep dark slots between
streaks under each light. Its one change: make coverage follow the blurred mirror level, lit share
`0.5 x smoothstep(0.18, 0.65, L)` and no unlit dabs. Tried once behind a switch (`wetRoadGlowCoverage`, soft-edged so
a wavering level dims rather than switches a dab; `output/dec05/road/c1/coverage-sheet.png`, `coverage-crops.png`,
patch `c1/coverage-trial.patch`): at full frame only slightly sparser and darker (foot luma Kanda 82 -> 76, Tokyo dusk
91 -> 83, Yokohama 75 -> 70, Kyoto 143 -> 142), not clearly closer to the targets, and A-B-A no better (same run: Kanda
1.79 -> 1.80%, Yokohama 0.19 -> 0.19%, Hakone 0.22 -> 0.25%). Dropped (reverted). It also noted that off keeps a cleaner
silhouette for Tokyo's red car and makes a single reflection easier to trace back to its light.

**Review** of the diff (read-only), and what was done:

1. Lamp gate at dawn: real (see above: `tokyo:0.85:0.8`); needs a morning signal from outside the files of this
   round. Left for the owner.
2. At speed every row took the larger stroke size together when the length target sat at the travel minimum: fixed
   (target at least twice the minimum).
3. The gather counted open water: fixed (water skipped; pavements still count, they mirror the shop fronts).
4. Switching the glow off left the pass's colour history valid: fixed in pass.ts's options hunk.
5. History validity counted only frames the glow rendered: fixed (the surface stage's frame count).
6. Passes draw with `wetFine` 0: noted under Cost; left (round 24's draw-list test).
7. `atan(0, 0)` for a neutral light: fixed.
8. Hard warm/cool switch at warmth 0.5: fixed (blend over 0.4-0.6).
9. Columns rerolled at the lateral travel's 4096 m wrap: fixed (period passed).
10. The cap limits the tone choice, not the output: documented (intended).
11. The cut test did not exercise `resetHistory`: test added.

## Tried and dropped

A one-time clearing draw for off (lost in compile frames); the sky mirror as input (lavender carpet); large abutting
strokes (a brick mosaic); aligned wider streaks at speed (A-B-A 1.87%); stroke sizes from world distance (2.10%);
continuous streaks with no rows (1.91%); hold 0.8 (2.18%); Codex's level-driven coverage (above).

## Gaps

- Values still short of the Kanda, Hakone and Aizu targets at the foot; Tokyo dusk and Yokohama overshoot at the foot.
- The structure is still a dab field, not the targets' vertical streaks with dark slots under each light.
- About a tenth of a point more A-B-A on the wet night road in motion.
- The lattice lives in the camera's level frame: in a bend the far strokes slide sideways as a whole.
- Not pre-compiled (first wet night frame compiles two small programs). Frame time unmeasured.
- Dawn with the lamps still at night strength shows the glow (owner's call).
