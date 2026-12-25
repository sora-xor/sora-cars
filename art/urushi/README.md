# Urushi · 漆

[Urushi.blend](Urushi.blend) contains 21 editable meshes for two original 1986 trim sets. The four pieces on the left follow the curved rear window of the Hachiroku. On the right, four deck pressings sit above the Kakeru’s thirteen lamp and apron pieces. The openings for glass and lamp centres are intentional. The cars supply those surfaces in the game.

## In the game

The [Real mode loader](../../src/game/three/real/car-urushi.ts) shares all three meshes across the fleet. Missing files leave the original trim in place.

| Export | Triangles | Where to look |
| --- | ---: | --- |
| [reveal.glb](../../public/assets/models/urushi/reveal.glb) | 1,576 | On the stock Hachiroku, follow the polished bead around both sides of the rear glass. The stainless clips bridge the joins and the lower channel clears the wiper saddle. Two spray jets sit on the roof just above the upper seal. |
| [returns.glb](../../public/assets/models/urushi/returns.glb) | 1,468 | On the Kakeru, the lid hinges sit just behind the rear window. The line behind the latch separates the engine cover from the luggage box. The profile comes from the same [deck curve](../akatsuki/lid.mjs) as the air intakes. |
| [carriers.glb](../../public/assets/models/urushi/carriers.glb) | 4,504 | Each Kakeru lamp has its own rolled frame, crosshead screws and a bank of prisms at the bottom. Below the centre script, look for the lock cylinder and the two small lamps facing the plate. |

The reveal and deck join the existing hatch and engine grille draws. They come off with their panels. The lamp carriers stay on the fixed apron and add one draw on a racing Kakeru. Smoked glass darkens the acrylic inserts while keeping the nickel edges and plate lamps clear.

## Rebuilding

The [builder](build.py) runs in a new empty Blender 5.3 scene with Node on the executable search path and the project dependencies installed. Save hand edits separately before rebuilding. Run this in Blender MCP using the checkout path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/urushi/build.py', run_name='__main__')
```

The workshop uses millimetres. Blender +X points to the driver’s left, +Y to the tail and +Z up. All game exports use metres. The display offset on the Hachiroku assembly is applied after export. The builder temporarily raises Meshopt compression precision so the nozzle openings and screw slots retain their shape.

From the repository root, run the [geometry and loading tests](../../tests/real-picture-cars-urushi.test.ts).

```sh
node_modules/.bin/tsx --test tests/real-picture-cars-urushi.test.ts tests/real-picture-kakeru-louvres.test.ts
```
