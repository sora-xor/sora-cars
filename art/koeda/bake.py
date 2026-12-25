"""小枝 · Model and trace four late-season sugi boughs in Blender."""
from math import sin, cos, pi, tau
from pathlib import Path
from random import Random
from struct import pack
from zlib import compress, crc32

import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/r31/nature/koeda.png'
N = 256
Z = V((0,0,1))
Y = V((0,1,0))


class Bough:
    def __init__(self, seed):
        self.points, self.polys, self.tint = [], [], []
        self.dice = Random(seed)
        self.u = self.dice.uniform
        self.needles = 0

    def face(self, material, *indices):
        self.tint.append(material)
        self.polys.append(indices)

    def twig(self, start, axis, curl, radius, rings=6):
        previous = None
        width = axis.cross(Y).normalized()
        for i in range(rings + 1):
            f = i/rings
            pos = start + axis*f + curl*f*f
            r = radius*(1-.87*f)
            here = len(self.points)
            for j in range(5):
                self.points.append(pos + r*(width*cos(j*tau/5) + Y*sin(j*tau/5)))
            if previous is not None:
                for j in range(5):
                    nxt = (j+1)%5
                    self.face(0, previous+j, previous+nxt, here+nxt, here+j)
            previous = here

    def shoot(self, start, axis, curl, thick, young):
        self.twig(start,axis,curl,.0025*thick,4)
        width = axis.cross(Y).normalized()
        phase = self.u(-pi,pi)
        count = max(18, int(axis.length*460))
        for j in range(count):
            f = (j+self.u(0,.84))/count
            stem = start + axis*f + curl*f*f
            along = (axis + curl*2*f).normalized()
            phase += self.u(2.18,2.61)
            outward = (width*cos(phase) + Y*sin(phase)).normalized()
            tangent = along.cross(outward).normalized()
            size = self.u(.014,.031)*thick*(1-.39*f**4)
            # A short, keeled awl curving back towards the growing end.
            shoulder = stem + size*(outward*.46 + along*.28)
            flank = tangent*size*self.u(.086,.138)
            tip = stem + size*(outward*.66 + along*self.u(.77,1.04))
            ridge = shoulder + outward*(size*.12)
            n = len(self.points)
            self.points.extend([stem,shoulder-flank,tip,shoulder+flank,ridge])
            leaf = 2 if f+young+self.u(-.15,.16) > .96 else 1
            self.face(leaf,n,n+1,n+4)
            self.face(leaf,n+1,n+2,n+4)
            self.face(leaf,n+2,n+3,n+4)
            self.face(leaf,n+3,n,n+4)
            self.needles += 1

    def grow(self, index):
        u = self.u
        droop = [.16,.09,.23,.14][index]
        start = V((-.46,0,.072))
        axis = V((.77,0,.035))
        curl = V((0,.013,-droop))
        self.twig(start,axis,curl,.011,12)
        # A sequence of canted fans seen from the side, falling under
        # their own weight. The uppermost foliage lifts toward the sky.
        for j in range(23):
            f = .038 + .91*(j+u(0,.53))/23
            high = j%3==0
            reach = (.29-.13*f)*u(.75,1.15)
            root = start + axis*f + curl*f*f
            arm = V((reach*u(.14,.49),u(-.24,.24),reach*(.59 if high else -.62)))
            bow = V((reach*.30,0,reach*(.05 if high else -.14)))
            self.twig(root,arm,bow,.005)
            for i in range(9):
                d = .08 + .89*i/9
                base = root + arm*d + bow*d*d
                side = (1 if i%2 else -1)
                growth = V((u(.035,.118)*(1-.23*f)+side*.078*(1-d),
                            side*u(.028,.11), u(.038,.147)*(1 if high else -1)))
                lift = V((.024,0,.04 if high else -.021))
                self.shoot(base,growth,lift,u(.79,1.17),.15*d)
        # Loose terminal sprays. Leave gaps on both sides of the tip.
        for i in range(9):
            a = i*2.39996
            self.shoot(start+axis+curl,V((u(.093,.141),.068*cos(a),.072*sin(a))),
                       V((0,0,u(.018,.062))),u(.74,.94),.31)

    def mesh(self, collection, index, colours):
        mesh = bpy.data.meshes.new('Sugi · branched stem and needle keels')
        mesh.from_pydata(self.points, [], self.polys)
        for material in colours:
            mesh.materials.append(material)
        mesh.polygons.foreach_set('material_index', self.tint)
        mesh.update()
        ob = bpy.data.objects.new('小枝 · Sugi %d'%(index+1), mesh)
        collection.objects.link(ob)
        ob.location.x = index*1.23
        ob['needle_count'] = self.needles
        return ob


def byte(t):
    return min(255,max(0,int(255*t+.5)))


def trace(tree, tints, atlas, index):
    # R stores coverage. Green is directional sky access, blue the depth
    # and age of the visible shoot. Both are coverage weighted so a
    # filtered edge can be reconstructed without a black halo.
    sky = [V(p).normalized() for p in ((.61,-.26,1),(-.62,.28,1),(.19,.47,1),(-.14,-.87,1))]
    pixels = 0.
    for y in range(N):
        for x in range(N):
            count, light, depth = 0, 0., 0.
            for i in range(4):
                xx = ((x+.25+(i%2)*.5)/N-.5)*1.08
                zz = ((y+.25+(i//2)*.5)/N-.5)*1.08
                p, normal, face, _ = tree.ray_cast(V((xx,-1,zz)),Y)
                if p is None:
                    continue
                count += 1
                ray = sky[i]
                gap = tree.ray_cast(p-Y*.0016,ray,.47)[3]
                open_sky = 1. if gap is None else .15 + .77 * gap / (gap + .09)
                light += .21*abs(normal.dot(ray)) + .79*open_sky
                depth += .43 - .91*p.y + .11*(tints[face]-1)
            col = (index%2)*N+x
            row = (index//2)*N+y
            k = ((2*N-1-row)*2*N + col)*3
            atlas[k:k+3] = bytes((byte(count*.25),byte(light*.25),byte(depth*.25)))
            pixels += .25*count
    return round(pixels/(N*N),3)


def save_png(atlas, target):
    def chunk(key, data):
        return pack('>I',len(data)) + key + data + pack('>I',crc32(key+data))
    rows = b''.join(b'\0'+atlas[i:i+6*N] for i in range(0,len(atlas),6*N))
    head = pack('>IIBBBBB',2*N,2*N,8,2,0,0,0)
    Path(target).write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',head)
                             +chunk(b'IDAT',compress(rows,9))+chunk(b'IEND',b''))


def bake(dest=DEST, library=None):
    collection = bpy.data.collections.new('小枝 · Cedar bough studies')
    bpy.context.scene.collection.children.link(collection)
    materials = []
    atlas = bytearray(2*N*2*N*3)
    try:
        for name, color in [('Stem',(.112,.048,.019)), ('Needle',(.026,.068,.042)), ('Tip',(.082,.137,.044))]:
            mat = bpy.data.materials.new('Sugi · '+name)
            mat.diffuse_color = (*color,1.)
            materials.append(mat)
        for i in range(4):
            bough = Bough(19860115+i*119)
            bough.grow(i)
            tree = bough.mesh(collection,i,materials)
            bvh = BVHTree.FromObject(tree,bpy.context.evaluated_depsgraph_get())
            coverage = trace(bvh,bough.tint,atlas,i)
            print(tree.name,bough.needles,len(bough.polys),coverage,flush=True)
            del bvh, bough
        save_png(atlas,dest)
        if library:
            bpy.data.libraries.write(str(library),{collection},fake_user=True,compress=True)
    finally:
        for obj in list(collection.objects):
            mesh = obj.data
            bpy.data.objects.remove(obj,do_unlink=True)
            if not mesh.users:
                bpy.data.meshes.remove(mesh)
        bpy.data.collections.remove(collection)
        for mat in materials:
            if not mat.users:
                bpy.data.materials.remove(mat)


if __name__ == '__main__':
    bake()
