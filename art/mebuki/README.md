# 芽吹き · Mebuki

Open **Mebuki.blend** in Blender 5.3. The two studies share a camera for inspection. The game uses local coordinates and applies the size, angle, and colour of each shoot when the tree enters the close view.

- **01 · Leaf node** follows local Y. The flared base sinks into its parent and a second, smaller ring forms just before the tip. The same form also supports the flowers at a smaller scale.
- **02 · Yamazakura** opens towards local Z. Five overlapping petals with notched tips surround the base and fifteen individual stamens. In the game, each flower grows from its own stalk. The leaf shape comes from the cherry specimen in the adjacent Ha scene.

Keep the mesh identifiers in the `study` custom properties, and retain the point colour layer `Albedo`. The local Y length of the node is one unit. For each flower the stalk ends at the origin. The export uses the evaluated triangle list of each base mesh, so apply any changes from modifiers before exporting.

## Export edited meshes

Save the scene, then run from the game root. This writes `src/game/three/real/mebuki.json`.

```sh
blender --background --factory-startup --threads 2 --disable-autoexec art/mebuki/Mebuki.blend \
  --python-exit-code 1 --python-expr \
  'import bpy,runpy; runpy.run_path("art/mebuki/model.py")["export"](bpy.context.scene)'
```

## Rebuild from the script

The following command replaces the Blender study and sampled game data. Save a separate copy of any hand edits first.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 \
  --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' \
  --python art/mebuki/model.py
```
