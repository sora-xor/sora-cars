# Shigure · 中継飛行船

Look up from the Yokohama starting grid in Real mode. The cream envelope belongs to an original 1986 race broadcast airship. Its keel carries a glazed cabin, a suspended camera and two three-blade pusher propellers. The navigation lights and cabin windows run independently of the searchlights on the quay.

## Working file

Open **Shigure.blend**. Camera 01 frames the whole ship, 02 the tail and 03 the equipment under the envelope. The first collection separates the envelope, mooring fittings, control surfaces, cabin and engines. The studio collection adds the cameras, lights and two projected prints. The embedded print is a copy of the game's SORA artwork on a transparent background.

The [game material](../../src/game/three/real/shigure.ts) wraps the live broadcast transfer around both flanks of the hull. The tips lie at about −31.45 m and +31.70 m along X. Blender Z becomes Y in the game. Propeller hubs are at −8.66 m on that vertical axis, 3.24 m either side of the centreline. Keep the shader pivots aligned if the nacelles move.

The flight collection bakes to one indexed draw with 8,500 triangles and ambient occlusion in vertex colour. The signs of the first two components of the `_finish` attribute identify the silk and moving blades respectively. Its third component carries emission, including separate values for the red beacon and white strobe. The procedural airship stays visible during loading or if the download fails.

## Rebuild with Blender MCP

Use an empty Blender 5.3 scene. Keep any hand edits in a separate file. Running the builder replaces Shigure.blend and public/assets/models/shigure/shigure.glb. Pass the following code to `execute_blender_code` with the path to your checkout.

```python
from pathlib import Path
import runpy

root = Path('/absolute/path/to/sora-cars')
runpy.run_path(str(root / 'art/shigure/build.py'), run_name='__main__')
```

Run `node_modules/.bin/tsx --test tests/real-picture-shigure.test.ts` to check the exported parts and course transitions.
