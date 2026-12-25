# 建具 · Tategu

Open `Tategu.blend` to inspect the upper-storey screens, lights, brackets and entrance pieces for the Nikkō and Hakone streets. The Threshold camera shows the five collections together. The Lamp and Timber cameras look up at the lantern cap and through the carved wave on the corbel.

The models use metres, with Z up and +Y toward the road in Blender. Each collection is exported about its own attachment point before the pieces move into the studio composition. In the game the fittings face −Z.

| Mesh | Attachment and purpose | Triangles |
| --- | --- | ---: |
| `yukimi` | A sill 2.536 m wide carries two tracks. The raised paper screens leave a clear view of the room below. | 712 |
| `tsuridoro` | A peg at the top hangs a six-sided bronze lantern from a beam. Its paper chamber is 0.52 m below the peg. | 1,132 |
| `hijiki` | The upper edge of the tie beam meets the soffit. The wave carving is visible on both cheeks. | 872 |
| `sodegaki` | A curved bamboo screen projects from the wall at pavement level. Its close-woven reeds have ties on both sides. | 1,378 |
| `genkan` | A shoe chest, paper light and winter camellias in a glazed vase stand on the top granite step inside the sliding doors. | 1,284 |

The five meshes use 177,100 bytes combined. The game instances them by street section, sharing the lit joinery material. In `src/game/three/period-city/tategu.ts`, the window scale follows the opening. At the Nikkō station inn the long elevation turns to face Route 119. The projections remain inside the original site. At the street entrances the furniture requires the fitted sliding doors and stair, and preserves an opening between the vase and the chest.

## Rebuild

From the project root with Blender 5.3 and glTF export available, run

```sh
blender --background --factory-startup --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/tategu/build.py
```

This recreates the Blender project and the five game meshes in `public/assets/models/tategu`. Keep changes to the procedural model in `fittings.py`. The script shares the cedar and metal palette from `art/hashira/fittings.py` and bakes occlusion, linear colour and finish data through `art/bake.py`.

Run `node_modules/.bin/tsx --test tests/real-picture-tategu.test.ts` to check the actual openings, mounting positions, display modes, station footprint and the fallback for an unavailable doorway.
