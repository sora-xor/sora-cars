# 山吹 · Yamabuki

This is an original interpretation of a family yuba shop in 1986 Nikkō. The name, premises and lettering are fictional. In Real graphics on local Arcade Sakura Pass, look left about 101 m from the start, just past the station.

Open **Yamabuki.blend** in Blender 5.3. The street is +Y, the sill is at zero, and all dimensions are in metres. The two cameras show the full elevation and the entrance. The eleven model parts include hand-drawn kanji, noren, the serving counter, the kitchen gable and the balcony. The Studio collection stays out of the game export. In the game, the existing tofu shop and dining room paintings sit behind the open bays.

Run this through Blender MCP in an empty Blender scene, with the project path set. It replaces this study's Blender file and its single game asset. Keep any hand edits in a separate file.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/yuba/build.py', run_name='__main__')
```

For an isolated background build from the project directory, use the following command.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/yuba/build.py
```

The shared baker writes vertex ambient occlusion, paint and finish to `public/assets/models/roads/yuba.glb`. Run `node_modules/.bin/tsx --test tests/real-picture-wayside.test.ts` to check placement, dimensions, spectator clearance and the inset rooms.
