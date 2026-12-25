# Ramune • ラムネ

Open **Ramune.blend** for the soda machine at the platform. Camera 04 shows the glass phone booth and the cabinet, camera 05 looks into the sample rows, and camera 01 shows the entire taxi stand. The studio imports a self-contained copy of [Night shift](../yakou/README.md). Only the six parts in the ラムネ collection are exported.

The 7,656-triangle mesh occupies a one-metre bay on the sidewalk. It faces Blender +Y and game −Z. The steel shell takes a local enamel colour while the paper labels, header, drink samples, indicator buttons and delivery flap keep their original finishes. The game shares one indexed mesh across the instances, restoring the original cabinet when the model is unavailable. The designs and lettering are original.

Start a Real practice run on Midnight Circuit. Look for a blue cabinet on the right about 80 metres from the start, then a red one on the left near 190 metres. The shops and parking bays on Sakura Pass have their own arrangement.

## Rebuild

Run the Blender MCP example from [Night shift](../yakou/README.md) with `art/ramune/build.py` in an empty Blender 5.3 scene, or use the following from the project root. Save any hand edits separately before rebuilding. The complete rebuild uses the saved Night shift blend as a studio backdrop.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/ramune/build.py
node_modules/.bin/tsx --test tests/real-picture-ramune.test.ts
```
