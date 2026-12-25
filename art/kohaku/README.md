# Kohaku • rear combination lamps

[Kohaku.blend](Kohaku.blend) contains 44 editable pieces for the detailed coupe’s two rear lights. Each assembly has two red bulb openings, a clear reversing window, a wraparound amber corner, eight banks of cut reflector and lens facets, and three recessed fasteners. The geometry follows measurements on the original car. Blender contains the new inserts alone, so the open windows are intentional.

The [generator](build.py) works in millimetres. Blender +Y points toward the tail and +Z points up. The source materials use the same linear colour, metalness, roughness and emission weights in the viewport properties and the Cycles Principled BSDF. The game varies the returned light with the driving conditions.

## Rebuild

Run this in an empty Blender 5.3 scene via Blender MCP. Substitute the local checkout path and save any manual edits separately first.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/kohaku/build.py', run_name='__main__')
```

The script writes the Blender project and [inserts.glb](../../public/assets/models/kohaku/inserts.glb), using the shared [Motor mesh helpers](../motor/build.py) and [vertex bake](../bake.py). For a background rebuild and test from the repository root, run

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  -P art/kohaku/build.py
node_modules/.bin/tsx --test tests/real-picture-cars-kohaku.test.ts
```

## Fit in the game

The 2,324 triangles export around a local origin 2 m behind the car centre to retain the small depth differences in the moulding. [The loader](../../src/game/three/real/car-kohaku.ts) restores the offset and joins the inserts to the fixed Motor lamp surround. Clear and smoked builds share their respective combined buffers. The inserts add no draw calls. The original lights still provide the active filaments, brake response and wet-road reflections. In Real mode the shared rear and indicator cover material writes depth at the glass. This keeps the bulb images continuous across reflector walls at oblique viewing angles. If the optional download fails, the original surrounds stay in place.
