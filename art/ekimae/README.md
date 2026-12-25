# 杉の宿 · Sugi no Yado

A fictional four-storey ryokan overlooking the station square in 1986 Nikkō. In Real graphics on local Arcade Sakura Pass, look right as you approach the 日光駅 sign. The inn occupies the existing second-row parcel at 86.46 m. Its entrance faces the drive beneath a pair of gables. The three-cedar crest repeats on the plaster and timber trusses, indigo noren and lanterns.

Open **Sugi-no-Yado.blend** in Blender 5.3. The origin is at grade at the centre of the lot. The square lies towards positive Y and Route 119 towards positive X. All dimensions are in metres. The Studio collection holds the lights, paving and three cameras and stays out of the export.

The smaller **Miyage.blend** occupies the opposite corner at 43.6 m. Route 119 is towards positive Y and the square towards positive X. Painted sweets and souvenir shop interiors from the game sit behind the counters, where the Blender model leaves the walls bare. The kokeshi dolls, wrapped sweets, striped awnings and おみやげ lettering are mesh details.

In a fresh, empty scene, run this through Blender MCP after replacing the project path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/ekimae/build.py', run_name='__main__')
```

For a headless build from the project directory, run the following command.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/ekimae/build.py
```

Both commands regenerate the inn and `public/assets/models/roads/ekimae.glb`. For the souvenir shop, start with a new empty scene and use `miyage.py` in place of `build.py`. It writes `Miyage.blend` and `public/assets/models/roads/miyage.glb`. Save hand edits separately. The shared baker stores ambient occlusion in the vertex paint and metalness, roughness and emission in `_finish`.

Run `node_modules/.bin/tsx --test tests/real-picture-ekimae.test.ts tests/real-picture-wayside.test.ts tests/period-nikko-stations.test.ts` to check the transformed mesh against the original parcel, the procedural fallback, and the station drives.
