# 旭光石油 · SORA Motor Club

A fictional service point for the 1986 courses. The red SORA roundel comes from the game's master artwork. The petrol company, sales copy and mechanical dispenser are original designs. The counter shows a 30 litre sale at ¥118 per litre for ¥3,540. The figure is set dressing.

## Source and export

* Open `art/kyuyu/Kyuyu.blend` for the editable studio model with its packed face texture and Cycles lighting. The detailed dispenser has 116,896 evaluated triangles.
* Run `node art/kyuyu/plates.mjs` and `node art/forecourt/plates.mjs` from the repository root to regenerate the meter and service sheets. The lettering uses Chromium with the Japanese fonts on the build Mac. Both scripts use cwebp.
* The original office and workshop plates in `office.png` were generated from `office-prompt.txt`. The two rooms share a single image, with the office above the workshop. Use `cwebp -q 91 -m 6 -sharp_yuv art/forecourt/office.png -o public/assets/models/kyuyu/office.webp` for the runtime copy.
* The Blender builder expects an empty scene and the glTF exporter with meshopt support. From a checkout, run `blender --background --factory-startup --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" --python art/kyuyu/build.py`. This rebuilds both the real-time model and the editable studio file. Save any hand edits separately first.

## In the race

The runtime cabinet has 4,624 triangles. The four dispensers share one instanced batch within the chunk. Meter plates, hoses and numbers retain their own colours on every paint variant. Both mesh and plate must load before a model replaces the fallback. The bumper posts, tyre display, canopy and concrete slab are part of the city mesh. The windows use recessed image planes with a view-dependent offset and separate physical frames. The office furnishings are fixed in the image.

The service signs, fittings and colours are an interpretation of the period. They do not establish the precise appearance of any real business in 1986.
