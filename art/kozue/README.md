# 梢 · Kozue

Open [Kozue.blend](Kozue.blend) in Blender. Two neighbouring shoots share one bough. The lower lip carries the weight of the branch and the upper lip folds into a shallower groove. The final loop rolls down towards the growing tip.

Use Edit Mode on `梢 · Young forks`. Leave the vertex order intact. The custom properties `wall`, `lip0` and `lip1` index the reference opening and the six matching fibres of each lip. `apex0`, `apex1` and `pole` control the final taper and depth of the tip. Keep the subdivision modifier live. The sampler reads the control cage.

Save the scene, then run this from the repository root to measure the edited profile.

```sh
blender --background --factory-startup --disable-autoexec --threads 2 art/kozue/Kozue.blend --python-exit-code 1 --python-expr 'import bpy,runpy; runpy.run_path("art/kozue/model.py")["sample"](bpy.context.scene)'
```

The output is [kozue.json](../../src/game/three/real/kozue.json). The game fits its ratios to a free panel on the actual branch wall and closes the tips at the original leaf anchors. The Blender material and lights are for inspecting the reference form. The game uses its bark maps, local lighting, normal maps and a fine lenticel pattern on near young wood.

To regenerate the original reference in a fresh Blender session, run [model.py](model.py) from Blender's Python console with `import runpy` followed by `runpy.run_path("/absolute/path/to/art/kozue/model.py",run_name="__main__")`. This creates a new scene and rewrites the game profile. Save the scene separately to keep earlier edits.
