# Shichipo · SORA club pins

[Shichipo.blend](Shichipo.blend) shows two original badges at actual size, facing Blender −Y. The larger one sits on the coupe’s hatch. The smaller one bridges the two grille slats. The seven editable hardware pieces include turned double lips, dark weather seals, a pressed carrier and two spring clips. The other four pieces reproduce the [SORA mark](../../src/game/three/sora-emblem.ts) in enamel for studio inspection.

The [game export](../../public/assets/models/shichipo/badge.glb) contains the hardware only. The original decal pass supplies the red field and white emblem on both ends of the car. The measured hatch surface falls approximately 0.9–3.5 mm behind the projection plane around the circumference of the pin. The recessed inner wall seats the lip against that curve. The front carrier reaches the grille about 16 mm behind the emblem.

## Rebuild

Use an empty Blender 5.3 scene. Save hand edits separately first. Pass the following through Blender MCP with the local checkout path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/shichipo/build.py', run_name='__main__')
```

The [generator](build.py) uses the shared [modelling tools](../roads/coachworks.py) and [vertex bake](../bake.py). It writes the editable scene and the two mounts in one compressed GLB. The export temporarily increases the meshopt filter precision to protect the fine clearance around the printed artwork. To rebuild without the UI and test the result, run from the repository root.

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  -P art/shichipo/build.py
node_modules/.bin/tsx --test tests/real-picture-cars-shichipo.test.ts
```

## Integration

The [loader](../../src/game/three/real/car-shichipo.ts) separates the two mounts, positions each in the original decal frame and merges it into the corresponding trim batch. One download adds 3,564 triangles to a factory coupe in Real mode and no extra draws. The mounts follow the existing bumper and hatch panels during damage. A rally bar replaces the grille trim and a custom spoiler replaces the stock hatch trim. Missing parts retain the original markings.
