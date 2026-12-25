# 息 · Iki

Open `Iki.blend` and scrub frames 1 to 102 at 24 fps. The markers show rest, notice, smile, concentration and an intake of breath. The visible head is a 17,274-vertex fitting mesh. The four shape keys on **Seated fit** also drive 430 hairs on **Brow follicles**. **Orbital fit** is a fixed eye reference for checking clearance. This scene isolates facial movement. The game supplies the materials, hairstyle, eyelids and seated body.

## Rebuild from the game checkout

Use the existing seated driver and the project's Draco decoder. The CC0 sources and credits are in [the driver provenance notes](../../public/assets/models/driver/PROVENANCE.md). The eyebrow curves come from [Manazashi](../manazashi/README.md).

```sh
mkdir -p output/real-iki
node art/kasuri/scan.cjs output/real-iki/head-fit.json
blender --background --factory-startup --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" --python art/iki/build.py
```

This writes both the study and the displacement map. Save any hand edits to a separate file first. Edit `poses()` in `build.py` to change the shared deformation. The bake uses the function directly, so edits made only to the Blender keys stay in Blender.

## In the game

The four cells of `public/assets/models/iki/expressions.png` contain concentration and smile across the top, then inhale and brow lift. Each cell has 320 × 384 samples, spaced 0.5 mm apart, with the eye midpoint at (160, 104). Image rows run down the face. The three linear channels store signed game-space XYZ offsets at 16 counts per millimetre, with 128 as zero. Preserve this orientation and skip colour conversion. The vertex shader always samples the full-resolution level.

`driver-expression.ts` mixes the poses with steering, speed, brake, boost and a separate breath for each seat. Small changes to the lip arc and the balance between left and right are applied in the game. Eyelids, jaw lining, brows and hair follow the same head turn. Only the loose hair receives the short secondary motion. Spectators have their own expression timing in `period-city/cheering.ts`. Their headwear and hair follow the pitch of each call.

Run `node_modules/.bin/tsx --test tests/real-picture-{iki,komagami,portrait-relief}.test.ts` from the game root to check the two casts.
