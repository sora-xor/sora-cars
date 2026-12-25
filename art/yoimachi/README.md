# 宵町 · Yoimachi

These fittings hang from balcony rails, lintels and timber piers in
the Real picture on the Nikkō and Hakone approaches. They follow the lot
dimensions and tenant name. A shop whose name has no enamel model keeps
its printed hanging sign.

| Model | Origin | Triangles |
| --- | --- | ---: |
| yumakado | Midpoint of the head of the carved lintel | 4,313 |
| aonami | Centre of the bamboo curtain rail | 1,716 |
| sushikan | Centre bottom of the 寿司 diffuser | 2,060 |
| yukanban | Centre bottom of the 喫茶 diffuser | 2,796 |

Blender +Y faces the street. Dimensions are in metres. In the exported
coordinates the three paper bodies sit 449 mm below the head and 72 mm
forward on 790 mm centres. The cream and vermilion shades carry plum
blossom crests on the front and on both approaches. The middle cotton
panel extends 63 mm below the two outer panels. The lightboxes use an
opal face at 91 mm on each side with 16 mm raised lettering. The lighting
in `period-city/yoimachi-light.ts` follows these measurements.

The projecting cases have a long steel arm with a braced plate at
x = 804 mm. Aim local +X into the pier on either side of the street.
The two faces already have separate lettering. The 0.84 horizontal
scale puts the sign centre 675 mm out from the wall. Shorter hangers
clear the timber fascia in Nikkō and the low café awning in Hakone.

Run this in an empty Blender scene via Blender MCP with the local
project path and glTF exporter enabled.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/yoimachi/build.py', run_name='__main__')
```

The build uses the fittings tools in `art/amadare`, saves four mesh
collections and the studio cameras in `art/yoimachi/Yoimachi.blend`, and
writes the GLBs to `public/assets/models/yoimachi`. The included sign
outlines in `letters.json` come from the game's Noto Sans JP at weight
835. Rebuild them separately with `python3 art/yoimachi/letters.py`
in an environment with fontTools.

Run `node_modules/.bin/tsx --test tests/real-picture-yoimachi.test.ts`
to check the GLBs, front and back sign faces, mounting points, road
clearance and Pixel fallback.
