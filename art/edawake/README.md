# 枝分かれ · Edawake

Open **Edawake.blend** in Blender 5.3. The study looks across a bough at the shoulder of a thinner branch. In Edit Mode, two faces of the parent give way to a six-edge opening. Three further loops shape the swelling on the lower lip and the recess inside the bend. The cage has 104 vertices and 94 quads. The subdivision modifier and procedural material are for inspection in Blender.

## Working with the model

Edit the positions on the three shoulder loops and keep the vertex order, object name and custom properties. The point lists in `row0`, `row1`, `row2`, `row3` and `arm` identify the window, the intermediate stations and the free arm. The exporter measures each shaping point as a distance along the branch and a radial offset. The game scales these measurements onto the actual tree skeleton. At the first loop it rolls the profile out of the parent wall in proportion to the young branch radius. This keeps the lip close to the wall even on long limbs.

Save a copy of the scene before editing. From the game root, export the current shape with

```sh
blender --background --factory-startup --threads 2 --disable-autoexec art/edawake/Edawake.blend \
  --python-exit-code 1 --python-expr \
  'import bpy,runpy;runpy.run_path("art/edawake/model.py")["sample"](bpy.context.scene)'
```

The export updates `src/game/three/real/edawake.json`. In the game, each close broadleaf branch keeps track of the bough it grew from. Two closely spaced sections along the bough frame the base of each child where there is room. A suitable patch between sections supplies two quads for the new opening. The cut stops short of the tip. The rim shares positions, radial expansion, colour and the shading frame with the parent. A second coordinate chart carries the grain over the shoulder and into the new limb. If the fork is too steep or the surface is already occupied, the original overlapping attachment is retained. Medium and distant trees keep their original bark meshes.

The original mesh was built through Blender MCP. The scene has a copy of the script in the Text Editor. Run `build()` from the companion `model.py` in a factory scene to recreate the cage, camera, lights and materials.
