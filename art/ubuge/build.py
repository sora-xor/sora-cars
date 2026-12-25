"""産毛 · fit the driver's lashes against the moving Suiren lid margins."""
from pathlib import Path
from math import sin, cos, pi
from random import Random
from mathutils import Vector
import bpy
import json

HERE = Path(__file__).resolve().parent
REAL = HERE.parents[1] / 'src/game/three/real'
SEGMENTS = 4
SECTIONS = 6
# Angles in radians. A blink rolls the upper fan around its roots.
ROLL = [-.82, -.025]


def margin(lid, x, height, lower):
    """Attach at the same physical distance behind the wet edge.

    As the fold unrolls over the globe, the ciliary margin keeps its
    thickness. Sample the appropriate triangles for each of three poses.
    """
    col=(x+10.12)*(64/22.32)
    i=int(col)
    u=col-i
    keys=lid.data.shape_keys.key_blocks
    def anchor(t):
        def point(index):
            a,b,c=(keys[k].data[index].co for k in ['Open','Close','Roll'])
            k=a.lerp(b,t)+(c-a)*(4*t*(1-t))
            return Vector((k.x,k.z,-k.y))*1000
        y0=point(9*i).lerp(point(9*(i+1)),u).y
        sign=-1 if lower else 1
        y=y0+sign*height
        start=point(9*i).lerp(point(9*(i+1)),u)
        for j in range(8):
            k=9*i+j
            # The diagonal joins (i,j) to (i+1,j+1).
            for stop in [point(k).lerp(point(k+10),u),point(k+1).lerp(point(k+10),u)]:
                if (stop.y-y)*sign >= 0 and abs(stop.y-start.y)>.00001:
                    root=start.lerp(stop,(y-start.y)/(stop.y-start.y))
                    root.z-=.019
                    return root
                start=stop
        raise ValueError((x,height,t))
    a,b,c=anchor(0),anchor(.5),anchor(1)
    return a,c-a,b-(a+c)*.5


def guides(lid, side, lower, fine=False):
    rng = Random(19861219 + 7*side + lower + 37*fine)
    rand = rng.uniform
    count = (15 if lower else 39) if fine else (29 if lower else 63)
    steps = 8 if fine else SEGMENTS
    # Tufts are slightly convergent at the tips. Smaller secondary hairs
    # start higher on the roll. Keep the lacrimal corner clear.
    for n in range(count):
        secondary = n % 3 == 1
        t = (n+rand(.10,.90))/count
        x = -8.75 + 19.74*t
        height = rand(.348,.418) if secondary else rand(.25,.333)
        if fine:
            # A second row of younger hairs lies further from the
            # tear film. Stagger its roots independently of the first.
            height = rand(.425,.576)
            x += .077*sin(2.1*x+.47*side)
        root, end, half = margin(lid,x,height,lower)
        u = (x-1.)/11.
        crest = .5+.5*sin(2.1*x+.47*side)
        shape = (1.-.69*u*u)*(.78+.22*crest)
        length = shape * rand(.84,1.14) * (3.74 if lower else 5.92)
        if secondary:
            length *= .69
        diameter = rand(.068,.103) if lower else rand(.079,.139)
        if secondary:
            diameter *= .76
        if fine:
            length *= rand(.56,.93)
            diameter = rand(.043,.071) if lower else rand(.051,.086)
        # The proximal section must already lift away from the skin.
        # An end-on segment at the base looks like a hook in front view.
        phase = 2.1*x+.47*side
        splay = .18+.40*u+.096*sin(.93*x)+rand(-.068,.068)
        tilt = rand(-.31,-.175) if lower else rand(.107,.231)
        curl = rand(-.59,-.39) if lower else .53+.34*crest+rand(-.09,.14)
        pts = [root]
        for j in range(steps):
            k = (j+.5)/steps
            pitch = tilt + k*(1.17-.17*k)*curl
            fan = splay + (.11 if lower else .176)*cos(phase)*(.56+.61*k)
            vec = Vector((side*fan,sin(pitch),cos(pitch))).normalized()
            pts.append(pts[-1]+vec*(length/steps))
        # Millimetres converted to micrometres. Keep dye in percent.
        mm = (end.y,end.z,half.z,*(v for point in pts for v in point))
        yield [6+int(lower),round(diameter*1000),round(rand(39,104)),*(round(c*1000) for c in mm)]


def section(row, t):
    kind,diameter,_,dy,dz,bulge,*coords = row
    pts = [Vector(coords[i:i+3]) for i in range(0,len(coords),3)]
    pitch = ROLL[kind-6]*t
    root = pts[0]
    def pose(v):
        u = v-root
        v = root + Vector((u.x,cos(pitch)*u.y+sin(pitch)*u.z,-sin(pitch)*u.y+cos(pitch)*u.z))
        v.y += dy*t
        v.z += dz*t+4*t*(1-t)*bulge
        return Vector((v.x,-v.z,v.y))*.000001
    axis = [pose(v) for v in pts]
    steps = len(axis)-1
    for i,centre in enumerate(axis):
        tangent = (axis[min(steps,i+1)]-axis[max(0,i-1)]).normalized()
        normal = tangent.cross(Vector((1,0,0))).normalized()
        other = tangent.cross(normal)
        radius = .0000005*diameter*(1-.94*(i/steps)**2)
        for j in range(SECTIONS):
            a = 2*pi*j/SECTIONS
            yield centre+radius*(normal*cos(a)+other*sin(a))


def make_object(name, rows, scene):
    def pose(t):
        return [v for row in rows for v in section(row,t)]
    faces = []
    steps = (len(rows[0])-6)//3-1
    for k in range(len(rows)):
        for i in range(steps):
            start = (k*(steps+1)+i)*SECTIONS
            for j in range(SECTIONS):
                a, b = start+j, start+(j+1)%SECTIONS
                faces.append((a,b,b+SECTIONS,a+SECTIONS))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(pose(0),[],faces)
    mesh.materials.append(bpy.data.materials['Sumi'])
    for poly in mesh.polygons:
        poly.use_smooth=True
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.shape_key_add(name='Open')
    # Absolute keys preserve the rotation and extension of each hair.
    keys=mesh.shape_keys
    keys.use_relative=False
    for k in range(1,17):
        shape=obj.shape_key_add(name=f'Step {k}')
        for v, co in zip(shape.data,pose(k/16)):
            v.co=co
    for frame in range(8,23):
        t=min(1.,(frame-8)/5,(22-frame)/8)
        keys.eval_time=160*t*t*(3-2*t)
        keys.keyframe_insert('eval_time',frame=frame)
    obj['guide_count']=len(rows)


def build():
    scene = bpy.context.scene
    assert not scene.objects, 'Run in an empty scene'
    scene.name = 'Ubuge • 産毛'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    with bpy.data.libraries.load(str(HERE.parent/'suiren/Suiren.blend'),link=False) as (source,dst):
        dst.objects=list(source.objects)
    for obj in dst.objects:
        scene.collection.objects.link(obj)
    material=bpy.data.materials.new('Sumi')
    material.diffuse_color=(.018,.011,.009,1)
    rows=[]
    fine=[]
    for side in [-1,1]:
        for lower in [0,1]:
            name=('L ' if side<0 else 'R ')+('Lower' if lower else 'Upper')
            lid=scene.objects[name+' fold']
            group=list(guides(lid,side,lower))
            rows.extend(group)
            make_object(name+' lashes',group,scene)
            second=list(guides(lid,side,lower,True))
            fine.extend(second)
            make_object(name+' fine',second,scene)
    scene.frame_start=1
    scene.frame_end=32
    scene.render.fps=60
    for i,label in [(8,'Open'),(10,'Downstroke'),(13,'Contact'),(18,'Return')]:
        scene.timeline_markers.new(label,frame=i)
    scene.frame_set(8)
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type!='VIEW_3D':
                continue
            view=area.spaces.active
            view.clip_start=.0001
            view.overlay.show_overlays=False
            view.shading.show_cavity=True
            view.shading.color_type='MATERIAL'
            view.region_3d.view_distance=.041
            view.region_3d.view_location=(-.032,.119,.001)
            view.region_3d.view_rotation=Vector((.54,1.,-.08)).to_track_quat('-Z','Y')
    # Keep the fit and the animation angles together for the runtime.
    data={'turn': ROLL, 'lashes': rows, 'fine': fine}
    (REAL/'ubuge.generated.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Ubuge.blend'),compress=True)


if __name__=='__main__':
    build()
