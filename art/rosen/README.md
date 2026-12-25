# Rosen • road lamp

An original streetlight study for the 1986 setting. The dimensions match
the existing game fixture. The glass and fittings are an interpretation
of period materials, without claiming a specific manufacturer or model.

## Blender scene

Open `Rosen.blend` in Blender 5.3 and render the active camera in Cycles.
The origin sits at the lowest point of the glass, 6.513 m above the road
in the game. Blender +Z is up. The elliptical drop is 360 mm wide,
680 mm long and 124 mm high. The clear outer skin and the 12 prism bands
and 48 flutes on the inside form one closed shell. The discharge capsule,
reflector, compression gasket, bezel, screws and housing remain separate.

## In the game

The Blender build integrates light from three points along the lamp onto
the inner glass facets. It averages each group of four samples into one
linear byte. This approximation gives the lit centre and the edges of the
prisms different brightness. The map encodes one symmetric quadrant at
64 × 96 pixels in `src/game/three/real/rosen.json`. A value of 64 gives
the original lamp radiance.

The real picture mirrors that map around the original road bowl in
`src/game/three/real/street-lamp.ts`. It filters the ribs as they get
smaller, then restores the calibrated glow of distant lamps. The game
uses 24 sides around the bowl and shell, reallocating triangles from
the stem and removing collapsed faces at each pole to fit 500 triangles
per fixture. The two instanced draws, road light pools and halo positions
are unchanged. Kyoto's upright lanterns share the material and keep
their original pane coordinates outside the optical map.

## Rebuild

Save manual edits separately. The script writes the scene and map in a
game checkout. In an empty Blender scene, Blender MCP can run the build
using the absolute path to this file's directory.

```python
import runpy
runpy.run_path('/absolute/path/to/art/rosen/build.py', run_name='__main__')
```

Run the lighting, area integral, alignment and route checks from the root.

```sh
node_modules/.bin/tsx --test tests/real-picture-street-lamp.test.ts tests/real-picture-look.test.ts
```
