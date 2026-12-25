# Ibuki · 桜木町駅

In Real mode, take the first left bend of Harbor Run. Look to the right for the illuminated station clock. This is an interpretation of a Shōwa-era railway hall for the game's Yokohama course.

## Editing the station

Open **Ibuki.blend**. Camera 01 faces the square, 02 frames the clock and 03 looks along the canopy. The first collection has five editable meshes for the clock surround and standing seam roof, the fluted piers and lights, the high windows, the entrance ironwork and the bookstall wing. These bake together into one indexed mesh of 13,072 triangles with vertex ambient occlusion and a per-vertex finish.

The second collection gives the model context for studio renders. The game supplies its own [base hall, dial and lettering](../../src/game/three/period-city/sakuragicho.ts), shops and pavement. Keep the context collection out of the export. The hall can still render while the detail mesh downloads.

The [game material and placement](../../src/game/three/period-city/ibuki.ts) follow the station's local frame. Coordinates in `hall.py` use metres with Y up. The clock is centred at X 0 and Y 12.4. Keep the area in front of the dial clear out to a radius of 1.04 m. If you move the two long light fittings or canopy, adjust the corresponding light positions in the material.

## Rebuild with Blender MCP

Start with an empty Blender 5.3 scene. Save hand edits separately first. The builder replaces `Ibuki.blend` and `public/assets/models/ibuki/ibuki.glb`. Run the following with `execute_blender_code` after setting the checkout path.

```python
from pathlib import Path
import runpy

root = Path('/absolute/path/to/sora-cars')
runpy.run_path(str(root / 'art/ibuki/build.py'), run_name='__main__')
```

From the repository root, run `node_modules/.bin/tsx --test tests/real-picture-ibuki.test.ts` to check the export, alignment, dial clearance and course switching.
