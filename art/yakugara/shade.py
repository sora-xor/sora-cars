"""Bake three banks of incident light and a contact field on each driver.

Run guides.ts first, then execute this file in an empty Blender scene.
All geometry and rays use the rest frame of the moving head in metres.
"""
from pathlib import Path
import json
import math
import runpy

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUTPUT = ROOT/'public/assets/models/yakugara/shade.png'
encode = runpy.run_path(str(HERE.parent/'suhada/build.py'))['encode']
W, H = 176, 152
# Windshield, side window and overhead. Vogel discs with a fixed phase
# avoid grid-shaped shadows cast by the wire frames and individual tufts.
def soft_box(axis, radius, count):
    n = Vector(axis).normalized()
    u = n.orthogonal().normalized()
    v = n.cross(u)
    for i in range(count):
        angle = i*2.39996323
        r = radius*math.sqrt((i+.5)/count)
        yield (n+r*(u*math.cos(angle)+v*math.sin(angle))).normalized()

def diffuse_field(scan):
    """Diffuse light arriving on the shaped head from three soft sources.

    Address each sample on the seated scan. Find the same point on the
    actor by carrying its barycentric coordinates across the shape key.
    This also keeps the shadow under the nose attached to the moving face.
    """
    keys = scan.data.shape_keys.key_blocks
    base = [p.co.copy() for p in keys['Seated scan'].data]
    target = [p.co.copy() for p in keys['Yakugara'].data]
    triangles = [p.vertices[:] for p in scan.data.polygons]
    source = BVHTree.FromPolygons(base,triangles,all_triangles=True)
    head = BVHTree.FromPolygons(target,triangles,all_triangles=True)
    normals = [Vector() for _ in target]
    for a,b,c in triangles:
        n = (target[b]-target[a]).cross(target[c]-target[a])
        for index in (a,b,c):
            normals[index] += n
    for n in normals:
        n.normalize()
    rays = [list(soft_box(axis,.61,12)) for axis in
            [(-.84,-.55,.40),(.81,-.62,.27),(-.07,-.69,.82)]]
    sample = np.zeros((176,160,4))
    for i,j in np.ndindex(sample.shape[:2]):
        point,_,face,_ = source.ray_cast(((j-79.5)*.001,.049,(43.5-i)*.001),(0,1,0),.148)
        if point is None:
            continue
        a,b,c = triangles[face]
        src = (point,base[a],base[b],base[c])
        p = barycentric_transform(*src,target[a],target[b],target[c])
        n = barycentric_transform(*src,normals[a],normals[b],normals[c]).normalized()
        if n.y > 0:
            n.negate()
        p += .00046*n
        for channel,bank in enumerate(rays):
            total = 0.
            for ray in bank:
                gain = max(0.,.17+.83*n.dot(ray))
                if gain and head.ray_cast(p,ray,.055)[0] is None:
                    total += gain
            sample[i,j,channel] = total/len(bank)
        sample[i,j,3] = 1.
    # Integrate incident light through the skin over a few millimetres.
    # Normalise by coverage to avoid introducing a dark ring at the chin.
    for axis in (0,1):
        for _ in range(5):
            layer = np.swapaxes(sample,axis,0)
            layer[1:-1] = .5*layer[1:-1]+.25*(layer[:-2]+layer[2:])
    sample[:,:,:3] /= np.maximum(.001,sample[:,:,3:])
    sample[:,:,3] = .5+.5*sample[:,:,3]
    return np.rint(np.clip(sample,0.,1.)*255).astype(np.uint8)

def bake_faces(heads):
    diffuse = []
    for ob in heads:
        diffuse.append(diffuse_field(ob))
        print('Window light',ob.name,flush=True)
    encode(np.vstack([np.hstack(diffuse[:4]),np.hstack(diffuse[4:])]),OUTPUT.with_name('planes.png'))

def lock_field(part, tree):
    """Visibility towards the two side windows and above the windscreen.

    Work in the surface coordinates of each lock. Rays begin just clear
    of the support and attenuate gradually as they meet more distant
    hair. Dark roots retain some transmitted light from neighbouring locks.
    """
    starts = part['starts']
    assert 1 < len(starts) <= 129
    layers = np.zeros((128,32,8,4))
    layers[...,3] = 1.
    pts = [Vector(p) for p in part['points']]
    rays = [list(soft_box(axis, .68, 12)) for axis in
            [(-.94,-.52,.37),(.95,-.51,.31),(-.1,-.78,1.)]]
    for slot,(first,last) in enumerate(zip(starts,starts[1:])):
        assert (last-first)%3==0
        steps = (last-first)//3-1
        for row in range(32):
            y = row*steps/31
            index = min(steps-1,int(y))
            t = y-index
            for col in range(8):
                x = col*2/7
                side = min(1,int(x))
                s = x-side
                k = first+3*index+side
                # Follow the exact two triangles of the running mesh.
                if s+t <= 1:
                    p = pts[k]*(1-s-t)+pts[k+1]*s+pts[k+3]*t
                else:
                    p = pts[k+4]*(s+t-1)+pts[k+1]*(1-t)+pts[k+3]*(1-s)
                for channel,bank in enumerate(rays):
                    visible = 0.
                    for ray in bank:
                        hit = tree.ray_cast(p+ray*.00055,ray,.082)[3]
                        visible += 1. if hit is None else .6*(hit/.082)**2
                    layers[slot,row,col,channel] = visible/len(bank)
    # Smooth the estimates across a lock without leaking into its neighbour.
    for axis in (1,2):
        layer = np.swapaxes(layers,axis,0)
        layer[1:-1] = .56*layer[1:-1]+.22*(layer[2:]+layer[:-2])
    sheet = layers.reshape(2,64,32,8,4).transpose(0,2,1,3,4).reshape(64,512,4)
    return np.rint(sheet*255).astype(np.uint8)

def occlusion(scan, covers, part):
    head = BVHTree.FromPolygons([p.co for p in scan.data.shape_keys.key_blocks['Yakugara'].data],
                                [p.vertices[:] for p in scan.data.polygons],all_triangles=True)
    pts, faces = [], []
    for mesh in covers:
        start = len(pts)
        pts.extend(v.co for v in mesh.data.vertices)
        faces.extend(tuple(start+k for k in poly.vertices) for poly in mesh.data.polygons)
    hair = BVHTree.FromPolygons(pts,faces,all_triangles=True)
    rays = [list(soft_box(direction,width,16)) for direction,width in
            [((-.08,-1.,.35),.47),((-.89,-.65,.36),.54),((.29,-.51,.93),.61)]]
    out = np.zeros((H,W,4))
    for i,j in np.ndindex(H,W):
        p = head.ray_cast(((j-87.5)*.001,0,(87.5-i)*.001),(0,1,0),.19)[0]
        if p is None:
            continue
        near = hair.find_nearest(p,.044)[3]
        if near is not None:
            out[i,j,3] = math.exp(-near*96.)
        p.y -= .00028
        for channel,bank in enumerate(rays):
            total = 0.
            for ray in bank:
                hit = hair.ray_cast(p,ray,.098)[3]
                if hit is not None:
                    total += 1.-(hit/.098)**2
            out[i,j,channel] = total/len(bank)
    # Integrate the finite light sources across adjacent one-millimetre
    # samples. Keep the near-field term sharper than the cast shadow.
    for axis in (0,1):
        for _ in range(2):
            out = .5*out+.25*(np.roll(out,-1,axis)+np.roll(out,1,axis))
    # Keep alpha above half so unpacking through a premultiplied
    # browser image preserves the three light channels, even at the edge.
    out[:,:,3] = 1.-.5*out[:,:,3]
    return np.rint(out*255).astype(np.uint8), lock_field(part,hair)

def build():
    scene = bpy.context.scene
    assert not scene.objects, 'Start with an empty Blender scene'
    scene.name = 'Utsushi • 1986'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    studies = json.loads((ROOT/'output/real-utsushi/heads.json').read_text())
    with bpy.data.libraries.load(str(HERE/'Yakugara.blend')) as (source, target):
        target.objects = list(source.objects)
    heads = sorted(target.objects,key=lambda ob: ob['slot'])
    assert len(heads)==len(studies)==8
    tiles, locks = [], []
    ink = bpy.data.materials.new('Hair • black coffee')
    ink.diffuse_color = (.026,.018,.017,1.)
    metal = bpy.data.materials.new('Fittings')
    metal.diffuse_color = (.44,.24,.09,1.)
    for scan, layers in zip(heads,studies):
        group = bpy.data.collections.new(scan.name)
        scene.collection.children.link(group)
        group.objects.link(scan)
        covers = []
        for name, part in layers.items():
            if not part:
                continue
            g = bpy.data.meshes.new(name)
            g.from_pydata(part['points'],[],part['faces'])
            g.polygons.foreach_set('use_smooth',np.ones(len(part['faces']),dtype=bool))
            g.materials.append(ink if name=='hair' else metal)
            ob = bpy.data.objects.new(scan.name+' • '+name,g)
            group.objects.link(ob)
            ob.parent = scan
            covers.append(ob)
        field, light = occlusion(scan, covers, layers['hair'])
        tiles.append(field)
        locks.append(light)
        print('Baked',scan.name,flush=True)
    encode(np.vstack([np.hstack(tiles[:4]),np.hstack(tiles[4:])]),OUTPUT)
    encode(np.vstack(locks),OUTPUT.with_name('locks.png'))
    bake_faces(heads)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            space = area.spaces.active
            space.clip_start=.0005
            space.region_3d.view_rotation=(.7071068,.7071068,0.,0.)
            space.region_3d.view_location=(0,.18,0)
            space.region_3d.view_distance=1.13
            space.region_3d.view_perspective='ORTHO'
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Utsushi.blend'),compress=True)

if __name__ == '__main__':
    build()
