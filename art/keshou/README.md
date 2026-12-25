# 化粧　Eight surface studies

Open [Keshou.blend](Keshou.blend) with Blender 5.3 and press F12 to see the samples under three studio lights. Each patch has 320 × 320 quads. The local coordinates are in metres. The object scale displays them at similar sizes for the camera. The first row is the lower row in texture coordinates.

| Cell | Finish | Repeat in mm | Character |
| --- | --- | --- | --- |
| 0 | 吹付け · Spray render | 960 × 960 | Pits and flattened grains over trowel arcs |
| 1 | 二丁掛 · Glazed facing | 940 × 952 | 4 × 14 staggered modules with rolled rims |
| 2 | 煉瓦 · Brick | 880 × 840 | 4 × 12 courses of rougher fired clay |
| 3 | 焼付塗装 · Enamel | 690 × 690 | Horizontal scuffs and patches of exposed undercoat |
| 4 | 杉 · Cedar | 910 × 420 | Long grain interrupted by knots and splits |
| 5 | 磁器 · Mosaic | 400 × 400 | 8 × 8 pieces set on a square grid |
| 6 | 打放し · Concrete | 1200 × 1200 | Pockets of trapped air and faint lines from the formwork |
| 7 | 帆布 · Canvas | 138 × 162 | 46 × 54 alternating warp and weft crossings |

The dimensions and finishes are original interpretations for the game. See the INAX tile lab’s [study of Shōwa glazes](https://www.lixil.co.jp/lineup/tile/designers_tile_lab/articles/20221130_02) and [exterior tile formats](https://www.lixil.co.jp/lineup/tile/designers_tile_lab/articles/20250715_02) for context. The [shop models](../shoten/README.md) use separate beveled tiles inside the fishmonger, tofu shop and cleaners.

## Editing and exporting

Edit height along local Z. Keep each patch on its regular grid and preserve vertex ordering. The first 320 rows and columns define the repeating surface. Match the final row and column to the opposite edge for the studio render. The two point attributes are Pigment (a multiplier around 1) and Roughness (0 to 1). Save a copy before regenerating.

To bake from the saved meshes without replacing the scene, run this command from the repository root.

```sh
blender --background --factory-startup --threads 2 art/keshou/Keshou.blend --python-exit-code 1 --python-expr "import bpy,runpy; runpy.run_path('art/keshou/study.py')['export'](bpy.context.scene)"
```

To regenerate the original meshes and the texture together, use a fresh process. This overwrites both files.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/keshou/study.py
node_modules/.bin/tsx --test tests/real-picture-{keshou,shoten,drawn-glass,crown-light}.test.ts
```

The game loads only public/assets/materials/keshou/relief.png. This is raw data. Red and green store the tangent normal’s X and Y components, blue holds pigment shaded by nearby relief in eight directions, and alpha carries roughness. Avoid colour conversion and premultiplied alpha. Each cell has 32 texels of periodic padding on all sides. The shader filters using the unwrapped gradients and fades out before a distant repeat becomes undersampled. If the file is unavailable the existing material remains visible.
