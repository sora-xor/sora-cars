"""息 • expression keys in the seated head's original millimetres."""
from pathlib import Path
import json
import struct
import zlib

import bpy
from mathutils import Vector
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
MAP = ROOT / 'public/assets/models/iki/expressions.png'
SIZE = (320,384)
NAMES = ['Concentrate','Smile','Inhale','Lift brow']


def ramp(a,b,x):
    t = np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def poses(x,y):
    """+X right on screen, +y down from the eyes. Output game XYZ in mm."""
    a, side = abs(x), np.tanh(x/9)
    def bulge(u,v,w,h):
        return np.exp(-((a-u)/w)**2-((y-v)/h)**2)
    def pack(dx,dy,dz):
        return np.stack((dx,dy,dz),axis=-1)*fall[...,None]
    # The inner corner and lash bed are pinned. Motion is carried to
    # the forehead above the orbital rim and cheek below it.
    clear = 1-ramp(-14,-6.5,y)*(1-ramp(5,12,y))*ramp(9,17,a)*(1-ramp(47,54,a))
    fall = clear*(1-ramp(66,78,a))*(1-ramp(111,137,y))*ramp(-50,-31,y)
    # Centred between the two turns of the lip, measured on the closed mesh.
    edge = 72.74-.21*bulge(6,73,4,3) + .93*ramp(9,17,a)+1.42*ramp(17,22,a)
    lower = ramp(-.41,.41,y-edge)
    seal = (1-ramp(12,21,a))*bulge(0,73,31,5.9)
    ridge = bulge(19,-14,18,9)
    knot = bulge(8,-12,10,12)
    # Both brows pull towards the bridge. The jaw sets, the lower lip
    # rolls up into contact and the masseter firms at the angle of the jaw.
    focus = pack(
        side*(-2.12*ridge-.85*knot+1.25*bulge(57,72,16,22)+.52*bulge(21,71,9,6)),
        -2.64*ridge-.83*knot+.62*bulge(45,-17,11,9)+.72*bulge(39,15,18,10)
        +(.87*lower-.23)*seal+.64*bulge(0,93,26,16)-1.13*bulge(23,74,12,11),
        1.12*knot+.49*ridge-.53*bulge(3,-19,1.8,7)
        +.71*bulge(2,85,18,8)+.51*bulge(56,66,14,13)-.51*seal)
    # The corners travel up, back and out. The raised cheek carries
    # the lower lid, with a short fold returning behind the nostril.
    corner = bulge(22,72,14,13)
    malar = bulge(38,32,19,21)
    fold = bulge(17+.63*(y-42)-.008*(y-42)**2,56,3.3,15)
    smile = pack(
        side*(3.64*corner+1.36*malar+.93*bulge(16,43,8,11)),
        6.12*corner+2.75*malar+1.06*bulge(12,59,13,12)
        +.91*bulge(39,12,16,6)-.61*bulge(46,-13,9,9)-.40*bulge(0,78,8,6),
        -2.58*corner+2.42*malar-.98*fold+.94*bulge(31,51,11,14)
        +.84*bulge(40,12,13,6)-.35*bulge(9,76,8,5))
    # Keep the sharp transition strictly inside the lip opening. A
    # broader falloff takes over at the cheek and the jaw hinge.
    lip = 1-ramp(11,21,a)
    open_jaw = lower*lip+(1-lip)*ramp(61,94,y)
    open_jaw *= 1-ramp(19,69,a)
    inhale = pack(
        side*(-1.34*corner+.61*bulge(14,42,7,8)-.76*bulge(44,58,14,18)),
        -3.02*open_jaw+.92*bulge(1,66,15,7)+.50*bulge(13,43,8,8)-.56*corner,
        -1.16*open_jaw+.74*bulge(0,68,16,8)+.46*bulge(0,78,14,6)
        -.90*bulge(40,59,19,16))
    frontalis = bulge(31,-18,29,15)
    lift = pack(.71*side*frontalis,
                3.94*frontalis+.65*bulge(13,-13,12,11),
                -.57*frontalis+.38*bulge(23,-28,19,2.2))
    return [focus,smile,inhale,lift]


def bake():
    # Linear RGB8. No embedded colour profile, alpha or premultiplication.
    # Signed displacements are encoded at sixteen samples per millimetre.
    y,x=np.indices(SIZE[::-1],dtype=float)
    shapes=poses(x*.5-80,y*.5-52)
    values=np.vstack([np.hstack(shapes[:2]),np.hstack(shapes[2:])])
    assert np.isfinite(values).all() and np.abs(values).max()<7.9
    rgb=np.rint(128+values*16).astype(np.uint8)
    def chunk(kind,body):
        return struct.pack('>I',len(body))+kind+body+struct.pack('>I',zlib.crc32(kind+body))
    h,w,_=rgb.shape
    header=struct.pack('>IIBBBBB',w,h,8,2,0,0,0)
    body=b''.join(b'\0'+row.tobytes() for row in rgb)
    MAP.parent.mkdir(exist_ok=True,parents=True)
    MAP.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(body,9))+chunk(b'IEND',b''))


def brows():
    # Model the moving hairs explicitly so a brow lift can be checked in profile.
    fibres=json.loads((ROOT/'src/game/three/real/manazashi.generated.json').read_text())
    points,faces=[],[]
    for kind,width,colour,*data in fibres:
        if kind!=5: continue
        strand=np.array(data).reshape(-1,3)*.00001
        for i,pt in enumerate(strand):
            tangent=strand[min(len(strand)-1,i+1)]-strand[max(0,i-1)]
            width_dir=np.cross(tangent,[0,0,1])
            width_dir*=.0000005*width*(1-.96*(i/(len(strand)-1))**2)/np.linalg.norm(width_dir)
            j=len(points)
            for sign in [-1,1]:
                x,y,z=pt+sign*width_dir
                points.append((x,-z,y))
            if i: faces.append((j-2,j-1,j+1,j))
    return points,faces


def mesh(name,points,faces,colour):
    data=bpy.data.meshes.new(name)
    data.from_pydata(points,[],faces)
    data.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
    ob=bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(ob)
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*colour,1.)
    data.materials.append(mat)
    return ob


def rig(ob,points,master=None):
    x,d,z=np.array(points).T*1000
    ob.shape_key_add(name='Rest')
    for name,offset in zip(NAMES,poses(x,-z)):
        delta=offset[:,[0,2,1]]*[.001,-.001,.001]*(1-ramp(147,194,d))[:,None]
        key=ob.shape_key_add(name=name)
        key.data.foreach_set('co',(np.array(points)+delta).astype('f').ravel())
        if master:
            driver=key.driver_add('value').driver
            driver.type='AVERAGE'
            target=driver.variables.new().targets[0]
            target.id_type='KEY'
            target.id=master.data.shape_keys
            target.data_path=f'key_blocks["{name}"].value'
        else:
            for frame,weights in [(1,[0,0,0,0]),(13,[.12,.02,.22,.67]),(25,[0,.88,.08,.16]),
                                  (40,[.22,.09,0,0]),(56,[.96,0,0,0]),(73,[.76,0,0,0]),
                                  (85,[.14,0,.86,.16]),(102,[0,0,0,0])]:
                key.value=weights[NAMES.index(name)]
                key.keyframe_insert(data_path='value',frame=frame)


def main():
    scene=bpy.context.scene
    assert not scene.objects, 'Use an empty authoring scene'
    scene.name='Iki • 息'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='MILLIMETERS'
    head=json.loads((ROOT/'output/real-iki/head-fit.json').read_text())
    geo=head['0']
    face=mesh('Seated fit',geo['points'],geo['triangles'],(.55,.32,.22))
    rig(face,geo['points'])
    strands,quads=brows()
    hair=mesh('Brow follicles',strands,quads,(.036,.019,.016))
    rig(hair,strands,face)
    eyes=head['3']
    mesh('Orbital fit',eyes['points'],eyes['triangles'],(.21,.18,.16))
    scene.render.fps=24
    scene.frame_start=1
    scene.frame_end=102
    for frame,title in [(1,'Rest'),(13,'Notice'),(25,'Smile'),(56,'Concentrate'),(85,'Draw breath')]:
        scene.timeline_markers.new(title,frame=frame)
    scene.frame_set(25)
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.clip_start=.0005
                view.overlay.show_overlays=False
                view.shading.show_cavity=True
                view.shading.color_type='MATERIAL'
                view.region_3d.view_distance=.325
                view.region_3d.view_location=(0,.141,-.024)
                view.region_3d.view_rotation=Vector((.22,1,-.06)).to_track_quat('-Z','Y')
    bpy.context.view_layer.objects.active=face
    face.select_set(True)
    scene['pose_count']=len(NAMES)
    scene['moving_brows']=len(strands)//8
    bpy.context.view_layer.update()
    bake()
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Iki.blend'),compress=True)


if __name__=='__main__':
    main()
