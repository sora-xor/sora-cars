# 朝霧 · Asagiri

The first uphill board on the approach to Tōbu Nikkō points to 中禅寺湖 and 明智平. The signs above the road in Hakone and on other courses use the same steel frame with their local destinations. The mount, fittings and placement are interpretations for the game's 1986 setting. The [route notes](../../world/research/arcade/nikko-route-119-120.md) describe the two station approaches.

## Geometry and lighting

Open [Asagiri.blend](Asagiri.blend) in Blender 5.3. Approach looks up into the floodlights, Rigging shows the braced arms and Street includes the cable joint pole. The studio collection contains the example sign face, kerb, cameras and lights. Both game meshes are baked before the display arrangement is set up.

- The 5,208-triangle gantry has a tapered steel mast, eight foot bolts, clamped hollow arms, six extruded aluminium panels and two pivoting fluorescent fittings. The [game lettering](../../src/game/three/period-city/asagiri.ts) uses the existing road sign atlas. Its face sits 0.432 m forward of the mast and spans 4.918–7.282 m above the kerb. Keep both banks of lamps centred 1.811 and 4.049 m along the arms. The sign shader measures the falloff from these positions.
- The 976-triangle junction pole has climbing irons, a service loop, porcelain insulators and an enamel number plate. It shares the existing street wire positions. The lower cable is 0.18 m to the left when viewed from the car. Preserve that offset on both sides of the road.

Both models use metres, with X to the driver's left, Y towards the driver and Z up in Blender. In the game, Y is up and the road extends along positive Z. The [roadside loader](../../src/game/three/period-city/wayside.ts) groups instances by scenery chunk. The original fittings remain available if the models fail to load.

## Rebuilding

Save any hand edits separately. Change [hardware.py](hardware.py), then run this in a new empty Blender scene through Blender MCP's `execute_blender_code`, using the checkout path. This replaces the Blender file and both models in `public/assets/models/asagiri`. The studio uses the macOS Hiragino typeface when available. Game lettering comes from the course atlas.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/asagiri/build.py', run_name='__main__')
```

Run the geometry and placement tests from the project root.

```sh
node_modules/.bin/tsx --test tests/real-picture-asagiri.test.ts tests/real-picture-showa-street.test.ts
```
