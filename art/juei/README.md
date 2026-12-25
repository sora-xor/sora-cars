# 樹影 · Distant woodland

Run this from the repository root using Blender 5.3 to regenerate the 18 orthographic views in `src/game/three/real/crown-views.json`.

```sh
blender --background --factory-startup --threads 1 --python-exit-code 1 --python art/juei/bake.py
```

Each of the six trees in [Yamanami](../yamanami/Yamanami.blend) is sampled at three bearings. The bake traces a 4 × 4 grid per cell against evaluated geometry. Each hit gets two more rays toward opposite sides of the sky. No scene camera, render engine, GPU, or external image is needed.

The file stores height and horizontal half-width in metres. Each view is 16 columns by 32 rows, from the roots up. An empty cell is zero. The four nibbles, least significant first, encode projected coverage, front depth, visible sky and the difference between lateral sky samples. Mid-grey represents a centred depth or balanced lateral light.

The game layers the views in a repeatable order across slopes and eight separate tree lines. The latter use premultiplied channels for filtered branch edges. When the projected crowns become too small to resolve, the shader reads a height profile derived from the same branches. Only the baked data ships with the game.

Run the focused coverage and skyline checks with

```sh
node_modules/.bin/tsx --test tests/real-picture-{crown-views,woodland-stands}.test.ts
```
