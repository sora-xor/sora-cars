# Mikage · 海運会館

In Real mode, follow Harbor Run from the station to the canal. The shipping hall stands on the right about 327 m into the course. Its granite entrance and bronze lamps are a fictional interpretation of a Yokohama office building in 1986.

## Editing the facade

Open **Mikage.blend**. Camera 01 looks across the canal, 02 frames the colonnade and 03 shows the doorway. The six meshes in **01 • Mikage** bake together into one indexed mesh of 18,592 triangles. The export carries ambient occlusion in the vertex colours and metalness, roughness and emission in `_finish`.

The second collection supplies context for the Cycles cameras. Leave it out of the export. The game already draws the office shell, windows and roof. Those remain visible while the mesh loads.

[The model](hall.py) uses metres with Blender +Y facing the street, −X toward the canal and Z up. The origin is at the central door. Keep the fourteen bays aligned with the 41.663 m ministry frontage. The [game material and placement](../../src/game/three/period-city/mikage.ts) use Y up and −Z toward the street. If you move the entrance or gallery lamps, update their light positions in both the material and the wall lamp list.

## Rebuilding with Blender MCP

Use an empty Blender 5.3 scene. Save any hand edits separately first. The builder replaces the two collections, writes `public/assets/models/mikage/mikage.glb` and saves `art/mikage/Mikage.blend`. Set the checkout path and run this through `execute_blender_code`.

```python
from pathlib import Path
import runpy

root = Path('/absolute/path/to/sora-cars')
runpy.run_path(str(root / 'art/mikage/build.py'), run_name='__main__')
```

Run `node_modules/.bin/tsx --test tests/real-picture-mikage.test.ts` at the repository root to verify the export, both Harbor Run layouts, raised lettering, nearby shop signs and course switching.
