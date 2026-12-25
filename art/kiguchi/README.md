# 木口 · Kiguchi

Open [Kiguchi.blend](Kiguchi.blend) in Blender 5.3. The smaller specimen shows the tip of a shoot. The broader one shows the face of an older cut. Both use a 96 point ring with +Z along the branch and the first vertex on +X. The last complete ring of bark has radius one.

Keep the vertex order and the custom properties on each specimen. The sampler measures the positions of the shoulder and the irregular lip, then locates the narrow scar near the centre. The vertex colours and material relief are a studio preview. The game samples the bark texture across a separate disc at each end so the grain can meet the tip without converging on a single texel.

The game uses the existing branch budget. Wide ends receive two new bands, smaller ends receive one where possible, and a crowded free tip moves its final ring towards the shoulder. A rim shared with a daughter twig stays in place. The number of sides at the shoulder determines how the shader widens a distant twig, so the radius of that row is averaged before instancing.

From the repository root, export [kiguchi.json](../../src/game/three/real/kiguchi.json) after saving a mesh edit.

```sh
blender --background --factory-startup --disable-autoexec --threads 2 art/kiguchi/Kiguchi.blend --python-exit-code 1 --python-expr 'import bpy,runpy; runpy.run_path("art/kiguchi/model.py")["measure"](bpy.context.scene)'
node_modules/.bin/tsx --test tests/real-picture-{komi,edaha}.test.ts
```

Rebuilding from the generator replaces the Blender file and JSON. Save any manual edits first.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' --python art/kiguchi/model.py
```
