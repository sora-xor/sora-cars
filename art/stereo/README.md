# Grand Stereo

The editable Blender file holds two original graphite speaker enclosures and the coupe’s high stop lamp. The two oval bass baskets, inset tweeters, ribbed guards and cast lamp cowl follow the existing parcel shelf. These are fictional aftermarket accessories.

## Rebuild

Run this in an empty Blender 5.3 scene through Blender MCP. Replace the path with the checkout location.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/stereo/build.py', run_name='__main__')
```

The generator uses millimetres and puts the origin at the car origin. Blender +Y points towards the tail and +Z is up. The exporter saves `Grand-Stereo.blend` and one compressed `public/assets/models/stereo/shelf.glb` with vertex paint, cavity shading and per-vertex material parameters.

## In the game

The Real renderer shares the mesh between cars. Only the reflector facets and red cover use a nonzero emission weight. Each car’s brake signal reaches its own material. The housing sits below the measured glass at the back of the hatch. The upper face is easiest to inspect from the elevated chase view.

The stock shelf remains in place when the accessory cannot load. See `tests/real-picture-cars-glass.test.ts` for the clearance and fallback tests. With Vite running locally, `SORA_URL=http://127.0.0.1:5173 node scripts/test-vehicle-asset.mjs` checks independent lamp activation across the fleet.
