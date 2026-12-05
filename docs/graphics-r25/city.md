# Graphics round 25: the city at the eye line (GFX-CITY, Dec 5, 2026)

The aim is the user's "amazing details ... and details in the right places": detail where the eye goes at
speed. That means the shop fronts and the kerb line at head height, by day as much as at night. The study of what
the cutscene streets have that ours lack, and every evidence sheet, are in `output/dec05/city/` of the round's
worktree (git ignores `output/`; `/Users/takemiyamakoto/dev/sora-cars/.claude/worktrees/dec05-gfx-city/output/dec05/city/notes.md`).

Every change sits behind a switch whose 0 reproduces the frame before the round exactly. For the geometry switches
that was checked stream for stream over 270 lots in Tokyo, Kyoto, Nara and Aizu.

| Change | Switch (0 = before) | Files |
| --- | --- | --- |
| Rooms behind the painted fronts, customers inside | `world.periodCity.shopRoom` (x shop depth, y hall depth; 0, 0 = round 22's flat painting), `shopRoomDay`, `shopRoomFit` | `period-city/shop-rooms.ts` (new), `period-city/materials.ts`, `period-city/index.ts`, `three/world.ts` (one argument), `scripts/build-r25-shop-people.ts` (new), `public/assets/r25/city/shop-people-v1.png` (new) |
| Kerb boards: hanging 吊り看板 and standing 立て看板 | `world.periodCity.kerbSigns` (build time; setting it rebuilds) | `period-city/kerb-signs.ts` (new), `period-city/buildings.ts`, `period-city/signs.ts` |
| Whole tenant names on stacked signs | `world.periodCity.tenantWords` (build time) | `period-city/buildings.ts`, `period-city/signs.ts`, `period-city/kerb-signs.ts` |
| Warm light pools before the lit fronts at night | `world.periodCity.shopPools` (build time), `shopPoolLight` (live strength) | `period-city/shop-light.ts` (new), `period-city/buildings.ts`, `period-city/geometry.ts`, `period-city/materials.ts`, `period-city/index.ts` |

## 1. Rooms behind the painted fronts (`shop-rooms.ts`)

**Before.** Round 21 hung each shop's painting flat in its opening, a hand's width behind the facade. The chase
camera sees every front at a slant down the street, so a shop read as a poster: the painting squeezed, with nothing
behind it. The cutscenes look into lit rooms. They show a bright far side wall with shelves, tubes running back on the
ceiling, people at the back, and the front's frame dark against all of it.

**Change.**
- The shop material traces a box room behind the glass for each tile (interior mapping). The trace runs in the face's
  own frame, built from screen derivatives, so the geometry is unchanged.
- The painting's window, inside its painted posts, lintel and sill, becomes the back wall `depth` metres in. A shop is
  1.3 m deep and a hall or shed bay 2.4 m.
- The side walls are stocked shelves in the painting's own colours. A hall's side walls are stone panels over a dark
  timber dado with a pale rail, with lamps between every other panel.
- The ceiling carries tubes in the painting's top colour, and the floor is dark tile.
- Seen front on, the frame is exactly the painting. At a slant, the back wall slides behind the frame and the far
  wall opens up.
- About half the shops have one or two customers inside, standing between the glass and the back wall with their
  backs to the street. They are cut from the shipped street-people atlas by `scripts/build-r25-shop-people.ts`.
- **By day** (coordinator: "a room seen from a sunlit street is dimmer than the street, not a glowing box"), the room
  keeps `shopRoomDay` (.8) of the daylight painting's light, falling a further eighth toward the back. Customers by
  day are lifted a little and warmed, so a dark suit is not a hole in the room. (At .6 the Nara day room read dead;
  coordinator: "light the people and the far wall warm, keep the stock visible".)
- **Fitted to the slant.** The far side wall may take at most `shopRoomFit` of the window: .4 for a shop, .3 for a
  hall, .45 for the ceiling and floor. It is judged from the window's middle, at the least width a cropped bay shows
  (`SHOP_ROOM_LEAST_WIDTH`). Without this, deep rooms hid the office lobbies behind blank side walls (r2).
- Derivatives are taken only in uniform control flow. The back wall is read with `textureGrad`, using the gradients of
  its hit computed for every fragment. Inside the branch, anti-aliasing uses an analytic pixel footprint.
- Painted side walls (vertex red ≥ 2), lattice fronts, shutters and shed doors stay flat.

## 2. Kerb boards (`kerb-signs.ts`, `buildings.ts` `kerbBoards`)

**Before.** Round 24's shop signs sat high up (the tall 袖看板) or flat against the wall. At the chase camera's slant
they read as thin wedges. In the cutscenes, what faces the camera at head height is anything that stands out at right
angles from the facade: boards on brackets, A-boards and lanterns.

**Change.**
- Before each open painted shop (room kind 1, at least 3.6 m wide), a board hangs from a bracket at head height. It
  hangs at the near edge, the one drivers come toward; at the far edge (r3), the shop's own awning hid it. An A-board
  stands on the pavement by the far edge.
- Both show the word on each face, turned up and down the street, so the camera reads them front on.
- The word is the shop's trade (`SHOP_BOARD_WORDS`, then `KERB_TRADE_WORDS`), chosen from the street's own words. For
  example, 西陣織 appears only in Kyoto, 会津塗 only in Aizu and 奈良漬 in Nara; Tokyo uses the original set only.
- A front with no word for its painted trade takes its fascia's word (`FASCIA_BOARD_WORDS`): a pottery front under
  寄木細工 箱根堂 hangs 寄木. Without this, most Kanda fronts hung nothing (r7).
- A Shōwa front with no word for its trade gets an upstairs tenant's board (麻雀, 質, 歯科, 学習塾 ...). A
  traditional front with no word gets no board. It is never a place name: r4 hung 日光 over a Tokyo shop.
- The boards are timber in Kyoto, Nara and Aizu, and black steel elsewhere.
- They use only the lot's own hash stream (`seeded(hashInts(lot.seed, 2512, 5))`), so every other stream is unchanged.
- The A-board stays clear of the pavement furniture's frontage and of the nobori.

## 3. Whole tenant names (`verticalSign`)

**Before.** Each panel of a stacked tenant sign stretched the middle 40% of a tall print, which cut strokes at the
panel edges (Codex critique #4).

**Change.** Each panel shows a whole name of at most two characters (`shortWord`), centred at the print's own aspect
(`verticalWordSlice`). Round 24's two `random()` draws for the slice are still taken, so the streams are unchanged.
A street without its own pool (Tokyo) names its tenants from the common shop words (`COMMON_VERTICAL_SIGNS`), never a
place name.

## 4. Warm light pools before the lit fronts (`shop-light.ts`)

**Before.** In the night targets (Kanda, the office street, Aizu Nanokamachi), what separates the painted streets from
ours at a glance is light on the ground: each lit front lays warm light on the pavement before it, out to the kerb, and
the pavement falls back to cool shade a few steps along. Round 23's bounce light (`world-gi.ts`) does this for the eight
fronts nearest the camera only, so the eye-level band went dark a few shops ahead.

**Change.**
- Every lit front at the eye line carries one pool baked into the city's geometry: painted shops (closed bays lit as
  trade fronts included) and glass shops at full light, office lobby bays at .55, lit lattices (a teahouse, a home) at
  .4; none before a shutter.
- The pool follows the ground: the frontage, the raised walk's top (0.18 m above the road) and the curb's face. It
  reaches 0.9 m past each end of the opening; a front set back more than 8 m has none. The frontage is the urban ground
  (the road's height less 0.08 m, blended between 8 m grid vertices): its light lies at the road's level, clear of the
  blend.
- It is laid for the lot's uphill end (the frame stands 0.1 m over the highest ground under the lot), so on a gentle
  grade it floats at most the lot's rise over the walk at the downhill end and never sinks under it.
- Its light (`shopPoolLight.x`, 2) is warmest at the facade and falls by e every `shopPoolLight.y` metres (2.4) toward
  the kerb, so a deep setback's walk is dimmer; its ends fade along the street; the curb's face keeps .6 of the walk's
  edge light.
- It is added light only: colour added, the scene target's alpha (the pixel pass's material tag) kept, no depth write,
  no fog, no shadow, no three.js light. It scales with the city's night and is not drawn at all by day.
- Gently graded lots only (rise up to 0.08 m). The kerb is taken as straight and parallel to the facade: on a tight
  bend the strip can stand off the real kerb (see Gaps).
- The pixel pass restyles lit ground (`surfaces.ts` groundStyle: lamp-lit ground becomes amber flecks over violet), so
  on the walk's top the pool reads as warmer, denser flecks rather than a smooth wash; the curb's face, not ground to that
  stage, carries the clearest warm line.
- People standing in it already take round 22's warm side light from the shop fronts (`PeopleLook.shopRim`), which is
  per district, not per front.
- r6 to r8 laid the walk's pool at the wrong height (buried in the raised walk); the first reviewer traced the road
  level (`lot.base` is the urban ground, 0.08 m under the road). A green probe (r10, pools in pure green without fall-off)
  shows where the pools lie in each scene.

**Where it meets GFX-CARS.** The pools stop at the curb's face, 0.25 m from the road's edge. The road surface and its
wet mid-tones and reflections are GFX-CARS's (`pixel-art/surfaces.ts`: the surface, reflect and ground stages). The
pools add no light past the curb's face, so the two meet at the kerb line: warm pavement and curb face on the city side,
GFX-CARS's road beyond it.

## Results

All sheets are under `/Users/takemiyamakoto/dev/sora-cars/.claude/worktrees/dec05-gfx-city/output/dec05/city/` (before = round 24, every switch 0; after = round 25 defaults;
target = the mockup). Cells are 600 px wide for full frames, 760 px for native crops.

- Rooms, customers and the day room: `r5/sheet-day.png`, `r5/sheet-crops-day.png`, `r5/sheet-night.png`,
  `r5/sheet-crops-night.png`, `r5/sheet-sunrise-fit.png`.
- Kerb boards by day and at night: `r5/sheet-day-kerb.png`, `r5/sheet-kanda-kerb.png`; the fascia word's board (寄木)
  plainly visible at eye level in Kanda: `r8/sheet-kanda-native.png`.
- Light pools: full frames before | after | target at night, dusk and day `r11/sheet-full.png`; pools off | on | hot
  `r11/sheet-pools-full.png` and native crops `r11/sheet-pools-crops.png`; their extent in green `r11/sheet-green-probe.png`.
- Motion (A-B-A reversals per frame, 8 frames at 25 m/s, shop-front boxes): night Kanda 3.89% / 3.32% after against
  4.00% / 3.32% before, office 4.76% / 3.58% against 4.78% / 3.67% (`motion/`, rooms and boards); day Horikawa
  2.88% / 1.92% against 2.87% / 1.92%, Nara 4.81% / 2.75% against 4.79% / 2.67% (`motion-day/`). Pools on against
  off (left / right fronts / road and kerb): Kanda 3.94% / 3.35% / 1.98% against 3.91% / 3.32% / 1.94%, office
  4.73% / 3.58% / 3.99% against 4.73% / 3.61% / 4.01% (`motion-pools/`).
- The day frames are unchanged by the pools (not drawn by day; Nara pools off/on differ only in the sky's drift).

## Reviews

Codex was out for the round (usage limit, stated reset Dec 12). Two independent Claude reviews read the diff. The first
found the pools' road level (fixed), the daylight atlas read in non-uniform flow (hoisted), Tokyo tenant names drawn
from the whole original set (now the common shop words), deep-setback ends and day visibility (fixed). The second found
walk light buried on gently graded lots (fixed: laid for the uphill end), lit closed bays with no pool (fixed), an
undefined `smoothstep` order (fixed), and three things left as gaps below.

## Gaps

1. **Pools on bends.** The strips assume a straight kerb parallel to the facade; the reviewer measured 6 of 146 gated
   Tokyo lots whose curb strip stands more than 5 cm into the lane (worst about 1 m). A fix needs the bend at the lot
   from the layout (skip or shorten where the sagitta over the strip passes about 5 cm).
2. **Pools against each front's lit state and fog.** They follow the city's night factor, not each front's own lit
   seed, and take no fog.
3. **Upper floors** (the coordinator's second item: many lit windows of varied warmth, curtains, silhouettes, lit
   signs): not started.
4. **People at the fronts.** They take round 22's district-wide warm shop rim, not a rim per front, and still queue
   along the kerb instead of reaching, paying or pointing.
5. **SORA banners wash to pink under the lamps** (Codex critique #8), corners carried round, generic shelves.

## GFX-CITY-2 (Dec 5, 2026): pools on bends, the upper floors at night and dusk

Evidence is under `/Users/takemiyamakoto/dev/sora-cars/.claude/worktrees/dec05-gfx-city2/output/dec05/city2/` (git ignores
`output/`). Every change has a switch whose 0 reproduces the frame before it. Captures of the off state from separate
runs match each other to within 0.06% of pixels (>12/255), which is run-to-run noise.

| Change | Switch (0 = before) | Files |
| --- | --- | --- |
| Pools follow the drawn kerb on bends | `world.periodCity.shopPools` 2 (default; 1 = round 25's straight strips exactly, 0 = none; build time) | `period-city/shop-light.ts`, `buildings.ts`, `geometry.ts`, `index.ts` |
| Upper rooms on a ladder of light (dim tungsten, ordinary, bright; some tube-lit) | `world.periodCity.windowLook.x` (live) | `period-city/materials.ts` |
| A room drawn in a medium-sized pane (ceiling light, office tube over desks, curtains, blinds, frosted glass), a dark sash, atlas rooms in their lamp's colour | `windowLook.y` (live) | `period-city/materials.ts` |
| Dusk lift: more upper rooms lit, a little brighter, while the city's night is between dusk and full night | `windowLook.z` (live) | `period-city/materials.ts` |
| Rooms light suite by suite (two to four windows of a floor together) | `world.periodCity.windowSuites` (build time; setting it rebuilds) | `period-city/window-suites.ts` (new), `buildings.ts`, `index.ts` |
| Far mountains' snow line cut continuous (the notch over Hakone) | `world.periodCity.snowLineCut` (build time; setting it rebuilds the skyline) | `period-city/skyline.ts`, `index.ts` |

No shared file (`world.ts`, `pixel-art/pass.ts`) changed and no public asset was added.

### A. Pools on bends (`shop-light.ts` `roadEdgeAt`, `poolKerbPieces`)

**Before.** Each pool's strips (frontage, the walk's top, the kerb face) assumed a straight kerb parallel to the
facade. Measured over every eligible lot of Tokyo, Kyoto, Aizu and Nara against the drawn road edge, 10 lots had a pool
face over the drivable road (Tokyo 2, Kyoto 3, Aizu 4, Nara 1). On 124 lots the kerb strip stood more than 3 cm off the
kerb (31, 75, 15, 3).

**After.** `roadEdgeAt` casts the facade's -Z from a point on the frontage to a line beside the road on the lot's side.
Each line is drawn the way `infrastructure.ts` draws the kerb: its profile width out along each pose's own normal,
straight between poses, wrapping on circuits. The road edge, the curb's light (6 mm before the curb's face), the walk's
front and back, and the frontage's end are each measured on their own line. `poolKerbPieces` cuts the frontage into
pieces of 2 m or less and breaks them again at every corner of those lines (`roadEdgeKinks`), so each strip is exact
between its corners. It halves a piece, down to 0.25 m, while the kerb still sags more than 4 mm from the piece's chord. A
pool whose kerb wanders more than 1.5 m is not built. Where every piece is within 4 mm of the straight strip, round 25's
faces are built unchanged. Each corner of a piece carries its own metres from the facade, in its print's v with a
blue of -1 or -2 in the vertex colour (`geometry.ts` `poolMetres`), so neighbouring pieces meet at one light.

Results:
- No lot has a pool face over the road, and no curb light stands in the curb.
- No lot lost its pool (Tokyo 121, Kyoto 581, Aizu 247, Nara 25).
- 471 lots are now laid in pieces (92, 325, 51, 3).
- Measured strictly (curb light past the curb's face, or a strip outside its bounds), round 25's straight strips missed
  on 56, 198, 22 and 3 of those lots.
- Pool faces across a whole course rose from 717 to 5,931 (Tokyo), 2,184 to 11,187 (Kyoto), 840 to 2,829 (Aizu) and 81
  to 180 (Nara), at two triangles a face. Only the chunks in view are drawn. The draw count is the same (one pool mesh
  per chunk), and the lit area, the fragment cost, is the same.

The test `no pool face lies over the road or off the kerb on Tokyo, Kyoto, Aizu and Nara` measures every face. It allows
3 cm on the curb's face and the walk's front, the curb's face never past the curb, the walk's back within 6 cm, and the
frontage behind the walk's top. `on a bend each strip stands on its own line` holds each corner to its line on a widening
bend, and each corner's light to its distance.

**Codex review (ultra, read-only) of the whole diff**, all fixed:
- the curb's light went up to 11 mm into the curb between samples;
- the profile was scaled from the edge's slope, which is wrong on a widening road;
- neighbouring pieces met at different light (up to a 24% step);
- a kerb kink between samples escaped the 1.5 m wander check;
- NaN bounds were not rejected;
- a frontage wedge was left off whole;
- a house's two storeys shared one suite. Suites are now keyed by the floor's height.

It found no regression in the zero gates, cache keys, draw order, circuit wrap, winding or UVs. With level-1 pools and
suites off, the attributes matched the base revision over 60 lots, and both programs compiled and linked on ANGLE.

### B. The upper floors at night and dusk

**Diagnosis, Tokyo dusk (`tokyo:0.5:0.4`).** The city's night factor there is 0.61. It does not dim ordinary glass. The
dusk key of `WINDOW_LIGHTS` gives an upper-floor lit share of 0.455 (0.546 for offices) at gain 1.13, fewer and dimmer
rooms than at night (0.72, 2) or at sunrise (0.5). An office floor whose seed is above about 0.7 also went dark whole,
because offices shared 78% of a floor's seed. NOW in fact shows more lit squares on the near tower than the target does,
but they read as an even grid of identical amber squares, where the target shows a few distinct rooms.

**What was built**, in the order of Codex's ranked critique (`codex/critique.md`) and my own baseline notes:

1. **Suites** (`window-suites.ts`). A floor's windows are grouped in runs of 2 to 3 (homes) or 2 to 4 (offices), from
   hashes of the lot and the floor's height; no draw is taken from the lot's streams. A window's seed is its floor's (offices 0.4), its
   suite's (0.55; homes 0.92) and its own (0.05; homes 0.08). Rooms come on together with dark stretches between them, and
   some office floors still go dark whole. Only the glass's and the wall spill's seeds move; the test compares every
   stream of 32 lots of eight typologies.
2. **The ladder** (`cityWindowLadder`). 22% of rooms are dim (level 0.42, deep tungsten), 58% ordinary (0.9) and 20%
   bright (1.2), with the same mean (0.85) as the old 0.7-1 range. 10% more of the lit offices (a third already had round
   25's paler tone) and 12% of homes burn tubes in a paler warm light, never above the ordinary level. TV-lit homes keep their blue. The wall spill takes the same colour
   and level.
3. **The room at medium size** (panes too small for the interiors atlas). Homes show the ceiling's light over the
   room, curtains drawn on 20% (folds only while a fold spans 6 scene pixels) and frosted glass on 10%. Offices show a
   ceiling tube over a dark row of desks, with blinds on 28%, half of them half-lowered. Slats under 4 scene pixels are
   drawn as their mean. Every lit upper pane gets a dark sash and bars at least 1.6 scene pixels wide, faded out under
   10 scene pixels across. Large panes' atlas rooms take their lamp's colour (lightness kept): the lilac and pink office
   rooms under the night grade are golden now.
4. **The dusk lift** (`windowDuskLift`, weight 1 for the city's night 0.4-0.75, 0 by day and at full night). The upper
   share is raised toward 0.6 and the upper rooms' light by 1.15. At 1.3 the bright rooms went into the tone map's
   shoulder and read cream, so it was lowered.

**Dropped.** A sill and reveal boost (the window's wall spill ×(1 + w) inside its rectangle) was not visible at full
frame, nor in native crops at w = 2.5. It was removed from the shader, and `windowLook` is a Vector3.

RESULTS_PLACEHOLDER
