# Hotaru · そば処 蛍

Start a Midnight Circuit practice race in Real mode. At the end of the inn on the left side of the starting grid, look for the two paper lanterns and the indigo そば curtain. A little farther along, a tea room now projects from the end wall of a timber shop on the right. These are original designs for the game's 1986 setting.

## Scene and mesh

Open **Hotaru.blend**. Camera 01 faces the shop from the square. Cameras 02 and 03 show the kitchen and the red lantern. The five editable meshes separate the joinery, kitchen, split curtain, lanterns and stools. The lantern and curtain lettering uses original stroke paths wrapped onto the curved paper and folded cloth.

The game uses one indexed, meshopt-compressed model with 11,482 triangles. The local origin is on the ground at the back of the counter. Blender +Y faces the square and becomes local −Z in the game. The placement turns the counter onto the end wall and keeps the stools in the gap beneath the projecting windows.

The exporter bakes ambient occlusion into linear vertex colour. The _finish attribute carries metalness, roughness and emission. The _surface attribute stores the light reaching each vertex from the kitchen, the lanterns and the square. Rays test occlusion against the actual woodwork, shelves and fittings. Self-lit paper receives no second bake. The [runtime material](../../src/game/three/period-city/hotaru.ts) applies the light before display conversion. The game retains the original wall if the mesh cannot load.

## Rebuild

Use an empty Blender 5.3 session. Save manual edits separately before rebuilding, since the script writes both Hotaru.blend and public/assets/models/hotaru/hotaru.glb. In Blender MCP, use `execute_blender_code` with your local project path.

```python
from pathlib import Path
import runpy
root = Path('/absolute/path/to/sora-cars')
runpy.run_path(str(root / 'art/hotaru/build.py'), run_name='__main__')
```

For a command-line build and placement checks, run these commands from the checkout.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/hotaru/build.py
node_modules/.bin/tsx --test tests/real-picture-{hotaru,engawa,wayside}.test.ts
```
