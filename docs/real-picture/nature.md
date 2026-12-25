# The real picture: what grows and what is far (round 26, NATURE)

The real picture (`?picture=real`) is a photorealistic world with pixel-art cars. Its trees, forests, verges, banks and
water are drawn from photographs generated for it (Codex `image_gen`, recorded in `docs/art-prompts/r26-nature.json`).
The pixel and clean pictures are untouched: every change is behind `isRealPicture()` or inside `src/game/three/real/`.

## Cedar canopy and forest floor

In Real mode, `nature.woodland` controls variation in the bark, damp patches
near the base and the colour difference between older and newer needles.
Set it to 0 or 1 with `window.__soraReal.configure('nature', { woodland: 1 })`.
The roots and canopy shape stay in place at either setting. Only the closest
cedar mesh includes individual buttress roots. They use a separate seed so
that a change in detail preserves branch positions.

The Yasukawa riverbank planting follows the sampled terrain. Each additional
shrub and grass cluster passes the road clearance check. Gaps between the
groups leave views across the Daiya. These groups are shared course scenery.

### Cedars in motion

On Sakura Pass, look across the rooftops at 68% of the course, then
along the cedar row at 82%. The two lower ridges carry a row of treetops
spaced in metres along each crest. The profile fades to its mean height
as the individual trees shrink below a pixel. Low morning light reaches
the tips, and the forest underneath remains in the shade. The summit
retains its own snow line.

Closer to the road, each branch ends in a tapering spray. Smaller fans
merge first as the camera moves away, leaving larger forks visible
against the sky. The shader accounts for the wider span of a tilted
spray when filtering these gaps. Shadows use the same cutout. The
middle and far tree meshes share the exact outer branches, so only
the trunk and inner mass of needles simplify at that transition.
These changes reuse the existing batches and textures.

## Street trees (`real/nature-trees.ts`)

1986 Tokyo planted ginkgo (イチョウ, the kerb rows), keyaki (ケヤキ, the avenues), plane (スズカケ) and Yoshino cherry.
`createRealStreetTree(seed)` builds a group with one `THREE.LOD` per species (levels at 0 / 30 / 75 m) and a hidden
kerb planter; `world.ts` makes `this.trees` from it and `setStreetSpecies` shows ginkgo on the pavement rows and keyaki
(in a planter, square to the kerb) on the kerb rows. `tree-batch.ts` instances them unchanged (one draw per species,
level and material).

- **Wood**: a trunk with a root flare and three orders of kinked, tapered limbs, clamped inside the species' crown
  ellipsoid; bark UVs at real scale (a 50 cm furrow repeat) over the generated bark tile and its normal map, tinted per
  species; wet bark darkens and gains gloss. Every level shares the nearest level's structure and card stream (fewer
  wood orders and segments, a subset of larger cards), so a tree does not change shape when it changes level.
- **Crowns**: 300-340 photographed leaf-cluster cards a tree (street atlas, 2048 px, 4 x 4 cells), a volume normal
  that leans to the crown's outside, ambient occlusion by depth in the crown. Alpha test with coverage-preserving
  cutoffs per mip level, taken at the level the anisotropic sampler reads; the shadow pass uses the same cutoff and
  wind. No hashed alpha (the pipeline's anti-aliasing is spatial). The colour pass decides a texel's coverage first and
  discards only after the normal map is read, whose tangent frame is built from screen derivatives that a discarded
  neighbour in the pixel quad would leave undefined.
- **Lamp light**: the 16 lamp heads nearest a point 25 m ahead of the camera light the leaves per vertex, LIGHT's
  street-lamp colour and candela (`realLight.lamps`, one fixture, one radiance; full tuned level at 520 cd): a fall
  near the inverse square to nothing at 12 m, the lamp optic's downward throw (leaves level with the head take a tenth,
  those above it less), a face lobe, and the length of the leaf-to-lamp segment inside the crown's sphere (the
  lamp-facing shell glows, the inside and the far side stay dark), a soft knee so nothing burns white. Thin leaves pass
  the light through (albedo squared; petals half their albedo) only where the viewer looks through the leaf toward the
  lamp, on the outer leaves. By day the sun passes through the outer leaves the same way (albedo squared, the
  photograph's thinness, the crown's shell). The head lamps reach only the crown's outer shell. Lamps fade out toward the edge of the
  90 m reach and toward the first lamp left out of the set, so none switches on in one frame.
- **The street's spill**: the lamp heads' and lit shop fronts' bounce (`world-gi.ts` emitters at LIGHT's levels and
  reach) and LIGHT's night fill reach the leaves per vertex as they reach the ground (`spill` .25 of the ground's share,
  `spillInside` .25 of it inside the crown): the leaves facing a lamp or a lit shop front are warm green with their
  shapes showing, the thin ones glow toward it, wet ones glint, the far side falls to dark. Bark takes the same spill.
  (`spill` was 1.5 before LIGHT's Tokyo night fill and its four-times lamp spill on the walls; LIGHT set .25 so a crown
  matches the target's dark green, mean luma 32-44 against its 36: `output/r26/light/sweep/crowns1`.)
- **Night sky**: at night the crowns take `ambient` (.45) of the sky's and the city glow's light, and their inside .4 of
  that, so a crown stands dark against the sky, lit where a lamp reaches it.
- **Day**: leaves keep `leafColour` (.78) of the photographs' colour (clusters shot against white read too saturated in
  daylight; Irohazaka's autumn maples read paler with it, their crimson clusters toward rose, and 1 restores the
  photographs' saturation); each cluster card its own brightness (.74-1.1); the sun's (and moon's) direct light on a leaf falls with the
  depth of crown between it and the sun (the leaf's ray through the crown's flattened sphere, about a sixth through
  each radius, the deepest leaves a fifth: `crownShade`), so a crown's inside and its far side are in its own shade where
  the shadow map's texels are too coarse to give it.
- **Shadows**: every level casts the crown's own shadow through its alpha-tested leaf cards (a dappled, crown-shaped
  shadow) and the trunk's; no proxy is needed (the shadow pass of every r26 tree at Irohazaka costs about 0.3 ms).
- **Rain**: `max(realLight.wet, realLight.rain)` wets leaves (glossier, sharp lamp glints on the outer leaves) and bark
  (darker, glossier, and a narrow sheen along the lamp side of the trunk and limbs); gloss reaches the pipeline through
  `decorateRealGloss`.
- **Wind**: a slow sway growing with height and a small leaf flutter, phased per tree, identical in colour and shadow.
- **Planters**: concrete kerb boxes (Poly Haven `concrete_pavement_03`) with soil (`forest_ground_04`) and a clipped
  azalea / box hedge block (flat top, clad sides, about 60 cm high), wet in the rain.

Round 27: dry leaves are rough (.88; needles .84, petals .62 as before): at .62 the sky's sheen on the upturned cards
washed Irohazaka's crimson and orange maples to a pale, dusty pink. Wet leaves still take their film (`natureWet`). The
autumn maples (the mountain atlas's maple row, `NATURE_MAPLES`) keep their photographs' colour (`mapleColour` 1), the
other leaves `leafColour` .78 as before.

## Flowering trees (`createRealFloweringTree`)

`world.ts`'s cherry pool (Chidorigafuchi's moat curb, Nikko's Sakura Pass, the momiji routes' maple rows) draws real
trees in the real picture, instanced by `TreeBatch`: a Somei-Yoshino in full bloom (a low fork into wide limbs, an
umbrella of 420 blossom-cluster cards from the blossom atlas, 1024 px, 2 x 2 cells, with gaps through it, dark wet
bark), the mountain atlas's autumn maple, or the cherry in summer leaf (`realFloweringKind`). The painted crowns, their
pink material and night emission stay in the pixel and clean pictures only. Petals differ from leaves in three ways:
a lamp among the clusters lights each cluster's near side whichever way the crown faces, light reaches further into a
crown in bloom (density 1.4 for 3.2), and they take the world's bounce fill (`world-gi.ts`, `blossomFill` 4, less inside
the crown), so a cherry away from a lamp still reads as dim grey-pink blossom. Their albedo is lifted over the
photograph's (`blossomAlbedo` 1.3, short of white) and the lamp's light on them is six times the leaves'
(`blossomLamp` 6): the clusters by a lamp head glow pale and warm, the limbs inside stay wet and black. The lamps' and
the fill's light on petals has its own share, `blossomSpill` .5 (both are nothing by day, so a day frame is unchanged):
at 1 the cherries at tokyo:0:0.25 stood near-white and flat, brighter than the lit shop fronts and the lamp's halo
(crown luma 137 by the lamp against 68 now; a lit upper window's p95 is 177, the crown's 139). Light that reaches a petal
through the crown has passed other petals and takes their colour again (`blossomRose` 1; 0 the old even colour): the
lamp's light by how much of it came through the crown, the fill everywhere (a cluster's petals light each other), at
its brightness on the crown's shell and darker inside it, and less on the crown's top, which faces the dark sky. So the
lamp side is pale warm pink and the far side and the inside fall to dusky rose, not the grey-mauve of the cool fill on
pale pink (LIGHT, output/r26/light/blossom/sheet-blossom.png).

**Maples** (critique 2 C6: Nara's crowns read as confetti by day, large flat cards in saturated primaries) carry 1400
small leaf-cluster cards (.19-.29 m) at the nearest level, a fifth of them at 2.2 times the size at the middle level
and one in eighteen at 4.1 times at the far level (`coarse`), on a slender grey trunk (radius .18 of the template's;
beech .26, oak .3). A tree is mostly one colour: three template variants, a crimson, a scarlet and an orange tree, so a
row varies tree to tree. Within a tree a card's cell follows the sun it gets (its place in the crown, outer and higher
cards the more exposed, with a slow noise so the colour changes by branch): the tree's own colour on the sunlit shell,
one step toward gold inside, as shaded inner leaves colour less (never two: a crimson tree's gold inside, darkened by
the crown's shade, read olive grey through its red). The cards share one warm tint (`leaves`
1 / .9 / .8, so the crimson is not rose) and their own brightness (.74-1.1); the crown's inside falls to a deep shade
(occlusion floor .16 for the other species' .3), so the outer shell reads against it.

Wet bark by a lamp (LIGHT, critique 2's B8): water fills the furrows, so wet bark is darker and greyer (albedo times .4
and half its colour at full wetness: near .04), and its film shines only toward grazing (water's Fresnel on a rough .5
film: the limb's outline catches the lamp, not its face). The lamps take it at bark's own share, `barkSpill` .5, for
the direct pool, its sheen and world-gi's lamp spill alike. At the old full share and full colour a lamp-lit limb read
as orange plastic (tokyo:0:0.62, top left).

## Forests (`forest-mass.ts`, `real/nature-trees.ts`)

In the real picture the round-25 forest mass instances photographed trees: Hakone and Nikko sugi (20 m, whorled
drooping sprays), mizunara oak in summer, beech and iroha-momiji in autumn (`realForestKind`), each at three levels,
bark as an `InstancedMesh` sharing the leaves' instance matrices. The roadside woods (`world.ts` forest and woodland
rows) use the same trees. In the real picture the old capitals' momiji hills (Nara's forest slopes) are planted with the
forest mass too, past their own roadside maples (no verge band, `verge: false`) and at half the density
(`density: .5`), so the hill behind the maples reads as a wooded slope; the pixel and clean pictures plant as before.
Round 27: Irohazaka's momiji slopes (style 2) are planted the same way, at a third of the density (`density: .35`) and
with half of each band's sugi turned broadleaf (`sugi: .5`, the same trees in the same places), so the ridges between the
hairpins carry dark cedar spires among red and orange maples where the litter slope stood bare against the sky
(`output/r27/nature/sheet-irohazaka-forest.png`). The gain is modest: the verge maples hide most of it, and the open
ground between the legs still reads brown where the repaints paint a red carpet under dense crowns. A photographed
canopy laid over the switchback hillside past 30 m from the road was tried and dropped: seen at the road's grazing angle
it smeared into a red field rather than crowns.

Round 27 rebuilt the sugi (`buildSugi`; it stood as a pole hung with strips of sprays, see-through, its card planes
showing). A sugi is now 20 m: a straight, slightly swept trunk with a flared foot, its bark in long vertical strips
(`tube`'s `fibre` repeats: three round the trunk, one every 4.2 m up it) and a few dead stubs below the crown, and a
full conical crown from 30-36% of the height to the spire (`sugiCrownRadius`: widest just above its foot, 2.4-2.85 m,
drawn in to a point). Branches on the golden angle every 25 cm of crown carry a drooping tuft at their tip: two cards
crossed about the branch (each a little off the tuft's axis, so their crossing shows no straight line), a tier card
tilted over them on the nearest level, and a second, darker tuft half way along the longer branches. A tuft card's
corner normals point out of a sphere round the tuft's heart (`tuftCard`), so a tuft lights as a mound, not a plane.
Inside the tufts is the core (`sugiCore`): a closed spindle at .64 of the crown's radius from a seventh of the way up the
crown to the spire's foot, stepped in 90 cm skirts, jittered in radius, height, normal and shade, in the crown's inner
shade; its dense needle patch is nine tenths covered, so close up its edge is needles, not a wall. The sky shows past
the tufts' ragged ends and never through the crown's middle. The core is last in the leaf geometry's index
(`userData.coreFrom`). Coarser levels keep every branch's tuft (its randoms are drawn at every level) at 1.22 and 1.6
times the size, without the tier cards, mid tufts and branch tubes, so the outline does not change between levels.

The tufts are cut from a conifer atlas of their own (`public/assets/r27/nature/conifer-leaves-color.webp`, normal map
`conifer-leaves-normal.webp`, 2048 square, 4 x 4 cells; built by `scripts/build-r27-nature-conifer.mjs` from the r26
sugi spray photographs, read only): row 0 four hanging tufts (an arch of sprays rising from the heart behind a fringe
of sprays hanging from it, their stems fading out), row 1 two wide tiers, the spire and the dense patch; rows 2 and 3
pine needle pads, round brushes and a pine patch (procedural needles) for the pines. Its cutoffs per mip
(`MIP_CUTOFF.conifer`) are `r26-nature-alpha-levels.mjs`'s. Needles are rougher than broad leaves (.84; wet .5, not .3),
so a wet sugi at dawn does not turn silver. A conifer card seen within about 20 degrees of edge-on (a tuft's upright
card from below) draws nothing in the colour pass (`EDGE_ON_GLSL`, from the face's screen-space normal; shadows keep the card), so a
tuft seldom shows a streak of needles through it. The forest mass takes each template's own atlas (`realForestTemplates`
gives the materials), so its sugi are the same trees.

The mountain atlas's tree cards fade out in the outer band of their cell (past 62% of the way to its border, along a
line ragged by the photograph's own texel colour, the same texel in the colour and shadow passes; `cardEdge`), so a
spray or cluster cut by its card's straight edge ends in a soft, broken silhouette.

## Flora of the period city (`period-city/flora.ts`)

The old capitals' pines, willows, susuki, bushes and grass tufts show the mountain atlas's photographs, card for
painted card. The painted atlas is never drawn in the real picture. Its maples and cedars are the photographed trees
instead (`floraTreeMeshes`: iroha-momiji, a mizunara oak where the painted tint is green, sugi), at the painted
plant's height (a maple's crown tops out at 6-6.6 m), each maple a crimson, scarlet or orange tree by its seed and
tinted a little apart (crimson redder, gold yellower). Each grass and sward card splits into two
70% tufts standing on the ground (`realSplitCards`), so close to the camera there is ground cover with depth instead
of flat blades; a tuft darkens toward its foot. Leaves keep `leafColour` of the photographs' colour. The street
lamps light the plants directly as LIGHT's pools light the road beside them (`floraLamps`: per vertex, the 16 lamp
heads the crowns take, LIGHT's candela over the square of the distance, its lamp profile from straight below, the
pool's 30 m reach, through the leaf's Lambert reflectance; a thin card takes light on either face), and the lamps'
and shop fronts' bounce as the ground does (`world-gi.ts`): the moat's azaleas and the verge's grass catch the lamp
above them and fall dark between lamps.

Round 27: the castle moats' black pines (Tsuruga-jō, Nijō-jō, the palace's banks; `open-ground.ts` plants them) are
the real picture's own pines too (`buildPine`, `floraTreeMeshes`; the painted pine was a crooked pole with a few flat
card clusters). A 9 m pine: a crooked trunk of dark plated bark leaning out along +x as the painted one did and turning
up at the top, seven to nine limbs from 30% of its height reaching out nearly level, each ending in a flat cloud pad
(2-4 m across), the longer limbs a second pad along them, and a domed pad at the top. A pad (`pinePad`) is a
flattened closed lens of the conifer atlas's dense pine patch (dark below), end-on needle brushes lying over its top and
needle-pad cards round its rim facing out, every card lit against the pad's own flat ellipsoid: from the road the tiers
read as the solid, flat-topped clouds of a pruned pine with sky between them. The levels keep the same limbs and pads
(the nearest level's limb points at all three), the lens always .8 of the pad at its widest. 1,630 triangles near (486
bark), 820 mid, 490 far; the flora draws the nearest level.

## Banks and distance (`terrain.ts`, `real/nature-terrain.ts`)

The canopy beyond the verge is a photographed forest seen from above (summer, or late autumn on the autumn routes) at
its true scale (150 m tile), instead of the painted crowns. Steep banks (smooth normal past about 35 degrees, ragged
edge) show the generated wet andesite rock face. The scanned moss and grass (Poly Haven) stay.

On the autumn routes the forest floor is no longer one sheet of fallen leaves (`REAL_FLOOR_BEFORE`/`_AFTER` round
terrain.ts's autumn litter, `floor` 1): the litter lies in drifts (noise at 4.3, 1.7 and .55 m) with bare soil, moss
and grass between them (the ground's own colour under the litter), dulled toward brown (.72 of its colour) and darker
in the drifts' hearts and under the canopy, with stones showing through.

## Fallen leaves (`real/nature-litter.ts`)

The period city's fallen maple leaves on roads and walkways (`period-city/materials.ts`) lie as fallen leaves do:
darker and duller than fresh ones (`litterTone` .62, `litterColour` .8), a dark curled rim while the rim spans a
pixel, and in the rain darker, smoother and glossy (gloss .55 of the wetness).

**True size** (critique 2 E1): the period city lays each leaf as one square 25-47 cm across (`street.ts` `leaf()`, sized
for the pixel picture's art cells; a maple leaf is 4-9 cm). In the real picture each square is a small drift of
5-10 cm leaves: two staggered grids of 4 x 4 cells across it, most of the cells near its middle holding a leaf turned,
placed and sized by its cell, each its own turn of the square's colour (browned, more orange, lighter or darker),
thinning toward a ragged round edge. So there are about fifteen leaves where there was one, and the drifts along the kerbs
and under the crowns keep their cover. A leaf keeps its lobes down to about seven pixels across and fills out to a
diamond below four. The city's own leaf cut is disarmed for the drift (`#define`) and re-armed after it; every screen
derivative is taken before the first discard (Codex review1 #21).

**Where they rest** (`realLitterAcross`, called from `street.ts`'s `leafLitter` in the real picture only; the pixel
picture's positions and random draws are unchanged): the kerb drifts lie in the gutter past the edge line, against the
kerb, and a leaf blown across the road rests on the crown of a lane, between the wheel paths and clear of ROAD's
centre, lane and edge lines (at least 25 cm from any paint; the ruts' 30 cm bands are kept clear on roads 3 m or more
from the centre to the edge). The map is monotonic in x and keeps each leaf's side of the road.

On the autumn routes' banks (`terrain.ts`'s `AUTUMN_LITTER` carpet, swapped by `realLeafCarpet`, which throws if the
carpet's source changes) the carpet's leaves are 7-8.5 cm in 8.5 cm cells at one size (the painted carpet's cells are
42 cm, leaves about 34 cm, and two and four times that further off), drawn while a leaf spans about seven pixels or more
and melting into the litter's colour beyond.

## The palace moat (`period-city/open-ground.ts`)

In the real picture the grass strip under the moat's cherries carries clipped azalea mounds (two per 4 m, under a
metre, so they hide no more of the water than the rail does), and the palace bank black pines (as the castle moats of
the autumn routes have), so the far wall has a skyline.

## Water (`real/nature-water.ts`)

The period city's one water material (moats, canals, rivers, Yokohama's quays, ponds) becomes a rippled near-mirror
for the pipeline's screen-space reflections: gloss .88 (the city's lamps and windows stream across it down the vertical
roughness pyramid), three bands of drifting wind ripples filtered by the pixel's footprint (what a pixel cannot draw
becomes roughness), and ROAD's rain rings (`real/road-glsl.ts`, the same field the reflection rays bend by). Its
Fresnel is water's (F0 .02), as the pipeline's reflections take it.

## Round 27, second pass

Judged against the mock-ups for form, density and colour variety (LIGHT sets each course's hour). Sheets under
`output/r27/nature/` (`sheets-p2/`).

**Ground cover** (`real/nature-ground.ts`, atlas `public/assets/r27/nature/ground-leaves-{color,normal}.webp` from
`node scripts/build-r27-nature-ground.mjs`, a 2048 px procedural atlas of grass in four turns, sasa, fern, bracken,
autumn weeds, moss and ivy, a leaf heap and a clipped azalea). Upright tufts of three crossed cards (a tuft lit as a
mound), planted from 1.9 m past the road's edge (clear of the kerb and the rail) to 14 m, thickest by the road and
thinning across the bank (the offset is the band's width times a squared random), on the period city's `forest`
(wood: sasa and ferns over grass) and open districts (`rural`, `park`, `moat`, `shrine`, `temple`, `pond`, `nikko`:
mostly grass), never where a lot, a building or another leg of the road stands. 79k plants on Irohazaka, planned once
a course and sorted by progress; each frame (after the camera is placed: `world.ts` beside `updateRealNature`) the
tufts within the window are laid again once the camera has moved 1.5 m, each shrunk into the ground between 32 and 54 m
(none appears or vanishes at once), the beyond left to the floor below. No shadow of their own; five instanced draws.
The canopy photograph laid flat (the first attempt) smeared at grazing angles and is gone.

**The forest floor** (`real/nature-terrain.ts`, `floorFresh` 1): on the autumn routes the litter is the trees' fresh
fall in stands by species (crimson, scarlet, orange, gold and a cedar russet, noise 13 and 4 m), each leaf speckled,
darker and varied over 1.3 m, the bare openings small; lawns keep their straw.

**Maples** (`real/nature-trees.ts`): a broader, deeper crown (5.2 m radius against 4, 3.2 m deep, limbs spreading
lower), 2300 clusters (1400), the flowering pool's maples a size up (x1.12), so the near ones reach over the road; a
fourth, gold street maple; the forest's maples coloured tree by tree from forest-mass.ts's own tints (crimson,
vermilion, orange, gold, russet, olive) by moving each tree's cards along the atlas's maple row (`FOREST_TINT_GLSL`,
the forest's own copy of the crown material, `natureForestFoliage`), so Irohazaka's slopes are red, orange and gold
among the cedars instead of one crimson. The massed maples carry half the cards, larger (the same cover,
`MAPLE_MASS_CARDS`): the forest's close level (within 35 m) and the period city's flora maples (hundreds a chunk, at
the nearest level); the fuller crowns had made Irohazaka's maples 2.2M triangles, and they are now 1.38M (1.36M before
the pass). The sun through the leaves already takes the
scene's key (its direction and colour each frame: `directionalLights[0]`), so it follows LIGHT's golden hour and dusk.

**Street trees in autumn** (`streetAutumn` .92): on the momiji routes the ginkgo turn a clear yellow, the zelkova
rust to orange tree by tree, the plane a yellow-brown, the summer cherry red-orange, each leaf keeping its
photograph's light and shade at a turned leaf's brightness (Nara's Sarusawa road was lined with summer-green trees).

**Far slopes** (`real/nature-farland.ts`, NATURE's own layer on period-city/far-land.ts's shader; neither that file
nor LIGHT's light-farland.ts is edited): the near slopes' crowns (far-land.ts's canopy within 3 km) took every crown
at the land's brightness, so the cedars were as light as the maples (a pastel camouflage of orange and mint); a far
cedar now keeps .42 of it (`farCedar`), so the slopes read as groves of colour among dark cedars. The wooded ridges
take stands of turned broadleaves at their own light (`farAutumn` .62, autumn routes). Hand-off to LIGHT: under the
present haze the ridges past a kilometre are nearly the sky's colour (Irohazaka from 30 m up, `ridge1/sheet3.png`),
so the stands scarcely show; a shorter haze on the canopy slopes would let them.

**Water** (`real/nature-water.ts`, `real/nature-pond.ts`): `waterWind` .45 (the still air of an autumn evening) and
the unresolved ripples' roughness .14 (.22): at 1 the ripples too small to draw roughened the whole mirror, and Nara's
pond and Aizu's moat read as flat grey sheets; now they mirror their banks, trees and lamps. Reeds (tall grass tufts,
gold in autumn) stand just inside every edge of the water, lily pads (a notched leaf drawn in its shader, waxy dark
green, yellowing and browning in autumn) float up to 3.7 m out, both in clumps along part of each shore; the edges are
the water triangles' unshared edges across all the city's cells (a seam between two cells takes nothing), planted
anew whenever the city streams a water cell in or out (checked every 15th frame without allocating). Two instanced
draws, culled by the bounds of what they hold: a fresh page keeps the cells of the race before the freeze, and the
switch proof found its world drawing a far pond's edges that a rebuilt world had not streamed in. The rain rings are
ROAD's, as before.

**The sugi pays** (`SUGI_DETAIL`): the middle level takes every other branch's tufts, 1.42 times the size (its card
area about two thirds); within 14 m the core's cutoff rises (gone at 6 m), so a sugi beside the road shows its trunk
and tufts, not the spindle's flat planes (Irohazaka 0:0.3).

Not done this pass: Tokyo's clipped azalea hedges along the walkways (the moat's azalea mounds and the kerb planters'
shrubs are round 26's), moss at the retaining walls' feet, more crown mass for Tokyo's and Kyoto's zelkova and ginkgo
and the lamp light from below on the hero's street trees (both pictures unchanged by this pass), Kyoto's Horikawa
(not seen from the course's cameras).

### Cost (pass 2)

M1 Ultra, 1920x1080, `real-picture-perf.mjs` under the capture lock (other agents' captures share the GPU), GPU ms
saved by turning the thing off in the b frames, 95% bootstrap interval, `output/r27/nature/perf-p2/`:

| Change | Scene, frames | Paired cost | Triangles |
|---|---|---|---|
| (null) | `nara-1986:0:0.5`, 400 | 0.26 [-0.39, 1.02] | |
| every sugi, after the saving | `nara-1986:0:0.5`, 400 | 0.42 [-0.10, 1.06] (first pass 0.62 [0.07, 1.06]) | 0.08M |
| (null) | `irohazaka-1986:0:0.45`, 200 | 0.01 [-1.51, 1.93] | |
| ground cover | `irohazaka-1986:0:0.45`, 200 | -0.93 [-1.64, 1.57] | about 0.01M |
| fresh forest floor | `irohazaka-1986:0:0.45`, 200 | 0.30 [-1.51, 1.36] | 0 |
| far autumn and dark cedars | `irohazaka-1986:0:0.45`, 200 | -0.58 [-1.18, 0.59] | 0 |
| every maple, before the thin forest close level | `irohazaka-1986:0:0.45`, 200 | 1.70 [-0.92, 3.68] | 2.23M |
| every maple, the forest's close level thinned | `irohazaka-1986:0:0.45`, 200 | 2.85 [0.99, 4.48] | 2.10M |
| every maple, the flora's thinned too | `irohazaka-1986:0:0.45`, 200 | 2.44 [0.92, 3.36] | 1.38M |
| every maple, before the pass (integrate base) | `irohazaka-1986:0:0.45`, 200 | 2.07 [0.51, 3.27] | 1.36M |
| every maple | `nara-1986:0:0.95`, 200 | 1.74 [1.02, 2.94] | 0.18M |
| (null) | `nara-1986:0:0.185`, 200 | -0.14 [-0.72, 0.63] | |
| reeds and lily pads | `nara-1986:0:0.185`, 200 | -0.03 [-0.62, 2.03] | 0.05M |
| street trees turned | `nara-1986:0:0.185`, 200 | -0.08 [-0.51, 0.51] | 0 |
| ground cover | `nara-1986:0:0.185`, 200 | 0.12 [-0.34, 0.55] | |
| ground cover | `tokyo:0:0.95` rain, 60 | -0.28 [-3.51, 2.03] (none in view) | 0 |

The maples' increment (2.44 against 2.07, the same triangles) lies inside the noise of the shared GPU; the four
legs of the whole frame (integrate base A, this branch B, `perf-p2/abab/`, run A B B A) are dominated by the other
agents' load (the hero's own null frames ranged 10.9 to 19.4 ms): the hero `tokyo:0:0.95` rain, A 14.72 and 19.40,
B 14.81 and 10.86 ms, 331 against 333 draws and 1.10M against 1.11M triangles (nothing of the pass in view but two
small draws); Irohazaka 0:0.45, A 14.69 and 15.46, B 16.55 and 15.69 ms, 473.5 against 498.5 draws, 4.85M against
4.92M triangles; Nara 0:0.95, A 17.20 and 16.05, B 16.69 and 14.81 ms.

**At speed** (`output/r27/nature/strip-p2/`, Irohazaka 0:0.45, 1280x720, 40 frames at 0.46 m a frame, 100 km/h, the
share of pixels whose brightness turns back by more than 24 between frames): the crowns (the frame's top 40%) 17.5% on
the integrate base, 19.2% now (the fuller crowns fill more of the band), 0.1% with the camera still; no pop in either.
The road under the held crown shadows: 7.7% on the base, 6.5% now, the change from frame to frame smooth (13 to 27%
without a step), so the held shadows move with the trees and show no stale frame.

**Switch proof** (`output/r27/nature/switch-p2b/`, against the integrate base's own, `switch-intbase/`): no shader
errors, unlinked programs or undrawn meshes; calls and triangles equal to fresh loads at Irohazaka 0:0.45 (406, 3.90M),
Nara 0:0.5 and the hero (PASS). The violations left are the program counts of the period city's streamed materials (27
at Irohazaka against 35 on the base, Nara 23 as in pass 1). The pixel and clean frames match the base's (pixel: no
pixel differs after a rebuild; clean: 9% by up to 19-25, its own grain, as between two of the base's own frames).
Between a fresh page's real frame and a rebuilt world's, the crowns differ by more than 12 on 5.5% of the pixels at
Irohazaka (3.2% on the integrate base; the cause is in a page's history, not found: the rival's plate differs too),
more crown, more of it.

## Round 27, third pass

Sheets in `output/r27/nature/p3/` (BEFORE is the integrate base b94d218): `sheet-tokyo-night.png`,
`sheet-tokyo-dawn-kyoto.png`, `sheet-irohazaka-nara.png`.

**Street trees** (`real/nature-trees.ts` SHAPES): the zelkova (keyaki) 600 clusters (340) in a crown 5 m in radius (4.4),
the ginkgo 520 (300, radius 3.5), the plane 520 (300, radius 4.8), each cluster a little larger, so the hero's Kanda
trees and Kyoto's ginkgo have real crown mass. At night their lower leaves take the light thrown up from the lit street
(`streetUnderLight` .55: the lamps' colour, the crown's lower half, the leaves facing down most, half as much again in
the rain), the top left dark; with the lamps' level, so none by day or at LIGHT's golden hour. Wet leaves already
glinted with the lamps.

**Planting strips** (`KERB_BED_LENGTH`): the kerb planter at each Kanda street tree is a 3.6 m strip of clipped azalea
and box along the kerb (it was a 1.9 m box), clad its whole length. Not done this pass: potted plants and bonsai
shelves outside the shops and town houses, low box hedges along the pipe rails, moss, ferns and ivy on the walls,
weeds at the kerb joints, and Kyoto's sidewalks (still bare).

**Forest tints**: the forest's dark tints (russet, olive: neither linear channel over .25) move one atlas cell further
toward gold and keep nearly their brightness (.9, was .62), so Irohazaka 0:0.3's mix reads orange and gold; the sugi
stay the dark evergreens.

**Middle distance** (`real/nature-farland.ts`, `farBroad` 1.7): far-land's near slopes (its canopy within 3 km) draw
their turned broadleaf crowns at 1.7 times the land's light on the autumn routes, so the crimson, orange and gold come
through the haze behind the road (Irohazaka 0:0.3, `p3/look-fb.png`). Tried and dropped: the course floor drawn as a
canopy past 55-140 m (seen only from above, `p3/look-a3.png`), and a fourth forest band 120-320 m out (its trees drew
but none showed from the course's cameras, behind the near crowns).

**Crown flicker at speed** (`p3/flick/`, Irohazaka 0:0.45, 100 km/h, the share of pixels turning back by more than 24
between frames in the top 40%): 16.95% on the base; crown-coloured pixels 18.6%, the rest (sky, cedars, poles) 15.0%.
At half the speed the crowns still flicker 17.5% (the rest falls to 9.7%), with the camera still 0.1%: the leaves'
alpha-tested edges flip with any motion below a pixel, not with how fast. None of these moved it: a leaf mip bias
(0.75 to 2), larger and fewer cards on the road maples, half the crown shade, half the leaf colour. The temporal
filter (`pipeline.aa` 2) brings the crowns to 15.6%, and a cut dithered a frame at a time under it (0.3, 0.6 around
the cut, for the filter to average) leaves them at 15.6%: the filter's history does not hold on moving foliage. The
world target has no MSAA (`samples: 0`), so alpha to coverage is not open to NATURE; the remedy is PIPELINE's (a
multisampled world pass). Not reached: the target of 12%.

**Fresh page against a rebuilt world** (Irohazaka 0:0.45, 1280x720, `p3/rebuild/`): two fresh loads of the same build
differ from each other by more than 12 on 9.7% of the pixels (crowns and ground cover), 7.8% with the held tree shadows
made again and 6.5% with the wind still as well; a fresh page against a rebuilt world, 4.8%. In the switch proof a world
switched in from the pixel or clean picture matches a rebuilt one (no pixel over 12, at Irohazaka, Nara and Tokyo). The
fresh page's difference is its own history (the live race before the freeze), within the spread of fresh pages among
themselves, not a state carried from one world to the next. The proof's draw-count violations (a fresh page 479 draws,
a rebuilt world 407 at Irohazaka: the fresh page draws the flora's shadow depth that a rebuilt world holds) are the
integrate base's: the same list at b94d218 and at this pass (54 at Irohazaka, 50 at Nara; Tokyo passes).

### Cost (pass 3)

`output/r27/nature/perf-p3/`, paired, as before:

| Change | Scene, frames | Paired cost | Triangles |
|---|---|---|---|
| (null) | `tokyo:0:0.95` rain, 300 | -0.05 [-0.61, 0.29] | 1.19M (b94d218: 1.18M) |
| planting strips | `tokyo:0:0.95` rain, 600 | -0.17 [-0.47, 0.20] | 0.01M |
| street crowns' cards thinned to 30% (more than this pass added) | `tokyo:0:0.95` rain, 800 | 0.04 [-0.16, 0.34] saved | 0 |
| light from the street below | `tokyo:0:0.95` rain, 300 | -0.22 [-0.53, 0.11] | 0 |
| near slopes' crowns brighter | `irohazaka-1986:0:0.3`, 200 | 0.54 [-2.15, 2.75] (a uniform) | 0 |
| every maple | `irohazaka-1986:0:0.3`, 200 | 1.98 [0.96, 3.28] | 0.46M |

The whole frame at the hero, 300 frames each: 15.57 ms at b94d218, 15.96 ms at this pass (separate runs on a shared
GPU; the same build's null runs ranged from 15.96 to 17.14 ms). Hiding every zelkova, ginkgo and plane costs 1.26
[1.03, 1.46] ms here against 0.87 [0.64, 1.08] at b94d218 (800 frames each), but the toggle also changes what the held
shadow casters see; collapsing 70% of the street crowns' cards in the vertex program, which leaves the shadows alone,
saves 0.04 [-0.16, 0.34] ms, so the fuller crowns' own drawing stays under 0.3 ms and no ladder step was added (a rung
thinning the crowns to 60% was built, measured at 0.04 [-0.20, 0.20] ms and dropped).

## Round 27, fourth pass

Sheets in `output/r27/nature/p4/` (BEFORE is the integrate base eb098fc, or this pass's review commit for Kyoto, Aizu
and Tokyo dawn: the review fixes change nothing in those views): `sheet-irohazaka.png`, `sheet-nara.png`,
`sheet-aizu-kyoto.png`, `sheet-tokyo-dawn.png`, the close crops `crops-drifts.png` and `crops-kerb-left.png`, the
moving strips `strip-irohazaka-1986_0_0.45.png` and `strip-nara-1986_0_0.5.png` (0.46 m a frame, every fourth shown).

**Review fixes** (each with a test that fails without it):

- The ground cover on a circuit's later laps (`GroundCover.place`): the plan is sorted by progress on [0, length) and the
  window was searched with the raw progress, which counts on across laps, so on Tokyo's second lap every verge plant was
  gone (instances per mesh at `tokyo:1:1.25`, progress 8767 on a 7013 m loop: 0, 0, 0, 0, 0 before; 216, 12, 17, 29, 28
  after; `p4/lap2/`). The window is now taken at its place on the loop, in two runs where it crosses the start (as
  `forest-mass.ts` does); the fallen leaves wrap the same way. The pond edges are planted by shore, not by progress, and
  far land is drawn in its shader.
- Reeds and lily pads only on pond, moat and canal shores (`pondShore`): an unshared water edge counts only where the
  district on that side is a pond or the moat (at its pose or 4 m either way, so a run's real end is planted), or where
  it runs along a canal within its width; an edge across the road with the same water district both ways is a chunk
  seam, not a shore. No more pads on Yokohama's quay harbour, Yamashita Park's sea wall, Kyoto's river or Nikko's gorge,
  nor lines of reeds across the moat at the streamed city's edge (`p4/pond/`).
- The pads' and reeds' plan stops at its buffers' size (the cap is checked at every push) and `build()` clamps the count.
- Each world owns its pond planting (`RaceWorld.pondEdges`, like the ground cover): nothing of a disposed real world is
  walked by the next world's frames.
- Only a real world waits for the tree atlases (`(!this.realPicture || !realNatureTexturesLoading())`), and a download that
  never answers stops holding readiness after `NATURE_LOAD_TIMEOUT` (20 s; settles once).

**Fallen leaves on the road** (`real/nature-leaves.ts`, laid by `GroundCover` with the verges, real picture only), on
the period city's autumn stretches (`street.litter`: Irohazaka, Nara, Aizu and Kyoto, whose street trees are maples;
none in the summer campaign): whole leaves lying flat, each one card cut by its shader to a maple (the outline the city's
leaves use), a ginkgo fan or a zelkova or beech oval, 10-17 cm across. Maples for the most part, crimson to gold in
patches tens of metres long (as the trees above turn), a few browned; more ovals under the woods (a quarter), a ginkgo in
forty. Across the carriageway (`leafAcross`): few in the wheel tracks (ROAD's ruts, .82 m either side of a lane's middle:
15% of the most), more on the crown between the lanes, most toward the edges. In the gutter a drift packed against the
kerb's face (it stands .25 m past the road's edge), thinning 0.75 m into the lane, its depth varying along the road; on
the inside of a hairpin (the two kerb lines' lengths give the radius, `leafBend`) twice as deep and reaching 2.25 m in.
On the kerb's walkway, drifted toward its far edge (the rail's or wall's foot); on the open verges and the wood's edge.
A dry leaf curls (tilted up to 20 degrees off flat, its low edge on the road) so it catches the light as a leaf does; it
lies on the road's own slope, in one of four layers 3 mm apart (overlapping leaves never fight), with a polygon offset.

Laid by stretches of 6 m (planned when a stretch comes within 30 m behind or 140 m ahead, into one of 32 slots of one
instanced mesh: nothing allocated per frame, one draw). The densest stretch on the four courses holds 2015 leaves
(Irohazaka's hairpins; means: Irohazaka 1093, Nara 835, Aizu 253, Kyoto 120), the slot 2100. Far off fewer leaves lie,
each larger (from 14 m, up to 2.6 times at 36 m; the share kept falls as the square, so the cover holds), each leaving
leaf shrinking away by its own draw rather than going at once, and all of them shrink to nothing from 52 to 82 m; a leaf
fills out to a plain oval once it spans only a few pixels, so its lobes do not shimmer.

They replace the period city's leaf squares in the real picture: the squares fold to a point in their vertex program
while the whole leaves lie (`roadLeaves` 0 brings them back), so nothing is doubled. The mesh and its material are made
with the first course that has leaves, so a pixel or clean world holds neither (the first switch proof found the leaves'
material in a pixel world after a real one still bound the real world's wetness).

Against the mock-ups (`sheet-irohazaka.png`, `sheet-nara.png`): the drifts along the kerbs, the rail feet and inside the
hairpins read as the mock-ups' do, and in the rain they lie dark and glossy under the street's reflections; the open
carriageway between them carries fewer and smaller leaves than the paintings, whose leaves are drawn two or three times
a real maple leaf's size all across the asphalt.

*Lit as the road*: the world adds its street lamps' pools and the cars' contact shade (`RoadLeaves.decorate`, with the
contact shade's world position taken through each leaf's matrix), the sun's shadows fall on them, and they write the
gloss channel last (PIPELINE's helper).

*In the rain* a leaf lies stuck flat (no curl), darker and deeper in colour (its linear colour to the power 1.3, times
.55), smooth (roughness .22), and glossy: it writes gloss .9 at full wetness (`.9 * smoothstep(.2, .85, natureWet)`), the
foot of the soaked film's band (ROAD's long lamp columns are drawn where the gloss lies between about .9 and .97). So a
long column crossing a leaf runs on over it at half strength, as over ROAD's wet paint, instead of breaking at each leaf,
and the street's reflections lie over the leaves a little dimmer than over the asphalt. (The city's squares wrote .55
of the wetness, below the band, so every square cut a hole in the columns.) Dry, a leaf writes no gloss.

*Quality ladder*: from the rung that drops the soaked film's pockets on (ROAD's `soraRealPocketRung` 0) half the leaves
lie (`LEAF_RUNG_SHARE`), each going as the far ones do.

**Kerb joints** (`planKerbWeeds` in `real/nature-ground.ts`): weeds and grass 16-36 cm high in the gutter against the
kerb's face and at the foot of the walkway's far edge, along every real road: a little under one a metre in each where
something grows beside the road, about two in five metres in town.

**The moat's curb trees** (`setRealMoatCurbTree`, one line in world.ts's period trees): the near trees on the moat's
grass strip were the woods' mix (cedars and oaks) at a woods tree's size; now each is twice that planting (a little
more every third), every 16 m as before, a third left out as before: an oak in summer, the broad spreading tree over the
road's edge of Tokyo's sunrise repaint (`tokyo:1:0.3`), and a turned maple on the autumn routes, the row along Aizu's
castle moat (`aizu-wakamatsu-1986:0:0.45`).

**Not done this pass**: leaves in the air (none fall from the crowns, no swirl behind a car); box hedges along the pipe
rails; moss, ferns and ivy on the stone and moat walls; Kyoto's sidewalks (planting strips, willows or maples by the
river) and Nara's and Aizu's verges beyond the kerb weeds and the leaves; the moat's reeds stand at its waterline (the
pond edges above), 3.2 m below and behind the curb, so the road does not see them.

**Crown flicker**: the 12% target is withdrawn (the rest of the picture changes 14.9% in the same strip). Alpha to coverage
needs a multisampled world pass (PIPELINE's), as the third pass found.

### Cost (pass 4)

`output/r27/nature/p4/perf/`, paired at 1920x1080 on the M1 Ultra under the capture lock (GPU ms, a - b, 95% bootstrap);
the frame wandered between 16 and 28 ms that hour and the null toggles read as wide as the changes:

| Change | Scene, frames | Paired cost (null on the same run) | Triangles |
|---|---|---|---|
| whole leaves against the city's squares they replace | `nara-1986:0:0.5`, 1600 | 0.29 [-1.74, 1.78] (null 0.29 [-1.09, 1.33]) | +0.14M |
| whole leaves against no leaves | `nara-1986:0:0.5`, 1600 | 0.48 [-1.53, 1.67] | +0.24M |
| whole leaves against the city's squares | `irohazaka-1986:0:0.45`, 1600 | 0.34 [-3.00, 4.35] (null -0.85 [-2.47, 1.40]) | +0.19M |
| whole leaves against no leaves | `irohazaka-1986:0:0.45`, 1600 | 1.09 [-3.25, 4.18] | +0.22M |
| the moat's curb oaks against none | `tokyo:1:0.3`, 800 | 0.35 [-1.19, 1.30] (null -0.49 [-2.02, 1.12]) | +0.04M, +12 draws |

By the medians the leaves cost 0.3-0.5 ms over no leaves at Nara (0.3 ms over the squares) and up to 1.1 ms in
Irohazaka's hairpin, which the noise cannot bound below 0.3 ms: hence the ladder step above. Their triangles are every
slot's cards, the empty ones folded to a point (67k instances, two triangles each); one draw. The CPU work is a
stretch's plan when it comes into the window (every 6 m of travel, 24 stations), nothing per frame.

*Moving strips* (`p4/strip/`, 0.46 m a frame, the share of road pixels that go up then down by more than 24 over three
frames, `pops.mjs`): Irohazaka 0:0.45 6.1% before, 8.3% after; Nara 0:0.5 6.4%, 7.8%; no frame jumps (no pops). The
leaves shrinking away by 44 m instead of 82 m leaves it at 8.3%, and growing them from 10 m instead of 14 m at 8.4%: the
added change is the near leaves' edges moving, not far leaves sparkling.

The kerb weeds are instances in the ground cover's meshes (no draw added) and were not measured alone. *Whole frames*,
the integrate base (eb098fc) against this pass, run base, pass 4, base, pass 4 (600 frames each, median GPU ms of the
two halves): the hero `tokyo:0:0.95` in the rain 22.1/20.6, 17.9/18.1, 17.1/16.6, 15.9/16.2 (352 draws both, 1.21M
triangles before, 1.19M after, most likely the pond edges' review fix planting fewer reeds; not traced); Tokyo dawn
`tokyo:1:0.3` 22.2/22.4, 22.2/22.5, 21.7/22.2, 25.1/23.7 (522 draws before, 518 after, 1.24M and 1.23M triangles).
The machine drifted by more than any change; neither frame shows a cost that can be told from it.

## Round 27, fifth pass

Sheets in `output/r27/nature/p5/` (BEFORE is the integrate tip 26652bf with pass 4, on its own server).

*The warm-up.* FRAME's compile log (`scratchpad/tools/compilelog.mjs`: two laps a course, dry and in the rain, every
program created inside a draw after GO) finds none after GO on Irohazaka, Nara, Aizu and Kyoto (`p5/compile/*.json`,
`log` empty). The whole fallen leaves (`r27-fallen-leaves`), the leaves in the air (`r27-air-leaves`) and the bark with
its twig rule (`r26-street-bark-v7`) are among the programs compiled in the countdown on all four. The leaves' and the
air's meshes are made when a course with fallen leaves is set and are in the scene, drawn with no instances, when the
warm-up runs (`compileAsync` walks hidden objects as well); the kerb weeds and the moat's oaks and maples use the ground
cover's and the street trees' programs, already warmed.

*The open carriageway* (`nature-leaves.ts`). Between the drifts the asphalt had about half the leaves of the
paintings. The scatter now tries 30 places a station (was 14), heaps them by a 2-D value noise (1.1 m along, .9 m across,
`leafHeap`), so they lie in small clusters rather than even noise, and strews more under a wood on either side (half as
many again under two). For a few metres downwind of each drift (`TAIL_LAG` 3 m behind it in travel) a tail of up to ten
leaves blows out across the lane. A third of the scattered and tail leaves are larger, up to half as large again
(`LARGE_SHARE` .3, `LARGE_MOST` 1.5: the paintings exaggerate, not 2-3 times). The wheel tracks keep 7% of the lane's
leaves (the dip was to 15%). Per metre of open road (`tests/real-picture-nature-leaves.test.ts`): 9.5 to 19.7 leaves
on a 3.6 m one-way road, 10.0 to 21.3 on a two-way; 27.7 under a wood; the leaves' cluster index (variance over mean
of a metre's count) 1.0 to 1.86; the most in a chunk at a 12 m hairpin 1975 of 2400 slots (`LEAF_PER_CHUNK` 2100 to
2400). Near the car the road is clearly strewn in heaps of whole leaves; beyond about 15 m the LOD keep share still thins
them, and the far half of Irohazaka 0:0.45 stays sparser than the mock-up.

*Leaves in the air* (`nature-air.ts`, one instanced draw of up to 218 leaves). Falling: in 3 m cells from 4 m behind
the player to 32 m ahead, up to ten leaves a cell, each a deterministic function of the cell, its slot and an 11 s
round, kept by the crowns over the cell (a wood .5 a side, else .3) and the stretch's fall; it starts 2.5-7.5 m up,
sways, drifts and tumbles about its own axis, lit by the key (MeshStandard, both faces, the underside a little
brighter), and rests flat on the road for .7 s, shrinking, or stops at the verge. None within 2.4 m of the camera (1.8 m until round 28), fading
in to twice that (the cabin camera's face stays clear). Thrown: a car from 10 m behind the player to 30 m ahead (its speed from its progress over time, so time-based) above
15 m/s with its outer wheels on a drift deep enough (`leafFall * leafDrift` at least .36) throws three leaves every .12 s
up and back on a dragged arc; they settle within 1.9 s. It reads only the cars' progress and lateral offset; nothing
is allocated per frame (the pose of a cell is cached when it enters the window). The falling leaves are subtle at the
chase camera: about 50 in the air, a dozen or so specks visible at 1080p (0.12% of pixels in an air-only diff). The swirl
is a small puff behind the wheel, visible in the diff and as two or three tumbling leaves in the frame
(`p5/sheet-9-swirl-and-diff.png`); kept, as it does not read as noise.

*Twigs* (FRAME's trace of the "dashed line" in Irohazaka's sky). A limb thinner than a world pixel broke into crawling
dashes as the overhead cables did. Each bark vertex now carries its tube's radius and polygon (`natureBarkRadius`);
under a pixel across at its depth it grows along its normal to one pixel (`barkThin.pixels`, `twigPixels`), and under a
fifth of a pixel as modelled it narrows to nothing over the next tenth (`barkThin.cut`), so a far tree's finest tips go
and no crown of them turns to a dark mat. The sugi's side branches at Irohazaka 0:0.5 are unbroken lines frame to frame
where they were dots that changed every frame (`p5/sheet-twigs-strip-off-on.png`, crowns hidden). The few horizontal
dashes still at that frame's top left are not bark: hiding the bark leaves them, hiding the conifer crowns takes the
black ones and the mountain crowns the red one (`p5/twigs/`); they are crown cards seen nearly edge-on.

*Kyoto's pavements.* The town streets (`nikko`, `town`, `office` districts) keep Kanda's kerb row in the real picture
(`REAL_KERB_ROWS`, `realKerbRow`): a young zelkova every 16 m in a planting strip of clipped azalea and box, where
Shijō and Gion were bare paving (0:0.262). The canal side at 0.5:0.453 is unchanged: the canal's wall stands at the
rail, so neither the second maple row (over the water) nor a tree on the bank 1.4 m out is clear to plant; the box
hedges along the pipe rails and the moss in the walls' joints were not done.

*Moving strips* (the share of road pixels going up then down by more than 24 over three frames, `pops.mjs`, 0.46 m a
frame): Irohazaka 0:0.45 8.9% before, 9.6% after; Nara 0:0.5 8.0%, 8.7%; no pops. The measure rose by 0.7 points at
both with the doubled near leaves and the leaves in the air.

*Cost* (1080p, 600 frames, median paired GPU ms [95% bootstrap]; this machine's noise is wide):

| change | scene | a-b | null |
|---|---|---|---|
| leaves in the air against none | `irohazaka-1986:0:0.45` | -0.22 [-4.88, 5.13] | -0.43 |
| leaves in the air against none | `nara-1986:0:0.5` | 0.32 [-1.71, 2.13] | 0.26 |
| whole leaves against the squares, pass 5 / base | `irohazaka-1986:0:0.45` | 0.39 / -0.66 | -0.43 / -0.31 |
| whole leaves against the squares, pass 5 / base | `nara-1986:0:0.5` | 0.58 / -0.03 | 0.26 / 0.35 |
| twigs a pixel across against as modelled | `irohazaka-1986:0:0.45` | -0.43 [-4.95, 5.10] | -0.43 |
| all the leaves against the ladder's half | `irohazaka-1986:0:0.45` / `nara-1986:0:0.5` | 0.04 / 0.40 | -0.43 / 0.26 |

By the medians the denser scatter adds some 0.6 ms at Nara and 1 ms at Irohazaka over pass 4's leaves, which the noise
cannot bound; the air adds nothing measurable (one draw, at most 218 instances); the twig rule nothing. The ladder's
leaf step (rungs 2 and below: `LEAF_RUNG_SHARE` halves both the road's whole leaves and the leaves in the air) covers
them.

The leaves in the air are drawn whole every frame (all 218 slots, the empty ones folded to a point, as the road's
leaves are), so a frame's triangles do not depend on the clock: the switch proof compares a fresh world's triangles
with a rebuilt one's drawn at another moment, and their varying count would have differed there.

*Whole frames*, the pass-4 base (26652bf) against this pass, run base, pass 5, base, pass 5 (600 frames each, median
GPU ms of the two halves): the hero `tokyo:0:0.95` in the rain 16.15/14.91, 15.39/15.01, 14.93/15.67, 15.18/15.17
(352 draws and 1.22M triangles both); `irohazaka-1986:0:0.45` 17.86/17.76, 16.93/17.54, 21.19/20.23, 26.10/26.70
(the machine drifted upward through the four; 499 draws before, 501 after; 5.05M and 5.07M triangles);
`kyoto-1986:0:0.262` 15.12/15.05, 14.80/14.85, 14.54/14.44, 14.85/14.65 (282 draws both; 0.99M and 1.01M triangles,
the kerb row's trees and planters).

*Switch proof*: at `tokyo:0:0.95` it passes. At `irohazaka-1986:0:0.3` it fails with 18 violations, every one a
rebuilt or switched real world drawing one call and 12 triangles fewer than the fresh load; the pass-4 base (26652bf)
fails the same way with the same script (`p5/switch-base/`), so it is not this pass's; switched worlds equal rebuilt
ones (0% of pixels over 12).

## Round 27, sixth pass

Speed, and one fix. The measure is FRAME's: frames drawn back to back (no wait for the display), a one-pixel read
before and after each block, standing and moving at 100 km/h over the same 55 m, ABBA on one page, under
`scripts/lib/capture-lock.sh` (the tool: `p6/wall.mjs`'s copy in the scratchpad; results in `output/r27/nature/p6/`).

*Where NATURE's millisecond at Nara is.* Hiding the ground cover's group (tufts, fallen leaves, leaves in the air)
saved 0.74 ms a frame moving and 0.25 standing in the quietest run (load 3.6; other runs 0.5 to 1.7 moving: the
machine's noise in motion is some 0.4 ms). Laying it costs little: with every update of the group stopped (no relay,
no leaves laid, no air moved, all still drawn) the saving was 0.09 ms, with only its uploads dropped 0.10. Its own
script is 0.16 ms a frame moving (the fallen leaves 0.09, of which planning a new stretch 0.07; the air 0.04; the
tufts' relay 0.03) and its seven draws 0.2 ms of the main thread. The rest is past the main thread: in these runs the
frame is set by what consumes the GL commands (the page's GPU process or the GPU), the main thread 1 ms a frame ahead
moving and 2.5 standing, so main-thread time saved turns into waiting in the unthrottled wall. A moving frame makes
1,574 uniform calls and 172 program switches (935 and 160 standing: the view-space lights and the objects' matrices
change); the group makes 67 of the calls and 5 of the switches. The parts (tufts, fallen leaves, air) hidden one at a
time did not add up to the whole from run to run. The pond's edges: 0.3 ms in one run, not seen again. None of
these is cut by a look-preserving change I found: the group's cost is its draws and their programs.

*The flora's culling.* The largest per-frame cost of NATURE's in the real picture was not in the group: the period
city's flora (a BatchedMesh of leaves per chunk, the real picture's `r26-flora-crown`) is culled by three plant by
plant on every render: the instance's matrix read back, its geometry's sphere moved by it, the frustum test, a sort
front to back and the indirect texture uploaded again. Timed in the page, at Nara (ten chunks, eleven thousand
plants) 1.85-1.89 ms a frame of main thread; at Irohazaka 0:0.3, 0.48-0.84. The plants never move, so the real
picture now culls them once per view (`real/batch-cull.ts`, `cullStaticBatch`, one line in `period-city/flora.ts`):
the spheres moved once, the same frustum test on them (the same plants drawn: a test checks it against three's own
culling for four views), nothing done while the camera holds still, the draw lists and the indirect texture rewritten
only when the set drawn changes. Unsorted: the flora's leaves are alpha-tested, so their order changes no pixel but at
exact depth ties. Nara 0.13-0.22 ms a frame, Irohazaka 0.05-0.10: 1.7 and 0.4-0.7 ms of main thread saved. The
painted pictures keep three's culling (they are not touched).

*Smaller cuts, the same numbers.* The tufts' relay writes each plant's matrix straight into the buffer with three's
compose arithmetic for a turn about the vertical (the half angle's terms worked once a course; a test lays a road and
compares every matrix and colour with compose and setColorAt); planning a stretch of fallen leaves asks what grows
each side once a station rather than for every leaf (a test counts the questions). Tufts' relay 0.027 ms a frame at
Nara before.

*The ladder.* The whole leaves and the leaves in the air are halved from rung 1, with the parked cars (FRAME's
proposal: on this machine the CPU's losses pay most), where they were halved from rung 2 (ROAD's pockets, which still
counts). The halving is the shader's (each leaf going as the far ones do), so it saves the GPU's fragments rather
than the CPU: what would save the CPU at a low rung is a draw, and the one of NATURE's that could go gracefully is the
leaves in the air (one draw and one program; 218 instances); nothing in the ladder tells NATURE the rung's scale yet,
so it is not done. The ground cover's density is not the cost (the draws are), so thinning it would not pay.

*The pond's edges, fixed* (FRAME's trace, LIGHT's switch proof): the edges were planned from every water mesh under
the city's group, the hidden cells a rebuilt world keeps from its earlier streaming too: their water made seams of
the shores in view (a seam takes no edge), so a rebuilt world at tokyo:1:0.6 drew 11,304 triangles fewer than a fresh
one. Only shown water counts now (`traverseVisible` for the
signature and the triangles); a test plants a fresh city and a rebuilt one holding a hidden cell and finds the same
edges, and the cell's planted once it shows. Switch proofs after the fix: `tokyo:1:0.6` and `tokyo:0:0.95` both pass
(draw calls and triangles equal to fresh loads, switched worlds equal to rebuilt ones; `p6/switch/after/`). The
integrate tip passed at `tokyo:1:0.6` too in this run (`p6/switch/base/`): the gap needs a page that kept a water cell
next to the one in view, which depends on where it streamed before; the unit test makes that page.

*The look.* Shots at the integrate tip (3cb9239) and this pass, the same tool and frame: Nara 0:0.5 identical to the
pixel; Irohazaka 0:0.3 0.015% of pixels differ (at most 10 levels in 255, in one 18-pixel box), 0:0.45 0.041% (at most
16, one pixel over 8): the flora's leaves at depth ties in their new order. `p6/sheet-identity.png` (whole frames,
with the pass-5 AFTER and the difference times 16), `p6/sheet-identity-crops.png`.

*Before and after* (ms a frame; unthrottled = back to back, median of blocks; draws and triangles per frame, the
median frame; load average with each):

| scene | measure | before (integrate tip 3cb9239) | after (this pass) |
|---|---|---|---|
| `nara-1986:0:0.5` | flora culling, main thread (timed in the page) | 1.85-1.89 (load 7-20) | 0.13-0.22 |
| `nara-1986:0:0.5` | unthrottled standing / moving | 12.84 / 12.15 (load 3.6) | in-page ABBA against three's culling put back: no difference past the noise (moving 11.96 against 11.88, standing 13.04 against 13.03; load 4.8-7) |
| `nara-1986:0:0.5` | main thread standing / moving (renderStreet and the hand-off) | 10.37 / 11.21 (load 3.6) | standing 0.35 less than with three's culling, moving none (load 4.8-7) |
| `nara-1986:0:0.5` | NATURE's share (FRAME's switch) standing / moving | 0.14 / 0.78 (load 3.7-4.1); the group alone 0.25 / 0.74 (load 3.6) | unchanged: no change touches the group's draws |
| `nara-1986:0:0.5` | draws, triangles standing / moving | 466, 1.738M / 479-485, 1.738M | the same |
| `irohazaka-1986:0:0.3` | flora culling, main thread | 0.48-0.84 (load 15-21) | 0.05-0.10 |
| `irohazaka-1986:0:0.3` | ground cover's script moving | 0.225 (relay 0.07, leaves 0.11, air 0.04) | the relay's and the planning's arithmetic less (not timed apart) |
| `irohazaka-1986:0:0.3` | unthrottled standing / moving; draws, triangles | 8.26 / 8.52, main thread 7.34 / 8.02; 352, 3.05M / 439, 4.15M (load 90-110: the numbers only rank) | not measured: the machine's load stayed over 60 (to 970) through the end of the pass |

`irohazaka-1986:0:0.45`, Aizu (`wakamatsu-1986:0:0.45`) and the hero were not measured for the same reason. Where
the main thread sets the frame (Irohazaka's wall and main thread are 0.5 ms apart, Nara's 1-2.5), the flora's 0.4-0.7
ms should come off the frame; at Nara it comes off the main thread only, which then waits.

*Left.* NATURE's share by FRAME's switch (road and air leaves and crown shade off, the ground cover's group hidden)
is not under 0.3 ms at Nara in motion: it is its draws, and they keep the look only as they are. What could take it:
one program for the fallen leaves and the leaves in the air, or one draw for the five tuft meshes (the shapes in one
geometry, each plant keeping its own); `tree-batch.ts` (the batch of the roadside trees, the forest and the woodland
the real picture's trees are drawn through; not NATURE's code) walks every tree each frame, 0.23 ms at Nara, the same
whether the camera moves or not.

## Switching picture

The world is made for one picture family: the real picture chooses its trees, flora, water and passes as the world is
made. A switch in the settings into or out of the real picture therefore makes a fresh world for the next frame and
frees the old one's GPU context (`getRaceWorld`); a switch between the pixel and clean pictures keeps the world. The
module-level material and template caches that the real picture changes (`periodCityMaterials`, the period city's
flora templates and materials) are kept per picture.

Round 27: the world counts the tree atlases still downloading (`realNatureTexturesLoading`) among the assets it waits for
before it warms its shaders and captures the cars' reflections. With the new conifer atlas the switch proof at
`irohazaka-1986:0:0.45` found a real world built after a switch 80 to 140 pixels off the rebuilt one, all on the red car's
roof (its reflection captured before the sugi's atlas had arrived); with the wait the proof's failures are exactly the
base build's (`output/r27/nature/switch-ready/` against `switch-base/`: the program counts of a fresh page's live drive and
the city wall's and far lights' uniforms, none of them nature's).

## Live switches

`window.__soraReal.configure('nature', { ... })`: `lampLeaves`, `lampGain`, `translucency`, `crownDark`, `spotShare`,
`ambient`, `wind`, `wetSheen`, `leafCutoff`, `treeScale` (build time), `water`, `waterWind`, `waterBody`, `rock`,
`floor`, `litterTone`, `litterColour`, `blossomLamp`, `blossomFill`, `blossomAlbedo`, `blossomSpill`, `blossomRose`, `spill`, `spillInside`,
`floraLamps`, `leafColour`, `crownShade`, `cardEdge`; round 27: `mapleColour`, `floorFresh`, `streetAutumn`, `farAutumn`,
`farCedar`; pass 3: `streetUnderLight`, `farBroad`; pass 4: `roadLeaves` (the share of the whole fallen leaves; 0 brings
back the city's squares), `roadLeafTone`; pass 5: `airLeaves` (the share of the leaves in the air, falling and thrown;
0 none), `twigPixels` (the narrowest a limb is drawn, in world pixels; 0 every limb as modelled).

## Cost

`TreeBatch` in the real picture updates a LOD only when its traversal reaches it (a placed tree, its shown species),
not every LOD of the 248 multi-species roots each frame.

Measured on the M4 Max at 1920x1080 (`perf-scene.mjs`, symmetric hide/show toggles, 150 paired frames, GPU ms saved
by hiding the part, 95% bootstrap interval):

| Scene | Part | Saving |
|---|---|---|
| Irohazaka (`irohazaka-1986:0:0.5`) | trees (crowns, bark, their shadows) | 1.34 [1.03, 1.74] |
| Irohazaka | forest mass (none planted there) | 0.02 [-0.21, 0.20] |
| Irohazaka | tree shadows alone | 0.32 [-0.12, 0.64] |
| Nara (`nara-1986:0:0.5`) | trees (roadside maples, the flora's maples and cedars) | -0.30 [-0.90, -0.05] (none measurable) |
| Nara | forest mass on the hills (13 draws, 0.13M triangles) | 0.18 [-0.02, 0.47] |
| Nara | the flora's photographed maples and cedars alone | -0.13 [-0.39, 0.09] (none measurable) |

The null toggle (hide nothing) read -0.05 and -0.16 ms on the same runs: differences inside about 0.3 ms are noise.

Critique 2 (true-size litter, the maples' small clusters, the sugi core and the card edge) at `nara-1986:0:0.5`, two
runs each side (`output/r26/nature/perf/real-nara-1986_0_0.5-c2-*.txt`):

| Part | Before | After |
|---|---|---|
| trees (`strees`) | 0.25 [0.02, 0.69], 0.44 [0.25, 0.84] | 0.28 [0.11, 0.62], 0.35 [0.09, 0.55] |
| forest mass (`sforest`) | 0.20 [-0.26, 0.43], 0.46 [0.21, 0.69] | 0.44 [0.24, 0.66], 0.51 [0.23, 0.73] |
| the sugi core alone (`score`, by draw range) | — | -0.03 [-0.19, 0.18] |
| the card edge alone (`sedge`, `cardEdge` 1 against 0) | — | 0.00 [-0.15, 0.13] |

By the means, the trees moved -0.03 ms and the forest +0.15 ms. The forest's templates one at a time: maple close
0.08, near 0.05, far 0.11, sugi (all levels) 0.16, each inside the noise. A maple's nearest level has 1400 cards
(5600 vertices; 620 before) at 70% of the card area; its coarser levels keep the old card counts at about 75% of the area.

Triangles per street tree (bark + leaves): near 2-4k, mid 0.6-1k, far 150-250 (the authored broadleaf was ~71k at its
nearest level).

Round 27, measured on the M1 Ultra at 1920x1080 (`real-picture-perf.mjs` under the capture lock, every mesh named
sugi hidden in the b frames, GPU ms saved by hiding, 95% bootstrap interval; `output/r27/nature/perf/`):

| Scene | Sugi before (old crown) | Sugi after (round 27) | Sugi triangles before / after |
|---|---|---|---|
| Nara `nara-1986:0:0.5`, 400 frames | 0.31 [-0.02, 0.80] | 0.62 [0.07, 1.06] | 0.05M / 0.09M |
| Irohazaka `irohazaka-1986:0:0.97`, 160 frames | 0.36 [-0.24, 1.34] | 0.05 [-2.07, 1.34] | 0.10M / 0.15M |
| Tokyo hero `tokyo:0:0.95` rain | (none in view) | -0.29 [-0.67, 0.16] | 0 / 0 |
| Aizu `aizu-wakamatsu-1986:0:0.5`, 300 frames, the pines | (painted, in the flora batch) | 0.21 [-0.29, 0.41] | 0.06M, 26 draws |

Irohazaka's forest mass (every mesh named `Forest mass` hidden in the b frames, 500 frames): at half density with all
its sugi it cost 0.22 [-0.52, 0.69] at `irohazaka-1986:0:0.45` (0.30M triangles, 14 draws) and 0.60 [-0.39, 0.97] at
`0:0.97`; at the committed third (`density: .35`, half the sugi) -0.58 [-1.64, 0.14] and 0.07 [-0.80, 0.89] (0.23M and
0.05M triangles, 14 and 8 draws), inside the noise of a frame that wandered between 13 and 20 ms that hour.

The whole hero frame (`tokyo:0:0.95`, rain 1, 400 frames, the base build's nature files swapped in and out of the same
worktree, ABAB): base 24.38 and 16.17 ms, round 27 14.06 and 13.85 ms, with 322 draws and 1.21M triangles in all four
runs. No sugi, pine or mountain maple stands in that view; the difference is the machine's drift between runs, not the
change. The rough leaves and the maples' colour are uniform values (no draw, triangle or texture added).

By the means the sugi cost about 0.3 ms more at Nara (the hill's forest mass and the flora cedars), inside the noise
at Irohazaka; draws are unchanged (15 at Irohazaka, 13 at Nara). A sugi is 1.5k triangles near (804 bark, 422 tuft
cards, 280 core), 390 mid and 210 far.

## Files

`src/game/three/real/nature-trees.ts`, `nature-water.ts`, `nature-terrain.ts`, `nature-litter.ts`; hunks in `world.ts`,
`forest-mass.ts`, `terrain.ts`, `tree-batch.ts`, `period-city/flora.ts`, `period-city/index.ts`,
`period-city/materials.ts`, `period-city/open-ground.ts`. Assets: `public/assets/r26/nature/*.webp` (twelve files,
4,043,772 bytes; `docs/art-prompts/r26-nature.json` "builds" names the command that remakes each) and, round 27,
`public/assets/r27/nature/conifer-leaves-{color,normal}.webp` (`node scripts/build-r27-nature-conifer.mjs`). Scripts:
`scripts/build-r26-nature-atlas.mjs`, `build-r26-nature-tile.mjs`, `r26-nature-alpha-levels.mjs`,
`build-r27-nature-conifer.mjs`; round 27 pass 2: `real/nature-ground.ts`, `real/nature-pond.ts`, `real/nature-farland.ts`,
`public/assets/r27/nature/ground-leaves-{color,normal}.webp` (`node scripts/build-r27-nature-ground.mjs`). Tests:
`tests/real-picture-nature-trees.test.ts`, `tests/real-picture-nature-flora.test.ts`,
`tests/real-picture-nature-flowering.test.ts`, `tests/real-picture-nature-litter.test.ts`,
`tests/real-picture-nature-forest.test.ts`, `tests/real-picture-nature-ground.test.ts`, `tests/real-picture-nature-pond.test.ts`,
`tests/real-picture-nature-farland.test.ts`, `tests/real-picture-nature-ready.test.ts`; round 27 pass 4:
`real/nature-leaves.ts`, `tests/real-picture-nature-leaves.test.ts`; pass 5: `real/nature-air.ts`,
`tests/real-picture-nature-air.test.ts`; pass 6: `real/batch-cull.ts` (tested in `tests/real-picture-nature-flora.test.ts`).
