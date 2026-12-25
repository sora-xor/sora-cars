"""Small mesh workshop for the mountain service and its wooden waiting room.

Loaded by the two Blender builders via runpy to avoid any dependency on sys.path.
Dimensions are metres. Each call to finish() leaves a separately editable part.
"""
from math import sin, cos, pi, tau

import bpy
from mathutils import Vector


class Workshop:
    def __init__(self, label):
        self.label = label
        self.verts, self.faces, self.materials, self.ids = [], [], [], []

    def paint(self, label, hexcode, roughness=.48, metal=.14, glow=0):
        def linear(v):
            return v/12.92 if v < .04045 else ((v+.055)/1.055)**2.4
        tint = tuple(linear(c/255) for c in bytes.fromhex(hexcode)) + (1.,)
        mat = bpy.data.materials.new(self.label + ' • ' + label)
        mat.diffuse_color = tint
        mat.metallic, mat.roughness = metal, roughness
        mat.use_nodes = True
        port = mat.node_tree.nodes['Principled BSDF'].inputs
        port['Base Color'].default_value = tint
        port['Roughness'].default_value = roughness
        port['Metallic'].default_value = metal
        if glow:
            mat['emit'] = glow
            port['Emission Color'].default_value = tint
            port['Emission Strength'].default_value = glow
        return mat

    def finish(self, label):
        name = self.label + ' / ' + label
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.verts, [], self.faces)
        for mat in self.materials:
            data.materials.append(mat)
        data.polygons.foreach_set('material_index', self.ids)
        data.update()
        bpy.context.collection.objects.link(bpy.data.objects.new(name, data))
        self.__init__(self.label)

    def ring(self, points):
        i = len(self.verts)
        self.verts.extend(tuple(v) for v in points)
        return list(range(i, len(self.verts)))

    def face(self, m, ids):
        if m not in self.materials:
            self.materials.append(m)
        self.ids.append(self.materials.index(m))
        self.faces.append(ids)

    def sheet(self, m, points, outward):
        ids = self.ring(points)
        a,b,c = (Vector(self.verts[i]) for i in ids[:3])
        self.face(m, ids if (b-a).cross(c-a).dot(Vector(outward)) > 0 else ids[::-1])

    def bridge(self, m, a, b):
        for i in range(len(a)):
            self.face(m, [a[i-1],a[i],b[i],b[i-1]])

    def loft(self, m, rings, caps=True):
        start = prev = self.ring(rings[0])
        for loop in rings[1:]:
            now = self.ring(loop)
            self.bridge(m, prev, now)
            prev = now
        if caps:
            self.face(m, start[::-1])
            self.face(m, prev)

    @staticmethod
    def rect(x,y,w,d,r=0,segments=1):
        a,b = w*.5,d*.5
        if not r:
            return [(x-a,y-b),(x+a,y-b),(x+a,y+b),(x-a,y+b)]
        assert 0 < r < min(a,b)
        return [(x+i*(a-r)+r*cos(t),y+j*(b-r)+r*sin(t))
                for q,(i,j) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1)))
                for k in range(segments+1) for t in [pi*.5*(q+k/segments)]]

    def box(self,m,x,y,z,w,d,h,r=0,segments=1):
        ring = self.rect(x,y,w,d,r,segments)
        self.loft(m, [[(a,b,k) for a,b in ring] for k in (z-h*.5,z+h*.5)])

    @staticmethod
    def axes(a,b):
        n = (Vector(b)-Vector(a)).normalized()
        u = n.cross(Vector((0,0,1) if abs(n.z) < .999 else (0,1,0))).normalized()
        return u,n.cross(u)

    def bar(self,m,a,b,w,d=None):
        # Width lies in the XY plane. Depth follows the section's local up axis.
        u,v = self.axes(a,b)
        offsets = [u*x + v*y for x,y in self.rect(0,0,w,d or w)]
        self.loft(m, [[Vector(k)+offset for offset in offsets] for k in (a,b)])

    def rod(self,m,a,b,r,n=8):
        u,v = self.axes(a,b)
        offsets = [r*(u*cos(t) + v*sin(t)) for t in (i*tau/n for i in range(n))]
        self.loft(m, [[Vector(k)+offset for offset in offsets] for k in (a,b)])

    def tube(self,m,points,r,n=6,loop=False):
        u,_ = self.axes(points[0],points[1])
        rings = []
        for i,p in enumerate(points):
            a = points[i-1] if i or loop else p
            b = points[(i+1)%len(points)] if i+1<len(points) or loop else p
            axis = (Vector(b)-Vector(a)).normalized()
            v = axis.cross(u).normalized()
            u = v.cross(axis)
            rings.append([Vector(p)+r*(u*cos(t)+v*sin(t)) for t in (j*tau/n for j in range(n))])
        if loop:
            rings.append(rings[0])
        self.loft(m,rings,not loop)


def characters(text):
    """Stroke paths for the enamel and backlit destination boards. Upward Z."""
    paths = {
        '駅': [
            [(5,10),(1,10),(1,4),(5,4),(4.6,.7),(3.4,.7)],
            [(1,8.1),(4.8,8.1)],[(1,6.1),(4.8,6.1)],[(3,10),(3,4)],
            [(.9,3),(.4,1)],[(1.9,3),(2,1.5)],[(2.9,3),(3.1,1.75)],[(3.8,3),(4.2,2.2)],
            [(5.4,.5),(6.4,3),(6.4,10),(10,10),(10,5.7),(6.4,5.7)],
            [(8,5.7),(8.8,2.8),(10.6,.7)]],
        '前': [
            [(3,10.6),(4,9)],[(8,10.7),(7,9)],[(.5,8.7),(10.6,8.7)],
            [(1.4,.45),(1.4,7),(5,7),(5,.7),(3.9,.7)],
            [(1.4,5),(5,5)],[(1.4,3),(5,3)],[(7.15,6.8),(7.15,2.4)],
            [(9.65,7.1),(9.65,.65),(8.2,.65)]],
        'バ': [[(1,1.7),(2.6,4.4),(3.6,8.2)],[(6.2,8.2),(8,5.3),(9.5,1.8)],
              [(7.7,10),(9,8.6)],[(9.3,10.6),(10.5,9.3)]],
        'ス': [[(2,9.1),(8.5,9.1),(7.3,6.3),(4.7,3.3),(.9,1.1)],[(6,4.8),(10,1)]],
    }
    for i,ch in enumerate(text):
        for path in paths[ch]:
            for a,b in zip(path,path[1:]):
                yield [(i*13+x-5.5-6.5*(len(text)-1), z-5.5) for x,z in (a,b)]
