# The real picture: what grows and what is far (round 26, NATURE)

The real picture (`?picture=real`) is a photorealistic world with pixel-art cars. Its trees, forests, verges, banks and
water are drawn from photographs generated for it (Codex `image_gen`, recorded in `docs/art-prompts/r26-nature.json`).
The pixel and clean pictures are untouched: every change is behind `isRealPicture()` or inside `src/game/three/real/`.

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
pale pink (LIGHT, output/r26/light/blossom/sheet-blossom.png). Maples carry
620 small cards (.34-.52 m), each its own depth of crimson to scarlet, on a slender grey trunk (radius .18 of the
template's; beech .26, oak .3).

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

## Flora of the period city (`period-city/flora.ts`)

The old capitals' pines, willows, susuki, bushes and grass tufts show the mountain atlas's photographs, card for
painted card. The painted atlas is never drawn in the real picture. Its maples and cedars are the photographed trees
instead (`floraTreeMeshes`: iroha-momiji, a mizunara oak where the painted tint is green, sugi), at the painted
plant's height, each tinted a little apart (crimson redder, gold yellower). Each grass and sward card splits into two
70% tufts standing on the ground (`realSplitCards`), so close to the camera there is ground cover with depth instead
of flat blades; a tuft darkens toward its foot. Leaves keep `leafColour` of the photographs' colour. The street
lamps light the plants directly as LIGHT's pools light the road beside them (`floraLamps`: per vertex, the 16 lamp
heads the crowns take, LIGHT's candela over the square of the distance, its lamp profile from straight below, the
pool's 30 m reach, through the leaf's Lambert reflectance; a thin card takes light on either face), and the lamps'
and shop fronts' bounce as the ground does (`world-gi.ts`): the moat's azaleas and the verge's grass catch the lamp
above them and fall dark between lamps.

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
pixel, and in the rain darker, smoother and glossy (gloss .55 of the wetness). The rim's screen span is taken before
the leaf outline's discard (screen derivatives after a discard are undefined at the cut edge; Codex review1 #21).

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

## Switching picture

The world is made for one picture family: the real picture chooses its trees, flora, water and passes as the world is
made. A switch in the settings into or out of the real picture therefore makes a fresh world for the next frame and
frees the old one's GPU context (`getRaceWorld`); a switch between the pixel and clean pictures keeps the world. The
module-level material and template caches that the real picture changes (`periodCityMaterials`, the period city's
flora templates and materials) are kept per picture.

## Live switches

`window.__soraReal.configure('nature', { ... })`: `lampLeaves`, `lampGain`, `translucency`, `crownDark`, `spotShare`,
`ambient`, `wind`, `wetSheen`, `leafCutoff`, `treeScale` (build time), `water`, `waterWind`, `waterBody`, `rock`,
`floor`, `litterTone`, `litterColour`, `blossomLamp`, `blossomFill`, `blossomAlbedo`, `blossomSpill`, `blossomRose`, `spill`, `spillInside`,
`floraLamps`, `leafColour`, `crownShade`.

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

Triangles per street tree (bark + leaves): near 2-4k, mid 0.6-1k, far 150-250 (the authored broadleaf was ~71k at its
nearest level).

## Files

`src/game/three/real/nature-trees.ts`, `nature-water.ts`, `nature-terrain.ts`, `nature-litter.ts`; hunks in `world.ts`,
`forest-mass.ts`, `terrain.ts`, `tree-batch.ts`, `period-city/flora.ts`, `period-city/index.ts`,
`period-city/materials.ts`, `period-city/open-ground.ts`. Assets: `public/assets/r26/nature/*.webp` (twelve files,
4,043,772 bytes; `docs/art-prompts/r26-nature.json` "builds" names the command that remakes each). Scripts:
`scripts/build-r26-nature-atlas.mjs`, `build-r26-nature-tile.mjs`, `r26-nature-alpha-levels.mjs`. Tests:
`tests/real-picture-nature-trees.test.ts`, `tests/real-picture-nature-flora.test.ts`,
`tests/real-picture-nature-flowering.test.ts`, `tests/real-picture-nature-litter.test.ts`,
`tests/real-picture-nature-forest.test.ts`.
