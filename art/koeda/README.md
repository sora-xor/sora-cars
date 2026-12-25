# 小枝 · Sugi boughs

The scale and rhythm of roadside conifers draw on [Tochigi’s account of the Nikkō cedar avenue](https://www.pref.tochigi.lg.jp/h53/system/desaki/desaki/1182151825117.html).

Four seeded Japanese cedar boughs supply needle detail for the roadside and
mountain trees. Blender traces four rays per texel through the mesh, plus
sky visibility from each hit. The four 256 × 256 projections share one linear
RGB texture at `public/assets/r31/nature/koeda.png`. Red stores coverage.
Green and blue store coverage-weighted light and tinted depth. Keep the
texture in linear space so the channels filter together.

From the repository root, regenerate the atlas with Blender 5.3.

```sh
mkdir -p public/assets/r31/nature
blender --background --factory-startup --threads 2 --python-exit-code 1 --python art/koeda/bake.py
node_modules/.bin/tsx --test tests/real-picture-needle-sprays.test.ts
```

## Inspect the models

Open `Koeda.blend` in Blender 5.3. Press F12 to render the botanical plate
at 2880 × 2400. The supplied 2160 × 1800 preview used Cycles on CPU with
75% resolution, six samples and denoising.
All four models, the outlined lettering, procedural shaders, lights and
orthographic camera are local to the file. Select a branch from the cedar
collection and isolate it with the numpad slash key. Set the Z scale of
its parent Mount to match the X scale to see the original branch depth.

The plate presents 55,932 modelled needles. The mounts press the sprigs
towards the paper and vary the scale for composition. The plants and the
printed date are artistic reconstructions for the game's 1986 setting.

## Rebuild the plate

The Blender MCP collection library and staging script live in
`output/realism/thirtyfirst/woods/`. For a clean checkout, export the
embedded `branches.py` from the scene's Text Editor to that directory and
regenerate the collection with the first Blender command below. It also
rebakes the runtime texture. The second Blender command rebuilds the art
scene and writes `Koeda.png` beside the script. This step uses the local
macOS Hiragino Mincho and Georgia fonts to outline the type.

```sh
mkdir -p output/realism/thirtyfirst/woods
blender --background --factory-startup --python-exit-code 1 --python-expr \
  'import runpy, pathlib; runpy.run_path("art/koeda/bake.py")["bake"](library=pathlib.Path("output/realism/thirtyfirst/woods/Koeda.blend").resolve())'
blender --background --factory-startup --python-exit-code 1 --python output/realism/thirtyfirst/woods/branches.py
```

Use `-- --proof` for a smaller render without saving the scene. The game
only loads the baked atlas and uses the same coverage measurements in the
colour and shadow passes. The smallest needles fade into the original
photographic foliage at distance. Studio materials and lighting stay in
the Blender file.
