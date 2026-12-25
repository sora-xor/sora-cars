"""睡蓮 · Blink surfaces fitted to the seated driver in Blender. Millimetres."""
from pathlib import Path
from math import sin,pi
import bpy,json
from mathutils.bvhtree import BVHTree
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT/'src/game/three/real/suiren.generated.json'
STEPS = (0.,.045,.109,.205,.32,.47,.63,.79,1.)
COLS = 65


def arc(x):
    u = max(-1.06,min(1.06,(x-1)/11))
    top = 6.196+u*(.648+u*(-3.108+u*(-1.753+u*(-1.721+u*2.103))))
    low = -2.125+u*(-.324+u*(-.47+u*(1.526+u*2.154)))
    return top,low,.86*low+.14*top


def sample(t,x,y):
    p=t.ray_cast((x,y,-60),(0,0,-1),130)[0]
    assert p is not None
    return p.z


def frame(head,eye,sign,i,upper,v,blink):
    # The inner edges meet just above the lower rim. The opposing
    # margins overlap by 70 microns at full closure.
    a=-10.12+22.32*i/(COLS-1)
    x=.03+sign*(31.52+a)
    top,low,seam=arc(a)
    direction=1 if upper else -1
    edge=top-.46 if upper else low+.19
    height=top+1.74 if upper else low-1.46
    y0=edge+(seam-direction*.035-edge)*blink
    y=y0+(height-y0)*v
    z0=sample(eye,x,y)
    base=sample(head,x,height)
    assert base>-140
    # Wrapped tarsal plate, folded back over the orbital rim. The
    # liquid-facing edge returns to the cornea. The fixed edge ends
    # within the face. Avoid a silhouette seam on a three-quarter view.
    turn=(1-(1-min(1,v/.22))**2)
    cushion=(.74 if upper else .58)+.11*sin(1.8+a*.29)
    z=z0+.151+cushion*turn
    z+=(base-.13-z)*v**1.33 + (.39 if upper else .34)*sin(pi*v)
    s=min(1.,min(i,COLS-1-i)/5)
    z-=.68*(1-s)**2
    return (x,y,z)


def coord(pt):
    x,y,z=pt
    return x*.001,-z*.001,y*.001


def mesh(name,points,faces,dye):
    data=bpy.data.meshes.new(name)
    data.from_pydata(list(map(coord,points)),[],faces)
    for p in data.polygons: p.use_smooth=True
    ob=bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(ob)
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*dye,1)
    data.materials.append(m)
    return ob


def build():
    scene=bpy.context.scene
    assert not scene.objects, 'Open an empty authoring scene'
    scene.name='Suiren • 睡蓮'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='MILLIMETERS'
    head=json.loads((ROOT/'output/real-suiren/head-fit.json').read_text())
    def ref(which,name,colour):
        f=head[which]
        points=[(x*1000,y*1000,-d*1000) for x,d,y in f['points']]
        mesh(name,points,f['triangles'],colour)
        return BVHTree.FromPolygons(points,f['triangles'],all_triangles=True)
    face=ref('0','Seat • CC0',(.36,.17,.115))
    eye=ref('3','Cornea • CC0',(.33,.29,.25))
    rows=[]
    for sign in (-1,1):
        for upper in [True,False]:
            layers=[[],[],[]]
            faces=[]
            for i in range(COLS):
                for j,v in enumerate(STEPS):
                    k=len(layers[0])
                    for n,key in enumerate(layers):
                        key.append(frame(face,eye,sign,i,upper,v,n*.5))
                    if i and j:
                        q=(k-1-len(STEPS),k-1,k,k-len(STEPS))
                        faces.append(q if (sign>0)==upper else q[::-1])
                    (_,y,z),(_,_,middle),(_,end,last)=[key[-1] for key in layers]
                    rows.extend(round(100*d) for d in (y,z,end-y,last-z,middle-.5*(z+last)))
            name=('L ' if sign<0 else 'R ')+('Upper fold' if upper else 'Lower fold')
            ob=mesh(name,layers[0],faces,(.43,.21,.155))
            ob.shape_key_add(name='Open')
            # Additive offset and quadratic correction. At half blink
            # the upper margin must clear the bulge of the globe.
            controls=(('Close',layers[2]),('Roll',[
                (a[0],a[1],a[2]+b[2]-.5*(a[2]+c[2])) for a,b,c in zip(*layers)]))
            for title,points in controls:
                key=ob.shape_key_add(name=title)
                for vert,pt in zip(key.data,points): vert.co=coord(pt)
                for at in [1,8,22,32]:
                    key.value=0
                    key.keyframe_insert('value',frame=at)
                for at in range(9,22):
                    t=min(1,(at-8)/5,(22-at)/8)
                    t=t*t*(3-2*t)
                    key.value=t if title=='Close' else 4*t*(1-t)
                    key.keyframe_insert('value',frame=at)
    scene.render.fps=60
    scene.frame_start=1
    scene.frame_end=32
    for at,name in [(1,'Open'),(10,'Downstroke'),(13,'Contact'),(18,'Return')]:
        scene.timeline_markers.new(name,frame=at)
    scene.frame_set(10)
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type!='VIEW_3D':continue
            v=area.spaces.active
            v.clip_start=.0003
            v.overlay.show_overlays=False
            v.shading.show_cavity=True
            v.shading.color_type='MATERIAL'
            v.region_3d.view_distance=.064
            v.region_3d.view_location=(-.032,.118,.001)
            v.region_3d.view_rotation=Vector((.32,1.,-.09)).to_track_quat('-Z','Y')
    OUT.write_text(json.dumps(dict(columns=COLS,stations=STEPS,rows=rows),separators=(',',':'))+'\n')
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Suiren.blend'),compress=True)


if __name__=='__main__':
    build()
