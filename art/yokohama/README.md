# Yokohama, 1986 · Night shift

Open **Night Shift.blend** in Blender 5.3. The first six collections are the editable models. The Studio collection contains the presentation pier, the lights, seven cameras and two linked loads. Select a camera in the Outliner and press Ctrl + Numpad 0 to frame that view. The numbered cameras include the full quay, the locomotive, the carrier, the bow, the rail loads, the bridge and the truck.

These original designs interpret the period. The placement of the exhibits in the Blender studio differs from their locations on the course.

## Rebuild

Save any hand edits under a separate name. Regeneration replaces the blend and all six GLBs. With Blender MCP connected to an empty scene, pass this script to `execute_blender_code` after setting the absolute checkout path.

```python
from pathlib import Path
import runpy
root = Path('/absolute/path/to/sora-cars')
runpy.run_path(str(root / 'art/yokohama/build.py'), run_name='__main__')
```

The same scripts also run in Blender's background mode from the project root.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/yokohama/build.py
```

## Placement

Model in metres. The vehicle nose and ship bow point along +X. Blender exports Z up to glTF Y up. Local Blender +Y is the ship's shoreward side. The group translations in `build.py` are removed at export.

| Model | Local origin and fitting points |
| --- | --- |
| Shiokaze Maru | Mean waterline, midway between the bow and stern |
| D58 | Railhead height, 1.067 m between rail centres |
| Flat wagon | Railhead height, load centres at X ±3.075 m and Z 1.125 m |
| KAI box | Bottom centre of a 20 ft box, 2.59 m stacking pitch |
| K-26 | Tyre contact plane, suspended load included |
| 18-26 | Tyre contact plane, load centre at X −1.21 m and Z 1.36 m |

The exporter evaluates each assembly, ray casts short-range occlusion and writes one mesh per model under `public/assets/models/yokohama`. The GLBs use EXT_meshopt_compression. Linear vertex paint includes ambient occlusion. The custom `_FINISH` attribute carries metalness, roughness and emission. Negative metalness identifies repaintable enamel. The renderer uses the magnitude for shading.

The Real version of Harbour Run places the meshes in `src/game/three/period-city/harbour.ts`. The yard lights, siding and moorings are part of the normal city chunks. The course streams the models in groups by station. The original alignment and other graphics modes keep their existing scenery.

Run `node_modules/.bin/tsx --test tests/real-picture-harbour.test.ts` to check the compressed assets, load and release paths, rail height, gate clearance and road clearance.
