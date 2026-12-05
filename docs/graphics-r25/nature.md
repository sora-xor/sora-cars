# Graphics round 25 — nature (GFX-NATURE, December 5, 2026)

Mountains, harbour, parks, water and landmarks. Branch `claude/dec05-gfx-nature`. Every kept change sits behind a
switch whose off value reproduces master's frame. The before | after | target sheets are in the worktree's
`output/dec05/nature/` folder.

## What the cutscenes have that our frames lacked

Read at native size against iroha-wide, sunrise-wide, harbor-wide, nara-wide, aizu-wide and the course mockups:

1. **Water** is deep and dark. Every light on the far bank drops a broken vertical column of horizontal dashes toward
   the viewer. Ours was an even sheet of sky-coloured ripple confetti (round 17's glints, 24% of water cells). The far
   city's lights showed only as single dots (Honmoku, Sarusawa, the Aizu moat, the Okazaki canal).
2. **Wooded slopes** read as masses of crowns, lit on top and dark between. Ours showed bare scanned moss behind a few
   trees: a purple or brown plane on Hakone's banks, a flat plateau below Irohazaka's guard walls, and a bare hillside
   at Nara Park.
3. **Far ranges** step apart by value, in four to six ridges with mist pooled between them. Ours faded evenly with
   distance into one lavender wedge.
4. **Willows** hang as thin strands in loose bunches. Ours were flat lime rectangles.
5. **Conifers** are dark green-black spires with a warm rim. Ours are teal layered cards.
6. Stone walls read as blocks in both (kept).

## Changes (kept, default on)

### Light columns on open water, with the near water calmed (`pixel-art/surfaces.ts`, composite)

**What it does.** Each water cell searches straight up its screen column for the shore: the first cell that is not
water and is either sky or farther away than the water. A rail, a pier or a car in front of the water is passed over.
The search covers up to 240 rows, stopping at twice the reach, past which no column can run. It then looks
along the bank above the shore for the brightest light: 40 samples, in the cell's own column and in its neighbours
once the water is far enough below the shore. A ripple wobble moves those samples sideways from row to row. The cell
then lights a horizontal dash in that light's hue, warmed 30% toward gold.

**How the column behaves.**
- **Fade.** The column fades over `waterColumnReach` rows below the shore. Brighter lights run up to twice as far.
- **Breaks.** It breaks into upright streaks under a wide light, and whole trough rows go dark.
- **Day and night.** The least light that counts is `waterColumnLight × columnDay`. That threshold is 0.4 at night and
  rises by day, as the wet road's lamp columns do.
- **The painted sky.** A far city's windows are painted into the sky (Honmoku). They count only as points at least
  twice as bright as the sky 3 cells to either side, so an evening sky's broad glow never drops a column.

**The near water.** `waterCalm` takes 60% of round 17's sky glints out of the water nearer than 25–160 m, so the near
water reads deep and dark between the columns.

**Switches.** These are live PixelArtOptions:
- `waterColumns` (1; 0 is off)
- `waterColumnReach` (90 rows)
- `waterColumnLight` (0.4)
- `waterCalm` (0.6; 0 keeps every glint)

With `waterColumns: 0, waterCalm: 0` the shader takes master's path exactly. The glint share multiplies by 1, and the
column block is skipped.

**Cost.** The block runs per art cell, on water cells only, and does at most about 720 texel fetches in the worst
case. Most cells skip the work:
- A cell whose dash threshold can never be met skips both searches. This covers the 20% of cells at or above 0.8, and
  every cell whose best possible level could not light it.
- The shore search stops at twice the reach.

Both early exits leave the output unchanged. The measured frame cost is in `output/dec05/nature/notes.md`.

**Shared-file footprint.** Four SurfaceOptions fields and one SURFACE_DEFAULTS line. One uniform, which keeps the
fragment-uniform budget test passing. One configure line, one changed glint line and the column block.

**Evidence.** `output/dec05/nature/sheet-water.png` (Honmoku, Sarusawa, Aizu moat and Okazaki canal; off | on |
target) and `output/dec05/nature/sheet-water-native.png` (native crops).

### Willows as thin strands in bunches (`period-city/flora.ts`, flora atlas)

**What it does.** The two willow cells of the flora atlas are redrawn after the original strands. They now hold 15
fine strands in 4 loose bunches, of uneven length, with leaves tapering toward the tips, and the bank shows between
them. The original strands still draw first and consume the atlas's shared random stream, so every later atlas cell
is identical to master's.

**Switch.** The atlas is baked once, so the switch is the module constant `WILLOW_STRANDS_R25` (false is master's
atlas).

**Evidence.** The baseline came from the untouched worktree, compared with the change.
`output/dec05/nature/sheet-willows.png` (Sarusawa; master | after | target, with native crops).

## Tried and dropped

- **Relief-marched forest canopy on banks and hillsides** (`terrain.ts`, `arcade-ground.ts`).
  - **How it worked.** Crowns were stored as a height field standing on the ground, 24–42 m past the road edge. The
    view ray was marched through it, 15 steps per pixel over a 3×3 crown lattice, and the crowns were lit from above.
  - **Result.** At Hakone at night it turned the purple moss plane behind the wall into dark mounds, a modest gain.
    At Nikko it was invisible behind the stone wall. Below Irohazaka's guard wall it drew only a dark band. On Nara
    Park's hillside it smeared into horizontal red streaks at grazing angles, and that target is an open lawn with
    litter and standing maples, not a canopy.
  - **Why dropped.** The cost per bank pixel was too high for that result on a GPU-bound frame.
  - **Evidence.** `output/dec05/nature/sheet-canopy-dropped.png`. The patch is kept for a later round in
    `output/dec05/nature/dropped-canopy.patch`.
- **Far-land valley mist** (`period-city/far-land.ts`, a per-vertex valley-depth mist). It was not visible on any
  sheet, so it was reverted.

## Open gaps (ranked)

1. **Wooded slopes still read as bare ground behind sparse trees** (Hakone and Nikko banks, Irohazaka's plateau).
   - The canopy patch is a start. It needs a way to stand up at grazing angles, perhaps instanced crown cards or a
     cheaper 2-layer parallax.
   - It must stay off open lawns.
   - Its frame cost must be measured.
2. **Far ranges** still fade evenly into one wedge. Value steps and mist between the ridges would help. This is shared
   with GFX-LIGHT's aerial stage and `skyline.ts`, which belongs to CITY.
3. **Conifers** are teal cards. The tint, `CEDAR_TINT`, is in `street.ts`, which belongs to CITY.
4. **The Nara basin** shows a false-water horizon (a pale streak on the far land at Nara Park), and the Aizu moat runs
   too far. Both need a geography check before any change.
5. **Keiryū-bashi's rails.** Codex cites Kyoto City records for vermilion rails. This is unverified, so the rails were
   left as they are.
