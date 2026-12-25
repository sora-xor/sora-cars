# Akari front fittings

[Akari.blend](Akari.blend) contains 86 editable pieces for the detailed coupe. The raised headlamps have rolled metal retaining rings, dark rubber seats, recessed screw sockets and folded sills. The bumper carries indicator surrounds, upper grille strips and two cooling ducts. Each duct has three louvres, two supports and a recessed radiator with 22 fins.

The openings follow the in-game car measured with rays from the front. The original model supplies the working lights, bonnet, lamp lids, badge and bumper. The Blender scene contains only the new fittings.

## Build

Run this in an empty Blender 5.3 scene through Blender MCP, substituting the local checkout path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/akari/build.py', run_name='__main__')
```

The script writes `Akari.blend` and [nose.glb](../../public/assets/models/akari/nose.glb). Save hand edits separately before rebuilding. The script uses the mesh helpers from [Motor](../motor/build.py) and the common [vertex bake](../bake.py). Dimensions in the script are millimetres in car coordinates. In Blender, +Y points to the tail and +Z is up. The GLB uses metres, +Z forward and +Y up.

For a background rebuild and the geometry checks, run

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  -P art/akari/build.py
node_modules/.bin/tsx --test tests/real-picture-cars-nose.test.ts
```

## Fit and damage

The [Real renderer](../../src/game/three/real/car-nose.ts) shares the 3,856 triangles across the fleet in one draw per car. It retains the original trim when the file is missing. The rally light bar replaces the upper bumper trim. Fog lamps sit ahead of the lower ducts. The headlamp glass remains open for the garage’s white and yellow bulbs.

Keep the duct below 380 mm, the upper grille and indicators between 380 and 550 mm, and each raised lamp above 550 mm. The renderer uses these gaps to separate the bumper and each pop-up when a panel comes off.
