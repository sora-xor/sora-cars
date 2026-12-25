# Chōchin • 提灯

Shopfront fittings for the Nikkō and Hakone roads. The origin is the
centre of the paper. Units are metres. Blender +Z becomes game +Y.
The proportions follow the existing lantern bays in the game. The
finish, hardware and weathering are artistic details for the 1986 setting.

## Editing

The Fittings collection in `Chochin.blend` contains the upper socket,
foot ring, two eyes, bent handle and suspension hook with the flex.
Brass edging and tacks pick up the light from the paper. A short
braided silk tie and binding hang below the recessed foot. All eight
fittings export together in one 1,868-triangle mesh.
The Paper collection is a removable studio example with 17 courses.
Hide it to inspect the join between the paper and the turned lips.

The game instances the fittings from `public/assets/models/roads/chochin.glb`.
The separate model under `models/omote` belongs to another street kit.
The game generates the paper in `period-city/town-eaves.ts` so it can share
its light and ink with the rest of the shop. Each printed panel covers
the middle 570 mm of the 790 mm shade. The shop lights mix SORA race
crests with five shop seals. The stencil and brightness stay with the
shop as the camera moves. Both shaders use the same rib pitch, bulb
falloff and paper grain from `real/washi.ts`. For closer bays the
entire lantern scales from the suspension point on the eaves.

## Rebuilding

Save manual edits separately. From an empty Blender 5.3 scene in Blender
MCP, the following regenerates the editable scene and compressed fittings.

```python
import runpy
runpy.run_path('/absolute/path/to/art/chochin/build.py', run_name='__main__')
```

Run the clearance, join and missing-model tests from the game root.

```sh
node_modules/.bin/tsx --test tests/real-picture-town-eaves.test.ts tests/real-picture-cedar-eaves.test.ts tests/real-picture-wayside.test.ts
```
