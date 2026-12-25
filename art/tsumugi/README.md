# 紬 · Tsumugi

A pair of wool knits over cotton shirts for close views of visitors in Hakone and Nikkō. Each outfit has a dry version and a right arm shaped around the existing umbrella grip. The cardigan keeps the original skirt. The men's jumper goes over the existing slacks.

The dry cardigan has a bias-cut silk scarf. Both ends fall from the same knot under the shirt collar. The shorter end turns out over the cardigan binding. The rain version exposes the curved button stand.

The cardigan carries an enamel flower with a raised pearl on the left cable. The jumper has a contrasting line of diamond stitching between the cable and button stand. Both cuffs have individual ribs tucked under the rolled edge.

The upper arm slopes down from the clavicle. Keep the sleeve cap tucked under the shoulder and the rounded shirt stand above the knit binding. Both patch pockets sit just above the waist rib. The bags bow out from the knit then fold under the rolled lips. A bar tack at either end anchors each opening. For umbrella poses, preserve the first five rings at the wrist when adjusting the sleeve.

Each front cable runs from the lip of a pocket to the shoulder. Its two strands exchange depth where they cross, with a raised column of plain knit on either side. The cable, centre binding and buttonholes all follow the same curved front surface. After adjusting the chest, check that the strands clear the ground knit and tuck into the pocket welt.

A narrower cable curves along the outside of each sleeve. Measure its repeat along the fabric so the strands continue smoothly around the bent arm in the rain pose. Leave enough width across the shoulder for the raised cable to turn into the sleeve.

## Editing the outfits

Open [Tsumugi.blend](Tsumugi.blend). Four collections each hold four meshes for knit, shirt and two sleeves. Coordinates are metres, with the wearer facing −Y in Blender. The origin of each cut is between the wearer's feet. Keep the display spacing, the point attribute `Pattern` and the material tags `patch`, `joint` and `dye`.

In the game, the knit picks up the visitor's own dye and wardrobe pattern. The shirt, cuffs and pearl or horn buttons use separate materials. The exporter bakes occlusion around the folds and raised seams. The near outfit receives the same chin shadow as the distant silhouette when the game assembles the body.

Save the scene before exporting a single edited cut from the Blender console.

```python
import bpy, runpy
pattern = runpy.run_path(bpy.path.abspath('//build.py'))
pattern['export']('cardigan-rain')
```

Run [build.py](build.py) through Blender MCP in an empty Blender 5.3 scene to regenerate all four cuts from the dimensions. This replaces the editable scene and four GLBs under `public/assets/models/komichi`. The game keeps its original outfit if a GLB is unavailable.

The fit checks cover the shoulder joints, raised wrist, rolled collar, dye and skirt.

```sh
node --import tsx --test tests/real-picture-tsumugi.test.ts tests/real-picture-komichi.test.ts
```
