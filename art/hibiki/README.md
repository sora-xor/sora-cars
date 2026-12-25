# Hibiki · SORA course loudspeakers

This is an original design for the game's 1986 event. Each unit pairs two ivory horns with an illuminated club badge. It is visual scenery and has no audio source.

Open `Hibiki.blend` to inspect the castings and cable runs or render the Cycles study. The SORA master is packed into the file. The extra lamp shaft and backdrop are studio props. The road scene supplies its own street lamps.

## Rebuild

Use a Blender installation with the glTF meshopt exporter. From the repository root, start a separate empty Blender process. This command regenerates the game mesh and replaces the editable study, so save any separate modelling work first.

```sh
blender --background --factory-startup --python-exit-code 1 --python-expr 'import bpy, runpy; bpy.ops.wm.read_factory_settings(use_empty=True); runpy.run_path("art/hibiki/build.py", run_name="__main__")'
```

The builder uses `art/roads/coachworks.py` for editable metal parts and `art/bake.py` for contact shading and compression. The game mesh has 6,012 triangles. Its Y origin is five metres above the street to preserve small details during compression. The loader restores that offset once before instancing. The two opal faces use opposite U directions and share the car texture. A generic glTF viewer will show the untinted glass without the in-game shader.

## Check placement

Run `node_modules/.bin/tsx --test tests/real-picture-{course-kit,pa-sites}.test.ts` in a shell with brace expansion. The tests decode the shipped geometry, check both roundels against the survey envelope and exercise the route layouts, including wire sag and crossing exclusions.
