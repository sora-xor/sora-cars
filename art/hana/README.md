# 花 · Wild cherry

Open **Hana.blend** in Blender 5.3. Frame 1 looks into the flower, frame
2 looks across its stamens and frame 3 shows the sepals from underneath.
The pale green pistil rises through a spiral of curved filaments.
Select a petal in **花 · Flower** to see its folded surface, the cleft at
its outer edge and the change of pigment at its base.

## Editing the blossom

The origin sits where the flower joins its stalk. The blossom opens
towards positive Z and spans approximately one unit. Each of the five
petals and each of the nineteen stamens can be edited independently.
The central pistil and the calyx are the other two meshes. Keep the
`hana` identifiers, the point colours **Pigment** and the **Petal** UV
layer. Apply modifiers before export. The exporter reads the triangulated
base mesh in world coordinates and expects one UV pair per vertex.

The game uses the same flower size, colour variation and wind as the
smaller blossom mesh. It reads the second UV coordinate from the petal
base to the cleft. Negative values mark the centre and underside of the
flower, where the petal veins should disappear.

## Exporting edits

Save the scene first. From the repository root this command replaces
`src/game/three/real/hana.json` with a single indexed flower mesh.

```sh
blender --background --factory-startup --threads 2 --disable-autoexec art/hana/Hana.blend \
  --python-exit-code 1 --python-expr \
  'import bpy,runpy; runpy.run_path("art/hana/model.py")["export"](bpy.context.scene)'
```

## Rebuilding the scene

Back up any hand edits before running this command. It replaces both
the Blender scene and the exported data. A copy of the script is also
embedded in the Blender file.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 \
  --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' \
  --python art/hana/model.py
```
