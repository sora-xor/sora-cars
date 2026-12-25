# 表通り · Omotedōri

Open `Omotedori.blend` in Blender 5.3. Camera 29 looks down Lantern Alley, the third row of shops at +60 m on Y. Cameras 30–32 face the yakitori, sushi and soba shops. Camera 33 frames the paper lantern, 34 shows the whole frontage and 35 looks into the telephone box. The `Street` collection holds the set, lights, glass, signs and 35 cameras for the Cycles render. Hide it to edit the 26 model collections separately.

Camera 01 faces the record and electronics shops. Cameras 04 through 15 give closer views of the original shop models. Cameras 18 and 19 focus on the printed matter and camera 20 looks down the illuminated street. Camera 21 frames the new releases at the record shop. Cameras 22–27 cover the second row of shops, 30 metres along +Y. Camera 28 faces the bicycle.

The local origin lies on the facade at pavement height. Blender uses metres with +Y toward the pavement. The offsets in `build.py` arrange the models for inspection and are subtracted on export. The shop bays are 5.4 m wide. The 2.4 m eave section repeats along the roof and the game applies the pitch.

## Exporting an edit

Save the edited scene. From the Blender Python console with this file open, export just the changed collection by its key in `MODELS`.

```python
import runpy, bpy
kit = runpy.run_path(bpy.path.abspath('//build.py'))
kit['export']('ceramics')
```

The exporter writes a meshopt GLB to `public/assets/models/omote`. It samples occlusion and lamp visibility on a temporary mesh. Vertex colors carry linear paint and contact shadows. The `_finish` attribute carries metalness, roughness, tint masks and emission. The `_surface` attribute carries warm and cool light levels and the material class. Class 5 uses those two light channels for UVs on printed matter. Class 6 does the same for the record sleeve sheet. Each sheet retains its baked occlusion.

## Record sleeves

Run `node art/omote/sleeves.mjs` from the project root with Playwright, Chrome or Chromium, the Hiragino fonts and `cwebp` installed. The packer checks each original front cover against the soundtrack manifest and writes only `public/assets/models/omote/sleeves.webp`. The upper four rows contain the uncropped artwork in `sleeves.json` order. The fifth contains the May 1986 calendar printed with Three Weeks of Paper, a pharmacy notice and the record and stereo promotions. Each cell is 448 pixels square including a 12-pixel bleed.

The record shop mixes the catalogue art with its existing illustrated stock. The jacket planes share the actual inclinations of the books and records. The bookshop displays six of the covers on cloth-bound folios. The two framed pieces above the lounge sofa are After the Last Train and Kamogawa Lights. The artwork comes from the game's music collection. The uses in shops, prices and signage are fictional. After repacking the texture, rebuild the scene to refresh the packed copy.

## Lantern Alley

Run `node art/omote/yokocho.mjs` from the project root with the same dependencies as the sleeve packer. It verifies the three source covers and packs `public/assets/models/omote/yokocho.webp`. The four bottom cells hold the printed cards for the restaurants and the folding milk sign. The sushi shop uses *Two Places Set*, the yakitori counter uses *One Umbrella, Two Chairs* and the teahouse advertises milk with *Milk Crates at Midnight*. Rebuild the scene after changing the sheet.

The other twelve 512 px cells hold lantern stencils. Material class 7 carries the local UVs of a half turn on each side of the shade. Keep the seams in `washi.py` aligned with the bamboo lacing. The game picks a cell per instance and uses the same coordinates on the simplified mesh in `chochin.ts`. The hoop spacing in the Cycles nodes and the game shader follows 24 intervals over 560 mm. The static cards use class 5 with the same sheet bound in place of `printshop.webp` for these models.

The telephone box in `denwa.py` sits on a separate pad. Update its five glass panes in both `street.py` and `omote.ts` if the frame changes. The extra shops and plants at the end of the alley are linked copies for the Cycles set.

## Shop prints and pavement plants

`letterpress.py` fits posters, menus, notices and album sleeves to the shop meshes. For a changed placement, edit the sheet's coordinates in that file and regenerate the collection with `kit['make']('records')` before exporting. This keeps Blender's UV layer and the export projection in agreement.

The saved Blender file includes the colour atlas. The game loads `public/assets/models/omote/printshop.webp` once for the street. The 16 designs and prices are original interpretations of the period. To redraw the atlas on macOS, run `python3 art/omote/printshop.py` with Pillow, NumPy and the Japanese fonts listed there. Rebuild from an empty scene to pack the new image. Keep the cell order and 16 pixel padding in sync with `letterpress.py`.

`hachi.py` builds the azalea, cast-iron plant and Japanese black pine. Each uses the centre of its pot at ground level as the origin. The Cycles set repeats these meshes with linked copies. The game varies their size and rotation at selected doors and uses shorter viewing distances for them than for the shops.

## Regenerating all models

The following command rebuilds the Blender file and all 26 GLBs from Python using the existing colour atlases. Preserve any hand edits first. Run it from the repository root with Blender on the path.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/omote/build.py
```

In the Real picture, `src/game/three/period-city/mise.ts` matches models to the lot, trade and available space. Nearby shops replace the distant facade cards. `omote.ts` shades the finishes and batches the glazing separately. If a window changes size, update the pane dimensions there too. Nearby glass samples the last completed street reflection probe. The shader approximates the depth of the opposite facade and road, fading to the environment map and projected shop atlas outside the probe's range. `patina.py` adds surface relief for Cycles separately.

```sh
node_modules/.bin/tsx --test tests/real-picture-{mise,omote,chochin,marunouchi,forecourts}.test.ts
```
