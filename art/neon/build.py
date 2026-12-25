"""Bend the Shōwa sign library, then export the actual evaluated Blender geometry."""
import bpy
from pathlib import Path
from math import pi, sin, cos
from mathutils import Vector, geometry
import runpy

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/models/neon'
DEST.mkdir(exist_ok=True,parents=True)
Workshop = runpy.run_path(str(HERE.parent/'roads'/'coachworks.py'))['Workshop']
patterns = runpy.run_path(str(HERE/'kanban.py'))['patterns']
GLASS = {'red':'ff2413', 'coral':'ff511e', 'pink':'ff1982','amber':'ff991a','lemon':'ffe948',
         'ice':'38dcff','blue':'3869ff','mint':'29ff97','white':'fff6db','violet':'bc49ff'}
SOURCE = HERE/'After dark.blend'
TALL = .009
WIDE = .008


def collection(name):
    scene = bpy.context.scene
    if not scene.get('bending') and scene.objects:
        raise ValueError('Use an empty scene')
    scene['bending'] = True
    scene.name = '昭和六十一年 • After dark'
    scene.unit_settings.system = 'METRIC'
    group = scene.collection.children.get(name)
    if group is None:
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
    for old in list(group.objects):
        bpy.data.objects.remove(old, do_unlink=True)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[name]
    return group


def palette():
    h = Workshop('Bending shop')
    def material(name, rgb, rough=.38, metal=.3, emit=0, kind=0, circuit=0):
        label = h.label+' • '+name
        m = bpy.data.materials.get(label)
        if not m:
            m = h.paint(name,rgb,rough,metal,emit)
        m['part'] = kind
        m['bank'] = circuit
        return m
    return {
        'edge': material('Galvanised returns','767773',.35,.67),
        'dark': material('Oxidised folded steel','272937',.6,.49),
        'cap': material('Black Bakelite','241d1d',.34,.13),
        'silver': material('Mounting clip','a9ac9f',.27,.79),
        'ceramic': material('Porcelain posts','bda984',.23,.04),
        'wire': material('Weatherproof lead','131322',.53,.1),
        **{'panel'+str(i): material('Enamel '+str(i),v,.39,.23,0,-1)
           for i,v in enumerate(['191c30','291420','132328','271b26','121b25'])},
        **{(c,i): material(c+' • '+str(i),rgb,.20,.06,6.1,1,i)
           for c,rgb in GLASS.items() for i in range(4)},
    }


def rounded(path):
    # Ease each bend in the plane of the sign. Keep the stubs straight.
    pts=[]
    for q in path:
        p=Vector(q)
        if not pts or (p-pts[-1]).length>.06:
            pts.append(p)
    assert len(pts)>=2
    out=[pts[0]]
    for a,b,c in zip(pts,pts[1:],pts[2:]):
        left,right=a-b,c-b
        d=min(3.25,.45*left.length,.45*right.length)
        p=b+left.normalized()*d
        q=b+right.normalized()*d
        if left.normalized().dot(right.normalized())<-.88:
            out.append(b)
        else:
            out.extend([p,(p+2*b+q)*.25,q])
    out.append(pts[-1])
    return out


def cross(a,b):
    # Crossings of a kanji use a higher set of stand-offs.
    return any(geometry.intersect_line_line_2d(p,q,r,s) is not None
               for p,q in zip(a,a[1:]) for r,s in zip(b,b[1:]))


def bends(h,mat,name,number,draw):
    tall = name.startswith('v-')
    unit = TALL if tall else WIDE
    w,height = (.9,3.6) if tall else (1.6,.8)
    radius = unit*1.06
    # Blender +Y points from the cabinet out towards the viewer. In glTF the
    # front is -Z. The metal pan starts just behind the glass plane.
    h.box(mat['dark'],0,-.037,0,w,.071,height,.009,2)
    h.box(mat['panel'+str(number%5)],0,-.002,0,w-.019,.004,height-.019)
    for side in [-1,1]:
        h.box(mat['edge'],side*(w/2-.006),-.014,0,.012,.048,height)
        h.box(mat['edge'],0,-.014,side*(height/2-.006),w-.022,.048,.012)
        for j in range(5 if tall else 3):
            z=(height*.5-.022)*(1-2*j/(4 if tall else 2))
            x=side*(w*.5-.022)
            h.rod(mat['silver'],(x,0,z),(x,.006,z),.006,6)
    h.finish('01 • Enamel tray and returns')
    layers=[]
    def tube(colour,points,circuit=0):
        n=len(layers)
        path=rounded(points)
        level=next((i for i in range(8) if not any(k==i and cross(p,path) for k,p in layers)),0)
        layers.append((level,path))
        depth=.051+level*.024
        pts=[Vector((w/2-u*unit,depth,height/2-v*unit)) for u,v in path]
        # Two quarter-circle returns ending in blacked-out electrodes.
        def stub(a,b):
            u=(a-b).normalized()
            r=min(.019,.32*(a-b).length)
            def elbow(t):
                return a + u*(r*sin(t)) + Vector((0,-r*(1-cos(t)),0))
            last=elbow(pi/2)
            foot=Vector((last.x,.001,last.z))
            h.rod(mat['cap'],foot,foot+Vector((0,.018,0)),radius*1.52,7)
            h.rod(mat['silver'],foot+Vector((0,.016,0)),foot+Vector((0,.021,0)),radius*1.19,7)
            return [foot+Vector((0,.019,0)),last,elbow(pi/4)]
        # The tips curl inwards so that a short stroke does not grow.
        first=stub(pts[0],pts[1])
        last=stub(pts[-1],pts[-2])
        curve=bpy.data.curves.new(f'{name} / bend {n+1:02d}','CURVE')
        curve.dimensions='3D'
        curve.resolution_u=1
        curve.bevel_depth=radius
        curve.bevel_resolution=1
        curve.use_fill_caps=True
        curve.twist_mode='MINIMUM'
        spline=curve.splines.new('POLY')
        vertices=first+pts+list(reversed(last))
        spline.points.add(len(vertices)-1)
        for p,v in zip(spline.points,vertices):
            p.co=(*v,1)
        curve.materials.append(mat[(colour,circuit)])
        ob=bpy.data.objects.new(f'{name} / {n+1:02d} • {colour}',curve)
        ob['circuit']=circuit
        ob['glass']=colour
        bpy.context.collection.objects.link(ob)
        # Porcelain saddles at intervals down long runs. Keep the clips off
        # the electrodes. Short dashes stand directly on their sockets.
        distance=sum((a-b).length for a,b in zip(pts,pts[1:]))
        count=min(7,int(distance/.31))
        for j in range(count):
            along=distance*(j+1)/(count+1)
            for a,b in zip(pts,pts[1:]):
                arm=(b-a).length
                if along<=arm:
                    p=a.lerp(b,along/arm)
                    h.rod(mat['ceramic'],(p.x,.001,p.z),(p.x,depth-.006,p.z),radius*.89,6)
                    h.rod(mat['silver'],p-(b-a).normalized()*.003,p+(b-a).normalized()*.003,radius*1.11,7)
                    break
                along-=arm
        # Paired boots above the cable well with a loop of insulated wire.
        if n%3==0:
            a=first[0]
            s=1 if a.x<0 else -1
            h.tube(mat['wire'],[a,a+Vector((s*.018,-.003,-.012)),
                   a+Vector((s*.029,-.007,-.015)),a+Vector((s*.032,-.024,-.014))],.0027,5)
    draw(tube)
    h.finish('02 • Boots, clips and insulators')
    return len(layers)


def position(i):
    if i<16:
        return ((7-i%8)*1.77-6.21,0,5.48-1.02*(i//8))
    return ((15-i%16)*1.015-7.61,0,2.03)


def signs(ids=range(32)):
    mat=palette()
    for i,(name,fn) in enumerate(patterns()):
        if i not in ids:
            continue
        group=collection(name)
        n=bends(Workshop(name),mat,name,i,fn)
        for ob in group.objects:
            ob.location=position(i)
        group['tube_count']=n
        print(name,n)
    view=bpy.context.view_layer
    view.active_layer_collection=view.layer_collection
    view.update()


def stop():
    group=collection('峠 • Roadside stop')
    runpy.run_path(str(HERE/'noriba.py'))
    shift=(4.32,1.43,0)
    for ob in group.objects:
        ob.location+=Vector(shift)
    bpy.context.view_layer.update()
    runpy.run_path(str(HERE.parent/'bake.py'))['bake']('noriba',group,shift,DEST)


def export():
    runpy.run_path(str(HERE/'export.py'))['write']([name for name,_ in patterns()],DEST)


def save():
    runpy.run_path(str(HERE/'studio.py'))['studio'](collection('Studio'))
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)


if __name__=='__main__':
    signs()
    stop()
    export()
    save()
