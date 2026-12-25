"""面影 • paired vermilion studies on the original animated head."""
from pathlib import Path
import runpy
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

HERE = Path(__file__).resolve().parent
IKI = HERE.parent/'iki'
DEST = HERE.parents[1]/'public/assets/models/omokage/lips.png'
W,H = 1024,512
PITCH = 56/W
fit = runpy.run_path(str(IKI/'build.py'))
ramp = fit['ramp']


def profile(x):
    """Millimetres right and down from the median cleft, in the rest pose."""
    a = abs(x)
    seam = -.21*np.exp(-((a-6)/4)**2)+.93*ramp(9,17,a)+1.42*ramp(17,22,a)
    bow = np.exp(-((a-5.4+.035*x)/3.5)**2)
    upper = (.52+5.7*(1-ramp(3,22,a)) + 1.31*bow)*(1-.015*np.sin(x))
    lower = .58+7.12*(1-ramp(1.5,21,a))+.15*np.sin(.46*x)
    return seam,upper,lower


def surface(x,y):
    seam,upper,lower = profile(x)
    d = y-seam
    t = abs(d)/np.where(d<0,upper,lower)
    bed = (1-ramp(.79,1.11,t))*(1-ramp(17.2,21.2,abs(x)))
    bank = np.exp(-((t-.51)/.34)**2)
    # The lower fan opens outward. The smaller upper folds turn back
    # towards the midline. Offset the two banks at contact.
    u = x/(1+.018*d)+.086*np.sin(.85*d+.71*x)+.13*np.sin(.71*d-.4*x)
    u += np.where(d<0,.45,-.13)
    r = .035*bank
    stain = .79+.045*np.cos(.91*x+.43*d)+.036*np.sin(4*t)
    for scale,depth,sharp in [(.63,.068,13.),(1.19,.038,9.),(2.48,.017,5.),(4.35,.007,4.)]:
        v = scale*(u+.043*np.sin(4.3*d*scale+.84*x))
        f = 2*np.pi*v+1.22*np.sin(3.21*v+.33*d)+.64*np.sin(1.76*v+scale)
        # A compressed furrow bordered by a rounded raised rim.
        fold = np.exp((np.cos(f)-1)*sharp)
        broken = .51+.22*np.sin(1.87*v+.83*d)+.26*np.cos(.92*v-.56*d*scale)
        r += depth*broken*(.29*np.cos(f-1.33)-fold)
        stain -= (.12*fold+.035*np.cos(f))*broken
    r += .004*np.sin(23*x+2*np.sin(8*y))*np.cos(18*y+4*np.cos(8*x))
    relief = (.31*bank+.084*np.exp(-((t-.9)/.15)**2)+r)*bed
    return relief,bed*stain


def plate():
    y,x = np.indices((H,W),dtype='f')
    z,stain = surface((x+.5-W/2)*PITCH,(y+.5-H/2)*PITCH)
    dy,dx = np.gradient(z,PITCH)
    return np.clip(np.stack((.5-dx,.5-dy,stain,np.ones_like(z)),axis=-1),0,1)


def sculpt(head,side):
    x,v = np.meshgrid(np.linspace(-20.9,20.9,321),np.linspace(0,1,49))
    edge,top,bottom = profile(x)
    y = edge+side*(.48+v*((top if side<0 else bottom)-.48))
    dz,_ = surface(x,y)
    points,faces = [],[]
    for i,(u,h,r) in enumerate(zip(x.flat,y.flat,dz.flat)):
        for offset in (0,.38,.8,1.5,2.3,3.8):
            hit = head.ray_cast((u,58,-72.74-h-side*offset),(0,1,0),86)[0]
            if hit is not None:
                break
        assert hit is not None, (u,h)
        points.append((u*.001,(hit.y-r-.07)*.001,(-72.74-h)*.001))
        if i>=321 and i%321:
            quad = (i-322,i-321,i,i-1)
            faces.append(quad if side<0 else quad[::-1])
    return points,faces


def main():
    scene = bpy.context.scene
    assert not scene.objects
    scene.name = 'Omokage • 面影'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    with bpy.data.libraries.load(str(IKI/'Iki.blend')) as (_,dst):
        dst.objects = ['Seated fit']
    face = dst.objects[0]
    scene.collection.objects.link(face)
    head = BVHTree.FromPolygons([v.co*1000 for v in face.data.vertices],
                                [p.vertices[:] for p in face.data.polygons])
    for side,name,colour in [(-1,'Cupid’s bow',(.35,.112,.09)),(1,'Lower roll',(.47,.183,.155))]:
        points,faces = sculpt(head,side)
        lip = fit['mesh'](name,points,faces,colour)
        fit['rig'](lip,points,face)
    image = bpy.data.images.new('Omokage • lip relief',width=W,height=H,alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(plate()[::-1].ravel())
    image.update()
    DEST.parent.mkdir(exist_ok=True)
    image.filepath_raw = str(DEST)
    image.file_format = 'PNG'
    image.save()
    image.pack()
    image.use_fake_user = True
    scene.render.fps = 24
    scene.frame_start,scene.frame_end = 1,102
    for key,title in [(1,'Rest'),(13,'Notice'),(25,'Smile'),(56,'Concentrate'),(85,'Draw breath')]:
        scene.timeline_markers.new(title,frame=key)
    scene.frame_set(13)
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active
                view.clip_start = .0003
                view.overlay.show_overlays = False
                view.shading.show_cavity = True
                view.shading.color_type = 'MATERIAL'
                view.region_3d.view_location = (0,.101,-.073)
                view.region_3d.view_distance = .081
                view.region_3d.view_rotation = Vector((.21,1,-.04)).to_track_quat('-Z','Y')
    scene['pitch_mm'] = PITCH
    scene['lip_vertices'] = 2*len(points)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Omokage.blend'),compress=True)


if __name__ == '__main__':
    main()
