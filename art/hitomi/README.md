# 瞳 · Hitomi

`Hitomi.blend` contains an original close spectator head with editable
rows in millimetre sections. The cheeks, nose, mouth and orbital rims
use separate sampling densities. A short transition connects the quad
rows between these regions. Try the **Call** and **Blink** shape keys in
Object Data Properties. The isolated head is centred on the eye line. The
game supplies the hair, ears, frames, 16 calibrated portrait swatches and
the interior of the cheering mouth. Each upper lid carries 32 tapered
lashes and each lower lid carries 16. The lash roots interpolate the
moving skin margins. Their tips tilt forward as the lids close.

The face build reads the five cuts from `../nagisa/combs.py`. When a cut
changes, rebuild Nagisa, then Hitomi, then Kinu in separate empty files.
Kinu reads the updated hair guides and fits the eyebrows and the hair
around each ear to Hitomi. The `Cavity` and `Cover` point attributes in
Blender hold the local shadow and the five casts.
The `Complexion` point colours continue the print over
the jaw, temple and underside of the chin. The sections at the chin
follow two soft pads and the return to the throat. The outer cheek curves
into a shallow hollow at the root of the ear. A second pad under the lobe
continues into the angle of the jaw. In `sculpt.py` the cheek and the jaw
share this contour through the mouth motion. For a new jaw,
measure the underside of the exported mesh on a 53 mm circle centered
16 mm forward of the origin. The same arc in `period-city/neck.ts`
controls the normal and colour blend between the two surfaces.
The inner brow turns into the bridge of the nose. Beneath the lower
lid, the cheek slopes into a shallow groove just outside the nostril.
The tip and bridge drift together, leaving the calibrated margins of
the eyes and the lip seam in place. The wings turn back on either side of
the rounded tip. Two pads shape the lower lip beneath the central bead
of the upper lip. The game bends the closed contact line on ordinary
pedestrians and leaves the two mouth edges free for cheering spectators.
A small cheek pad follows the arch just below the temple. The rear arc
continues through the full exposed height of the mastoid, preventing a
step behind the lobe. The upper scalp uses fewer stations to keep
the existing mesh budget. Shadow masks use 64 cosine-weighted rays per
skin vertex with a range of 23 mm for skin and 74 mm for hair.

To regenerate, open an empty Blender scene and run the following through
Blender MCP with the absolute checkout path.

```python
import runpy
runpy.run_path('/path/to/sora-cars/art/hitomi/build.py', run_name='__main__')
```

The build saves this scene and writes
`public/assets/models/hitomi/face.glb` using the project's meshopt export.
The first two components of `_finish` store vertical travel in metres.
The third holds local occlusion, with −1 reserved for lash fibres.
`_surface` carries five six-bit hair masks, two per component in cut order
with the lower bits first. The runtime selects one cast for ordinary
walkers, and also keeps the bob and part for cheering spectators. The
vertex shader unpacks the masks before interpolating them over the skin.

The mesh has 4,265 vertices and 7,864 triangles including the lashes.
The 13 fitted head variants and their fallback locks together fit the
16-bit index buffer. Check the batch again if adding a new profile,
portrait cut or section. The upper and lower margins use the same eye
columns as the lashes. Preserve the five strips between them and the
original central mouth positions when changing the surrounding skin.

The runtime puts the eye line at 1.578 m, matches each haircut and rider
joint, then drives the same poses in the colour and shadow passes. At the
lips the profile and the opening curve follow the existing mouth vault
including the interpolated points between the original corners.
Ordinary walkers keep the lips closed. A short eye movement leads the
change in their brow, cheek and lip corners. The sequence and individual
mouth width, nasal length, cheek and jaw proportions are in
`period-city/portrait-relief.ts`. The brow hairs follow the same motion.
The blink still controls the eyelid margins.

The extra head batch is used within 22–25 m. Missing data leaves the
ordinary walker geometry intact. See `tests/real-picture-hitomi.test.ts`
for the compressed mesh, motion, handoff and cleanup checks.
