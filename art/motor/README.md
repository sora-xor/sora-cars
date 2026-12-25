# Rear fittings

[Motor.blend](Motor.blend) contains 39 editable parts in two collections. The assembly follows the game's existing coupe. The body, working combination lamps, hatch spoiler, number lettering and decals remain in their original assets.

* **plate** contains the return around the 330 × 165 mm registration face, its fasteners and seal. It sits at the coupe's rear-panel angle in the Blender viewport. It exports around the origin so the other cars can use their own plate positions.
* **tail** contains the wraparound lamp surrounds, mouldings and plate lamps in coupe coordinates. The two exported meshes share the vertex finish shader in [car-fittings.ts](../../src/game/three/real/car-fittings.ts).

The generator uses millimetres for modelling and metres for export. In Blender, +X points to the driver's left, +Y to the rear and +Z up. Start from an empty Blender MCP scene and substitute your local project path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/motor/build.py', run_name='__main__')
```

This writes the Blender file and both meshes under `public/assets/models/motor`. Keep hand-edited variants separately. To reproduce the bake in a new background process and check the lamp openings, registration field and loading behaviour, run

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/motor/build.py
node_modules/.bin/tsx --test tests/real-picture-cars-fittings.test.ts
```

