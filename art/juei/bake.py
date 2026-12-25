"""樹影 · Bake the six Yamanami trees from three different bearings."""
from pathlib import Path
from math import cos, sin, sqrt
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import bpy
import json

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'src/game/three/real/crown-views.json'
TREES = ('sugi', 'sugiYoung', 'sugiOld', 'oak', 'beech', 'maple')
W, H = 16, 32
BEARINGS = (0., 1.71, 4.27)


def nibble(unit):
    return min(15, max(0, round(unit * 15)))


def elevation(tree, top, radius, angle):
    right = Vector((cos(angle), sin(angle), 0))
    front = Vector((sin(angle), -cos(angle), 0))
    up = Vector((0, 0, 1))
    # A pair of sky domes separated at the stem. The difference is a
    # measure of how much lateral light can reach these particular leaves.
    dome = []
    for j in range(6):
        z = (j + .5) / 6
        r = sqrt(1 - z*z)
        a = (j*2.39996) % 3.14159
        for sign in (-1, 1):
            dome.append((up*z + r*(front*cos(a) + sign*right*sin(a)), sign))
    cells = []
    for y in range(H):
        for x in range(W):
            hits, depth, sky, side = 0, 0., 0., 0.
            for j in range(4):
                for i in range(4):
                    f = (x + (i + .5) * .25)/W
                    h = (y + (j + .5) * .25)/H
                    origin = front * 14 + right * ((2*f-1)*radius) + up * (top*h)
                    hit = tree.ray_cast(origin, -front)[0]
                    if hit is None:
                        continue
                    depth += hit.dot(front)/radius
                    hits += 1
                    # Trace one pair per hit. Average before quantising,
                    # leaving holes in the foliage for the next tree.
                    start = hit + front * .023
                    k = ((j*4+i) % 6) * 2
                    for ray, sign in dome[k:k+2]:
                        gap = tree.ray_cast(start, ray, 6.)[3]
                        light = 1. if gap is None else .08 + .92 * gap/(gap + 1.1)
                        sky += light
                        side += light*sign
            if not hits:
                cells.append(0)
                continue
            coverage = max(1, nibble(hits / 16))
            z = nibble(.5 + .5 * depth / hits)
            openness = nibble(sky / (2*hits))
            facing = nibble(.5 + .5 * side / hits)
            cells.append(coverage + (z << 4) + (openness << 8) + (facing << 12))
    return cells


def bake(dest=DEST):
    result = {}
    for kind in TREES:
        with bpy.data.libraries.load(str(HERE.parent/'yamanami/Yamanami.blend')) as (objects, loaded):
            loaded.objects = [next(o for o in objects.objects if o.startswith(kind + ' /'))]
        ob = loaded.objects[0]
        bpy.context.scene.collection.objects.link(ob)
        try:
            graph = bpy.context.evaluated_depsgraph_get()
            tree = BVHTree.FromObject(ob,graph)
            bounds = ob.bound_box
            top = max(p[2] for p in bounds)
            radius = max(abs(p[a]) for a in (0,1) for p in bounds)
            assert 8 < top < 24 and 1.5 < radius < 9
            views = [elevation(tree,top,radius,a) for a in BEARINGS]
            result[kind] = dict(top=round(top,3), radius=round(radius,3), views=views)
            print(kind, round(top,2), round(radius,2), [sum(bool(c) for c in v) for v in views],flush=True)
            del tree
        finally:
            data = ob.data
            mats = [m for m in data.materials if m]
            bpy.data.objects.remove(ob,do_unlink=True)
            bpy.data.meshes.remove(data)
            for mat in mats:
                if not mat.users:
                    bpy.data.materials.remove(mat)
    Path(dest).write_text(json.dumps(result,separators=(',',':'))+'\n')

if __name__ == '__main__':
    bake()
