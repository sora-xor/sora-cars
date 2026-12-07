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
  wind. No hashed alpha (the pipeline's anti-aliasing is spatial).
- **Lamp light**: the 16 lamp heads nearest a point 25 m ahead of the camera light the leaves per vertex, LIGHT's
  street-lamp colour and candela (`realLight.lamps`, one fixture, one radiance; full tuned level at 520 cd): a fall
  near the inverse square to nothing at 12 m, the lamp optic's downward throw (leaves level with the head take a tenth,
  those above it less), a face lobe, and the length of the leaf-to-lamp segment inside the crown's sphere (the
  lamp-facing shell glows, the inside and the far side stay dark), a soft knee so nothing burns white. Thin leaves pass
  the light through (albedo squared; petals half their albedo) only where the viewer looks through the leaf toward the
  lamp, on the outer leaves. By day the sun passes through the outer leaves the same way (albedo squared, the
  photograph's thinness, the crown's shell). The head lamps reach only the crown's outer shell. Lamps fade out toward the edge of the
  90 m reach and toward the first lamp left out of the set, so none switches on in one frame.
- **Night sky**: at night the crowns take `ambient` (.45) of the sky's and the city glow's light, and their inside .4 of
  that, so a crown stands dark against the sky, lit where a lamp reaches it.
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
crown in bloom (density 1.4 for 3.2), and they take the world's bounce fill (`world-gi.ts`, as walls do), so a cherry
away from a lamp still reads as pale blossom. Maples carry 620 small cards (.34-.52 m), each its own depth of crimson to
scarlet.

## Forests (`forest-mass.ts`, `real/nature-trees.ts`)

In the real picture the round-25 forest mass instances photographed trees: Hakone and Nikko sugi (20 m, whorled
drooping sprays), mizunara oak in summer, beech and iroha-momiji in autumn (`realForestKind`), each at three levels,
bark as an `InstancedMesh` sharing the leaves' instance matrices. The roadside woods (`world.ts` forest and woodland
rows) use the same trees.

## Flora of the period city (`period-city/flora.ts`)

The old capitals' maples, sugi, pines, willows, susuki and grass tufts show the mountain atlas's photographs, card for
painted card; a maple takes the photographed colour its tint names (crimson, scarlet, orange, gold; green ones the
oak's leaves). The painted atlas is never drawn in the real picture.

## Banks and distance (`terrain.ts`, `real/nature-terrain.ts`)

The canopy beyond the verge is a photographed forest seen from above (summer, or late autumn on the autumn routes) at
its true scale (150 m tile), instead of the painted crowns. Steep banks (smooth normal past about 35 degrees, ragged
edge) show the generated wet andesite rock face. The scanned moss and grass (Poly Haven) stay.

## Fallen leaves (`real/nature-litter.ts`)

The period city's fallen maple leaves on roads and walkways (`period-city/materials.ts`) lie as fallen leaves do:
darker and duller than fresh ones (`litterTone` .62, `litterColour` .8), a dark curled rim while the rim spans a
pixel, and in the rain darker, smoother and glossy (gloss .55 of the wetness).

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

## Live switches

`window.__soraReal.configure('nature', { ... })`: `lampLeaves`, `lampGain`, `translucency`, `crownDark`, `spotShare`,
`ambient`, `wind`, `wetSheen`, `leafCutoff`, `treeScale` (build time), `water`, `waterWind`, `waterBody`, `rock`,
`litterTone`, `litterColour`.

## Cost

`TreeBatch` in the real picture updates a LOD only when its traversal reaches it (a placed tree, its shown species),
not every LOD of the 248 multi-species roots each frame.

## Files

`src/game/three/real/nature-trees.ts`, `nature-water.ts`, `nature-terrain.ts`, `nature-litter.ts`; hunks in `world.ts`,
`forest-mass.ts`, `terrain.ts`, `tree-batch.ts`, `period-city/flora.ts`, `period-city/materials.ts`,
`period-city/open-ground.ts`. Assets: `public/assets/r26/nature/*.webp`. Scripts:
`scripts/build-r26-nature-atlas.mjs`, `build-r26-nature-tile.mjs`, `r26-nature-alpha-levels.mjs`. Tests:
`tests/real-picture-nature-trees.test.ts`, `tests/real-picture-nature-flora.test.ts`,
`tests/real-picture-nature-flowering.test.ts`, `tests/real-picture-nature-litter.test.ts`.
