"""微笑み · Shape the soft tissue around the fixed eye and jaw landmarks."""
import json
from pathlib import Path
import runpy

import bpy
from mathutils import Vector
import numpy as np

HERE = Path(__file__).resolve().parent
IKI = HERE.parent/'iki'
DEST = HERE.parents[1]/'public/assets/models/hohoemi/actions.png'
base = runpy.run_path(str(IKI/'build.py'))
ramp = base['ramp']
NAMES = ['Malar lift','Brow knit','Nasal flare','Lip purse']
WEIGHT = [-.36,1,0,-1,.69,-.61,.32,0]


def actions(x,y):
    """x from the midline, y down from eye level. Return XYZ travel in mm."""
    a = abs(x)
    side = np.tanh(x/7)
    def mass(cx,cy,w,h):
        return np.exp(-((a-cx)/w)**2-((y-cy)/h)**2)
    # Meet the sealed eye surround and leave both canthi in place.
    free = 1-ramp(-15,-6,y)*(1-ramp(6,12.5,y))*ramp(8,15,a)*(1-ramp(49,55,a))
    envelope = free*(1-ramp(67,78,a))*ramp(-49,-33,y)*(1-ramp(107,133,y))
    def pack(*axes):
        return np.stack(axes,axis=-1)*envelope[...,None]
    # Lift a bank of tissue from the commissure up over the cheekbone.
    # The dimple returns into the cheek, clear of the vermilion.
    roll = mass(38,28,21,16)
    lid = mass(33,12,14,6)
    tip = mass(21,73,12,11)
    dimple = mass(28,70,3.6,6.5)
    wing = mass(17+.57*(y-41)-.006*(y-41)**2,57,3.35,15)
    # A smile lifts the middle of the lip as well as the corners.
    # Round the centre over the incisors without losing the cupid’s bow.
    arch = mass(0,73,6.2,6.5)+.38*mass(0,69,14,9)
    malar = pack(side*(.82*roll+1.96*tip+.42*lid),
                 2.09*roll+1.54*lid+2.17*tip+1.09*arch-.63*mass(46,2,10,12),
                 2.26*roll+.96*lid-1.29*dimple-.67*wing-1.36*tip)
    # Keep the tail high while the inner brow pulls in and rotates down.
    head = mass(14,-16,13,10)
    tail = mass(43,-19,10,9)
    knot = mass(5,-13,4.7,9)
    knit = pack(side*(-1.91*head-.75*knot+.48*tail),
                -2.1*head+.84*tail-.73*knot,
                .91*head+1.05*knot-.64*mass(1,-11,2,11))
    # The wing of the nostril opens ahead of the jaw. Carry a little of
    # that motion into the paired ridges above the lip.
    ala = mass(14,41,7.8,7.5)
    lip = mass(8,62,10,8)
    flare = pack(side*(1.74*ala+.45*lip),
                 1.05*ala+.74*lip-.32*mass(0,42,5,8),
                 .74*ala-.43*mass(20,43,3.3,8)+.56*lip)
    # Round both lips as the breath escapes. Preserve contact order
    # across the two rolls even when the driver is pressing the lips.
    rim = mass(0,73,19,9)
    chin = mass(0,94,20,12)
    purse = pack(-side*(2.86*tip+1.12*rim),
                 -.94*tip+.58*chin+.34*rim,
                 2.61*rim+.67*tip+1.1*chin-.71*mass(0,85,16,3.9))
    return malar,knit,flare,purse


def atlas():
    y,x = np.indices((384,320),dtype=float)
    keys = actions(x*.5-80,y*.5-52)
    rgb = np.vstack((np.hstack(keys[:2]),np.hstack(keys[2:])))
    assert np.isfinite(rgb).all() and abs(rgb).max()<3.96
    out = np.ones((768,640,4),dtype='f')
    out[:,:,:3] = np.rint(128+32*rgb)/255
    return out


def rig(ob,master,frames):
    data = ob.data.shape_keys
    data.animation_data_clear()
    xyz = np.array([v.co[:] for v in ob.data.vertices])
    x,d,y = xyz.T*np.array([[1000.],[1000.],[-1000.]])
    # Start from the same four primary targets as Iki. Rebuild the
    # centre of the upper lip with the arc used by the renderer.
    poses = list(base['poses'](x,y))
    poses[1][:,1] += np.exp(-.017*x*x-.006*(y-73)**2)
    poses.extend(actions(x,y))
    for name in base['NAMES']:
        ob.shape_key_remove(data.key_blocks[name])
    fall = (1-ramp(147,194,d))*(d>70)
    for i,(name,delta) in enumerate(zip(base['NAMES']+NAMES,poses)):
        pair = (-1,1) if WEIGHT[i] else (0,)
        for side in pair:
            label = name + ({-1:' −X',1:' +X',0:''}[side])
            k = ob.shape_key_add(name=label,from_mix=False)
            broad = 22 if i<4 else 27
            width = .5+.5*side*np.clip(x/broad,-1,1) if side else 1.
            move = delta[:,[0,2,1]]*[.001,-.001,.001]*(fall*width)[:,None]
            k.data.foreach_set('co',(xyz+move).astype('f').ravel())
            if master:
                driver = k.driver_add('value').driver
                driver.type = 'AVERAGE'
                target = driver.variables.new().targets[0]
                target.id_type = 'KEY'
                target.id = master.data.shape_keys
                target.data_path = k.path_from_id('value')
            else:
                for frame,weights in enumerate(frames,1):
                    k.value = min(1,weights[i]*(1+side*weights[-1]*WEIGHT[i]))
                    k.keyframe_insert(data_path='value',frame=frame)


def main():
    scene = bpy.context.scene
    assert not scene.objects, 'Open an empty scene'
    scene.name = 'Hohoemi • 微笑み'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    with bpy.data.libraries.load(str(IKI/'Iki.blend')) as (_,dst):
        dst.objects = ['Seated fit','Brow follicles','Orbital fit']
    face,brows,eyes = dst.objects
    for ob in dst.objects:
        scene.collection.objects.link(ob)
    frames = json.loads((HERE/'motion.json').read_text())
    rig(face,None,frames)
    rig(brows,face,frames)
    im = bpy.data.images.new('Hohoemi • displacement',640,768,alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(atlas()[::-1].ravel())
    im.update()
    DEST.parent.mkdir(exist_ok=True)
    im.filepath_raw = str(DEST)
    im.file_format = 'PNG'
    im.save()
    im.pack()
    im.use_fake_user = True
    scene.render.fps = 24
    scene.frame_start,scene.frame_end = 1,len(frames)
    for frame,title in [(1,'Ready'),(15,'Notice'),(44,'Braking'),(61,'Inhale'),(82,'Smile'),(115,'Release')]:
        scene.timeline_markers.new(title,frame=frame)
    scene.frame_set(82)
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type=='VIEW_3D':
                view = area.spaces.active
                view.clip_start = .0005
                view.overlay.show_overlays = False
                view.shading.show_cavity = True
                view.shading.color_type = 'MATERIAL'
                view.region_3d.view_distance = .256
                view.region_3d.view_location = (0,.122,-.038)
                view.region_3d.view_rotation = Vector((.19,1,-.03)).to_track_quat('-Z','Y')
    scene['shape_keys'] = len(face.data.shape_keys.key_blocks)-1
    scene['driven_brow_points'] = len(brows.data.vertices)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Hohoemi.blend'),compress=True)


if __name__=='__main__':
    main()
