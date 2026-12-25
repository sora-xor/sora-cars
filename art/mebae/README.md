# 芽生え · Mebae

Open [Mebae.blend](Mebae.blend) in Blender 5.3. Frame 1 shows the six growing tips together. Frames 2, 3 and 4 isolate the maple, black pine and flowering cherry. Reveal the 通常 collection for the less expensive versions, flower stalk, connecting spur and small fork that carries the outer foliage.

| Shoot | Trees in the game | Attachment points |
|---|---|---|
| maple | Japanese maple | Four pairs of leaves |
| alternate | Oak, plane, summer cherry, beech and ginkgo | Seven individual stalks |
| zelkova | Keyaki | Eleven alternating stalks |
| cherry | Flowering cherry | One leaf and three flower stalks |
| pine | Black pine | Nineteen needle pairs |
| cedar | Sugi | Seventy-six needles |

## Surface detail

The fine stems have 20 or 22 vertices around each section. A flowering cherry bud has 26 and the other growing ends have 22. Each scale on a terminal bud has seven points across its width and eight along its length. Its inner face follows the same grid as the outer face. A thin folded rim joins the two surfaces. The ten scales on black pine overlap more tightly than the nine on flowering cherry or the eight on the other tips. Each of the smaller buds beside a leaf has a 14-sided core and three scales. Its basal cut sits inside the twig. The main spur has 24 sides and the flower stalk has twelve.

When shoots meet at the end of a spur, the beauty shader rounds the highlights towards the same centre for the first few radii of growth. The individual stems still intersect at the node. The depth material uses their actual silhouettes. The closest stems share an allowance of 22,540 extra triangles within the overall limit of 246,000. This reserves room for five black pine tips even when several trees overlap.

## Editing

Each game mesh has a `mebae` identifier. Edit in local space. Y runs from 0 at the base to 1 at the growing point. The game scales X and Z by the radius and Y by the length. The object scale on X relative to Y sets the reference proportion used for smoothing. Keep X and Z equal. Translation places each stem on the study plate. The `axis` property stores local XYZ triples for the attachment points. Keep them identical on the two versions of a shoot and inside its stem.

`Pigment` stores linear colour on the vertices. In the `Growth` UV layer, the first coordinate encodes depth around the stem, centred on 3. A negative second coordinate marks a bud. Split vertices at discontinuities. The game supplies wet and dry lighting, grain, cork pores and wind. The Cycles material in the scene is for inspection.

The sampler calculates angle-weighted normals in those reference proportions on the stored faces. Each scale has matching diagonal splits on the two skins to keep the inner face inside the curl. It reverses that scale for instancing and packs XYZ into signed 16-bit values under the key `n`. The distant carrier uses the regular game normal calculation. Both resolutions keep matching growth axes.

To measure a saved edit into [mebae.json](../../src/game/three/real/mebae.json), run from the repository root.

```sh
blender --background --factory-startup --disable-autoexec --threads 2 art/mebae/Mebae.blend --python-exit-code 1 --python-expr 'import bpy,runpy; runpy.run_path("art/mebae/model.py")["sample"](bpy.context.scene)'
node_modules/.bin/tsx --test tests/real-picture-mebae.test.ts
```

The following regenerates the scene **and overwrites the Blender file and JSON**. Save any hand edits first.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/mebae/model.py
```
