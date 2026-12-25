# Akatsuki · 暁

On Harbor Run, the first pedestrian bridge crosses Honchō about 630 m into the race. The blue signs point to Yamashita Park and Yokohama Station. These are fictional street and car designs for the game's 1986 setting.

## Bridge fittings

Open **Akatsuki.blend**. Camera 01 looks down the street and camera 02 shows the signal optics. The first collection contains four editable meshes. They bake into a single indexed mesh of 11,088 triangles with shaded vertex colours and material properties in `_finish`. The second collection supplies the street, light rig and printed panels for Cycles. The two PNGs are crops from the game's guide atlas, packed into the studio scene.

[The assembly](crossing.py) uses metres, with +X towards the driver's left, +Y towards approaching traffic and Z up. The origin is at road level on the centreline. The game builds the deck and staircases against the course, selects the guide lettering and adds the fixtures when the half span is at least 6.95 m. Keep the lamp positions in [the game](../../src/game/three/period-city/akatsuki.ts) aligned if you move the lenses, battens or shades.

## Kakeru engine lid

Open **Kakeru.blend** and frame all five pieces. [The builder](louvres.py) uses [the game's own lid profile](lid.mjs) to curve each bank around the six painted louvres. Blender +Y runs towards the rear. For the 4,916-triangle export, the builder offsets the origin 1.2 m towards the tail. [The loader](../../src/game/three/real/car-louvres.ts) restores that offset once. Real mode binds the fittings to the breakable lid. The car retains its painted stampings if the detail cannot load.

## Rebuild

Use a separate empty Blender 5.3 scene for each builder. Keep any hand edits in another file because the scripts replace their generated collections and save the Blender files and the compressed GLBs in `public/assets/models/akatsuki/`. The car builder needs Node on Blender's PATH and the project's dependencies installed.

In Blender MCP, run this with `execute_blender_code`, substituting the checkout path. For the car, use `louvres.py` in the other empty scene.

```python
from pathlib import Path
import runpy

folder = Path('/absolute/path/to/sora-cars/art/akatsuki')
runpy.run_path(str(folder / 'build.py'), run_name='__main__')
```

Run the following from the project root to check the two Harbor Run layouts, sign and light alignment, loading failures, deck camber and panel damage.

```sh
node_modules/.bin/tsx --test tests/real-picture-akatsuki.test.ts tests/real-picture-kakeru-louvres.test.ts
```
