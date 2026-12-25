"""Reopen Urumi.blend and compare the runtime data with the modeled film."""
from pathlib import Path
import bpy
import numpy as np

scene=bpy.context.scene
assert scene.name.startswith('Urumi')
file=Path(bpy.data.filepath).resolve()
source=file.parents[2]/'public/assets/models/urumi/lake.png'
packed=bpy.data.images['Urumi • slopes and relief']
assert packed.packed_file and packed.packed_file.data==source.read_bytes()
pixels=np.empty(512*512*4,dtype='f')
packed.pixels.foreach_get(pixels)
atlas=pixels.reshape((512,512,4))[::-1]
assert np.isfinite(atlas).all()
start=scene.frame_current
peak=0.
points=0
for frame in range(8,23):
    scene.frame_set(frame)
    deps=bpy.context.evaluated_depsgraph_get()
    for key in ['L ','R ']:
        def samples(name):
            ob=bpy.data.objects[key+name].evaluated_get(deps)
            p=np.empty(len(ob.data.vertices)*3,dtype='f')
            ob.data.vertices.foreach_get('co',p)
            return p.reshape((-1,3))*1000
        rail=samples('Lower fold')[::9]
        film=samples('Meniscus').reshape((32,-1,3))
        x=-11+24*(np.arange(19,495)+.5)/512
        expected=np.stack([np.interp(x,np.linspace(-10.12,12.2,65),line) for line in rail.T],axis=1)
        expected=np.broadcast_to(expected,film.shape).copy()
        expected[:,:,2]+=(-.48+.96*(np.arange(0,128,4)+.5)/128)[:,None]
        expected[:,:,1]-=(atlas[384::4,19:495,2]-.125)*.12/.84
        error=np.max(np.abs(expected-film))
        assert error<.0004,(key,frame,error)
        peak=max(peak,error)
        points+=film.shape[0]*film.shape[1]
scene.frame_set(start)
assert all(np.ptp(layer[:,:,2])>.35 for layer in (atlas[:384],atlas[384:]))
print('Packed image matches the game. Checked',points,'moving film samples. Peak error %.3f micrometres.' % (peak*1000))
