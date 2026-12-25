# 小春 · Koharu

Three roadside shop fittings in Real mode on Sakura Pass and Midnight
Circuit. The Nikkō coffee counter fills the centre opening of a corner
house. The view through the window continues into the existing room.
The Hakone bottle cooler faces approaching traffic from a menu stand
space. Delivery crates share the footprint of a planter farther along
the shopfront.

| Model | Origin | Triangles |
| --- | --- | ---: |
| kissamado | Centre of sill at the wall | 6,656 |
| ramunebako | Ground between the cooler feet | 3,784 |
| sakabako | Ground at the centre of the lower case | 2,460 |

Dimensions are in metres. Blender +Y faces the street and Z points up.
The three collections have their own detail cameras and a shared street
view. The counter has a hand mill, pour-over kettle, cups and register
under a milk-glass pendant. Inside the cooler, each glass bottle and
its two paper bands share the same angles around the neck axis. Keep
those angles aligned if changing the number of sides. The Japanese
lettering, prices and stamps use mesh strokes in the same draw as
the fittings. No system font is needed.

To rebuild, start with an empty Blender scene with glTF export enabled.
Run the following via Blender MCP using the local project path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/koharu/build.py', run_name='__main__')
```

The build writes one mesh per collection to `public/assets/models/koharu/`
and saves the studio to `art/koharu/Koharu.blend`. Keep manual changes in
a separate file or edit `fittings.py` before rebuilding. The light centres
in `joinery-light.ts` follow the pendant and shelf tubes in model space.

Use `node_modules/.bin/tsx --test tests/real-picture-koharu.test.ts` to
check the shelf depth, opening, clearance, orientation and Pixel fallback.
