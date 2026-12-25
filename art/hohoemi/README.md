# 微笑み · Hohoemi

The seated driver notices a movement, brakes, takes a breath and smiles. The study follows the same expression weights as the game for six seconds. Open `Hohoemi.blend` and scrub the timeline at frames 15, 44, 61, 82 and 115. The view isolates the underlying face and brow shapes. The neutral orbital reference indicates where the eyes sit. Hair, moving lids, teeth, clothing, lighting and the final skin are rendered in the game.

## How the two versions correspond

* The existing Iki study supplies the fitted head, brow points, rest coordinates and four broad poses. A further four fields lift the cheek, draw the inner brow inward, flare the nostrils and purse the lips. A small correction leaves the cupid’s bow rounded over the upper incisors.
* Three of the primary and three of the new poses are bilateral pairs. Each side takes a different fraction of the expression. The two remaining poses stay centred. This gives 14 animated Blender keys and 14 linked controls on the brow mesh.
* The game samples the additional fields in the vertex shader at the rest position. The 640 × 768 linear RGB image contains four 320 × 384 tiles. Each texel spans 0.5 mm. The RGB values encode game XYZ displacement, with 128 as zero and 32 levels per millimetre. The left and right channels share each field. Increasing image Y runs downwards from eye level. The new map uses the existing Iki registration.
* The game varies the lateral bias continuously across the face. Blender blends the two sides of each control across the same width. At the strongest smiles each key is limited to 1, so there can be small differences in the transition across the centreline. The recess behind the lips stays rigid with the seated head. The individual lids, brows, lashes and jaw keep independent timing.
* The sampler is optional. With only Iki available, the original shape fields still deform the face. The captured sequence uses the full set. Timing in the game varies between seats and follows race inputs.

## Rebuild

Run from the SORA Cars root with project dependencies installed and Blender 5.3 available. The first command records the controls and the second writes the scene and the runtime texture. Use an empty Blender instance.

```sh
node_modules/.bin/tsx art/hohoemi/poses.ts
blender -b --factory-startup --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' -P art/hohoemi/build.py
blender -b art/hohoemi/Hohoemi.blend --python-exit-code 1 -P art/hohoemi/check.py
node_modules/.bin/tsx --test tests/real-picture-{hohoemi,cheering,shaft-sweep,driver-wisps}.test.ts
```

The Blender check compares the active face and brow controls at seven times and all 491,520 samples in both the packed and external maps. The TypeScript checks compare all 145 samples of the recorded controls with the current runtime, exercise frame rate changes and rewinds, probe the four displacement fields and check ear, hair and jaw motion.
