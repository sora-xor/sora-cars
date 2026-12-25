# 躑躅 · Tsutsuji

In Real mode, look up at the first inns along Sakura Pass and Midnight
Circuit. The azaleas sit on the gallery handrails, with the trailing vines
on the street side. Guests stand in open bays between the shades and dining
rooms. The game places them in the same 3D crowd as the pedestrians.

Open **Tsutsuji.blend** to inspect the planter from either side. Individual
azaleas, trailing vines and the cedar trough with its iron saddles are
separately editable. The origin is the centre of the handrail at the top
surface. The street is along Blender +Y, and Z is up. Dimensions are in
metres. The two inspection cameras and lights stay in the Blender scene.

The game uses one mesh of 3,784 triangles, with painted colours, surface
finish and baked contact shadows. The cedar boards receive the stain of the
host building. The flowers, vines, soil and bronze hardware retain their own
colours. The loader batches planters together within a street section.

## Regenerate the model

Use Blender MCP with a fresh empty Blender scene and the glTF exporter
enabled. Run the following with the local project path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/tsutsuji/build.py', run_name='__main__')
```

This replaces the source scene and `public/assets/models/tsutsuji/tsutsuji.glb`.
For repeatable changes edit `build.py` before regenerating. The focused check
`node_modules/.bin/tsx --test tests/real-picture-tsutsuji.test.ts` verifies
the decoded mesh, rail clearance, placement and dry and rainy race crowds.
