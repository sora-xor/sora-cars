# 桧原 · Hibara

Original roof fittings for the Hakone and Nikkō streets. The first three
collections in `Hibara.blend` are editable assemblies. The fourth holds a
studio rig with entrance, attic and street cameras. Dimensions are in metres.
Model X follows the facade, +Y faces the street and Z is up.

| Assembly | Mount | Triangles |
| --- | --- | ---: |
| `karahafu` | 3.12 m above the inn threshold, 1.66 m forward, centred on the noren | 5,348 |
| `chidori` | Pitched roof edge of a merchant house, clear of its spa sign | 5,068 |
| `raintray` | Seven-metre trough scaled to the upper cedar fascia | 1,532 |

The runtime places the assemblies in the existing Wayside batches in Real
mode. Only the marked cedar uses the house's stain. Copper, ceramic, silk,
plaster and brass use their baked finishes. The curved dormer replaces the
old procedural cross gable only when its model has loaded successfully.

## Rebuild

Use Blender 5.3 with the bundled glTF exporter in a fresh **empty** scene.
From the Blender MCP execute-code tool run the following with an absolute path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/hibara/build.py', run_name='__main__')
```

The script builds each assembly at its mounting point, bakes contact shadows
and materials via `art/bake.py`, and writes three single-primitive Meshopt GLBs
in `public/assets/models/hibara/`. It offsets the source objects for inspection
only after baking. Rebuilding overwrites those exports and `Hibara.blend`.
Edit `forms.py` to keep changes reproducible.

Run `node_modules/.bin/tsx --test tests/real-picture-hibara.test.ts` to
check the decoded geometry, clearances, appearance in the near street,
Pixel isolation and rooftop sign exclusions.
