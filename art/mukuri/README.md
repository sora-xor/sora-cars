# 起り · Mukuri

The upper floor fittings project over balcony rails and turn with the
exposed rooms in Nikkō and Hakone. The curved roof shades the upper
windows of the broader buildings. Smaller shophouses carry smoked-clay drip
tiles over a copper tray on carved timber brackets with paired service cables. The oak shutters
line the outer bays of the returning galleries.

| Mesh | Origin | Triangles |
| --- | --- | ---: |
| mukuriyane | Midpoint of the swept hood at sill level | 7,922 |
| tatekoshi | Base of one 807 mm panel | 1,628 |
| udegi | Midpoint of the 4.533 m upper beam | 4,484 |

The models are in metres. Blender +Y faces the street. The copper roof
projects 54 cm beyond its origin. It has standing seams above a continuous
soffit, a translucent vent between plaster wings and through-tenons below
the eaves. The oiled paper panels sit behind the oak battens. The 68 mm
and 109 mm spacing of these battens and the 306 mm opening through the
carved panel set the shadows in `src/game/three/period-city/joinery-light.ts`.

`carving.py` holds the pierced pine and mountain panel, the crest on its
hanging board, the stepped mouldings along the rake, a raised oak shutter
panel and the tile and bracket sections. The three meshes each have a
single primitive and share the existing lit joinery material.

Run this in an empty Blender scene via Blender MCP with the local
project path and glTF exporter enabled.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/mukuri/build.py', run_name='__main__')
```

The build uses the fittings tools in `art/amadare`, saves the three
collections and their study cameras in `art/mukuri/Mukuri.blend`, and
writes the GLBs to `public/assets/models/mukuri`. Edit `fittings.py` or `carving.py`
and rebuild to keep the game models and the editable source together.

Run `node_modules/.bin/tsx --test tests/real-picture-mukuri.test.ts` to
check the geometry, mounting positions, road clearance and Pixel fallback.
