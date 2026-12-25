# 葉 · Roadside leaves

Open `Ha.blend` in Blender 5.3. Frame 1 shows all nine forms. Set the
timeline to a specimen frame and press F12 to inspect the edge, folded
surface and vein relief in Cycles. The source leaves are in the collection
**葉 • Templates**. Each needle on the two illustrated sprigs shares a
mesh with the corresponding source needle. The plate enlarges the samples
independently so their shapes are easy to compare.

| Frame | Template | Study | Triangles |
| --- | --- | --- | ---: |
| 2 | ginkgo | Fan with an offset cleft and fine radial pleats | 216 |
| 3 | keyaki | Japanese zelkova with unevenly toothed margins | 216 |
| 4 | plane | Five broad lobes, each with its own midrib | 264 |
| 5 | cherry | Curled point and a serrated edge | 216 |
| 6 | maple | Seven narrow lobes joined at the petiole | 328 |
| 7 | beech | Shallow waves along a rounded blade | 196 |
| 8 | oak | Broad shoulders and a blunt terminal lobe | 206 |
| 9 | sugi | A short, bent Japanese cedar needle with four faces around the keel | 52 |
| 10 | pine | A long tapering needle with a curved outer face and flatter underside | 80 |

These are shape studies for the game's interpretation of Japan in 1986.
The presentation colours, macro lighting and paper background live in the
Blender scene. In the game the route, species, light and weather affect
the appearance of the leaves.

## Editing

Edit the mesh in local coordinates. Keep the cut base of the petiole at
the origin and the tip at Y = 1. Positive Z is the upper face of each
broad leaf. Keep the point colour attribute **Pigment** and UV map
**Veins**. Split a vertex if the two adjoining surfaces need different
vein coordinates. The palmate leaves already split those vertices at
shared lobe boundaries. Their duplicate positions must stay together.
The source identification is the custom property `blade`. The exporter
ignores cameras, typesetting and linked display needles.

Save a copy before rebuilding from scripts. To export the edited source
meshes, save the scene and run from the repository root.

```sh
blender --background --factory-startup --threads 2 art/ha/Ha.blend \
  --python-exit-code 1 --python-expr \
  'import bpy,runpy; runpy.run_path("art/ha/model.py")["sample"](bpy.context.scene)'
```

The game data in `src/game/three/real/ha.json` has one record per template.

- `p` holds local XYZ positions, including petiole and margin folds.
- `i` holds triangle indices.
- `c` holds linear RGB multipliers for the local pigment.
- `u` holds two floats per vertex. The first is signed distance from a
  primary vein and the second follows it from base to tip. Negative
  length marks the petiole. On the ginkgo, dividing signed arc length
  by positive length gives a constant along each radial vein.

## Regeneration

The following command replaces the plate and game data with the forms
defined in `blades.py`. The materials and presentation are in `plate.py`.
The builder converts the type to geometry. It uses Hiragino Sans W5 on
macOS or the project's Noto Sans JP file otherwise. The saved plate opens
without external fonts or textures.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 \
  --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' \
  --python art/ha/model.py
```
