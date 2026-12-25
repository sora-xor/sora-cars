# 朝日 · Asahi

The first inns on Sakura Pass and Midnight Circuit have projecting bays on
the approach and three lanterns at the far end of the first balcony. The
rooms remain visible between the lamp and the flasks. The outer cheeks of
the bay and the fanlight above it catch the light at grazing angles.

| Model | Origin | Triangles |
| --- | --- | ---: |
| demado | Wall at the centre of the sill | 2,004 |
| tsuribi | Eave behind the centre of the hanging rail | 1,192 |

Blender +Y faces the street and Z points up. Dimensions are in metres.
The neutral cedar takes its stain from the lot in Real mode. The scene
has separate cameras for the window, the lights and the whole elevation.

To rebuild, open an empty Blender scene with glTF export enabled. Run
the following with Blender MCP using the local project path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/asahi/build.py', run_name='__main__')
```

The builder bakes the two collections into `public/assets/models/asahi/`
and saves the studio in `art/asahi/Asahi.blend`. Preserve manual edits
separately. Edit `fittings.py` to keep changes across rebuilds.

Run `node_modules/.bin/tsx --test tests/real-picture-asahi.test.ts`
to check the geometry, openings, route placements and Pixel fallback.
