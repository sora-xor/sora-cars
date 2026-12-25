# すみれビル · Sumire

Look left just past the Suisen cinema on the first tight right turn of Harbor Run. The office block and its ground-floor coffee shop are fictional businesses designed for the game's 1986 Yokohama setting. Both versions of the course use the same model in Real mode.

## Working in Blender

[Sumire.blend](Sumire.blend) contains five editable meshes in the Sumire collection. The studio collection supplies pavement, an office shell, windows and lights for look development. Use the Side street camera for the entrance, Counter for the coffee shop and Stairs for the upper floors. The artwork is packed into the file.

[The model](alley.py) uses metres. From the street, +X runs left along the wall, +Y points out of the building and +Z points up. The origin sits in the middle of the office end wall at the landing. Leave the forty openings clear for the game's office interiors. The window centres are spaced 3.553 m apart horizontally and 3.2 m vertically. The two stair flights per storey meet at a half landing.

The game draws one indexed mesh of 20,104 triangles. The first two components of `_surface` locate the lettering on a 1024 × 1024 sheet. The third component marks printed faces with +1, exposed concrete with −1 and other surfaces with 0. Leave 30 mm between lettering and backing plates to allow for position quantisation. Keep the fluorescent fittings, red tower and café soffit aligned with [the game lighting](../../src/game/three/period-city/sumire.ts). The underlying office stays in place if a file fails to load.

## Rebuilding the assets

To edit the signs or menu, change [lettering.mjs](lettering.mjs) and regenerate the sheet from the project root. This step uses the project's browser launcher, Chrome, Hiragino Mincho ProN, Hiragino Kaku Gothic StdN and `cwebp`.

```sh
node art/sumire/lettering.mjs
```

Save hand edits separately. In an empty Blender 5.3 scene, run this through Blender MCP's `execute_blender_code` with your checkout path. The script exports `public/assets/models/sumire/alley.glb`, packs the current `print.webp` and replaces `Sumire.blend`.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/sumire/build.py', run_name='__main__')
```

Check the exported mesh, lettering, placement on both road alignments and the shared print loader from the project root.

```sh
node_modules/.bin/tsx --test tests/real-picture-sumire.test.ts tests/real-picture-suisen.test.ts
```
