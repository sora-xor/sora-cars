# 廻廊 · Kairō

On the Nikkō approach, look along the gallery from the station entrance.
The rails turn the corner above the three sliding windows. The inn opposite
has a striped linen shade at the street and a line of glazed tile stops over
its first balcony. At Hakone, carved lanterns flank the inn entrances.

## Parts

The four workshop collections in `Kairo.blend` preserve the editable
joinery, stone and fabric. Dimensions are in metres. Blender +Y faces
the street and Z points up. The studio has separate views of the stone
light, gallery and full assembly.

| Asset | Fitting | Triangles |
| --- | --- | ---: |
| kouran | 2.16 m cedar railing centred on a capped post at deck level | 652 |
| nokigawara | 2.52 m course of glazed tiles aligned to the roof fascia | 1,066 |
| himaku | Two striped linen panels suspended from a bamboo head rail | 988 |
| ishidoro | Carved stone lantern seated on the existing 1.25 m plinth | 1,480 |

The cedar rails follow each open frontage and return along wider alleys.
The tenons project beneath the floor. Upper eaves on the inns and short
merchant roofs take a row of glazed tile stops. The deep lower eaves of
the inns keep their own existing tiles. A shade fits the longer side of a
wide inn, leaving space around the gate lights and the entrance. The
number and length of drops follow the site and remain stable across
chunk rebuilds. The game instances the four meshes in Real mode.

The open half rounds, beveled lips and three-comma crests share their
profiles with the other street roofs through `art/kawara.py`.

## Rebuild

In a new, empty Blender scene with glTF export enabled, run this through
Blender MCP using the local project path.

```python
import runpy
runpy.run_path('/absolute/path/to/sora-cars/art/kairo/build.py', run_name='__main__')
```

Make reproducible changes in `fittings.py`. The script imports the
joinery palette and mesh helpers from `art/hashira/fittings.py`, then
uses `art/bake.py` to bake contact shading, finish and emission. It
replaces the scene and the four Meshopt files in
`public/assets/models/kairo/`. Keep manual edits separately.

Run `node_modules/.bin/tsx --test tests/real-picture-kairo.test.ts`
to check mesh openings, the carved cap, tile and rail seams, gate
clearance and both picture modes at the first inns and houses.
