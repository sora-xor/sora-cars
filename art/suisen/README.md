# 水仙座 · Suisen

Look left at the bend about 550 metres into Harbor Run in Real mode. This fictional Yokohama cinema occupies three bays of an office building on both versions of the course. The cinema, its artwork and the two films 港の残照 and 夏の信号 were designed for the game's 1986 setting.

## Studio

Open [Suisen.blend](Suisen.blend) in Blender 5.3. The Box office camera looks across the frontage. Lobby frames the ticket window and Blade shows the projecting sign. Hide the studio collection to isolate the four editable meshes. The print sheet is packed in the file.

[The model](cinema.py) uses metres. Viewed from across the street, +X runs to the left, +Y towards the road and +Z upwards. The brass rails, fluted pilasters, curtain folds, ticket grille, rope barriers, reel and two rows of 69 lamps are geometry. The lettering, showtimes and poster art share [one 2048 × 1024 sheet](bills.mjs).

The game uses a single indexed mesh of 12,436 triangles. The first two components of `_surface` locate the artwork and the third selects the printed faces. Leave at least 20 mm between the print and the back of each case. Compression can round a smaller gap away and leave stripes across the signs. Keep the positions of the canopy, blade and soffit lamps in [the material and light placement](../../src/game/three/period-city/suisen.ts) aligned with the model. The original office lobby remains available if either file fails to load.

## Rebuild

To change the print sheet, run the following from the repository root with the project dependencies installed, Chrome, Hiragino Mincho ProN, Hiragino Kaku Gothic StdN and `cwebp` available.

```sh
node art/suisen/bills.mjs
```

Use an empty Blender scene and save any hand edits separately. The build replaces `Suisen.blend` and `public/assets/models/suisen/cinema.glb` and packs the current sheet. Run this through Blender MCP's `execute_blender_code` with the checkout path filled in.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/suisen/build.py', run_name='__main__')
```

Check the exported sign orientation and depth, placement on both road alignments, asset failures and course changes from the project root.

```sh
node_modules/.bin/tsx --test tests/real-picture-suisen.test.ts
```
