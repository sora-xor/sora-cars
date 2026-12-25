# 雫　Shizuku

Open `Shizuku.blend` to examine the two wet eye surfaces in their rest pose. Each has a **Blink** shape key. The group of editable curves below the pair shows the small branching vessels. The shared surface artwork is packed with the file.

## Registration and motion

Both eyes fit the existing Hitomi eye line at 1.578 m. A ray cast into the actual cheek and lid mesh sets the seat of the dome and tear line. Each eye uses 89 columns and 29 stations, concentrated at the two margins. The final row turns under the lid. The lower meniscus, upper return, caruncle and adjacent fold have separate profiles. The negative and positive sides have opposite winding before conversion to street coordinates.

The exported `orbits.glb` stores three values per point in `_finish`. The first is the height of the added surface above the bed in metres. The second is the vertical travel in a blink, also in metres. The third stores local occlusion. The `_surface` attribute holds the horizontal and vertical coordinates in millimetres and the resting fraction between the lids. The mesh is shared by all close pedestrians, including riders and mirrored spectators.

Both surfaces join Kinu's lash geometry in memory. Within nine metres, the original short lashes give way to the two curved rows for each lid. Blink motion and retraction are applied before the common head pose in the colour and shadow passes. The fragment shader recovers the visible point on the eye from the narrowing gap between the two lids. The iris shifts with gaze and changes apparent shape with viewing angle. Reflection uses the posed optical frame, street and shop lighting and shaped sky and window highlights. A missing mesh leaves the original eye in place. A missing sheet leaves the analytic pigment, pupil and reflection.

The 1024 × 1024 `iris.png` sheet stores three linear fields. Red and green are the stroma and pigment on a 14 mm square. Blue contains the branching vessels across a 32 × 16 mm area of sclera. These projections have separate origins, scale and orientation. Varying the sampling angle between eyes keeps their patterns distinct.

## Rebuilding

Run this in a new empty Blender 5.3 scene through Blender MCP, using the absolute checkout path. The glTF exporter needs meshopt. Export precision is scoped to the bake and restored afterwards. Rebuilding replaces the editable pair and both game assets.

```python
from runpy import run_path
run_path('/path/to/sora-cars/art/shizuku/build.py', run_name='__main__')
```

Run `studio.py` the same way in a second empty scene after building Hitomi, Nagisa, Kinu and Shizuku. It uses the project's Suhada surface sheet and saves a packed `output/realism/twentyfifth/ShizukuStudio.blend`. The first camera frames the pageboy at frame 1. Frame 25 shows the silver temples. These are Cycles material studies. The offline viewer renders the real-time game materials, including the moving iris and animated gaze.

The checks in `tests/real-picture-shizuku.test.ts` cover the compressed surface, the moving aperture, handoff at distance, loading failures and the atlas. The Kinu and Hitomi tests cover the surrounding strand and eyelid geometry.
