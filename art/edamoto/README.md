# 枝元 · Edamoto

Open `Edamoto.blend` in Blender 5.3. The scene opens on the inspection camera. Select **枝元 · Acer** in the Outliner, switch to Edit Mode and enable overlays to see the 356-vertex cage. The trunk and leader share a sweep. Three faces in the trunk wall give way to an eight-sided lateral. Two area lights and a simple brown material make it easier to check the subdivision surface. The game supplies its own bark textures and lighting.

This file was built through Blender MCP in a separate factory scene. A copy of `model.py` is embedded for reference. To adjust the game profile, move the cage vertices in Edit Mode, keeping their order and the `rim`, `shoulder` and `arm` indices intact. Save the scene. From the repository root, export the measurements with

```sh
blender --background --factory-startup --threads 2 --disable-autoexec art/edamoto/Edamoto.blend \
  --python-exit-code 1 --python-expr 'import bpy,runpy; runpy.run_path("art/edamoto/model.py")["sample"](bpy.context.scene)'
node_modules/.bin/tsx --test --test-concurrency=1 tests/real-picture-{edamoto,miki,nature-trees,nikko-blossom}.test.ts
```

The exporter records four stations on the main bend and eight positions on the shoulder in `src/game/three/real/edamoto.json`. The game fits these to the tree's skeleton. The near broadleaf trunk runs into its leading limb without an open rim. Where a lateral fits, a two- or three-quad opening receives the first loops of the branch. The boundary has coincident positions, shared lighting frames and two grain coordinates. The shader carries the trunk's diffuse and normal maps onto the shoulder and blends to the branch grain as the limb turns away.

The opening needs room on a single stretch of the trunk. Thin twigs, congested forks, steeply rising arms and trees with widely spaced sections can retain intersecting stems. Medium and distant models keep their existing geometry. The Blender study shows the shape of one fork. Use the rendered game to judge bark, shading and the variety of grown trees.
