# Suiren · 睡蓮

The four fitted folds in [Suiren.blend](Suiren.blend) sit on the [seated driver](../../public/assets/models/driver/PROVENANCE.md). The reference face has 17,274 vertices and the reference eye mesh has 4,187. Both retain the original CC0 coordinates relative to the driver's eye line. The scene is a modeling study. The game supplies the skin, eyelashes, corneal reflections and cockpit lighting.

## Inspecting the blink

The file opens on frame 10. Play frames 1–32 at 60 fps, or jump to the timeline markers. Frame 13 shows the margins touching. Frame 18 shows the return. Each fold has its own Open basis and two relative shape keys. Close moves the edge toward the seam. Roll keeps it clear of the globe between the two endpoints. For a closure fraction of `t`, set Roll to `4*t*(1-t)`. The upper lid covers most of the opening.

## Rebuilding the fit

From the repository root with Blender on the path, run the following in a new background process. The build overwrites the saved modeling study and runtime data. Save any manual experiments in a separate file first.

```sh
mkdir -p output/real-suiren
node art/kasuri/scan.cjs output/real-suiren/head-fit.json
blender --background --factory-startup --python-exit-code 1 \
  --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' \
  --python art/suiren/build.py
blender --background --factory-startup art/suiren/Suiren.blend \
  --python-exit-code 1 --python art/suiren/check.py
node_modules/.bin/tsx --test tests/real-picture-suiren.test.ts
```

Edit the fit in [build.py](build.py) to change the generated data. The script casts rays at the head and cornea. It samples 65 columns and nine stations per fold and packs height, depth, both endpoint offsets and the mid-stroke correction in units of 0.01 mm. The data lives in [suiren.generated.json](../../src/game/three/real/suiren.generated.json). The check compares every vertex against the packed data at each frame from 8 through 22 and measures the clearance of the central four margin rows. The tapered corners and the outer seam intentionally enter the face.

## Game integration

In Real graphics mode each close driver adds one draw using a shared 2,340-vertex surface. The distance threshold is 2.4 m with 8% hysteresis. At a distance the existing eye shader handles the blink alone. The driver pose supplies the same clock, squint, seat correction and head motion to the lash roots and margins. The iris and vessel study is shared with [Shizuku](../shizuku/README.md). The untextured fallback remains available while it streams.

The reference shots use the Nikkō grid at dusk. Check both eyes straight on, the temple under the swept fringe and the downstroke from an angle. For spectators, inspect the lower tear film, the inner corners, the rounded fringe under a headband and the reflections behind spectacles.
