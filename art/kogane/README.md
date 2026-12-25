# Kogane · 黄金

[Kogane.blend](Kogane.blend) contains ten editable pieces for a pair of SORA club C-pillar extractors. The design is an original interpretation of a 1986 tuning accessory for the game's Hachiroku. Each side has two banks of stamped vanes, a rubber skirt, a champagne anodised lip, three retaining clips and a small enamel version of the [SORA emblem](../../src/game/three/sora-emblem.ts).

## In the game

Choose the detailed Hachiroku in Real mode and leave the rear window louvres off. Look down onto the painted strips between the quarter windows and the hatch glass. The [pair](../../public/assets/models/kogane/extractors.glb) adds 4,400 triangles to the existing rear fittings draw. The [loader](../../src/game/three/real/car-kogane.ts) fits them after the tail lamp tint so the lacquer, silver screws and fired enamel keep their baked colours.

The louvre rails occupy the same mounting strip. Cars with that option keep the original trim. Hatch damage also removes the inboard edge of the mounting strip, so the pair disappears with it and returns on repair.

## Rebuild

Use an empty Blender 5.3 scene. Save hand edits elsewhere before rebuilding. Run the following through Blender MCP with the checkout path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/kogane/build.py', run_name='__main__')
```

The [builder](build.py) uses millimetres, with +X to the driver's left, +Y aft and +Z up. The [shared baker](../bake.py) packs ambient occlusion, metalness and roughness into the single indexed mesh. The game restores the 1.424 m aft offset after decoding. The original paint and shadow buffers stay on the body.

Run the geometry, damage and loading checks from the project root.

```sh
node_modules/.bin/tsx --test tests/real-picture-cars-kogane.test.ts
```
