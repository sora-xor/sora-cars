# 面影 · Omokage

Two fitted lip surfaces follow the original seated head through Iki's expressions. Open `Omokage.blend` and scrub from the rest pose at frame 1 through the smile at 25, pressure at 56 and breath at 85. The scene returns to rest on frame 102. The hair, clothes, eyes and crowd are separate game assets.

## Rebuild

Run these commands from the project root with Blender 5.3. The first command replaces the local study and relief map. It loads the head and expression action from `art/iki/Iki.blend` and uses the pose functions in `art/iki/build.py`.

```sh
blender -b --factory-startup --python-exit-code 1 --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' -P art/omokage/build.py
blender -b art/omokage/Omokage.blend --python-exit-code 1 -P art/omokage/check.py
node_modules/.bin/tsx --test tests/real-picture-{omokage,temples,auricles,crown}.test.ts
```

## Registration

The two 321 × 49 grids sample the same displacement field as the texture. The head defines the depth at each point. A 0.07 mm clearance separates the surfaces in Blender. The origin of the field sits on the centreline 72.74 mm below the eyes. Increasing image Y runs down the face. The 1024 × 512 linear RGB texture covers 56 × 28 mm at 54.6875 μm per texel. Red and green hold negative derivatives of height, centred at 0.5. Blue combines the lip mask and an irregular diffuse response at the folds.

The renderer uses the existing deforming face meshes. The driver samples the field at rest coordinates. The walker code remaps the centre of the field to the curve of each portrait's mouth, leaving the moving jaw, teeth and tongue independent. The optional texture shares a single loader instance for both materials. If unavailable or too small to resolve, the existing face colour remains in place.

The study is procedural. It does not measure an actor's lips. The check compares both image copies, each vertex, face winding and the driven shape weights at six animation times. For a close visual check see the matching shots in the Omokage viewer, especially *At rest*, *Drawing breath* and *At full voice*.
