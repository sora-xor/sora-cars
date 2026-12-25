# Komachi wheels

[Komachi.blend](Komachi.blend) is the editable wheel assembly for the detailed coupe in the Real picture. Its two collections export separately so a garage build can keep its chosen rim.

- **radial** carries a 195/60 R15 section, three rain channels, staggered shoulder blocks, mould ribs, a raised SORA wordmark and roundel, sizing, service lettering and bars.
- **alloy** contains the turned 15 × 6J barrel, eight cast spokes, four nuts on a 114.3 mm bolt circle, a 63 mm SORA enamel medallion with a raised white inlay and silver bezel, valve and dark backing behind the brake.

Blender models the outboard face toward +X around a horizontal axle at the origin. Dimensions in the script are millimetres. The meshes export in metres with Y up. [The loader](../../src/game/three/real/car-wheels.ts) fits both meshes to the existing 309.45 mm axle height, scaling the nominal 307.5 mm radius by about 0.6%. The other side turns through 180° around vertical to keep the lettering readable. The brake discs, calipers and steering pivots come from the existing coupe.

## Rebuild

In Blender MCP, run the following in a new empty scene with your checkout path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/komachi/build.py', run_name='__main__')
```

To reproduce the bake in a separate Blender process and run the fit checks from the repository root, use

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/komachi/build.py
node_modules/.bin/tsx --test tests/real-picture-cars-wheels.test.ts
```

The generator overwrites the editable file and both compressed meshes under `public/assets/models/komachi/`. Save hand-edited variants separately. The meshes use the wheel finish shader and share their geometry across the fleet.
