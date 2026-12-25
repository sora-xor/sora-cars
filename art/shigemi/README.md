# 茂み · Layers of the canopy

[Shigemi.blend](Shigemi.blend) is the editable source for the measured profiles used by `src/game/three/real/nature-shigemi.ts`. The study was built with Blender 5.3 over a dedicated local Blender MCP session. The meshes have 73,481 faces in total. They are reference geometry for the game.

| Frame | Camera | Subject |
| --- | --- | --- |
| 1 | Sprays | Ten species, seven overlapping shoots each |
| 2 | Kuro matsu | A black pine pad with 160 shoots |
| 3 | Needles | An oblique close view across the outer needles |

The model uses the project's existing Wakaba forms. Mesh coordinates are in metres, Z up. Edit in local space, preserving each object's `shigemi` property and the point-domain Boolean `blade` attribute. This attribute separates the leafy ends from their supporting wood. The exporter reads the base mesh in local coordinates. Apply the intended mesh changes before sampling.

The ten small sprays are divided into four wedges. The sampler measures the depth in each wedge between the 13th and 87th percentiles. The four values determine the fold and the two directional biases. A separate full-spray measurement gives the spread. The broad pine uses 16 overlapping sectors. Each records the radial extent and two heights, excluding the longest individual needles.

## Export edits

Save the edited file. From the project root, this updates the small runtime JSON from the existing meshes.

```sh
blender --background --factory-startup --disable-autoexec art/shigemi/Shigemi.blend --python-exit-code 1 --python-expr 'import bpy,runpy; runpy.run_path("art/shigemi/model.py")["sample"](bpy.context.scene)'
```

## Rebuild from the original shoots

This overwrites both the Blender file and the JSON. Keep a copy of any hand edits first.

```sh
blender --background --factory-startup --python-exit-code 1 --python-expr 'import bpy,runpy; bpy.ops.wm.read_factory_settings(use_empty=True); runpy.run_path("art/shigemi/model.py")["build"]()'
```

The three saved cameras use Cycles. Their studio lighting and leaf colours are for inspecting the shapes. The game uses its own directional lights, material atlases, branch normals and shadows.
