"""Manazashi • close driver details, fitted to the original seated head in Blender."""
from pathlib import Path
from math import sin, cos, pi
from random import Random
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import bpy
import json

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
REAL = ROOT / 'src/game/three/real'
OUTPUT = REAL / 'manazashi.generated.json'


def xyz(v):
    x,y,z = v
    return x*.001, -z*.001, (y-1085.8)*.001


def main():
    scene = bpy.context.scene
    assert not scene.objects, 'Start in an empty scene'
    scene.name = '眼差し • Manazashi'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    with bpy.data.libraries.load(str(HERE.parent/'kasuri/Kasuri.blend'),link=False) as (src,dst):
        dst.collections = [name for name in src.collections if name in ['01 | Seated fit','03 | Fibres']]
    for c in dst.collections:
        scene.collection.children.link(c)
        for o in c.objects:
            if o.hide_render: o.hide_set(True)
    head = json.loads((ROOT/'output/real-manazashi/head-fit.json').read_text())
    def tree(which):
        geo = head[which]
        points = [(1000*x,1085.8+1000*y,-1000*z) for x,z,y in geo['points']]
        return BVHTree.FromPolygons(points, geo['triangles'], all_triangles=True)
    face, cornea = tree('0'), tree('3')
    def cast(mesh,x,y):
        hit = mesh.ray_cast((x,y,-65),(0,0,-1),120)[0]
        assert hit is not None, (x,y)
        return hit.z
    rng = Random(19861102)
    rand = rng.uniform
    bank = []
    def strand(kind,width,tone,points):
        # Centred on the eyes. Each coordinate is in hundredths of a millimetre.
        bank.append([kind,round(width*1000),round(tone*100)]+[round(c*100) for x,y,z in points for c in (x,y-1085.8,z)])
    def brows(side):
        for i in range(215):
            # Standing inner hairs lie over into a broken outer tail.
            u = (i+rand(.1,.9))/215
            x = 12.7 + 40.8*u
            axis = 14.3 + 4.7*sin(2.97*u) - 2.3*u + .45*side
            y = 1085.8 + axis + rand(-3.6,2.2)*(1.-.45*u*u)
            reach = rand(2.7,6.2) * (.28+.72*sin(u*pi*.69))
            rise = rand(.70,1.19)*(4.2-7.8*u)
            shape = rand(.32,1.03)
            def point(t):
                a = .03 + side*(x+reach*t)
                b = y+rise*t+shape*sin(pi*t)
                return a,b,cast(face,a,b)+.06+.38*sin(t*2.1)
            strand(5,rand(.125,.285),rand(.38,1.24),[point(t/3) for t in range(4)])
    def lashes(side,upper):
        count = 63 if upper else 29
        for i in range(count):
            u = - .91 + 1.91*(i+rand(.1,.9))/count
            x = .03 + side*(32.52+11*u)
            top = 6.196+u*(.648+u*(-3.108+u*(-1.753+u*(-1.721+u*2.103))))
            low = -2.125+u*(-.324+u*(-.47+u*(1.526+u*2.154)))
            y = 1085.8 + (top-.33 if upper else low+.10)
            z = cast(cornea,x,y)+.2
            length = (1.1-.73*u*u)*rand(.62,1.24)*(4.75 if upper else 2.43)
            curl = rand(.44,.85) if upper else -rand(.42,.93)
            sweep = rand(.07,.33) + u*.37
            def point(t):
                return x+side*length*sweep*t, y+length*t*(curl*t-.14), z+length*(t-.28*t*t)
            strand(6 if upper else 7, rand(.116,.22) if upper else rand(.075,.135),rand(.40,.94),[point(t/3) for t in range(4)])
    for side in [-1,1]:
        brows(side)
        lashes(side,True)
        lashes(side,False)

    for index,(width,_,_,tile,*guide) in enumerate(json.loads((REAL/'kasuri.generated.json').read_text())):
        a,b,c,d = map(Vector,guide)
        for j in range(23 if index < 17 else 12):
            # Bend in neighbouring groups, with an occasional hair leaving the cut.
            fly = (j%7==0)
            offset = sin(j*1.785+index)*.69+rand(-.25,.25)
            turn = rand(-.43,.43)
            lift = rand(2.4,6.9) if fly else rand(.32,2.84)
            end = rand(.82,1.016) if tile<2 else rand(.71,1.014)
            if fly: end = rand(.85,1.012)
            phase = rand(0.,pi*2)
            points = []
            for k in range(10):
                s = k/9
                t = end*s
                r = 1-t
                p = a*r**3+b*(3*t*r*r)+c*(3*t*t*r)+d*t**3
                tangent = ((b-a)*r*r+2*(c-b)*t*r+(d-c)*t*t).normalized()
                radial = Vector((1.66*p.x,p.y-1088,p.z+220)).normalized()
                across = radial.cross(tangent).normalized()
                half = width*(.69+.31*sin(pi*t))*(1-.43*t**3)
                h = offset + turn*sin(s*pi) + .08*sin(8*s + phase)
                loft = .22*half*(1-h*h) + lift*sin(pi*s)**.68 - 1.32*(1-s)**4
                p += across*half*h + radial*loft
                if abs(p.x)<55 and p.z>-132: p.y = max(p.y,1095.7)
                points.append(tuple(p))
            strand(4,rand(.128,.245) if fly else rand(.17,.44),rand(.39,1.5),points)

    group = bpy.data.collections.new('04 | Close strands')
    scene.collection.children.link(group)
    for kind,title in enumerate(('Windblown tips','Brows','Upper lashes','Lower lashes'),4):
        rows = [r for r in bank if r[0]==kind]
        sizes = [len(r)//3-1 for r in rows]
        data = bpy.data.hair_curves.new(title)
        data.add_curves(sizes)
        points, radii = [],[]
        for row,n in zip(rows,sizes):
            for i in range(n):
                x,y,z = [v/100. for v in row[3+i*3:6+i*3]]
                points.extend(xyz((x,y+1085.8,z)))
                radii.append(.0000005*row[1]*(1.-.96*(i/(n-1))**2))
        data.attributes['position'].data.foreach_set('vector',points)
        data.attributes.new('radius','FLOAT','POINT').data.foreach_set('value',radii)
        data.materials.append(bpy.data.materials['Chestnut black'])
        group.objects.link(bpy.data.objects.new(title,data))
        scene[title] = len(rows)
    scene['strandCount'] = len(bank)
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.overlay.show_overlays=False
                view.shading.color_type='MATERIAL'
                view.region_3d.view_location=(0,.17,.025)
                view.region_3d.view_rotation=Vector((.21,.98,-.09)).to_track_quat('-Z','Y')
                view.region_3d.view_distance=.33
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Manazashi.blend'),compress=True)
    OUTPUT.write_text('[\n'+',\n'.join(json.dumps(row,separators=(',',':')) for row in bank)+'\n]\n')

if __name__=='__main__':
    main()
