# 枝葉 · Edaha

Open [Edaha.blend](Edaha.blend) in Blender 5.3. Frame 1 shows the sixteen boughs in texture order. Frames 2 through 4 isolate a Japanese maple, a side view of a black pine spray and a flowering cherry. Render the active camera to see the isolated specimens.

Each broadleaf or cedar bough carries 24 sprays based on [Wakaba](../../src/game/three/real/wakaba.json), with seven smaller branches and a growing tip. Black pine has two side views and two end views. Each has twelve axes, three branchlets per axis and 27 pairs of curved needles per branchlet.

## Editing the projections

Edit the mesh in object coordinates. The baker looks from negative Y towards positive Y, with Z up. Keep the silhouette inside ±0.468 in X and Z. This leaves eight clear texels at the edge of a 256 pixel cell. Translation in the gallery and the Cycles studio lights have no effect on the bake. Preserve the integer `tile` on each object. Keep the `Tissue` float on points for the bake and the `Pigment` colour for Cycles.

| UV row from bottom | First | Second | Third | Fourth |
| --- | --- | --- | --- | --- |
| 0 | Oak | Maple | Beech | Maple |
| 1 | Zelkova | Ginkgo | Plane | Summer cherry |
| 2 | Blossom | Blossom | Black pine, side | Black pine, side |
| 3 | Black pine, top | Black pine, top | Cedar | Cedar |

The baker traces four rays per pixel. Red stores coverage. Green records access to the sky. Blue distinguishes wood from foliage and includes depth. Green and blue are multiplied by coverage before filtering. Keep this texture linear. The material decodes the two channels after sampling. It keeps the old crown when loading fails or a shot is too distant to resolve the new layer.

From the repository root, measure a saved scene into [edaha.png](../../public/assets/r37/nature/edaha.png).

```sh
blender --background --factory-startup --disable-autoexec --threads 2 art/edaha/Edaha.blend --python-exit-code 1 --python-expr 'import bpy,runpy; runpy.run_path("art/edaha/model.py")["sample"](bpy.context.scene)'
node_modules/.bin/tsx --test tests/real-picture-edaha.test.ts
```

To rebuild the scene from the source meshes, save any manual edits elsewhere first. This command replaces the Blender file and texture.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/edaha/model.py
```
