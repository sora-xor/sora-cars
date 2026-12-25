# Wayside · Seven roads in 1986

Open **Wayside.blend** in Blender 5.3. The 12 asset collections contain 97 editable meshes. The Studio collection holds the display street, lighting and 14 cameras. Select a numbered camera in the Outliner and press Ctrl + Numpad 0 to use it. The display is a study of period architecture and everyday objects from several towns. The in-game placements follow each town’s own street plan.

## Where to look

Distances are measured along the drive from its start. The nearest viable lot can vary slightly with the road and terrain. Select **Real** graphics. Hakone and Nikkō use the local Arcade roads.

| Route | Suggested location |
| --- | --- |
| Tokyo | Electronics shop at 118 m, noodle cart at 1,134 m and a second audio shop near 6,614 m |
| Kyoto | Timber tea house at 2,702 m, purification pavilion at 5,776 m and a plaster storehouse at 7,427 m |
| Nara | Newsstand at 576 m, payphone and vending machines at 641 m, bell pavilion at 2,098 m |
| Aizu-Wakamatsu | Lacquer workshop at 364 m and covered bus stop at 659 m |
| Irohazaka | Coach at the foot of the climb, exposed andesite around 310 m and a roadside Jizō near 1,064 m |
| Hakone | Lanterns in the opening inn district and a noodle cart near 4,554 m |
| Nikkō | Newsstand near the station, a coach near 2,654 m and a water basin near 3,035 m |

## Build and export

A full rebuild replaces Wayside.blend and all 12 files in public/assets/models/roads. Save hand edits separately before running the generators. With Blender MCP connected to an empty scene, send the following to `execute_blender_code` with the project path set.

```python
from pathlib import Path
import runpy
project = Path('/absolute/path/to/sora-cars')
runpy.run_path(str(project / 'art/roads/build.py'), run_name='__main__')
```

For a background build from the project directory, use Blender 5.3 with its glTF exporter enabled.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/roads/build.py
```

To export a hand-edited collection from the open scene, keep its display translation unchanged. This example updates only the tea house GLB.

```python
import bpy, runpy
from pathlib import Path
project = Path('/absolute/path/to/sora-cars')
kit = runpy.run_path(str(project / 'art/roads/build.py'))
name = 'machiya'
label, shift = kit['MODELS'][name]
kit['bake'](name, bpy.context.scene.collection.children[label], shift, kit['DEST'])
```

Dimensions are in metres. The street faces positive Y in Blender and negative Z in the game. The three buildings have their origin at the front threshold. The other props stand around their ground centre. The coach faces positive X. Baked linear vertex colours carry ambient occlusion. Absolute values in `_finish` give metalness, roughness and emission. Negative metalness selects enamel for the coach livery and negative roughness selects dyed cloth. The andesite maps from public/assets/r26/nature are packed into the Blender scene. The game shares those maps with the terrain.

The city loads only the assets used by the active route. Each streamed chunk owns its instance buffers. The course owns geometry and materials. The older procedural fronts remain available during loading and when individual downloads fail.

Run `node_modules/.bin/tsx --test tests/real-picture-wayside.test.ts tests/real-picture-harbour.test.ts` to check route selection, clearances, compressed geometry, shared materials and disposal.
