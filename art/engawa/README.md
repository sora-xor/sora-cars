# Engawa · 湯本の窓辺

Open **Engawa.blend** to inspect the window seats above the Hakone-Yumoto station square. Camera 01 looks across both bays. Cameras 02 and 03 isolate the camellia and the tea service. The studio cameras and lights stay in Blender.

In Real mode, start a Midnight Circuit practice race. On the left side of the street, the exposed end of the inn faces the grid. Look for a pendant over a teapot on the lower floor and a vase beside a paper lamp diagonally above it. Selected street-facing rooms at inns along Midnight Circuit and Sakura Pass use the same meshes.

| Collection | Export | Triangles |
| --- | --- | ---: |
| 01 · 月見の間 | tsukimi.glb | 4,122 |
| 02 · 椿の間 | tsubaki.glb | 3,308 |

Each 2.45 m bay faces Blender +Y, with the origin at the centre of the rear sill. In game the street lies along local −Z and +Y is up. The exporter subtracts the gallery layout offset and bakes ambient occlusion into vertex paint. The three finish channels store metalness, roughness and emission. Each room uses one instanced mesh per scenery chunk. If an export is missing or a bay is too narrow, the original illustrated window stays in place.

If you move a shade in [room.py](room.py), adjust the matching local bulb position in [engawa.ts](../../src/game/three/period-city/engawa.ts). The street shader uses that point for falloff on the woodwork and paper screens.

## Rebuild

Use a new empty Blender scene. Save manual edits elsewhere first as the build replaces Engawa.blend and both files in public/assets/models/engawa. With Blender MCP, run this through `execute_blender_code` using your local checkout path.

```python
from pathlib import Path
import runpy
root = Path('/absolute/path/to/sora-cars')
runpy.run_path(str(root / 'art/engawa/build.py'), run_name='__main__')
```

The equivalent commands from the project root build the scene and check the exported meshes and their placements.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/engawa/build.py
node_modules/.bin/tsx --test tests/real-picture-{engawa,yumoto-supper}.test.ts
```
