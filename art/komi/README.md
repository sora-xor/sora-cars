# 小枝の先端 · Twig ends

`Komi.blend` contains two closed, smooth-shaded forms, an editable bark study material and a Cycles camera rig. The small shoot has six sides and the bough has eight. Their shoulders split each side once as the surface turns, then return to the original count at the crown. The end of each model is closed by a single pole.

## Editing a profile

In Edit Mode adjust the `roll` and `crown` loops of either specimen. Keep their vertex counts and order. The custom properties `mouth`, `roll`, `crown` and `apex` store the first vertex of each row. Each specimen uses local Z for the growth axis. At the mouth, radius is one and Z is zero. Advance in Z and taper toward the pole. Use a uniform circular cross section for each row. The exporter measures mean radius and height, then computes a smooth normal from the slopes on either side of the row.

Save the edited blend file, then run the following from the project root with Blender 5.3.

```sh
blender --background --factory-startup --disable-autoexec --threads 2 art/komi/Komi.blend --python-exit-code 1 \
  --python-expr 'import bpy, runpy; runpy.run_path("art/komi/model.py")["profile"](bpy.context.scene)'
node_modules/.bin/tsx --test tests/real-picture-komi.test.ts
```

The exporter replaces `src/game/three/real/komi.json`. The rows give fractional height, relative radius, radial normal and axial normal. The measurements feed the existing game bark material via `nature-komi.ts`. The Blender material is a studio preview. In the game each tip uses the tree's existing colour, grain, lighting, wind and depth pass.

## Runtime

The near wood mesh reserves space for leaves and the original tip fans first. It fits the rounded rows between the old terminal ring and the exact shoot position. The widest tips are allocated a turn first, followed by a denser turn and a second row when space allows. The densest ginkgo crowns can retain simple fans on the thinnest ends. The original pine pad construction and the medium and far bark buffers remain in place.

## Rebuilding the source

This command overwrites both the blend file and profile with the original model. Back up any hand edits first.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 \
  --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/komi/model.py
```
