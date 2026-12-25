# 雨垂 · Amadare

The exposed galleries in Nikkō and Hakone carry separate lengths of
copper gutter below their clay tiles. Rain runs from a flared collector
through a round pipe onto the lower roof. Reed shades leave the middle
room open. At selected corners the bronze lantern hooks to the canopy
beam, with the light framed in six washi panels.

| Model | Anchor | Triangles |
| --- | --- | ---: |
| amadoi | Centre of a 2.40 m gutter length | 342 |
| shusui | Upper lip of the hopper | 1,520 |
| misu | Midpoint of the 2.156 m headrail | 988 |
| hanaakari | Top of the suspension arm | 1,468 |

Dimensions are in metres. Blender +Y faces the street and Z points up.
The exporter switches to game axes. Lantern paper surrounds a source
0.505 m below the arm. The 28 rows of split reed have a slight bow
between the bindings. Keep those dimensions aligned with the light
and surface calculations in `period-city/amadare-light.ts`.

Open an empty Blender scene with glTF export enabled. Run the following
via Blender MCP using the local project path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/amadare/build.py', run_name='__main__')
```

The build writes one GLB per collection in `public/assets/models/amadare/`
and saves the assembled studies and four cameras to
`art/amadare/Amadare.blend`. Edit `fittings.py` for repeatable changes
and keep manual variations in a separate file.

Run `node_modules/.bin/tsx --test tests/real-picture-amadare.test.ts`
to check the open slats, cabinet, eave contacts, rain fittings,
route placements and Pixel fallback.
