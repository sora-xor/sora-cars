"""Sika coat and two-joint skin weights. Match the palette in shika-pose.ts."""
import bpy
import runpy
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

bake = runpy.run_path(str(Path(__file__).resolve().parents[1]/'bake.py'))
bones = {'Body':0, 'Neck':1, 'Head':2, 'Tail':3, 'Antler':4,
         'Head.Ear.L':5, 'Head.Ear.R':6, 'Fore.L':7, 'Fore.R':11, 'Hind.L':15, 'Hind.R':19}


def blend(a, b, t):
    t = max(0., min(1., t))
    return a, b, round(t*t*(3 - 2*t)*255)/255


def skin(name, p):
    if name.startswith('Antler'): return 4, 4, 0
    i = bones[name]
    if i == 1:
        h = (p.x - .302)*.507 + (p.z - .696)*.862
        if h < .26: return blend(0, 1, (h+.035)/.16)
        return blend(1, 2, (h-.42)/.14)
    if i < 7: return i, i, 0
    # Divisions are measured along the neutral pose. The thigh root overlaps
    # the barrel and the double dewclaws follow the pastern, not the cannon.
    if p.z > .58: return blend(0, i, (.757-p.z)/.137)
    if p.z > .39: return blend(i, i+1, ((.48 if i >= 15 else .47) + .049 - p.z)/.098)
    if p.z > .18: return blend(i+1, i+2, (.331-p.z)/.072)
    return blend(i+2, i+3, (.121-p.z)/.038)


def export(group, offset, dest):
    positions, normals, colors, finish, samples, faces = [], [], [], [], [], []
    offset = Vector(offset)
    for obj in group.objects:
        mesh = obj.data
        mesh.calc_loop_triangles()
        name = obj.name.split(' • ')[0]
        tint = mesh.color_attributes['Coat'].data
        inv = obj.matrix_world.to_3x3().inverted().transposed()
        ids = {}
        for tri in mesh.loop_triangles:
            mat = mesh.materials[tri.material_index]
            material = mat.get('shika', mat.name.split(' • ')[-1].split('.')[0])
            spotted = name.startswith(('Body','Neck','Hind','Fore'))
            kind = {'Coat':1 if spotted else 5, 'Antler':2, 'Eye':3, 'Glint':4,
                    'Hoof':6, 'Nose':7, 'Lash':8}[material]
            face = []
            for vi, li in zip(tri.vertices, tri.loops):
                n = (inv @ mesh.corner_normals[li].vector).normalized()
                key = vi, n.to_tuple(4), kind
                if key not in ids:
                    ids[key] = len(positions)
                    p = obj.matrix_world @ mesh.vertices[vi].co - offset
                    positions.append(p)
                    normals.append(n)
                    colors.append(tint[vi].color[:3])
                    finish.extend(skin(name, p))
                    samples.extend((mat.roughness, kind, 0))
                face.append(ids[key])
            if len(set(face)) == 3:
                faces.append(face)
    # Short-range occlusion in the folds of the ears, under the jaw and in
    # the split hoof. Avoid baking the standing pose into the moving limbs.
    tree = BVHTree.FromPolygons(positions, faces, all_triangles=True)
    rgb = []
    for p,n,c in zip(positions, normals, colors):
        ao = bake['occlusion'](tree, p, n, .095)
        rgb.extend([v*ao for v in c]+[1.])
    bake['write_model']('shika', dest, positions, normals, faces, rgb, finish, samples)
