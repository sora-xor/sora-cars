# 木径 · Komichi

Open `Komichi.blend` in Blender 5.3. The camera frames a shop window with three wooden dress forms, two planted beds and linked copies of the actual meshes. Source collections are near the origin, with rain poses three metres behind the standing clothes. Select a source collection to inspect an individual asset. The display set stays in Blender.

## Editing a model

The source geometry uses metres and Z up. The front of a pedestrian faces −Y. Material properties, UV seams, normals and each mesh’s point attributes travel with the geometry. In Blender’s Python console, export a collection by key after editing the source and saving the file.

```python
import bpy, runpy
kit = runpy.run_path(bpy.path.abspath('//build.py'))
print(list(kit['MODELS']))
kit['export']('tsutsuji')
```

This writes a single meshopt-compressed model in `public/assets/models/komichi`. The exporter subtracts the collection offset and bakes short-range ambient occlusion into linear vertex colours.

| Source | Model keys | Game use |
| --- | --- | --- |
| ground.py | tsutsuji, susuki, michikusa | Azaleas, silvergrass, and mixed verge plants |
| arbor.py and litter.py | shichu, nebari | Braces, rope bindings, root flare, soil pockets and windfall |
| tailor.py | salaryman, office, trench, each with a -rain variant | Torso, sleeves and office skirt in the rest pose |
| leather.py | oxford, pumps, kaban, handbag, slacks | Footwear, luggage and pressed trousers |
| grip.py | relaxed, carrying, grip | Three continuous hand meshes for a free arm, bag handles and the umbrella shaft |
| kasa.py | kasa | Eight cloth panels, ribs, stretchers, runner, ferrule and a curved handle |

Plant meshes use UVs along each leaf or fibre. The material property `leaf` identifies hardware, leaves, flowers or plumes, dry stems, bark and soil as 0–5. The game reads it from `_finish.z`. The first two components of `_surface` hold local UVs. Leaves and flowers use the third for sky visibility measured in Blender. The other surfaces carry the vertical component of the normal. The soil plane and tie height determine the fit in `trunk-section.ts`.

Pedestrian meshes use a `Pattern` point vector and material properties `joint`, `patch` and `dye`. The exporter stores the joint and roughness, then packs the pattern layer and dye into the third finish channel. `stroll.ts` recovers the original values and stitches selected pieces into the existing walking pose. Each side has its own signed leg or arm joint. The raised umbrella sleeve and grip stay on the same joint as the shaft. The other hands are local to the wrist in X. The left arm mirrors the free hand when no luggage is present. The paper parasols retain their separate profiles.

The trench coat has a lapped raglan seam following the shoulder and a second line of stitching along the storm flap. Use the same surface for the seam, belt and outer panels when adjusting the gathers above the waist.

The three commuter coats, [Kasane visitors](../kasane/README.md) and [Tsumugi knits](../tsumugi/README.md) share the sleeve construction in [tailor.py](tailor.py). The bent umbrella arm has its own elbow profile.

The function `ease_sleeve` leaves the wrist and grip sections fixed. It adds short sections at the elbow and calls `press_sleeve` to shape the cloth. The parameters for each fabric control the fit at the crook, fold depth and width in millimetres, the vertical offset and the amount of fabric gathered above the cuff. Each crest has a shorter return underneath. The final pass eases the length of neighbouring sections before placing the seams. Keep both seams on the finished sections when changing the fabric. The yukata retains its separate square sleeve. After changing the shared pattern, rebuild all three collections and run `tests/real-picture-komichi.test.ts` to check the shoulder pitch and elbow clearance.

## Shadows

The open hand in [grip.py](grip.py) bends first at the middle joints and then towards the fingertips, with the smallest finger curling furthest. The carrying and umbrella poses share the web and nail geometry. Check that the pads stay against the strap or shaft when changing the curl.

The cloth bake filters the sky occlusion over two rings of connected vertices. Edges longer than 45 mm are skipped. The normal filter reaches only the first ring to keep a highlight on each fold. Material boundaries keep stitches and buttons separate from the ground fabric. Rebuild Komichi, Kasane and Tsumugi together after changing `soften_cloth` in [build.py](build.py).

The export samples 40 rays per surface with a submillimetre bias. A short contact term sits inside the broader occlusion of each assembly. Thin foliage receives samples from both faces, plus 20 upward rays for skylight. In the game, the depth and colour passes share the same wind displacement. The light reaching the back of a leaf contributes a warm, filtered diffuse term.

The close shoe shadows use the existing street shadow plane. `footsteps.ts` shares stance and stride functions with the animated shoes. Heel and forefoot contacts spread as the sole lifts. Distant cards, animals and bicycles keep the original shadow texture.

## Rebuilding the set

The following rebuild replaces the Blender file and all 20 models. Preserve any manual edits first. Run from the repository root with Blender 5.3 on the path.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/komichi/build.py
node_modules/.bin/tsx --test tests/real-picture-{komichi,walkers,hitomi,kaname,nature-trees,woodland}.test.ts
```

The game uses this set in Real picture mode. Kerb planting and forest instances share a limited number of close meshes. The original distant batch continues to draw every site without a replacement. To compare at close range, use the same location, race clock, camera and rainfall with and without the new meshes.
