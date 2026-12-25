# 絣　Kasuri

The driver’s fringe for SORA Cars. Four cuts share a swept, tapered base, with the side part and the height of the forelock varying between seats. The seated head comes from the existing [CC0 driver](../../public/assets/models/driver/PROVENANCE.md). The club styling is an original interpretation of Japan in 1986.

## Working with the groom

Open `Kasuri.blend` in Blender 5.3. The clay head is a fit reference. The original short cut is hidden for access to the roots. The game retains that cut for scalp coverage. In the second collection, each of the 31 two-point Bézier guides has free handles and four custom properties.

- `half_width` controls the section width in millimetres.
- `bundle` selects one of the four strand patterns, numbered 0 to 3.
- `stations` and `facets` control subdivision along and across the section.

After moving guides, run the following in Blender’s Python console. This replaces the third collection, exports the runtime files and **saves the current scene**. Keep the project directory layout and make a copy first if you need the previous styling.

```python
import bpy, runpy
runpy.run_path(bpy.path.abspath('//build.py'))['bake']()
```

## Rebuilding from the original guides

From the project root, with the game’s driver and Draco decoder present, extract the seat-space reference.

```sh
mkdir -p output/real-kasuri
node art/kasuri/scan.cjs output/real-kasuri/head-fit.json
```

Start a new, empty Blender 5.3 scene with no objects. Run the following with the absolute path to this checkout. This writes `Kasuri.blend` and both runtime files again.

```python
import runpy
runpy.run_path('/path/to/sora-cars/art/kasuri/build.py', run_name='__main__')
```

The original build has 16,920 tapered curves. The game uses 588 triangles for the extra hair layer on each head. The station and tangent data come from `src/game/three/real/kasuri.generated.json`. The linear RGB channels of `public/assets/models/kasuri/comb.png` store coverage, intensity and slope. Keep the row orientation and linear colour space when inspecting it. A procedural fallback handles loading or missing data. Run `node_modules/.bin/tsx --test tests/real-picture-kasuri.test.ts tests/real-picture-cars-driver.test.ts` after an edit.
