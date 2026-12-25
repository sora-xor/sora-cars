"""Bake per-shoot upper hemisphere visibility from the full Blender studies."""
from math import sqrt, sin, cos
from pathlib import Path
import json
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1]/'src/game/three/real'
RAYS = 96

def measure(tree, fan, phase):
    x, y, z, width, height, _ = fan
    centre = Vector((x, -z, y))*.01
    # Start amongst the leaf tips, not inside the woody knot. Let a
    # close obstruction absorb more sky than a neighbour several metres up.
    sky, bent = 0, Vector()
    for i in range(RAYS):
        a = phase + i * 2.3999632297
        elevation = (i+.5)/RAYS
        r = sqrt(1-elevation**2)
        ray = Vector((r*cos(a),r*sin(a),elevation))
        origin = centre + Vector((ray.x*width,ray.y*width,ray.z*height))*.004
        gap = tree.ray_cast(origin, ray, 6.)[3]
        light = 1. if gap is None else .11+.89*gap/(gap+1.6)
        sky += light
        bent += ray*light
    bent.normalize()
    return [round(v*100) for v in (sky/RAYS,bent.x,bent.z,-bent.y)]

def bake():
    rigs=json.loads((SRC/'yamanami.json').read_text())
    result={}
    for kind,rig in rigs.items():
        with bpy.data.libraries.load(str(HERE/'Yamanami.blend')) as (source, dest):
            dest.objects=[next(key for key in source.objects if key.startswith(kind+' /'))]
        ob=dest.objects[0]
        bpy.context.scene.collection.objects.link(ob)
        tree=BVHTree.FromObject(ob,bpy.context.evaluated_depsgraph_get())
        values=[measure(tree, fan, i*.83) for i,fan in enumerate(rig['fans'])]
        print(kind,len(values),min(v[0] for v in values),max(v[0] for v in values),flush=True)
        result[kind]=values
        del tree
        data=ob.data
        bpy.data.objects.remove(ob,do_unlink=True)
        bpy.data.meshes.remove(data)
    (SRC/'shoot-light.json').write_text(json.dumps(result,separators=(',',':'))+'\n')

if __name__=='__main__':
    bake()
