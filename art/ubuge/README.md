# Ubuge · 産毛

This scene fits 184 primary lashes and 108 finer neighbours to the four [Suiren](../suiren/README.md) folds. Open [Ubuge.blend](Ubuge.blend) and scrub frames 8 through 22. The upper and lower fans are separate meshes with absolute shape keys. Frame 13 shows contact. Each fan follows the same reference head as the game’s seated driver. The [driver provenance](../../public/assets/models/driver/PROVENANCE.md) covers the underlying CC0 references.

## How the fit works

The main row emerges 0.25–0.42 mm behind the wet edge. The finer row sits 0.425–0.576 mm behind it. Each guide begins on the triangles of the moving fold. For open, half-closed and closed positions the builder walks the triangles to the desired distance along the vertical section, then seats the base 19 micrometres inside the surface. Shorter neighbours emerge a little farther from the edge.

Each row of [ubuge.generated.json](../../src/game/three/real/ubuge.generated.json) stores a tag (6 upper, 7 lower), diameter in micrometres, dye intensity in percent, Y and Z travel, the mid-blink Z correction and a sequence of XYZ stations. The primary hairs have five stations each. The finer row has nine. Distances are signed micrometres relative to the seated eye line. Both fans rotate about their moving roots. The shared turn angles are in radians. The Blender version uses six-sided tubes and 17 poses. The game starts with the same centrelines and stores moving root offsets as signed 16-bit attributes. [driver-strands.ts](../../src/game/three/real/driver-strands.ts) fits the free shafts to each speaker’s portrait with individual length, lift, outward sweep and thickness. Both rows retain their measured anchors. The lower shafts curve out over the malar pad. Each follicle follows the fraction of lid travel at its own height when the driver squints.

The primary row shares the groom draw. A second draw uses the same filament material for the 108 finer lashes on named drivers inside 1.10 m. Its geometry is built on first use and cached per driver. This adds 1,944 vertices and 1,728 triangles per cached fit. The extra row fades between 0.72 m and 1.10 m. Guest drivers keep a single row. The [lash tests](../../tests/real-picture-driver-lashes.test.ts) cover all eight fittings, including a seat changing from named to guest and back.

The brow guides come from [Manazashi](../manazashi/README.md). The game treats the inner two sample positions of each guide as cubic Bézier handles and preserves the two endpoints. A nearly straight hair uses just three stations, including a midpoint for the taper. The tightest curves get up to ten. The brow, loose fringe and primary lashes share one draw. The test in [real-picture-ubuge.test.ts](../../tests/real-picture-ubuge.test.ts) checks all 430 brow guides for endpoint drift and abrupt changes of direction.

## Repeat the checks

Run these commands from the game root with Blender on your path. The first command opens the saved scene without saving changes. It compares each tube ring to the motion encoded in the game data over 15 frames. The second checks the packed ribbon geometry and all five spectator hairstyles.

```sh
blender --background --factory-startup art/ubuge/Ubuge.blend \
  --python-exit-code 1 --python art/ubuge/check.py
node_modules/.bin/tsx --test tests/real-picture-{driver-lashes,lid-margin,ubuge,suiren,kinu,nagisa,manazashi,komagami}.test.ts
```

To change the fit, edit [build.py](build.py) and run the following. The script loads Suiren as a reference and replaces Ubuge.blend and its generated JSON. Save manual variants separately.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python-expr 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)' \
  --python art/ubuge/build.py
```

For the crowd hair, see [Nagisa](../nagisa/README.md) and [Kinu](../kinu/README.md). The geometry defines the visible shapes. A small correction in the colour pass keeps the finest projected strands from breaking up near the camera. It leaves the tips, broad locks and shadow geometry untouched.
