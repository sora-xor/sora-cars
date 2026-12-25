# 組子 · Kumiko

At the Nikkō station crossing, look through the roofed gate under the
cherry tree. Its posts line up with the 1.4 m opening in the garden wall
and the sliding doors beyond. The potter's shelf faces the road just
beside the entrance. The four meshes share the baked surface and stain
conventions of the adjoining Hashira galleries.

| Mesh | Mounting point | Triangles |
| --- | --- | ---: |
| yakuimon | Centre of the path at the foot of the granite piers | 4,923 |
| itabei | One repeat of the fence, aligned with the gate's ground level | 452 |
| shoin | Centre of the sliding door at the sill | 1,884 |
| chatansu | Centre of the lower shelf at the window sill | 2,166 |

Dimensions are in metres. Blender +Y faces the street and Z points up.
The four collections in **Kumiko.blend** hold the editable joinery,
stonework, hardware, pottery and tile courses. The studio cameras show
the entrance, the display and the whole assembly.

On Sakura Pass and Midnight Circuit, wide courts support the full roof.
Smaller yards keep their stone gate lights. Narrower houses use Ajiro's
round window in place of the shelf. Some tea, lacquer and crafts shops
take a shelf fitted between the jambs of their street display. The open
middle of the doors and the spaces between the shelves reveal the rooms
behind them. All four assets use the Real picture's shared instanced meshes.

The open half rounds, beveled lips and three-comma crests share their
profiles with the other street roofs through `art/kawara.py`.

## Rebuild

Open an empty Blender scene with glTF export enabled. Run this through
Blender MCP with the project's absolute path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/kumiko/build.py', run_name='__main__')
```

Edit `fittings.py` to change the source geometry. The builder imports the
joinery tools from `art/hashira/fittings.py` and bakes contact shading,
finish and emission through `art/bake.py`. It replaces the four GLBs in
`public/assets/models/kumiko/` and the source scene. Save manual edits
separately before rebuilding.

Run `node_modules/.bin/tsx --test tests/real-picture-kumiko.test.ts` to
check the decoded meshes, gate clearance, parking, display mounting,
missing asset fallbacks and Pixel picture.
