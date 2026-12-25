# Evening service · 昭和六十一年

Open **Evening service.blend** in Blender 5.3. The active camera faces the café and taxi. Six cameras cover the street, the cab, the café, a lantern, the utility pole and the hatch trim. Select a camera in the Outliner and press Ctrl + Numpad 0 to look through it. F12 renders with Cycles.

The first five numbered collections hold 27 editable meshes. The sixth is a display street with a damp road, kerb, neighbouring windows, lights, a stand for the hatch parts and camera positions. Only the first five collections are exported. The designs and shop names are original interpretations of 1986 Japan.

## In the game

Select Real in the picture settings. The following are good places to inspect the models.

| Asset | Where to look |
| --- | --- |
| Akane coffee house | At the start of Sakura Pass on the left, and about 142 m into Midnight Circuit on the right. Look for 喫茶 and the red scalloped awning. |
| Hokuto taxi | The ranks on the first straight in Nikkō. Look for the roof sign, fender mirrors and two-tone doors. The lower colour follows the local fleet. |
| Twin street lanterns | The spa streets of Hakone and Nikkō. The game hangs animated cloth pennants below the lanterns. |
| Concrete power pole | Transformer sites on town streets. The existing suspended lines, local road heading and kerb determine each placement. |
| TENKU 86 rear trim | Behind the stock hatchback. A custom spoiler takes the place of the moulded blade. The trim detaches with its panel. |

The five GLBs live in `public/assets/models/showa`. Each file shares a single indexed mesh across its instances. The taxi loader separates glass from bodywork. The mesh carries linear vertex colour with baked occlusion and a per-vertex `_finish` attribute for metalness, roughness and emission. Negative values in the first two channels mark paint regions. On the taxi two negative values mark glass.

## Rebuilding

From the repository root, a full rebuild writes the five GLBs and replaces the Blender scene. Save hand edits separately before rebuilding. The scripts use the Blender glTF exporter with Meshopt compression enabled.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/showa/avenue.py
```

For Blender MCP, start in an empty scene and pass the following to `execute_blender_code` with the checkout path set.

```python
import runpy
from pathlib import Path
root = Path('/absolute/path/to/sora-cars')
runpy.run_path(str(root / 'art/showa/avenue.py'), run_name='__main__')
```

To export one hand-edited model from the open scene, keep the display translation of its collection unchanged. Use the same root and run the following in Blender.

```python
import bpy
kit = runpy.run_path(str(root / 'art/showa/avenue.py'))
name = 'shop'
label, shift = kit['MODELS'][name]
kit['bake'](name, bpy.context.scene.collection.children[label], shift, kit['DEST'])
```

All dimensions are in metres. In Blender the shop faces +Y, the cab points along +X and the coupling plane of the rear trim is relative to the car origin. The exporter converts to the game's Y-up axes.

## Checks

```sh
node_modules/.bin/tsx --test tests/real-picture-{showa-street,kissaten,cars-taxi,cars-hatch,wayside}.test.ts
```
