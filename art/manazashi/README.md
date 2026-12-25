# 眼差し　Manazashi

This Blender study fits the close hair, eyebrows and lashes to the game's [original seated driver](../../public/assets/models/driver/PROVENANCE.md). The silhouette and side part are based on the [Kasuri groom](../kasuri/README.md). The look is an interpretation of Japanese motor club styling in 1986.

## Inspect the model

Open `Manazashi.blend` in Blender 5.3. The seated clay head and the earlier groom are fitting references. Collection 04 contains 559 loose hairs, 430 brow hairs, 126 upper lashes and 58 lower lashes. The eye shader, blink and direct lighting run in the game. The clay reference has no game materials.

## Rebuild

From the project root, extract the reference from the existing driver GLB. This reuses the project's Draco decoder.

```sh
mkdir -p output/real-manazashi
node art/kasuri/scan.cjs output/real-manazashi/head-fit.json
```

In an empty Blender scene, run the following in the Python console with your local path. It writes both the Blender file and `src/game/three/real/manazashi.generated.json`. Back up hand edits before regenerating.

```python
import runpy
runpy.run_path('/path/to/sora-cars/art/manazashi/build.py', run_name='__main__')
```

The builder projects each eyebrow against the actual skin surface and fits the lashes to the visible cornea. It generates the same fine sections every time. Each exported row starts with a category, the full strand width in micrometres and relative dye in hundredths. The remaining triples are eye-relative positions in hundredths of a millimetre, in game axes.

## Runtime checks

At close range the game combines the extra strands and more finely subdivided hair sections into one mesh. The lower detail level reuses Kasuri. The driver's lashes follow the same lid curves as the corneal material. Spectators use their own anatomical fit on the Hitomi head. The tests check both sets of measurements.

```sh
node_modules/.bin/tsx --test tests/real-picture-{manazashi,kasuri,spectator-eyes,hitomi}.test.ts
```
