# 若葉 · Wakaba

Open **Wakaba.blend** in Blender 5.3. Frame 1 shows a plate of the ten sprays. Frames 2–11 show ginkgo, keyaki, flowering cherry, maple, oak, beech, leafed cherry, plane, sugi and black pine. The cameras and printed captions belong to the presentation collection. Only the ten mesh objects in **若葉 · Sprays** go to the game.

These are the small branches just behind the closest leaves. Each has a tapered stem, side shoots and individual leaves, flowers or needles. Petioles and flower stalks overlap the wood at their attachment points. The maple has opposing pairs, ginkgo leaves have a folded fan and a cleft, and pine needles grow in pairs. The more detailed foreground meshes take over closest to the camera. The existing distant foliage continues outside this band.

## Editing the sprays

Work in local metres in Edit Mode. The whole specimen grows along positive Y. The five vertices of the cut at Y = −0.16 form the anchor. Keep the rest of the model above Y = −0.15. In the game the anchor stretches to the parent branch before the wind and shadow calculations. Moving or rotating the object on the paper leaves the export unchanged.

* Keep the `spray` identifier and update the `blades` and `flowers` object properties when changing the counts.
* The point colour `Pigment` carries brightness and local colour. `Study` includes the display tint and is only used for the Blender study. The game applies its own species tint, season and exposure.
* Use one `Veins` UV per vertex. X follows the blade width and Y runs along its length. Ginkgo uses an X offset of −3. Flower, stem and needle coordinates have X near 2, 3 and 4 respectively. Separate vertices where UVs diverge.

## Exporting a saved edit

Run from the repository root. This reads the saved local mesh positions, face triangulation, pigment and vein coordinates and updates `src/game/three/real/wakaba.json`.

```sh
blender --background --factory-startup --disable-autoexec art/wakaba/Wakaba.blend \
  --python-exit-code 1 --python-expr 'import bpy,runpy;runpy.run_path("art/wakaba/model.py")["export"](bpy.context.scene)'
node_modules/.bin/tsx --test tests/real-picture-wakaba.test.ts
```

## Regenerating the study

The original modelling script is included here and in the Blender text editor. The following command rebuilds the Blender scene **and** the game data. Save a separate copy of any hand edits first.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' \
  --python art/wakaba/model.py
```

The game batches the sprays by species and shades them with the same moving light and depth passes as the foreground. A maximum of 43,000 triangles comes from the existing 246,000-triangle allowance. As the nearest site moves away, the reserve returns to the foreground batches, reaching zero by 4.26 m.
