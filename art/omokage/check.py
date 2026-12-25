"""Check the distributed study and the linear relief used at run time."""
from pathlib import Path
import bpy
import numpy as np
import runpy

here = Path(__file__).resolve().parent
build = runpy.run_path(str(here/'build.py'))
scene = bpy.context.scene
master = scene.objects['Seated fit']
expected = build['plate']()
packed = bpy.data.images['Omokage • lip relief']
assert packed.packed_file and packed.colorspace_settings.name == 'Non-Color'
raw = bpy.data.images.load(str(build['DEST']),check_existing=False)
raw.colorspace_settings.name = 'Non-Color'
for image in (raw,packed):
    actual = np.empty_like(expected)
    image.pixels.foreach_get(actual.ravel())
    diff = abs(actual[::-1]-expected)
    assert np.max(diff)<1.01/255, np.max(diff)
head = build['BVHTree'].FromPolygons([v.co*1000 for v in master.data.vertices],
                                     [p.vertices[:] for p in master.data.polygons])
for side,name in [(-1,'Cupid’s bow'),(1,'Lower roll')]:
    ob = scene.objects[name]
    points,_ = build['sculpt'](head,side)
    assert len(points)==len(ob.data.vertices)==15729
    xyz = np.empty((len(points),3),dtype='f')
    ob.data.vertices.foreach_get('co',xyz.ravel())
    assert abs(xyz-points).max()<1.e-6
    assert all(p.normal.y<0 for p in ob.data.polygons)
    for frame in [1,13,25,56,85,102]:
        scene.frame_set(frame)
        for key in build['fit']['NAMES']:
            def weight(obj):
                return obj.data.shape_keys.key_blocks[key].value
            assert abs(weight(ob)-weight(master))<1.e-5
        if frame==85:
            assert weight(ob) == weight(master)
            assert ob.data.shape_keys.key_blocks['Inhale'].value>.8
print('Omokage verified • two 15,729-point lip meshes, six poses, packed and live relief')
