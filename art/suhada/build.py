"""素肌 • sculpt fitted heads, then bake the seat-space movements for the game."""
from pathlib import Path
import json
import struct
import zlib

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUTPUT = ROOT / 'public/assets/models/suhada/sculpt.png'
WIDTH, HEIGHT = 192, 176
# Malar width, cheek projection, mandibular width, chin height, chin point,
# alar spread, nose projection, bridge, mouth width, corner lift, lower lip, skew.
# All dimensions are displacements in mm from the seated scan.
CAST = [
    ( 1.6, 2.1, -1.7, -1.1, 1.2,  .7, 1.8,  .9,  .6,  .75,  .8,  .54),
    (-1.4,  .8, -3.7,  2.9,  .5,-1.4, 3.3, 1.6,-1.6, -.54,  .1, -.71),
    ( 3.3, 2.6,  2.2, -2.5,-1.1, 1.6,  .6,  .4, 1.8, 1.45, 1.5, -.33),
    ( 1.1,  .3, -3.5,  3.3, 2.9, -.9, 2.9, 1.3, 1.1, -.84, -.6,  .82),
    ( 2.4, 1.1,  4.4,   .8, 2.3, 2.2, 2.5,  .2, 2.4,-1.25, -.2, -.88),
    (-1.2, 1.9,  1.4,  3.7, 1.1, -.4, 4.1, 1.9, -.9,  .11,  .3,  .64),
    ( 3.8, 1.4,  1.3, -3.5, 2.8, 1.3,  .2, -.6,-1.2, -.47, 1.1, -.64),
    (-2.5, 1.1, -1.2,  1.5,-1.3, -.3, 1.4,  .5, 1.8, 1.55,  .2,  .76)
]


def ramp(a, b, x):
    u = np.clip((x-a)/(b-a), 0., 1.)
    return u*u*(3.-2.*u)


def sculpt(x, y, params):
    malar, fat, jaw, height, chin, wing, tip, bridge, mouth, lift, lip, asym = params
    a, side = abs(x), np.tanh(x/10.)
    def soft(c, d, w, h):
        return np.exp(-((a-c)/w)**2 - ((y-d)/h)**2)
    # Carry the zygomatic arch towards the ears. Leave a hollow below it.
    cheek = soft(46, 29-2*side*asym, 24, 17)
    dx = malar*soft(66,32,29,26) + jaw*soft(53,77,30,30)
    dz = (fat+.42*side*asym)*cheek - (1.85-.35*fat)*soft(47,59,16,18)
    dz += .68*soft(28,13,18,4.6) - .49*soft(25,16,12,3.2)
    dy = height*soft(0,113,44,23)
    dz += chin*soft(0,104,23,13) - .85*soft(0,90,13,4.8)
    # Bridge, tip cartilages, alar sill and the groove behind the wing.
    dx += wing*soft(14,42,9,10)
    dz += bridge*soft(0,16,7,19) + tip*soft(2.8,36,9.3,9.8)
    dz += 1.36*soft(13,41,4.6,5.6) - .94*soft(17.6,42,2.8,6.7)
    dy += (.45*wing-.28*tip)*soft(0,43,14,10)
    # Philtrum, paired lip tubercles and a curved nasolabial fold.
    fold = 17 + .58*(y-44) - .006*(y-44)**2
    dz += .64*soft(4,57,2.4,8) - .35*soft(0,55,2.8,6)
    dz -= (.64-.17*lift)*soft(fold,56,3.2,14)
    dz += .65*soft(fold+6,54,5.8,16)
    dx += mouth*soft(20,73,13,12)
    dy -= (lift+asym*side)*soft(21,73,10,10)
    dy -= .46*soft(5,71,3.8,5)
    dz += .92*soft(6,67.5,7,3.2) + lip*soft(0,78,14,4.1)
    dz -= .78*soft(21,73,3.1,4.2)
    mask = ramp(6,17,y) + (1-ramp(6,17,y))*ramp(-8,8,y)*(1-ramp(6,14,a))
    mask *= (1-ramp(76,91,a))*(1-ramp(112,140,y))
    return np.stack((side*dx+asym*soft(0,34,15,22), -dy, dz), axis=-1)*mask[..., None]


def encode(data, output):
    def chunk(name, body):
        return struct.pack('>I',len(body))+name+body+struct.pack('>I',zlib.crc32(name+body))
    h, w, _ = data.shape
    rows = b''.join(b'\0'+row.tobytes() for row in data)
    header = struct.pack('>IIBBBBB',w,h,8,6,0,0,0)
    output.parent.mkdir(exist_ok=True,parents=True)
    output.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(rows,9))+chunk(b'IEND',b''))


def main(cast=CAST, names=None, title='Suhada', output=OUTPUT, folder=HERE, steps=16,
         deform=sculpt, falloff=(147,194)):
    scene = bpy.context.scene
    assert not scene.objects, 'Use a new empty scene'
    scene.name = title + ' • 1986'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    head = json.loads((ROOT/'output/real-suhada/head-fit.json').read_text())['0']
    points = np.array(head['points'])
    faces = head['triangles']
    tree = BVHTree.FromPolygons(points.tolist(), faces, all_triangles=True)
    gy, gx = np.indices((HEIGHT,WIDTH),dtype=float)
    gx -= 96
    gy -= 32
    front = np.full_like(gx, 210.)
    for i,j in np.ndindex(front.shape):
        hit = tree.ray_cast((gx[i,j]*.001,.049,-gy[i,j]*.001),(0,1,0),.146)[0]
        if hit is not None: front[i,j] = 1000*hit.y
    tiles = []
    for slot, params in enumerate(cast):
        delta = deform(gx,gy,params)
        # Measure excess depth at three radii on the displaced head. The
        # opposing samples cancel the slope of an inclined cheek or forehead.
        depth = front-delta[:,:,2]
        def cavity(r):
            along = [depth-.5*(np.roll(depth,r,k)+np.roll(depth,-r,k)) for k in (0,1)]
            return np.clip(np.maximum(*along)/r,0.,1.)
        contact = .34*cavity(2)+.23*cavity(4)+.18*cavity(8)
        contact *= ramp(-8,5,gy)*(1-ramp(94,117,gy))*(1-ramp(56,70,abs(gx)))
        rgba = np.dstack((128+steps*delta, 255*(1-np.minimum(contact,.57))))
        assert np.max(abs(delta))*steps < 127.5
        tiles.append(np.rint(rgba).astype(np.uint8))
        # Blender is Z-up. The game uses Y-up and looks towards -Z.
        x,d,z = points.T*1000
        move = deform(x,-z,params)*(1-ramp(*falloff,d))[:,None]
        mesh = bpy.data.meshes.new(f'Seated {slot+1:02d}')
        mesh.from_pydata(points.tolist(), [], faces)
        mesh.polygons.foreach_set('use_smooth', np.ones(len(faces),dtype=bool))
        ob = bpy.data.objects.new(names[slot] if names else f'{slot+1:02d} | 素肌',mesh)
        scene.collection.objects.link(ob)
        ob.location = ((slot%4-1.5)*.228,0,.185-.335*(slot//4))
        ob.shape_key_add(name='Seated scan')
        key = ob.shape_key_add(name=title)
        key.data.foreach_set('co',(points+move[:,[0,2,1]]*[.001,-.001,.001]).astype('f').ravel())
        key.value = 1.
        ob['peak_mm'] = round(float(np.max(np.abs(move))),3)
        ob['slot'] = slot
    encode(np.vstack((np.hstack(tiles[:4]),np.hstack(tiles[4:]))), output)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view = area.spaces.active
            view.clip_start=.0005
            view.overlay.show_overlays=False
            view.shading.show_cavity=True
            view.region_3d.view_location=(0,.145,-.02)
            view.region_3d.view_rotation=Vector((0,1,0)).to_track_quat('-Z','Y')
            view.region_3d.view_distance=1.18
    scene['faces'] = len(cast)
    scene['vertices_per_head'] = len(points)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/(title+'.blend')),compress=True)


if __name__=='__main__':
    main()
