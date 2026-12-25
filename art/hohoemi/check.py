"""Verify the saved scene, driver controls, and orientation of both atlas copies."""
from pathlib import Path
import json
import runpy
import bpy
import numpy as np

here = Path(__file__).resolve().parent
lib = runpy.run_path(str(here/'build.py'))
scene = bpy.context.scene
frames = json.loads((here/'motion.json').read_text())
face = scene.objects['Seated fit']
brows = scene.objects['Brow follicles']
assert len(frames) == scene.frame_end == 145
assert len(face.data.shape_keys.key_blocks) == 15
assert len(brows.data.shape_keys.animation_data.drivers) == 14
for n in (1,15,44,61,82,115,145):
    scene.frame_set(n)
    weights = frames[n-1]
    for i,name in enumerate(lib['base']['NAMES']+lib['NAMES']):
        for sign,tag in [(-1,' −X'),(1,' +X')] if lib['WEIGHT'][i] else [(0,'')]:
            expected = min(1,weights[i]*(1+sign*lib['WEIGHT'][i]*weights[-1]))
            for ob in (face,brows):
                k = ob.data.shape_keys.key_blocks[name+tag]
                assert abs(k.value-expected)<1.e-5,(ob.name,k.name,n,k.value,expected)
field = lib['atlas']()
packed = bpy.data.images['Hohoemi • displacement']
assert packed.packed_file
disk = bpy.data.images.load(str(lib['DEST']),check_existing=False)
disk.colorspace_settings.name = 'Non-Color'
for im in (disk,packed):
    assert im.colorspace_settings.name == 'Non-Color'
    actual = np.empty_like(field)
    im.pixels.foreach_get(actual.ravel())
    assert np.max(abs(actual[::-1]-field)) < .51/255
print('Verified 14 controls on both meshes at seven times and all 491,520 displacement samples')
