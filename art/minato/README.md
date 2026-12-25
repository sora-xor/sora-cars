# 三栄倉庫 · Night freight

The three open bays stand at 10, 24 and 66 metres along the first straight of Yokohama's Harbor Run. The corrugated doors, hanging tackle, inspection gallery, service panel, crates, drums and sorting hall share one Blender mesh. The game supplies the brick shell, windows, company sign, pennants and dispatch-room artwork. The closed bay at 80 metres and the perpendicular wharf retain their original fittings.

The model's origin is the centre of the front wall at grade. Blender +Y faces the apron and +Z is up. The GLB uses metres and Y up. The shared baker stores ambient occlusion in the paint and metalness, roughness and emission in the `_finish` attribute. Only the corrugated panels take the individual door colour.

Open `Sanei.blend` for the editable model and three Cycles cameras. The preview collection includes a brick wall, hand-lettered sign and wet pavement to stand in for the surrounding city. It is excluded from the game export.

To regenerate both the Blender file and `public/assets/models/minato/sanei.glb` in Blender MCP, run this in an empty scene with the local project path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/minato/build.py', run_name='__main__')
```

To reproduce from the project directory without the Blender UI, run the following command.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" \
  --python art/minato/build.py
```

Run `node_modules/.bin/tsx --test tests/real-picture-port-stores.test.ts tests/real-picture-port-basin.test.ts tests/real-picture-inn-wharf.test.ts` to check placement on both roads, fallback geometry and disposal.
