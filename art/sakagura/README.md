# 酒屋 ・ The sake merchant

An original interpretation of a Japanese shopping street in Shōwa 61.
The brewery graphics and prices are fictional. The model shares the floor,
entry, refrigeration case and fittings of the earlier room in
`art/mise/sakaya.py`. The separately supplied stock adds turned bottles,
foil closures, printed packs, woven casks, return crates and a folded noren.

## Source and runtime

Open `Sakagura.blend` in Blender 5.3 and render the active 50 mm camera
in Cycles. The room uses metres, with +Y towards the street. The packed
print sheet, twisted cord, individual reeds, rolled cap edges, bevels and
glass transmission belong to the studio study. The evaluated meshes total
559,750 triangles.

The in-game room uses the same dimensions, stock arrangement and print
projections. Its single 33,480 triangle mesh is indexed and compressed.
It fits the original shop aperture and trades away small details such as
individual reed strands and knurling. Its opaque shader approximates the
reflections from the arcade and fluorescent tubes. The distant shop tile
and the geometry of the pavement are unchanged.

The four-by-four sheet in `public/assets/models/mise/sakagura.webp` has
8 pixels of bleed per edge. Cells in reading order are the eight sake
labels, three cask wraps, return crate, two curtain designs, price card
and beer label. The shop uses Omote material code 5 on printed pieces.
Elsewhere the first two components of `_surface` carry warm fixture and
cool sky exposure. The negative material codes from −1 to −4 identify
glass, rolled foil, straw and cord respectively.

## Rebuild

The WebP is already supplied. To redraw it on macOS, use Chromium and
`cwebp` with the Japanese system fonts listed in `labels.mjs`. Run
`node art/sakagura/labels.mjs` from the repository root.

To rebuild the GLB and packed Blender file, preserve any manual edits and
run this command from the repository root with Blender on the path.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/sakagura/build.py
```

The builder requires an empty scene and runs both editions from
`stock.py`. The original `sakaya.glb` remains available for comparisons.
Run the merchant placement and material checks with
`node_modules/.bin/tsx --test tests/real-picture-mise.test.ts tests/real-picture-omote.test.ts`.
