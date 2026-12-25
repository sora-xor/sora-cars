# すずらん · Shopping street lamp

An original suspended twin-globe lamp for the shopping streets in SORA Cars. The curved arms and glass covers draw on the suspended fittings in [Hitachi Review, January 1964, fig. 5](https://www.hitachihyoron.com/jp/pdf/1964/01/1964_01_14.pdf#page=2). [Mitsubishi Electric's 1960 survey](https://www.giho.mitsubishielectric.co.jp/giho/pdf/1960/6001.pdf#page=187) describes the mixed light of shopping streets. [Iwasaki's Gosen retrofit account](https://www.iwasaki.co.jp/tech-rep/facility/54/) describes a previous installation with two 80 W mercury lamps per post. That account gives no installation date. The casting, colour, scale, optics and locations in this game are artistic choices for the 1986 setting.

## Editing

Open `Suzuran.blend` in Blender 5.3. The first collection contains an enamel mast with a cast plinth and ballast panel, the arched arms with double-sided flower bosses, and the caged opal globes. The second collection holds a road-facing camera and two studio lights. The subdivision and bevel modifiers and procedural material nodes are for the Cycles study.

The rebuild script uses `../roads/coachworks.py` and `../bake.py`. From the project root, with Blender on the path, run the following in a new empty scene. This regenerates both the Blender source and the game mesh, replacing any manual changes to either file.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' \
  --python art/suzuran/build.py
```

Alternatively, use Blender MCP's execute_blender_code tool in an empty scene and call `runpy.run_path` on the absolute path of `build.py` with `run_name='__main__'`. The script checks the active scene before building.

## In the game

* The game loads `public/assets/models/suzuran/suzuran.glb` on eligible Real routes. The bake exports one indexed, meshopt-compressed mesh with 3,396 triangles, per-corner normals, occlusion in vertex paint and a packed material attribute. The runtime supplies the district enamel colour, controlled fluting, dusk response and wall spill.
* Coordinates are in metres. In the game the globe centres lie at (±0.50, 3.74, 0), the tip at 4.208 and the base 90 mm below pavement level. The cloth is built by the street generator. Its two rails extend toward local −X. The opposite kerb uses a half turn about the vertical axis.
* The street keeps the existing simpler fittings while the geometry streams or if it fails to load. The Hakone and Nikkō resort stretches retain their timber fixtures. Pixel and Clean keep the original street lighting.
* `node_modules/.bin/tsx --test tests/real-picture-suzuran.test.ts` checks the compressed geometry, lamp transforms, beacons, wall spill, banner choices, chunk boundaries and Kanda hi-fi shop tile clearance.
