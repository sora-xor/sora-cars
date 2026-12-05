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
