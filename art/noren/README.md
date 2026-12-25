# 暖簾 ・ Dyers' cotton

An original study for SORA Cars. The soba shop and its hand-drawn そば
lettering are an interpretation of a 1986 doorway. The recipe uses only
Blender's Python and NumPy. It has no external font or texture dependencies.

## Model

Open `Noren.blend` in Blender 5.3 and render the active camera in Cycles.
The bamboo rail, brass fittings, six folded loops, double hems and stitching
are separate from the two cloth surfaces. Each panel is 550 mm by 720 mm
before draping, with 216 by 240 quads and a 1 mm solidify modifier. The
attribute named Rice paste is the resist mask under the indigo dye. Its brush
strokes follow the two panels as they part. The cedar doorway and lit shōji
behind it provide the studio setting.

To rebuild, start with an empty scene and run `build.py` from the Blender
Python console.

```python
import runpy
runpy.run_path('/absolute/path/to/art/noren/build.py', run_name='__main__')
```

This writes the blend file and
`src/game/three/period-city/generated/noren.json`. The latter samples the
panel meshes at seven warp threads and four heights, in integer millimetres
of displacement from the hanging rectangle. No render is needed to export.

## In the street

`period-city/noren.ts` fits the samples to the actual width and drop of a
doorway, recomputes smooth normals in the fitted frame and leaves open slits
through to the shop behind it. The three short ties and cloth cost 42
triangles per panel. The rendering uses the city's existing materials. The
illustrated inn crest stays on the inn cloth, while そば and 甘味 draw from the
same type atlas as the other signs on shop cloth. The dye lettering in the
studio file and the running stitches are for close inspection in Blender.

The mountain kiosks include the Tōbu Nikkō soba concession and Hakone-Yumoto
buns counter. The painted ryokan crests also take a small amount of warm light
through the cotton at night. The dressing is confined to Real mode. The
counter names and fittings are artistic choices for the existing trades in
the game. They do not document the tenants of a specific historical building.
