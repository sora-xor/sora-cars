"""Shida • a woodland fern, in metres, +Z up. Run in empty Blender 5.3."""
from pathlib import Path
from math import pi, tau, sin, cos, sqrt
from random import Random
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/roads'
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
up = Vector((0, 0, 1))
traits = {}


def surface(name, tree, positions, normals, materials):
    # Interpolated leaflet coordinates for the blade veins in the game.
    return [f for p in positions for f in traits[p.to_tuple(5)]]


def lacquer(name, hexcode, roughness):
    rgb = tuple(((k / 255 + .055) / 1.055) ** 2.4 for k in bytes.fromhex(hexcode))
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.roughness = roughness
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF'].inputs
    bsdf['Base Color'].default_value = mat.diffuse_color
    bsdf['Roughness'].default_value = roughness
    bsdf['Subsurface Weight'].default_value = .035
    return mat


def direction(theta):
    return Vector((cos(theta), sin(theta), 0))


class Frond:
    def __init__(self):
        self.points, self.faces, self.mats = [], [], []

    def vertex(self, p, u=0, v=0, leaf=0):
        self.points.append(p)
        traits[p.to_tuple(5)] = (u, v, leaf)
        return len(self.points)-1

    def face(self, ix, mat):
        self.faces.append(ix)
        self.mats.append(mat)

    def tube(self, path, widths, side, mat, n):
        last = []
        for i, p in enumerate(path):
            tangent = path[min(i+1,len(path)-1)] - path[max(i-1,0)]
            normal = tangent.cross(side).normalized()
            ring = [self.vertex(p + widths[i]*(cos(j*tau/n)*side + sin(j*tau/n)*normal))
                    for j in range(n)]
            if last:
                for j in range(n):
                    self.face([last[j-1],last[j],ring[j],ring[j-1]],mat)
            else:
                self.face(ring[::-1], mat)
            last = ring
        self.face(last, mat)

    def build(self, name, group):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.points, [], self.faces)
        unique = list(dict.fromkeys(self.mats))
        for mat in unique:
            data.materials.append(mat)
        for f, mat in zip(data.polygons,self.mats):
            f.material_index = unique.index(mat)
            f.use_smooth = True
        data.update()
        group.objects.link(bpy.data.objects.new(name,data))


def leaflet(f, origin, axis, lateral, normal, sign, size, width, mat, detail, twist):
    # Alternate left and right pinnae, each cupped along the midvein.
    # The two halves share a ridge and roll away from the stalk.
    D = (lateral*sign + axis*.39).normalized()
    N = (axis - lateral*(sign*.39)).normalized()
    def mid(u):
        return origin + (D*u + axis*(.23*u*u) + normal*(.112*sin(pi*u)-.17*u*u))*size
    rows = []
    for i, u in enumerate([j/18 for j in range(18)] if detail else [0,.235,.67]):
        half = width * (.28 + .72*sin(pi*u**.76)**.58) * (1-.3*u)
        if detail and i%2:
            half *= .8
        cross = N*cos(twist*u) + normal*sin(twist*u)
        rows.append([f.vertex(mid(u)+cross*(half*v) - normal*(half*.32*abs(v)),u,v,1)
                     for v in ([-1,-.08,0,.08,1] if detail else [-1,0,1])])
    end = f.vertex(mid(1),1,0,1)
    for j, row in enumerate(rows):
        for i in range(len(row)-1):
            coords = [row[i],row[i+1]]
            if j+1 < len(rows):
                coords += [rows[j+1][i+1],rows[j+1][i]]
            else:
                coords.append(end)
            f.face(coords if sign==1 else coords[::-1],vein if detail and i in (1,2) else mat)


def rosette(group, detail):
    rnd = Random(198604)
    for index in range(9):
        f = Frond()
        angle = index * 2.39996 + rnd.uniform(-.14,.14)
        out, side = direction(angle), direction(angle+pi/2)
        length = rnd.uniform(.39,.53) * (1 - index*.062)
        height = rnd.uniform(.25,.36) + index*.035
        fall = rnd.uniform(.14,.28) * (1-index/9)
        skew = rnd.uniform(-.145,.145)
        twist = rnd.uniform(-.42,.42)

        def stem(t):
            return (out*(.012+length*t**1.65) + side*skew*t*t +
                    up*(-.063+height*sin(1.82*t)-fall*t**3))
        n = 42 if detail else 10
        f.tube([stem(i/n) for i in range(n+1)], [.0047-.0039*i/n for i in range(n+1)],
               side, stalk, 7 if detail else 3)
        count = 12 if index<6 else 10
        for i in range(count):
            for s in [-1,1]:
                u = (i+.22 + (.35 if s==1 else 0))/count
                t = .28 + .70*u
                # Place the low-detail leaf exactly on the rendered chord.
                j = int(t*n)
                p = stem(j/n).lerp(stem((j+1)/n),t*n-j)
                axis = (stem(t+.002)-stem(t-.002)).normalized()
                norm = axis.cross(side).normalized()
                across = norm.cross(axis)*cos(twist*t) + norm*sin(twist*t)
                norm = axis.cross(across)
                reach = .091 * (1.03 - .032*index) * (.67+.49*sin(pi*u**.58)) * (1.-.81*u*u)
                shade = leaves[min(5,int(index*.37+u*1.6+rnd.random()*1.5))]
                leaflet(f,p,axis,across,norm,s,reach*rnd.uniform(.89,1.15),
                        .0137*(1.-.68*u*u), shade, detail,rnd.uniform(-.32,.35))
        f.build('羽葉 • %02d' % (index+1),group)

    for i in range(2):
        f = Frond()
        angle = .71+i*3.53
        side, out = direction(angle+pi/2),direction(angle)
        height = .31-.135*i
        n = 45 if detail else 13
        path = [out*(.012+.035*t*t) + up*(height*t-.054*(1-t)) for t in [k/6 for k in range(7)]]
        # A tightly rolled young shoot with progressively smaller turns.
        for j in range(1,n+1):
            a = j*2.86*pi/n
            r = .028*(1-.87*j/n)
            path.append(out*(.075-r*cos(a))+up*(height+r*sin(a)))
        f.tube(path,[.0045-.0022*j/len(path) for j in range(len(path))],side,vein,8 if detail else 4)
        f.build('巻芽 • %02d' % (i+1),group)


def forest_bed(group):
    # The earthen root mound is an ellipse. The surrounding stone course
    # starts at radius .91. Wrap the surface under its inner edge.
    soil = lacquer('Forest humus','a99d77',.97)
    timber = lacquer('Windfall','754c32',.77)
    colours = [lacquer('Leaf fall',m,.67) for m in
               ['966138','c78841','a96527','785332','75532d','af773d','896634']]
    lichen = [lacquer('Moss cushion',m,.91) for m in ['626631','666736','7b8641','595730']]
    def y(v):
        return .379-.24*sqrt((v.x/2.93)**2+(v.y/2.54)**2)
    def ground(v, rise=0):
        return Vector((v.x,v.y,y(v)+rise))
    def seed(a,r):
        return Vector((2.93*r*cos(a),2.54*r*sin(a),0))

    rng = Random(4800)
    patch = Frond()
    centre = patch.vertex(ground(Vector((0,0,0))))
    for j in range(1,9):
        ring = [patch.vertex(ground(seed(k*tau/56,.927*j/8))) for k in range(56)]
        for k in range(56):
            patch.face([centre,ring[k-1],ring[k]] if j==1 else
                       [last[k-1],ring[k-1],ring[k],last[k]],soil)
        last = ring
    patch.build('Humus',group)

    cushions = Frond()
    fall = Frond()
    for i in range(50):
        a = rng.random()*tau
        origin = seed(a,rng.uniform(.62,.836))
        for j in range(5):
            p = origin + direction(rng.random()*tau)*rng.uniform(.01,.092)
            w = rng.uniform(.045,.102)
            cap = cushions.vertex(ground(p,w*.36))
            skirt = [cushions.vertex(ground(p+direction(tau*k/7)*w*rng.uniform(.68,1.16),-.009)) for k in range(7)]
            for k in range(7):
                cushions.face([skirt[k-1],skirt[k],cap],rng.choice(lichen))
        for j in range(8):
            base = origin+direction(rng.random()*tau)*rng.uniform(.02,.14)
            axis = direction(rng.random()*tau)
            side = up.cross(axis)
            length = rng.uniform(.055,.128)
            w = length*rng.uniform(.136,.255)
            mat = rng.choice(colours)
            turn = rng.uniform(-.32,.32)
            first = fall.vertex(ground(base-axis*length*.42,.004))
            end = fall.vertex(ground(base+axis*length*.58,.008))
            mid = fall.vertex(ground(base,.002))
            for s in (-1,1):
                left = fall.vertex(ground(base+side*w*s-axis*length*.086,w*(.33+turn*s)))
                right = fall.vertex(ground(base+side*w*s*.83+axis*length*.225,w*(.56+turn*s)))
                for tri in [[mid,left,first],[mid,right,left],[mid,end,right]]:
                    fall.face(tri if s>0 else tri[::-1],mat)
    cushions.build('Moss cushions',group)
    fall.build('Curled leaves',group)
    sticks=Frond()
    for i in range(96):
        start = seed(rng.random()*tau,rng.uniform(.56,.814))
        axis = direction(rng.random()*tau)
        side = up.cross(axis)
        length = rng.uniform(.062,.272)
        path = [ground(start+axis*(t*length)+side*rng.uniform(-.006,.006),.004+rng.uniform(0,.007))
                for t in [-.5,0,.5]]
        sticks.tube(path,[.006,.004,.002],side,timber,4)
    sticks.build('Cedar twigs',group)


def build():
    global stalk, leaves, vein
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty scene')
    scene.name = '羊歯 • Shida'
    scene.unit_settings.system = 'METRIC'
    stalk = lacquer('Stipe','827039',.63)
    vein = lacquer('Fresh growth','aabe53',.48)
    leaves = [lacquer('Pinna %d'%i,code,.48+.027*(5-i)) for i,code in enumerate(
        ['475630','48632e','5c772f','6a8638','75983c','8fa843'])]
    group = bpy.data.collections.new('Fronds')
    scene.collection.children.link(group)
    rosette(group,False)
    bpy.context.view_layer.update()
    DEST.mkdir(exist_ok=True,parents=True)
    bake('shida',group,(0,0,0),DEST,surface=surface)
    # Replace only temporary objects created above with their serrated
    # studio variants. Reuse the same seed, dimensions and leaf positions.
    for ob in list(group.objects):
        mesh = ob.data
        bpy.data.objects.remove(ob,do_unlink=True)
        bpy.data.meshes.remove(mesh)
    traits.clear()
    rosette(group,True)
    bed = bpy.data.collections.new('Tarō-sugi • root bed')
    scene.collection.children.link(bed)
    forest_bed(bed)
    bpy.context.view_layer.update()
    bake('root-bed',bed,(0,0,0),DEST)
    bed.hide_render = True
    bed.hide_viewport = True
    bpy.context.view_layer.update()
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.overlay.show_overlays=False
            view=space.region_3d
            view.view_rotation=Vector((.45,1,-.56)).to_track_quat('-Z','Y')
            view.view_location=(0,0,.245)
            view.view_distance=1.32
    copy=HERE/'.Shida.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(copy),compress=True,copy=True)
    copy.replace(HERE/'Shida.blend')
    print('Shida',len(group.objects),'shoots',sum(len(ob.data.polygons) for ob in group.objects),'faces')


if __name__=='__main__':
    build()
