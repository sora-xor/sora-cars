# 木の葉 · Konoha

Open **Konoha.blend** in Blender 5.3. Frame 1 shows all the forms. Frames
2–10 have separate cameras for studying the folded surfaces and margins.
For a close look in Edit Mode select a mesh in **木の葉 • Close specimens**,
switch to local view, and turn the overlays on. Each displayed cedar or
pine sprig uses linked copies of one needle.

These are the close versions of the game's Ha leaf shapes. A shallow
channel follows the upper face of each stalk. The blade's central ridge
runs between narrow bands of folded tissue. Curved panels carry the light
across the veins to the scallops or teeth at the edges. Each side of the
blade has its own outline and relief. The game supplies the tree's colour,
size and orientation. The paper, captions and study lighting belong to
this Blender file.

| Frame | Key | Detail to inspect | Triangles |
| --- | --- | --- | ---: |
| 2 | ginkgo | Pleats radiating from the stalk with small breaks in the scalloped rim | 1,284 |
| 3 | keyaki | Unequal sides of the zelkova blade with prominent forward teeth | 946 |
| 4 | plane | Five broad lobes with alternating coarse and fine teeth | 1,200 |
| 5 | cherry | Closely spaced serrations and a curling point | 998 |
| 6 | maple | Seven tapering lobes with a raised rib on each lobe | 1,328 |
| 7 | beech | Shallow waves in the margin and creases between lateral ribs | 946 |
| 8 | oak | Rounded shoulders and low blunt lobes | 964 |
| 9 | sugi | Bent, rounded keel of a Japanese cedar needle | 126 |
| 10 | pine | Curved outer face and flat inner face of a pine needle | 126 |

## Editing and export

Keep the cut base at the origin. Positive Y points to the tip at unit
length. Positive Z is the upper face of a broad leaf. The game displays
both faces of the thin blade. Stalks and needles are closed solids.

Keep the point colours **Pigment**, UV layer **Veins** and object property
`blade`. On a broad leaf the first UV coordinate measures signed distance
to the rib and the second runs along the rib. Negative values of the
second coordinate mark the stalk. On the ginkgo fan the first coordinate
is signed arc length. The two faces at a lobe boundary have separate UV
axes, so keep their duplicated positions together. The script samples
the base mesh and its triangulation. Apply any modifiers that should
affect the exported model before saving.

To export an edited scene, save it, then run from the repository root.

```sh
blender --background --factory-startup --threads 2 --disable-autoexec art/konoha/Konoha.blend \
  --python-exit-code 1 --python-expr \
  'import bpy,runpy; runpy.run_path("art/konoha/model.py")["sample"](bpy.context.scene)'
```

The export replaces `src/game/three/real/konoha.json` with nine records.
Each record stores positions `p`, triangle indices `i`, linear RGB
multipliers `c` and vein coordinates `u`.

## Rebuilding the plate

This command replaces the scene and the sampled mesh data. Save a
separate copy of hand edits first. The script uses `blades.py` to build
the shapes and `../ha/plate.py` for the paper, materials, typography and
lighting. Captions are converted to meshes so the saved scene can render
without external fonts. Copies of the three scripts are embedded in the
scene for reference.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 \
  --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' \
  --python art/konoha/model.py
```
