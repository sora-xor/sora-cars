"""日陰 · Trace light arriving from the street and the sky through six trees."""
from base64 import b64encode
from math import cos, sin, sqrt
from pathlib import Path
import json

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'src/game/three/real/crown-light.json'
SOURCE = HERE.parent/'yamanami/Yamanami.blend'
KINDS = ['sugi', 'sugiOld', 'sugiYoung', 'beech', 'oak', 'maple']


def sphere():
    # Antipodal pairs give exactly zero directional bias in the open.
    for i in range(32):
        a = i * 2.3999632297
        z = (i + .5) / 32
        r = sqrt(1-z*z)
        direction = Vector((r*cos(a), r*sin(a), z))
        yield direction
        yield -direction


RAYS = list(sphere())


def probe(bvh, point):
    total, first = 0., Vector()
    for ray in RAYS:
        gap = bvh.ray_cast(point, ray, 9.)[3]
        # Local shelter matters most. Retain indirect transmission from
        # the far side of the crown when the next branch is metres away.
        light = 1. if gap is None else .035 + .90 * gap/(gap + 3.1)
        total += light
        first += ray * light
    first *= 2/len(RAYS)
    # x, y, z in the game's right-handed frame, then scalar openness.
    return [max(0, min(255, round(255*v))) for v in
            (.5+first.x, .5+first.z, .5-first.y, total/len(RAYS))]


def volume(tree, kind):
    needle = kind.startswith('sugi')
    across, layers = (9, 25) if needle else (11, 13)
    size = max(abs(p[i]) for p in tree.bound_box for i in (0, 1))
    high = max(p[2] for p in tree.bound_box)
    # Begin below the lowest sprays, including the sheltered undersides.
    low = (4. if needle else 2.)
    bvh = BVHTree.FromObject(tree, bpy.context.evaluated_depsgraph_get())
    data = bytearray()
    for k in range(layers):
        z = low + (high-low)*k/(layers-1)
        for i in range(across):
            y = size*(1-2*i/(across-1))
            for j in range(across):
                x = size*(2*j/(across-1)-1)
                data.extend(probe(bvh, Vector((x, y, z))))
    print(kind, len(data)//4, min(data[3::4]), max(data[3::4]), flush=True)
    return dict(across=across, layers=layers, radius=round(size,3), low=low,
                high=round(high,3), samples=b64encode(data).decode('ascii'))


def bake(dest=DEST):
    output = {}
    for kind in KINDS:
        with bpy.data.libraries.load(str(SOURCE)) as (library, loaded):
            loaded.objects = [next(o for o in library.objects if o.startswith(kind + ' /'))]
        tree = loaded.objects[0]
        bpy.context.scene.collection.objects.link(tree)
        try:
            output[kind] = volume(tree, kind)
        finally:
            mesh = tree.data
            imported = [m for m in mesh.materials if m]
            bpy.data.objects.remove(tree, do_unlink=True)
            if not mesh.users:
                bpy.data.meshes.remove(mesh)
            for material in imported:
                if not material.users:
                    bpy.data.materials.remove(material)
    Path(dest).write_text(json.dumps(output, separators=(',',':'))+'\n')


if __name__ == '__main__':
    bake()
