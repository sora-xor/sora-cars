# 幹 · Miki

Open `Miki.blend` with Blender 5.3. The camera frames three editable
studies. The trunk at left carries six flaring buttresses. The middle
surface cups around a broadleaf shoot. The right surface is a cedar
spray whose upper and lower margins bow by different amounts. These
are normalized modelling forms. The game supplies the size, orientation,
wood grain and leaf photographs for each tree.

## Rebuild the measurements

Edit the meshes in place. Preserve the two 9 × 9 grids' vertex order and
the trunk's local origin and reference radius. The exporter intersects
the subdivided trunk at six heights and 32 bearings. It reads the four
corners and normals of the broadleaf and the two curved edges of the
cedar. After saving, run from the repository root.

```sh
blender --background --factory-startup --threads 2 art/miki/Miki.blend \
  --python-exit-code 1 --python-expr \
  'import bpy, runpy; runpy.run_path("art/miki/model.py")["sample"](bpy.context.scene)'
node_modules/.bin/tsx --test tests/real-picture-{miki,nature-trees,needle-sprays,woodland,yamanami}.test.ts
```

`model.py` also builds the initial studies from scratch. A copy is
embedded in the Blender file. The generated `src/game/three/real/miki.json`
is the only asset from this directory that the game loads.

## Runtime limits

Nearby bark uses a separate packed normal and tangent for lighting. The
original radial directions still control the width of thin twigs. Medium
and distant trees keep their previous geometry and omit these two streams.
The near cedar moves 64 triangles from its inner core to the arches of
32 branches. The broadleaf cards keep their existing triangle count.
Modelled shoots are approximations. At very close range some overlapping
limb collars and individual leaf cards can still be distinguished.
