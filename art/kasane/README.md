# 重ね · Kasane

Open `Kasane.blend` for the six visitor outfits. The first row swings both arms while the second holds a parasol or umbrella in the right hand. Each collection contains the body and two separate sleeves. Both yukata collections also carry an editable obi. The scene uses metres and +Z up. The wearer faces −Y.

| Cut | Worn by | Details supplied separately in the game |
| --- | --- | --- |
| yukata | Onsen guests and maiko | Cotton print, sash colour, footwear and parasol |
| sailor | Schoolgirl and sukeban | Skirt, shoes, socks and schoolbag |
| blouson | Youth, denim, dock and three tourist variants | Jacket colour, trousers, footwear and luggage |

## Fitting

The sailor tie is folded into two open loops beneath the braid. Model each tail with the reverse showing at the turned edge. Keep the red cloth above the bib so neither tail cuts through its surface.

The sailor collar rolls over the sleeve cap. Its two braids follow the turn onto the back. The last four points in each row of the facing fold the edge back under the braid. Preserve the direction of that turn around the shoulder. The breast pocket follows the bias folds beneath it. Keep the lowest rows of the blouse inside the skirt’s 163 × 135 mm waist radii so the hem stays tucked when the skirt swings.

The blouson has a separate crossgrain yoke with two rows of stitching above the snapped pocket flaps. Its outer corners tuck into the armholes. Two rows of topstitching follow the folded sleeve seam. When shaping the sleeve cap, keep the inner allowance tucked behind the front of the jacket. Two folded fronts conceal the zip tape and separate above the slider. The daytime jacket opens below the breast pockets over a cotton crew neck. The rain jacket closes higher. Both the undershirt and the two tapes follow `opening` above the slider. The centre front follows the curve in `zip_depth`. When altering the chest, adjust the heights and depths in `ZIP` so the individual brass teeth still sit between the two returns. The lapped seams between the zipper and the waist pockets carry paired lines of stitching down to the waistband. The denim cuffs have a second layer and a snap. Keep the snap normal aligned with the moving wrist when changing the angle of an umbrella.

The denim collar and the two shirt collars in [Tsumugi](../tsumugi/README.md) use `turn_down` in [tailor.py](../komichi/tailor.py). Each station pairs an angle around the neck with a point on the outer edge. The fold and the line of stitching continue around the back of the neck. Check the two front points in profile after editing the stand or the chest folds.

The obi in [obi.py](obi.py) has two turned edges, two rows of open lozenges, a braided obijime and a butterfly knot at the back. Its `patch` tracks the fit until [stroll.ts](../../src/game/three/period-city/stroll.ts) assembles the near model. Keep the main satin and brocade on `-2` and the cord, knot and bow on `-3`. The men's wrap narrows to 56% of its original height and sits low on the hips without the upper trim. The game retains its simpler sash when a visitor is distant or the close model is unavailable.

The printed yukata overlap runs from the right hip to the hem. Its top disappears beneath either sash width. Both the fold and the skirt use joint 3 so the step carries them together. Each sleeve has a printed outer fold and a separate facing that turns back inside the wrist opening.

## Editing

Keep the point attribute `Pattern` and the material properties `joint`, `patch` and `dye`. The uncoloured ground fabric receives each walker's own dye in the game. The print uses distances in metres along the cotton. The other fabrics sample the existing wardrobe atlas.

Save the source after editing, then run this in Blender's Python console to export a single outfit.

```python
import bpy, runpy
kit = runpy.run_path(bpy.path.abspath('//build.py'))
kit['export']('yukata-rain')
```

The Komichi exporter removes the display offset and bakes contact shading into the vertex colours. Each collection becomes one compressed GLB under `public/assets/models/komichi`. The nearby crowd shares its existing draw, depth pass and gait. A missing GLB leaves that visitor in the standard outfit.

To regenerate all six collections from their dimensions, run `build.py` as a script in an empty Blender 5.3 scene. This overwrites `Kasane.blend` and all six exports.
