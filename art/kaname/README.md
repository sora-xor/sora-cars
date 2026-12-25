# 要 · Kaname

The supporters waving flags from the pavements on Sakura Pass and Midnight Circuit wear this club windbreaker. Its cut is an interpretation of 1980s Japanese race clothing. The wearer, race colours, flag crest and wave all come from the game.

## In Blender

[Kaname.blend](Kaname.blend) contains 29 editable pieces. Fitting shows the garment from the front. Welt looks down the zipper and bias pockets. Eyewire shows the tortoiseshell rims, metal bridge and arms. The rib binding folds over the inner edge of the windbreaker and closes inside the neck. The game supplies the body, shirt front, lapels, portrait, hair and headwear.

The pattern in [tailor.py](tailor.py) uses millimetres, with X right, height up and depth towards the viewer. Blender uses metres with Z up. In the game the supporter faces positive Z with Y up. The export packs joint, swatch and roughness in `_finish`, and the original flat pattern in `_surface`. The game projects the club colours and crest onto these coordinates.

## In the street

[StreetWalkers](../../src/game/three/period-city/walkers.ts) loads [supporter.glb](../../public/assets/models/kaname/supporter.glb) during preparation. The original jacket stays in place if the model cannot be loaded. The new shell shares the existing upper body joint, hanging arm and raised forearm. A permanent choice for each person controls the glasses across laps, camera angles and shadow passes.

The 4,438 vertices of the jacket replace 466 on the original supporter. Nearby flag bearers share the same geometry. Two extra rows across the chest pick up the pull from the waving arm. The front has closer sections than the back for the same reason. The raised sleeve rolls back on itself below the elastic cuff. A pair of folded nylon returns runs down the front zip. The exposed tips of the metal teeth catch light individually as the supporter waves.

A folded seam follows the twist of the free sleeve. A second seam rolls along the raised forearm towards the thumb. Check the gusset in the highest and lowest parts of the wave. At the shoulder the yoke meets a taut upper arc, while on the underside the fabric gathers into the armhole.

Cut the gusset perpendicular to the line from elbow to shoulder. The second component of its pattern runs from 0 at the shoulder to 1 at the elbow. The third component stores 2 plus the amount of lift. The weight follows the chest across the armhole and reaches 1 around the whole elbow. Preserve both channels when changing the gusset or the stripe layout.

The full street batch reserves 64,374 vertices and uses 16-bit indices. The youth and denim cuts share one pattern in dry weather and one in rain. The white and black riding outfits and the walking fan share a third pattern. Cloth codes 5, 6 and 7 select the denim, black and red dyes. The distant sprites carry their own colours.

## Rebuilding

Start with an empty Blender 5.3 scene and use Blender MCP's `execute_blender_code` with the checkout path. This rebuilds the Blender file and the game asset from the pattern. Save hand edits separately.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/kaname/build.py', run_name='__main__')
```

From the project root, check the fit, animation, 16-bit indices and the fallback.

```sh
node_modules/.bin/tsx --test tests/real-picture-kaname.test.ts tests/real-picture-walkers.test.ts tests/real-picture-rainwear.test.ts
```
