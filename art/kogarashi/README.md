# 銀河・明星 · Kogarashi

Ginga and Myōjō are fictional pachinko halls for the 1986 street scenes. Look for the Shōwa 61 promotion and SORA Motor Club plate in Kanda near the end of the Tokyo lap. The house name changes with the direction the building faces.

## Working in Blender

Open [Kogarashi.blend](Kogarashi.blend). The 銀河 collection holds the vestibule, marquee, bronze sashes and two machine banks. The two cameras, lighting, surrounding cladding and pavement belong to the studio. The game supplies its own street and lighting.

[The model](hall.py) uses metres, with the origin on the ground at the centre of the building line. Positive X runs left when seen from the street, positive Y points toward the road, and positive Z points up. The sliding doors are fixed in their closed pose.

The game draws one 13,612-triangle mesh per visible entrance. The first two components of `_surface` locate the print on a 2048 × 2048 sheet. The third identifies the material.

| Value | Finish |
| --- | --- |
| −1 | Bulbs driven by the street clock |
| 0 | Hardware, tile and trim |
| 1 | Acrylic house sign |
| 2 | Interior behind the doors |
| 3 | Hours, posters and club plaque |
| 4 | Mechanical pinboards |

The [empty aisle](interior.png) and [playfields](pinboards.png) are original images made with the built-in image generator. The [aisle prompt](prompt.txt) and [pinboard prompt](pinboards.txt) are included. The room beyond the doors is a flat backdrop. The two machine banks, controls, sign casing and individual bulbs are geometry. [Lettering](lettering.mjs) uses the project's supplied SORA emblem.

## Rebuilding

Run these commands in the SORA Cars checkout with the project dependencies, Chrome, Japanese fonts and WebP tools available. The first command refreshes the atlas. The second rebuilds the scene and exports the game mesh. Save hand edits separately because the script overwrites the generated files.

```sh
node art/kogarashi/lettering.mjs
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" --python art/kogarashi/build.py
node_modules/.bin/tsx --test tests/real-picture-kogarashi.test.ts tests/period-kerb-planters.test.ts
```

For Blender MCP, run the following in an empty session using the absolute path to this checkout.

```python
from pathlib import Path
import runpy
root = Path('/path/to/sora-cars')
runpy.run_path(str(root / 'art/kogarashi/build.py'), run_name='__main__')
```
