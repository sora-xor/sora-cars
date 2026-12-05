# Graphics round 25 — nature (GFX-NATURE, December 5, 2026)

Mountains, harbour, parks, water and landmarks. Branch `claude/dec05-gfx-nature`. Every change sits behind a switch
whose off value reproduces master's frame. A change is on by default only if it is obvious in a full frame at sheet
size (760 px cells), without zooming. The before | after | target sheets are in the worktree's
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

### Forest canopy on the banks (`terrain.ts`, `arcade-ground.ts`)

**What it does.** Beyond the verge, the banks' ground colour becomes a painted tile of tree crowns. The share is the
`terrainCanopy` vertex attribute: 0 up to 18 m past the road edge (where the Arcade banks begin), rising to 1 at
34 m. The tile is a 512² canvas built once per season at load (`canopyTile`):
- 150 crowns, each with a dark skirt, a body lit from the upper left and 9 leaf clumps;
- 30% dark conifer spires (18% in autumn) over a dark understory;
- summer greens, or in autumn crimson, orange and gold among green.

It repeats every 36 m (`CANOPY_TILE`) and is mapped by world position from three sides, weighted by the smooth vertex
normal. It lives in the world, so it cannot slide, smear or shimmer with the view.

**Where it applies.**
- The Arcade banks (Hakone, Nikko) and the forest banks of `createTerrain`, which are summer.
- The autumn city routes' wooded hills (Iimoriyama, Keage), which take the autumn tile (world.ts passes the season).
- The switchback hillsides (slope terrain) and the Arcade level strip carry no canopy code at all. Their open lawns and
  litter are what the repaints show.

**Switch.** `terrainCanopy.value` (live; 0 is master's ground exactly). The ground material gets a separate program
(`-canopy` cache key) only where the canopy is built in.

**Result.**
- On Nikko's right-hand bank, the bare brown slope becomes wooded, obvious at sheet size (3.9% of the frame).
- At Hakone at night, the purple moss plane behind the wall becomes a dark green mass of crowns (4.1%). It is visible
  but quieter, since the frame is dark.
- Elsewhere it is neutral: Aizu's Iimoriyama changes 0.12%, and the slope courses not at all. Moving at 40 m/s, A-B-A flicker on the banks is unchanged
(0.04% at Hakone and 0.01% at Nikko, off and on).

**Cost.**
- No new draws or triangles.
- One float attribute per bank vertex, one sampler, three texture fetches per bank pixel, and two 512² textures.
- Paired in-page frame time, canopy on minus off: +0.22 ms at Hakone (19.0 ms), +0.13 ms at Nikko (23.1 ms) and
  −0.02 ms on Irohazaka's slope (noise).

**Evidence.**
- `output/dec05/nature/sheet-canopy.png` (full frames, off | on | target).
- `output/dec05/nature/sheet-canopy-native.png` (native crops).
- `output/dec05/nature/canopy-motion/` (moving frames).

### Willows as thin strands in bunches (`period-city/flora.ts`, flora atlas)

**What it does.** The two willow cells of the flora atlas are redrawn after the original strands. They now hold 15
fine strands in 4 loose bunches, of uneven length, with leaves tapering toward the tips, and the bank shows between
them. The original strands still draw first and consume the atlas's shared random stream, so every later atlas cell
is identical to master's.

**Switch.** The atlas is baked once, so the switch is the module constant `WILLOW_STRANDS_R25` (false is master's
atlas).

**Evidence.** The baseline came from the untouched worktree, compared with the change.
`output/dec05/nature/sheet-willows.png` (Sarusawa; master | after | target, with native crops).

## Behind a switch, off by default

### Light columns on open water, with the near water calmed (`pixel-art/surfaces.ts`, composite)

**Why off.** At native crops the columns are right: dark water with broken gold dashes under the far bank's lights,
closest at Sarusawa. In full frames they change under 1% of the pixels, because the open water is a thin band
behind a rail:
- Honmoku: 0.59% at the tuned values, 0.93% at three times the strength and 2.4 times the reach.
- Sarusawa: 0.31%.
- The Okazaki canal: 0.13%.

Pushed that hard, Honmoku's many lights merge into a sheet of cream confetti rather than columns. So they are not
obvious at sheet size. Turning them on is the user's call (`waterColumns: 1, waterCalm: 0.6`).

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

**Switches.** These are live PixelArtOptions. The defaults are off; the tuned values are in brackets:
- `waterColumns` (0; tuned 1)
- `waterColumnReach` (90 rows)
- `waterColumnLight` (0.4)
- `waterCalm` (0; tuned 0.6, which takes 60% of the glints out)

With `waterColumns: 0, waterCalm: 0` (the defaults) the shader takes master's path exactly. The glint share multiplies by 1, and the
column block is skipped.

**Cost.** The block runs per art cell, on water cells only, and does at most about 720 texel fetches in the worst
case. Most cells skip the work:
- A cell whose dash threshold can never be met skips both searches. This covers the 20% of cells at or above 0.8, and
  every cell whose best possible level could not light it.
- The shore search stops at twice the reach.

Both early exits leave the output unchanged. Moving at 40 m/s, A-B-A flicker on the water is unchanged (Honmoku
0.12% off, 0.11% on; Sarusawa 7.46% and 7.49%, which is master's round-17 glints).

**Shared-file footprint.** Four SurfaceOptions fields and one SURFACE_DEFAULTS line. One uniform, which keeps the
fragment-uniform budget test passing. One configure line, one changed glint line and the column block.

**Evidence.** `output/dec05/nature/sheet-water.png` (full frames: off | tuned | three times | target) and
`output/dec05/nature/sheet-water-native.png` (native crops).

## Mood check

`output/dec05/nature/sheet-moods.png` compares every switch off against the defaults at 8 scenes:
- Irohazaka at dawn (0.12) and the summit (0.97);
- Aizu's Iimoriyama in rain;
- the Okazaki canal at dusk;
- Nara Park;
- Hakone at night (2600);
- Nikko at dusk (2200);
- Honmoku at night.

The defaults are pixel-identical to master everywhere except the canopied banks: Hakone 1.7%, Nikko 2.3% and Aizu
0.12%.

## Tried and dropped

- **Relief-marched forest canopy on banks and hillsides** (`terrain.ts`, `arcade-ground.ts`).
  - **How it worked.** Crowns were stored as a height field standing on the ground, 24–42 m past the road edge. The
    view ray was marched through it, 15 steps per pixel over a 3×3 crown lattice, and the crowns were lit from above.
  - **Result.** At Hakone at night it turned the purple moss plane behind the wall into dark mounds, a modest gain.
    At Nikko it was invisible behind the stone wall. Below Irohazaka's guard wall it drew only a dark band. On Nara
    Park's hillside it smeared into horizontal red streaks at grazing angles, and that target is an open lawn with
    litter and standing maples, not a canopy.
  - **Why dropped.** The cost per bank pixel was too high for that result on a GPU-bound frame.
  - **Evidence.** The patch is kept in `output/dec05/nature/dropped-canopy.patch`. The world-space crown tile above
    replaced it.
- **Far-land valley mist** (`period-city/far-land.ts`, a per-vertex valley-depth mist). It was not visible on any
  sheet, so it was reverted.
- **Far ranges as geometry** (`period-city/far-land.ts`, `world.ts`).
  - **How it worked.** Rings of ridge strips at 900–6000 m, coloured per vertex: each nearer ridge was darker, with
    mist pooled in the valleys between ridges and a few village lights.
  - **Result.** Four rounds (`far1/` to `far4/`). At every mountain course the real terrain and FarLand hid the rings.
    Where they did show, they read as a flat lake-like band. Irohazaka changed 2.7% of pixels, too little to see.
  - **Why dropped.** Not visible, and wrong where visible. The patch is in
    `output/dec05/nature/dropped-far-ranges.patch`.

## Open gaps (ranked)

1. **The canopy is flat paint.** Its crowns have no silhouette against the sky or the bank's top edge. The next step
   is a row of instanced low-poly crowns along each bank's top edge. Irohazaka's plateau (slope terrain) has no
   canopy, by choice: its targets are open.
2. **Far ranges** still fade evenly into one wedge. Geometry rings were hidden by the real terrain, so value steps
   probably belong in FarLand's own shader, or in GFX-LIGHT's aerial stage and `skyline.ts`, which belongs to CITY.
3. **Water reflections** are right at native size and invisible in a full frame. Making them read needs framings that
   show more water, or a stronger, calmer mirror. The latter is a design call.
4. **Conifers** are teal cards. The tint, `CEDAR_TINT`, is in `street.ts`, which belongs to CITY.
5. **The Nara basin** shows a false-water horizon (a pale streak on the far land at Nara Park), and the Aizu moat runs
   too far. Both need a geography check before any change.
6. **Keiryū-bashi's rails.** Codex cites Kyoto City records for vermilion rails. This is unverified, so the rails were
   left as they are.
