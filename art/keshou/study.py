"""化粧 • measured relief samples for the street renderer, Blender 5.3, metres."""
from pathlib import Path
import struct
import zlib

import bpy
from mathutils import Vector
import numpy as np

HERE = Path(__file__).resolve().parent
ATLAS = HERE.parents[1] / 'public/assets/materials/keshou/relief.png'
N, BORDER = 320, 32
Y, X = np.mgrid[0:N, 0:N] / N
TAU = np.pi * 2


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t*t*(3-2*t)


def field(nx, ny=None):
    """Periodically interpolated, independent and centred near zero."""
    ny = ny or nx
    grid = rng.standard_normal((ny, nx))
    u, v = X*nx, Y*ny
    i, j = u.astype(int), v.astype(int)
    a, b = ease(0, 1, u-i), ease(0, 1, v-j)
    right, above = (i+1) % nx, (j+1) % ny
    return ((1-a)*grid[j, i]+a*grid[j, right])*(1-b) + ((1-a)*grid[above, i]+a*grid[above, right])*b


def plaster():
    # A sprayed finish over broad overlapping trowel strokes. Raised
    # grains have flattened tips where the second pass struck them.
    coarse = field(5, 4)*.6 + field(12, 21)*.27 + field(39, 14)*.21
    pits = field(158)*.61 + field(242)*.52 + field(67)*.34
    high = ease(.28, 1.15, pits + .16*coarse)
    sink = ease(.88, 1.68, -pits)
    arc = np.cos(TAU*(Y*16 + .45*np.sin(TAU*X*2) + field(4)*.18))
    stroke = ease(.88, 1., arc)*ease(.4, 1.24, field(5, 6))
    h = 1.26*high - 1.31*sink + .19*pits + .55*coarse + .37*stroke
    return h, 1 + .07*coarse + .12*high - .39*sink + .042*stroke, .80 + .05*pits - .13*high


def fired(nx, ny, brick=False, mosaic=False):
    # Kiln variation, drifting bed joints and chipped corners. Each
    # piece has a pitched face with a shallow relief at its glazed rim.
    pitch = (.22, .07) if brick else ((.05, .05) if mosaic else (.235, .068))
    grain = field(118, 87)*.68 + field(264)*.50 + field(61, 42)*.36
    v = Y*ny + field(21, 11)*.009
    u = X*nx + (0 if mosaic else np.floor(v)*.5) + field(17)*.007
    ix, iy = np.floor(u).astype(int) % nx, np.floor(v).astype(int) % ny
    dx, dy = u % 1 - .5, v % 1 - .5
    def tile():
        return rng.uniform(-1, 1, (ny, nx))[iy, ix]
    px = (0.5 - abs(dx))*pitch[0]*1000
    py = (0.5 - abs(dy))*pitch[1]*1000
    edge = np.minimum(px, py) - .7*ease(6, 1, px)*ease(6, 1, py)
    base = (5.5 if brick else 2.25 if mosaic else 4.5)
    loss = ease(.72, 1.52, grain*.39 + field(61)*.66 + tile()*.28)
    edge -= loss*(5 if brick else 2.75)
    face = ease(base-1.35, base+1.15, edge)
    shoulder = ease(base+.4, base+4.6, edge)
    bevel = face*(1-shoulder)
    glaze = (1-4*dx**2)*(1-4*dy**2)
    variation = tile()
    relief = (.41 if brick else .11)*grain + (tile()*dx + tile()*dy)*.46
    h = face*((4.4 if brick else 2.7) + relief + .38*glaze + variation*.29) - bevel*.94
    h += (1-face)*grain*.42
    shade = 1 + variation*(.21 if brick else .145) + grain*(.089 if brick else .024)
    pigment = shade*face + (1-face)*(.65 + .071*grain) - .11*bevel - .22*loss*bevel
    rough = (.75 if brick else .29) + .071*tile() - .072*glaze + grain*.032
    return h, pigment, rough*face + (1-face)*.86 + .12*bevel


def paint():
    # Abraded enamel over a brushed substrate. Blisters follow small
    # breaks in the paint. Worn edges reveal the matt undercoat.
    p = .66*field(8, 5) + .39*field(36, 21) + .3*field(178)
    scuff = ease(.92, 1.57, field(6, 308)*.71 + .45*field(24, 5))
    fleck = ease(.91, 1.28, p + .19*scuff)
    flakes = ease(1.2, 1.57, p + .19*scuff)
    scratch = field(9, 256) * .25 + field(156)*.3
    h = .064*scratch + .19*fleck - .58*flakes - .11*scuff + .17*field(8)
    return h, 1 + .062*p - .43*flakes + .06*scratch + .18*scuff, .39 + .30*fleck + .14*scuff + .07*p


def cedar():
    # Quarter sawn face. The latewood bands close around branch bases,
    # with eyes and hairline checks crossing individual growth rings.
    run = .028*field(3, 9) + .012*field(6, 14)
    eyes = np.zeros_like(X)
    for x, y, scale in [(.27,.23,1.), (.71,.78,.69), (.85,.46,.36), (.45,.71,.33)]:
        a, b = ((X-x+.5)%1-.5)/(.055*scale), ((Y-y+.5)%1-.5)/(.057*scale)
        r = np.sqrt(a*a + b*b)
        run += .092*scale * b * np.exp(-.25*r*r)
        eyes += (1 - ease(.05, .96, r)) * (.83+.17*np.cos(r*22))
    rings = Y*48 + run*14 + .53*field(2, 27) + .22*field(6, 51)
    late = (.5+.5*np.cos(rings*TAU))**3
    long = field(5, 188)*.74 + field(17, 105)*.42
    shake = ease(1., 1.75, .91*long + .175*field(94))
    band = field(3, 28)
    h = .22*late + .11*long + .32*band - .9*shake - .6*eyes
    return h, 1.12 - .41*late - .53*shake - .64*eyes + .14*band + .078*long, .57 + .12*shake + .06*long - .13*late


def cast():
    # Bugholes in the board-formed wall and aggregate under the laitance.
    slurry = field(5)*.71 + field(19, 12)*.26 + field(46)*.19
    grain = field(142)*.55 + field(261)*.45
    holes = ease(1.22, 2.13, field(105)*.93 + field(33)*.47 + grain*.38)
    line = ease(.65, 1.6, field(13, 4))*ease(.91, .99, np.cos(Y*TAU*8 + .02*grain))
    h = .67*slurry + .24*grain - 2.22*holes + .76*line
    return h, 1 + .128*slurry + .063*grain - .46*holes - .11*line, .74 + .082*slurry + .08*grain


def canvas():
    # Alternate warp and weft. Yarn bundles compress at the crossing and
    # pick up less dirt on their crowns. Long puckers follow the warp.
    warp = X*46 + .054*field(7, 5)
    weft = Y*54 + .048*field(5, 7)
    a, b = np.sin(np.pi*warp)**2, np.sin(np.pi*weft)**2
    over = .5 + .5*np.sin(np.pi*warp)*np.sin(np.pi*weft)
    rib = np.maximum(a*(.56+.44*over), b*(1.-.44*over))
    fuzz = .65*field(17, 141) + .32*field(232)
    fade = field(17, 4)*.68 + field(6, 7)*.32
    return .66*rib + .036*fuzz + .19*fade, .74 + .43*rib + .057*fuzz + .086*fade, .86 - .15*rib + .046*fade


# Label, width and height (m), wet-process study, base colour in sRGB.
SAMPLES = [
    ('吹付け • Spray render', .96, .96, plaster, 'd8c8ae'),
    ('二丁掛 • Glazed facing', .94, .952, lambda: fired(4, 14), 'af5738'),
    ('煉瓦 • Fired clay', .88, .84, lambda: fired(4, 12, brick=True), 'a45a3e'),
    ('焼付塗装 • Enamel', .69, .69, paint, '407878'),
    ('杉 • Quarter sawn cedar', .91, .42, cedar, '855037'),
    ('磁器 • Mosaic', .40, .40, lambda: fired(8, 8, mosaic=True), '6b9a8b'),
    ('打放し • Concrete', 1.2, 1.2, cast, 'aca698'),
    ('帆布 • Woven canvas', .138, .162, canvas, 'aa4337'),
]


def channel(mesh, key):
    out = np.empty((N+1)**2, np.float32)
    mesh.attributes[key].data.foreach_get('value', out)
    return out.reshape(N+1, N+1)[:N, :N].astype(np.float64)


def relief(mesh, width, height):
    """Bake actual slopes and cavity shadow on the toroidal patch."""
    points = np.empty((N+1, N+1, 3), np.float32)
    mesh.vertices.foreach_get('co', points.ravel())
    z = points[:N, :N, 2].astype(np.float64)
    pigment = channel(mesh, 'Pigment')
    rough = channel(mesh, 'Roughness')
    sx = (np.roll(z, 1, 1)-np.roll(z, -1, 1))*N/(2*width)
    sy = (np.roll(z, 1, 0)-np.roll(z, -1, 0))*N/(2*height)
    # Integrate the highest obstruction along eight azimuths. Image
    # samples wrap at the patch boundary, including the mortar bed.
    horizon = 0
    for dx, dy in [(1,0), (1,1), (0,1), (-1,1), (-1,0), (-1,-1), (0,-1), (1,-1)]:
        pitch = np.hypot(dx*width, dy*height)/N
        slope = 0
        for step in [1, 2, 4, 7, 13]:
            neighbour = np.roll(z, (step*dy,step*dx), axis=(0,1))
            slope = np.maximum(slope, (neighbour-z)/(pitch*step))
        horizon += slope/np.sqrt(1+slope*slope)
    pigment *= 1 - .11*horizon
    # Centre each height band at neutral gain so distant transitions
    # leave the mean of the original paint intact.
    pigment /= np.mean(pigment)
    norm = 1 / np.sqrt(1+sx*sx+sy*sy)
    data = np.stack([.5 + .5*sx*norm, .5 + .5*sy*norm, .5*pigment, rough], axis=2)
    return np.clip(np.rint(data*255), 0, 255).astype('uint8')


def save_data(path, pixels):
    # Raw four-channel data, including independent roughness in A.
    # No display profile, tone curve or premultiplication in the bake.
    def chunk(tag, raw):
        return struct.pack('>I',len(raw)) + tag + raw + struct.pack('>I',zlib.crc32(tag+raw))
    h, w = pixels.shape[:2]
    stream = b''.join(bytes([0])+row.tobytes() for row in pixels[::-1])
    ihdr = struct.pack('>IIBBBBB', w,h,8,6,0,0,0)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(bytes.fromhex('89504e470d0a1a0a') + chunk(b'IHDR',ihdr) + chunk(b'IDAT',zlib.compress(stream,9)) + chunk(b'IEND',b''))


def export(scene, path=ATLAS):
    blocks = []
    for i, (name, w, h, _, _) in enumerate(SAMPLES):
        obj = next(o for o in scene.objects if o.get('relief_cell') == i)
        data = relief(obj.data, w, h)
        print(name, data.reshape(-1,4).mean(0).round(2), 'std', data.reshape(-1,4).std(0).round(2))
        blocks.append(np.pad(data, ((BORDER,BORDER),(BORDER,BORDER),(0,0)), mode='wrap'))
    save_data(path, np.vstack((np.hstack(blocks[:4]), np.hstack(blocks[4:]))))


def study(i, name, w, h, build, srgb):
    global rng
    rng = np.random.default_rng(198600+i)
    z, tone, rough = build()
    mesh = bpy.data.meshes.new(name)
    y,x = np.mgrid[0:N+1, 0:N+1]/N - .5
    co = np.stack((x*w, y*h, np.pad(z,((0,1),(0,1)),mode='wrap')*.001), axis=2)
    mesh.vertices.add((N+1)**2)
    mesh.vertices.foreach_set('co', co.astype(np.float32).ravel())
    corners = np.arange((N+1)**2,dtype='int32').reshape(N+1,N+1)
    polygons = np.stack((corners[:-1,:-1], corners[:-1,1:], corners[1:,1:], corners[1:,:-1]),axis=2)
    mesh.loops.add(N*N*4)
    mesh.loops.foreach_set('vertex_index', polygons.ravel())
    mesh.polygons.add(N*N)
    mesh.polygons.foreach_set('loop_start', np.arange(0,N*N*4,4,dtype='int32'))
    mesh.polygons.foreach_set('use_smooth', np.ones(N*N, dtype=bool))
    mesh.update(calc_edges=True)
    ob = bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(ob)
    ob['relief_cell'] = i
    ob['sample_width_m'] = w
    ob['sample_height_m'] = h
    # Display the material samples at comparable heights in the catalogue.
    # The unscaled vertex coordinates retain the original physical sizes.
    ob.scale = (.54/w,.54/h,.54/min(w,h))
    ob.location = ((i%4-1.5)*.576, (.5-i//4)*.59, .0)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = tuple((int(srgb[k:k+2],16)/255.)**2.2 for k in (0,2,4)) + (1.,)
    mesh.materials.append(m)
    nt = m.node_tree
    p = nt.nodes.get('Principled BSDF')
    for key, values in [('Pigment', tone),('Roughness', rough)]:
        a = mesh.attributes.new(key, 'FLOAT', 'POINT')
        a.data.foreach_set('value',np.pad(values,((0,1),(0,1)),mode='wrap').astype(np.float32).ravel())
        node = nt.nodes.new('ShaderNodeAttribute')
        node.attribute_name = key
        if key == 'Pigment':
            node.location = (-720,360)
            c = nt.nodes.new('ShaderNodeMixRGB')
            c.blend_type = 'MULTIPLY'
            c.location=(-460,360)
            c.inputs[0].default_value=1.
            c.inputs[1].default_value=m.diffuse_color
            nt.links.new(node.outputs['Fac'],c.inputs[2])
            nt.links.new(c.outputs[0],p.inputs['Base Color'])
        else:
            node.location=(-720,60)
            nt.links.new(node.outputs['Fac'],p.inputs['Roughness'])


def studio(scene):
    def face(obj):
        obj.rotation_euler = ((Vector((0,0,0))-obj.location).to_track_quat('-Z','Y')).to_euler()
        scene.collection.objects.link(obj)
    cam = bpy.data.cameras.new('Study camera')
    cam.type='ORTHO'
    cam.ortho_scale=2.377
    scene.camera = bpy.data.objects.new('Study camera',cam)
    scene.camera.location=(0,-.42,5.7)
    face(scene.camera)
    for title, pos, size, power, color in [
         ('Window',(-1.8,1.92,1.19),1.7,175,(1.,.82,.64)),
         ('Ceiling',(1.8,-.39,1.88),2.4,42,(.61,.79,1.)),
         ('Strip',(.16,1.57,.42),.47,30,(1.,.95,.9))]:
        lamp=bpy.data.lights.new(title,'AREA')
        lamp.energy=power
        lamp.size=size
        lamp.color=color
        obj=bpy.data.objects.new(title,lamp)
        obj.location=pos
        face(obj)
    scene.world=bpy.data.worlds.new('Gallery')
    scene.world.color=(.12,.14,.16)
    scene.render.engine='CYCLES'
    scene.render.resolution_x, scene.render.resolution_y = 2400, 1240
    scene.render.resolution_percentage=100
    scene.cycles.samples=8
    scene.cycles.use_denoising=True


def main():
    scene=bpy.context.scene
    assert not scene.objects, 'Use an empty scene'
    scene.unit_settings.system = 'METRIC'
    scene.name = '化粧 • Eight surface studies'
    for i, sample in enumerate(SAMPLES):
        study(i,*sample)
    export(scene)
    studio(scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Keshou.blend'),compress=True)


if __name__ == '__main__':
    main()
