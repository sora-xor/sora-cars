# 小岸 ・ Kogishi

Open Kogishi.blend to edit the two furnishings. Each collection has its
own origin on the gallery floor. Metres, Z up, +Y towards the street.
The workshop display offsets are applied after export.

- 紅葉鉢 holds a trained maple, a glazed oval basin and a raised timber
  stand. The 144 palmate leaves roll along a raised midrib. Their two faces
  catch light independently above and below. Forty-eight shoots emerge
  from twelve branches above a shallow layer of grit and moss.
- 雪洞 holds the lamp, turned brass, curved braces, eight lacquered ribs
  and braided tassels. The game shades the thin internal hoops separately
  from the physical ribs. The filament sits 1.381 m above the floor.

Run the following in an empty Blender 5.3 scene from the repository root
to rebuild the blend file and the two packed models.

```sh
blender --background --factory-startup --python-expr 'import bpy; bpy.ops.wm.read_homefile(use_empty=True)' --python art/kogishi/build.py
```

The game uses the existing lit joinery material and at most one batch
per model in each visible street chunk. See
`src/game/three/period-city/kogishi.ts` for placements and
`tests/real-picture-kogishi.test.ts` for the geometry and in-game checks.
