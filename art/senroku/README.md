# After rain • 昭和六十一年

Open **After rain.blend** to inspect the three game models. The first three collections contain 16 editable meshes. Camera 01 frames the workshop. Cameras 02–04 show the hot spring sign, the inn sign and the bumper in detail. The fourth collection holds the cameras and display fixtures. It stays out of the game exports.

| Asset | Triangles | In the game |
| --- | ---: | --- |
| onsen.glb | 3,296 | Rooftop 温泉 signs along the Hakone spa streets, starting above the shops at the grid |
| ryokan.glb | 4,232 | Double-sided 旅館 signs above the verandas in Hakone and Nikkō |
| valance.glb | 2,820 | Stock TENKU rear moulding, ruby reflectors, tow eye, silencer clamp and rolled tailpipe |

These are original interpretations of Shōwa-era street furniture and car fittings. The sign tubes follow hand-drawn strokes on both faces. The lights, finish, paint masks and occlusion are baked into a single indexed mesh per model. The game supplies the local light level and enamel colour. The bumper shares the stock outlet draw and follows its damage state. A custom exhaust or lower paint scheme keeps its own trim.

## Rebuild

The scripts target Blender 5.3 with its glTF exporter enabled. Run from the repository root in a fresh Blender process. This regenerates the blend file and writes three compressed models under `public/assets/models/senroku`. Save manual edits separately first.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/senroku/build.py
```

For Blender MCP start in a clean empty scene and run this through `execute_blender_code`, setting the checkout path.

```python
import runpy
from pathlib import Path
root = Path('/absolute/path/to/sora-cars')
runpy.run_path(str(root / 'art/senroku/build.py'), run_name='__main__')
```

The scene uses metres. In Blender the signs face ±X, the mounting wall is at Y = 0 and positive Y runs out over the pavement. The coupe points along negative Y. The script exports the bumper before turning it towards the workshop camera. Keep the display jig out of car-space exports.

## Verification

```sh
node_modules/.bin/tsx --test tests/real-picture-{spa-signs,cars-valance,cars-enamel,yumoto-supper,arcade-vistas}.test.ts
```
