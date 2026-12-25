# 山並み and 屋根

Two Blender 5.3 studies for the Real picture in Sora Cars. The storefronts, equipment, roof pitches, paint and trees are original interpretations of Japan in 1986. The site plans do not establish which roofs had aerials or what grew on a given hillside.

## Looking at the models

Open `art/yamanami/Yamanami.blend` for three sugi crowns of different ages and proportions, oak, beech and maple. The scene contains the full branching trees, shoots and leaf geometry. The camera faces the trees in elevation. F12 renders the line-up in Cycles.

Open `art/nokiba/Nokiba.blend` for the copper-skirted smoke outlet, cast ridge ends, television aerial, vented roof monitor and cooling unit. Each has its own collection. The arrangement in the model study spreads the parts apart for inspection.

The smoke outlet and screens draw on [Nara's machiya guide](https://naramachi-nigiwainoie.jp/wp-content/uploads/2018/11/machiya_guide_japanese.pdf#page=4). The two booms of the television aerial draw on [RF World's account of Japanese receiving antennas](https://www.rf-world.jp/bn/RFW11/samples/p119-120.pdf#page=1). Bearings are set by district to keep the aerials broadly aligned around corners.

## Runtime

- `grove.py` exports a 128-bin elevation profile per tree in `nature-profiles.ts`. The renderer uses the six profiles to make dense, mipmapped stands at the edges of the distant hills.
- The same build exports limbs and shoot centres in `yamanami.json`. Limb points give X, Y and Z in centimetres and radius in millimetres. Fan records give the centre and two dimensions in centimetres followed by the exposure in hundredths. The game has Y up. Forest geometry keeps one set of branch anchors across three viewing distances. Street trees use their own variants.
- `build.py` exports the five fittings as indexed GLBs with baked occlusion, vertex paint and material properties. The source keeps the bevels for the studio render. The game fits the reduced models to suitable buildings using the lot and its built ridge height. On the opposite quays in Yokohama the roofs use separate, simpler geometry in the port batch.

## Rebuild

From the project root, run each script in a fresh, empty Blender process. These commands regenerate both editable scenes and the corresponding runtime files. Save any hand edits separately before rebuilding. Set BLENDER to the executable if it is outside the shell search path.

```sh
BLENDER="${BLENDER:-blender}"
"$BLENDER" --background --factory-startup --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/yamanami/grove.py
"$BLENDER" --background --factory-startup --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/nokiba/build.py
```

## Light within the tree crowns

`skylight.py` reads the six full tree meshes in `Yamanami.blend` and the matching branch anchors in `src/game/three/real/yamanami.json`. It casts 96 rays into the upper hemisphere at each of 924 shoots. Nearby leaves and branches block more light than distant ones. Each record in `shoot-light.json` stores the visible sky fraction and the average direction of incoming light in hundredths, with Y up. The game uses these measurements on the forest geometry and samples a cylindrical projection of them for street trees with different branch layouts.

Run this after regenerating the trees. It updates the lighting data without saving over the source scene.

```sh
blender --background --factory-startup --threads 1 --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/yamanami/skylight.py
```
