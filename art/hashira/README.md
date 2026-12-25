# 柱 · Hashira

In Real mode on Sakura Pass, look right across the station entrance towards
the small two-storey house. Its end faces the approach at 85 metres. The
upper rooms wrap around the corner. On Midnight Circuit, look for the
same joinery on the open sides of shops beyond the first restaurant.

The three fittings in **Hashira.blend** are in metres. Positive Y faces
out of the building, and Z points up. Each component remains editable.
The studio cameras isolate the gable and sash and show the whole corner
assembly in elevation.

| Model | Mounting point | Triangles |
| --- | --- | ---: |
| `hafu` | Midpoint of the gable at the height of the two lowered eaves | 4,877 |
| `hisashi` | Wall behind the upper pent roof, centred on the gallery | 3,549 |
| `tsumado` | Centre of the sill, with the room behind the inner track | 1,028 |

The gable extends from one tile edge to the other. It includes exposed
beam ends, a recessed attic grille, carved pendant and a rolled tile ridge
stop. Its span and rise follow the game roof, including the overhang and
the setback on the shop roofs. The pent eave has separate rafters, warm
soffit boards and half-round caps. The sliding screens have two tracks
and an open fanlight so the existing painted rooms remain visible.

The game batches each fitting through Wayside. The boards match the
building's wood stain. Clay, plaster, copper and brass keep their own
finishes. Only exposed first-row sites on the two resort streets take
these fittings. Missing meshes leave the original roof and room surfaces.

The open half rounds, beveled lips and three-comma crests share their
profiles with the other street roofs through `art/kawara.py`.

## Rebuild

Use a fresh empty Blender scene with the glTF exporter enabled. Run this
through Blender MCP with the local absolute project path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/hashira/build.py', run_name='__main__')
```

Regeneration replaces the source scene and all three models in
`public/assets/models/hashira/`. Save manual edits separately and use
`fittings.py` for reproducible geometry changes. The command
`node_modules/.bin/tsx --test tests/real-picture-hashira.test.ts`
checks decoded triangles, sight lines, fit to the actual roof profiles,
clearance on both sides of the street and the Pixel fallback.
