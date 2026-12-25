# 渚 · Nagisa

Open `Nagisa.blend` for the five editable studies. The crop, parted wave,
pageboy, gathered sweep with pinned roll and silver temples each have their
own collection. The auricle meshes are linked across the studies. Each
haircut has a continuous underlayer, 48 main locks, six shorter sections
over the brow and 64 fine sections including 12 over the crown. Each
underlayer has 44 tapered ends at the part, fringe, temples and nape.
Sixteen additional bent locks arc over the crown. Each has independent
lift and twist, with narrower locks passing between the broader ones.
Their anchors sit below the surface to avoid blunt ends in profile.
The forelocks curve away from the part in two asymmetric banks.
The higher bank rolls back over the part and separates into shorter
sections over the ear. Adjacent sections share the curve while their
ends stagger in height, sweep and depth. The side part has the highest
roll. The gathered hair turns in earlier to expose the temple. At the
back, the cropped hems turn in towards the neck under the occipital
ridge. The pageboy turns out over the shoulder and holds its volume
over the ear. Its longer temple sections turn under the cheekbone
together before their tips separate at the jaw.

Edit the forehead opening and ear clearance in `edge`. The two banks
over the part share a curl in `trim`. The exposed ends take their final
shape in `graduate` before the cross section is fitted. It works from the
tip towards the root on both the compact locks and Kinu’s full guides.
The first few rows of the foundation pick up colour from the skin
where the shorter growth turns behind the ear.
The two ears use 21 radial sections with a rolled rim, forked antihelix,
triangular fossa, recessed concha, tragus and attached lobule.

In the export, the foundation rings taper from 64 columns along the
hairline to eight near the crown, freeing space for the fine ends and
ear folds in the 16-bit batch. Kinu reads the full guide grid and the
original lengths from `base` and `sweep`. The fine ends stay visible
under its close-up waves.

To regenerate, start an empty Blender file and run the following with
Blender MCP, substituting the absolute path to the checkout.

```python
import runpy
runpy.run_path('/path/to/sora-cars/art/nagisa/build.py', run_name='__main__')
```

The script recreates the editable scene and exports
`public/assets/models/nagisa/groom.glb`. All five cuts use the same eye-line
origin as Hitomi. The display spacing in Blender is excluded from the GLB.
After changing the cuts, rebuild Hitomi followed by Kinu. The face bake
reads these same sections to capture the shadow of each fringe and
sideburn. The close hair and brows follow the new sections and lids.

The first component of `_finish` identifies cuts 0–4 and ears 5. The
second records local occlusion from 32 rays per vertex. Recessed locks
and ear folds get darker paint and a broader specular response. In the
`_surface` vector the first two components follow the comb, and the third
distinguishes the foundation from raised locks and the fine outer strands.

The closest portrait range uses one extra batched draw. Only the selected
cut and one pair of ears draw on each person. Hair and ears move with
Hitomi, including its riding pose, left-handed supporters and eyewear.
The full cut replaces the coarse crown and both banks of Hane locks.
If the salon mesh is unavailable, Hane and the original crown stay visible.
The close cuts share the same 22–25 m range as the detailed face. See `tests/real-picture-nagisa.test.ts` for coverage.
