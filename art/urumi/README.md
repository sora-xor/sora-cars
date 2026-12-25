# Urumi · 潤み

This Blender study fits the raised tissue at the inner corner of the eye and the wet meniscus on each lower lid to the [Suiren](../suiren/README.md) driver. The underlying face and eyes are from the [driver reference](../../public/assets/models/driver/PROVENANCE.md).

## Inspect the fit

Open [Urumi.blend](Urumi.blend) at frame 8 and scrub to contact at 13, then to the end of the return at 22. The inner folds sit against the globe. Each meniscus copies both the Close and Roll controls of the corresponding lower lid. The viewport colours separate the modeling surfaces. The game adds pigmentation, reflections and the [Ubuge](../ubuge/README.md) eyelashes.

Both eyes share one [512 × 512 linear texture](../../public/assets/models/urumi/lake.png). The two slope channels describe the relief relative to the existing globe or moving rim. The third channel stores height. The shader uses the existing eye and lid draws. An unloaded texture leaves the basic cornea and wet rim visible.

| Rows from the top | Domain in millimetres | Height scale |
|---|---|---|
| 0–383 | Inner corner from −11.7 to −5.7 across and −2.5 to 2 above the eye joint | 0.57 mm |
| 384–511 | Lower lid from −11 to 13 across and −0.48 to 0.48 above its moving edge | 0.12 mm |

The horizontal coordinate increases towards the temple on both eyes. Decode slopes as (RG − 0.5) / 0.55 and signed height as (B − 0.125) × scale / 0.84. The lower strip is shared by the eye and the lid shaders.

## Validate or rebuild

Run the checks from the project root. The Blender check verifies that the packed map matches the game file and that the moving film stays on the lower rim throughout the blink. The browser test exercises camera motion, the uncovered eye and full closure.

```sh
blender --background --factory-startup art/urumi/Urumi.blend \
  --python-exit-code 1 --python art/urumi/check.py
node_modules/.bin/tsx --test tests/real-picture-{urumi,ubuge,suiren,driver-fringe,crown,spectator-optics}.test.ts
```

To change the fit, edit [build.py](build.py) and run the command below in a fresh Blender process. It reads Suiren.blend and replaces Urumi.blend and lake.png. Keep manual edits in a separate file.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' \
  --python art/urumi/build.py
```
