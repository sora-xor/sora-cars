# 店先 · Shōtengai

Open `Shōtengai.blend` in Blender 5.3. The fourteen cameras include a view down the shopping street, an overhead view, and studies of individual storefronts. The shops are fictional. They use the materials, fixtures and merchandise of a Japanese shopping street in the late Shōwa period.

The fourteen named model collections are the game sources. The `Studio` collection provides the surrounding buildings, lamps, signs, pavement and cameras for the presentation scene. The game supplies its own streets, signs and lighting. The mountain teahouse uses the same tea merchant interior as the street.

## Edit a model

With the saved street open, edit the model's meshes in Object or Edit Mode. To bake just that collection from Blender's Python console or Blender MCP, run the following code with the corresponding key from `MODELS`.

```py
import bpy, runpy
kit = runpy.run_path(bpy.path.abspath('//build.py'))
kit['turn_row'](False)
try:
    kit['export']('tea')
finally:
    kit['turn_row'](True)
```

The game reads the resulting meshopt GLB in `public/assets/models/mise`. The baker uses the diffuse colour, metallic and roughness properties of each material and the optional `emit`, `tint` and `dye` properties. It bakes occlusion into vertex colours. Separate meshes in Blender share one draw per model and street chunk in the game.

## Merchandise and lighting

Six rooms share the 80 designs in `public/assets/models/mise/hinagata.webp`. Cell numbers start at zero in the top left and run across eight columns.

| Collection | Printed stock | Cells |
| --- | --- | --- |
| `books` | Magazine covers and book spines | 0–24, 25–32 |
| `shashin` | Used camera tags and 35 mm film cartons | 33–38, 39–44 |
| `tea` | Wagashi prices and curved tea tin labels | 45–50, 64–67 |
| `diner` | Six noodle dishes in the tiered sample case | 51–56 |
| `yaoya` | Produce prices and shipping carton stamps | 57–63, 74–79 |
| `kissa` | Coffee jar labels, framed sleeve and counter menu | 68–71, 72, 73 |

To change a design, edit `hinagata.mjs` and run `node art/mise/hinagata.mjs` before regenerating the street. It uses Chromium, the bundled Japanese font and `cwebp`. The script checks the hashes of 17 project covers before printing 16 on magazines and one in the coffee shop. The other graphics, prices and titles are fictional. The saved Blender scene packs its own copy of the sheet.

In `paper.py`, `imprint` maps each flat or curved label inside a ten-pixel border. The exporter recomputes coordinates from the material's `imprint` property in local shop metres. Update the property when moving a label. For other surfaces the same two channels store warm and cool light separately. If a fixture moves, adjust its position in `LIGHTS` and rebake the room so the visibility rays follow it.

The six rooms use 16-bit meshopt precision to preserve thin details such as scallion slices. The close diner uses 18 bits to preserve the fine ribs at the tips of the tempura tails. The tests below check for collapsed triangles in the decoded game meshes.

## Close-up models

Open `Shōtengai Close.blend` for the six detailed rooms. The first fourteen cameras match the street scene. Cameras 15–24 frame magazine covers, used cameras, a noodle bowl, apples, cabbages, coffee cups, siphons, wagashi, tea caddies and tempura soba. Camera 24 looks across the two curved prawns in the top shelf display. Look for the raised ribs on the shell and the small blisters where the batter meets the broth. Switch the viewport to Material Preview or Rendered mode to inspect the printed stock.

The close models share the ordinary rooms' thresholds, lights, print sheet and material channels. They use extra profile rings, curved paper, folded leaves and small fittings. Blender splits normals at sharp edges so rounded surfaces keep a continuous highlight and hard rims stay crisp. The collection's `close` property routes the console export above to `public/assets/models/close`.

Run this command to rebuild the close-up scene and only its six GLBs. It replaces manual edits to the close-up scene.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/mise/build.py -- --close
```

## Regenerate the street

Regeneration replaces the saved Blender scene and all fourteen GLBs. Keep manual edits in a separate copy or transfer them into the corresponding generator first. From the repository root, using the Blender executable on your path, run

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/mise/build.py
node_modules/.bin/tsx --test tests/real-picture-mise.test.ts
```

Each shop opens toward Blender +Y and uses its threshold as the local origin. The standard bay is 5.4 m wide, 2.6 m high and 2.5 m deep. The exporter converts the opening direction to game −Z. The second row faces the first only in the presentation scene.

## In the game

Use the Real picture setting. The game selects eligible bays by trade, width, depth and existing sign assignments. As the camera approaches within 57 m the original shop image gives way to its furnished room. The image returns past 64 m. Balcony, window and fixture detail has shorter ranges. The standalone Irohazaka teahouse keeps its shape throughout the approach.
