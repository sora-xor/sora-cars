# Night shift • 湯本

Open **Night shift.blend** in Blender 5.3 for a look at the Hokuto cab and the telephone booth. Camera 01 faces the taxi stand. Cameras 02 and 03 frame the booth and front trim. The platform, canopy and lighting are for inspection in Blender. The game supplies its own station.

In Real mode, start Midnight Circuit. The two phone booths are on the right, between the benches on the covered walk. Four taxis queue at the loading island beyond the ticket hall. These are original interpretations of a late-Shōwa station scene.

| Game export | Editable parts | Triangles | Paint and lighting |
| --- | ---: | ---: | --- |
| yoru.glb | 9 | 15,406 | Ivory upper panels, dyeable lower panels, roof lantern and 空車 lamp |
| denwa.glb | 5 | 4,020 | Lit header, green phone, directory shelf and folding door |

The conversion reuses the pressings and interior from `../showa/taxi.py`. The game sets the fleet colours per instance. Both paint masks together identify glazing, so the game can draw the glass separately using the same vertices. The nose points down Blender −Y and the open side of the booth faces −Y. The station turns each booth toward the road.

## Rebuild

Work in an empty Blender session. The script replaces the blend and GLBs, so save manual edits separately first. In Blender MCP, run the following with `execute_blender_code` and the local checkout path.

```python
from pathlib import Path
import runpy
root = Path('/absolute/path/to/sora-cars')
runpy.run_path(str(root / 'art/yakou/build.py'), run_name='__main__')
```

From the checkout the equivalent command is

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/yakou/build.py
node_modules/.bin/tsx --test tests/real-picture-{yumoto-rank,cars-taxi}.test.ts
```
