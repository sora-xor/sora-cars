# 霞 · Kasumi

Open `Kasumi.blend` in Blender 5.3. Camera 01 frames the stag by the inn after rain. Cameras 02–08 show the head, hydrangeas, azaleas, entrance, bottles, postbox and nandina. The inn is adapted from the Omotedōri set. The studio arrangement brings the assets together for inspection. In the game the deer follow Nara’s park paths.

The six source collections sit near the origin. The `Street` collection 20 metres along +Y holds the cameras, lamps, pavement, backdrop and linked copies. Edit the source meshes in metres with +Z up and +Y facing out to the road. Keep the names on the deer’s twelve meshes, their `Coat` point colours and the material roles. The stance faces +X.

## Exporting edits

Save the scene. To export a collection from the Blender Python console, select its key from `nanten`, `ajisai`, `satsuki`, `kago`, `yubin` and `shika`.

```python
import bpy, runpy
kit = runpy.run_path(bpy.path.abspath('//build.py'))
kit['export']('kago')
```

The export removes the display offset and writes a single meshopt-compressed GLB to `public/assets/models/kasumi`. The street uses baked occlusion, per-surface roughness and paint, with a separate colour mask for the returnable cases. The glass and brewery marks retain their original colours. At distance, shared geometry carries the silhouette. A failed load leaves the original street fixture available.

For the sika, `rig.py` packs two joint indices and the blend weight into `_finish`. Roughness and material role go in `_surface`. The game evaluates the 23 joints in `shika-pose.ts` and shares one palette between the colour and depth passes. Changes to the rest pose need corresponding pivot changes in that file. Nara uses the course’s autumn and rain values to adjust the coat. Distant animals keep their original sprite rows and the same motion paths.

## Rebuilding from the generators

This replaces the native scene and all six GLBs. Preserve hand edits before running it from the project root.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/kasumi/build.py
node_modules/.bin/tsx --test tests/real-picture-{kasumi,mise,omote,walkers}.test.ts
```
