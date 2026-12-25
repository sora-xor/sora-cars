"""Stone torii and seven risers at the Sannai wayside. Blender +Y faces the road."""
from math import cos, sin, tau
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/roads'
Workshop = runpy.run_path(str(HERE.parent / 'roads/coachworks.py'))['Workshop']
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
w = Workshop('Ishimon')
rng = Random(119120)


def stone(name, colour, roughness):
    """Authoring material. Game export carries linear colour, occlusion and finish."""
    m = w.paint(name, colour, roughness, 0)
    nodes, wire = m.node_tree.nodes, m.node_tree.links.new
    shader = nodes['Principled BSDF']
    uv = nodes.new('ShaderNodeTexCoord')
    uv.location = (-1260, 50)
    noise = nodes.new('ShaderNodeTexNoise')
    noise.location = (-1020, 50)
    noise.inputs['Scale'].default_value = 4.8
    noise.inputs['Detail'].default_value = 7
    noise.inputs['Roughness'].default_value = .72
    wire(uv.outputs['Object'], noise.inputs['Vector'])
    grain = nodes.new('ShaderNodeTexNoise')
    grain.location = (-1020, -350)
    grain.inputs['Scale'].default_value = 155
    grain.inputs['Detail'].default_value = 3
    wire(uv.outputs['Object'], grain.inputs['Vector'])
    pigments = nodes.new('ShaderNodeValToRGB')
    pigments.location = (-440, 120)
    low, high = pigments.color_ramp.elements
    low.position, high.position = .31, .68
    low.color = [c * f for c, f in zip(m.diffuse_color, (.42, .47, .36, 1))]
    high.color = [c * f for c, f in zip(m.diffuse_color, (1.63, 1.59, 1.56, 1))]
    mineral = nodes.new('ShaderNodeMixRGB')
    mineral.location = (-715, 15)
    mineral.inputs[0].default_value = .34
    wire(noise.outputs['Fac'], mineral.inputs[1])
    wire(grain.outputs['Fac'], mineral.inputs[2])
    wire(mineral.outputs[0], pigments.inputs['Fac'])
    wire(pigments.outputs[0], shader.inputs['Base Color'])
    pits = nodes.new('ShaderNodeBump')
    pits.location = (-370, -180)
    pits.inputs['Distance'].default_value = .0022
    pits.inputs['Strength'].default_value = .67
    wire(mineral.outputs[0], pits.inputs['Height'])
    wire(pits.outputs['Normal'], shader.inputs['Normal'])
    return m


def crown(x):
    return 3.25 + .192 * (x / 2.096) ** 2


def turn(x, courses, name, saddle=False):
    # Profile changes keep sharp normals around the lathe. Only soften the
    # circumference. Re-use each chip around the whole height of its course.
    n = 36
    irregular = [rng.uniform(-.0018, .0018) for _ in range(n)]
    last = None
    for h, radius, mat in courses:
        loop = []
        for j in range(n):
            theta = j*tau/n
            r = radius + irregular[j]
            a, b = x + r*cos(theta), r*sin(theta)
            z = h + (crown(a) - crown(x) if saddle else 0)
            loop.append((a, b, z))
        ring = w.ring(loop)
        if last is None:
            w.face(mat, ring[::-1])
        else:
            w.bridge(mat, last, ring)
        last = ring
    w.face(mat, last)
    w.finish(name)
    mesh = bpy.data.objects['Ishimon / ' + name].data
    for f in mesh.polygons:
        f.use_smooth = len(f.vertices) == 4 and abs(f.normal.z) < .22
    for edge in mesh.edges:
        a, b = edge.vertices
        edge.use_edge_sharp = a//n == b//n


def supports():
    granite = stone('Pillar • dressed stone', '8d887e', .87)
    collar = stone('Ring • drip lip', '9b978b', .87)
    socket = stone('Socket • damp foot', '656457', .97)
    seat = stone('Bearing • sheltered stone', '797566', .92)
    for x, side in [(-1.26, 'East'), (1.26, 'West')]:
        turn(x, [
            (-.31, .346, socket), (.058, .35, socket), (.121, .35, socket),
            (.243, .348, socket), (.316, .348, seat), (.346, .342, seat),
            (.377, .31, seat), (.388, .281, seat), (.389, .252, seat)
        ], side + ' • plinth')
        turn(x, [
            (.374, .242, seat), (.416, .242, seat), (.54, .241, granite),
            (.92, .24, granite), (1.88, .234, granite), (2.365, .23, granite),
            (2.467, .23, granite), (2.613, .229, granite), (2.704, .228, granite),
            (2.971, .227, granite), (3.095, .226, granite)
        ], side + ' • shaft')
        turn(x, [
            (3.069, .234, seat), (3.082, .268, collar), (3.103, .294, collar),
            (3.155, .294, collar), (3.171, .28, seat), (3.174, .271, seat),
            (3.19, .27, seat), (3.203, .303, seat), (3.253, .303, seat)
        ], side + ' • capital')
        # The swept lintel rises across the post. Bed the last 3 mm of
        # each cap in it, allowing for the chord and mesh compression.
        top = crown(x)
        turn(x, [
            (top-.111, .304, seat), (top-.096, .331, seat),
            (top-.014, .331, collar), (top+.003, .315, collar)
        ], side + ' • splayed bearing', True)


def lintels():
    grey = stone('Nuki • through tie', '958e81', .89)
    deck = stone('Shimaki • lower course', '9e998d', .88)
    roof = stone('Kasagi • coping', '797364', .94)

    def span(mat, start, end, bottom, height, depth, r, parts=1, curved=False):
        # Chamfer the end grain too. Full-depth cheeks, with a narrow
        # reveal where the end stones bed against the centre stone.
        rings = []
        for x, inset in [(start, r*.54),
                         *[(start+r+(end-start-2*r)*i/parts, 0) for i in range(parts+1)],
                         (end, r*.54)]:
            z = bottom + (crown(x) if curved else 0)
            # Only the exposed faces are dressed at a butt joint. Carry
            # the bedding surfaces right through to the neighbouring stone.
            end_cut = inset if not curved or abs(x) > 1.26 else 0
            section = w.rect(0, z + height*.5, depth-2*inset, height-2*end_cut, r)
            rings.append([(x, y, h) for y, h in section])
        w.loft(mat, rings)

    span(grey, -1.82, 1.82, 2.43, .2, .22, .011, 22)
    w.finish('Nuki • through tie')
    w.box(grey, 0, 0, 2.94, .32, .18, .634, .012)
    w.finish('Centre strut')
    for m, width, z, h, extent, radius, label in [
            (deck, .54, 0, .17, 2.038, .012, 'Shimaki'),
            (roof, .64, .17, .16, 2.096, .016, 'Kasagi')]:
        for left, right, count in [(-extent, -1.26, 10), (-1.26, 1.26, 32), (1.26, extent, 10)]:
            span(m, left, right, z, h, width, radius, count, True)
        w.finish(label + ' • swept lintel')


def stairs():
    paving = [stone('Tread %d' % (i+1), c, .89) for i, c in enumerate(
              ['817d73', '767368', '878377', '79766f', '858074'])]
    footing = stone('Cheek • ground', '625f50', .99)
    nosing = stone('Cheek • eased cap', '747363', .95)

    def slab(mat, x1, x2, near, far, bottom, top, edge, curb=False):
        # Several intermediate stations at the nose. The outer stones have
        # seen less foot traffic than those lying in the centre of the run.
        width = x2 - x1
        depth = far - near
        n = 9
        rings = []
        for j in range(n+1):
            end = j == 0 or j == n
            lip = edge*.66 if end else 0
            x = x1 if j == 0 else x2 if j == n else x1+edge+(width-2*edge)*(j-1)/(n-2)
            chip = rng.uniform(.68, 1.48) * edge
            z = top - lip
            if not curb:
                z -= .0031 * max(0, 1 - (x/.89)**2)
            a, b = -far + lip, -near - lip
            # Traversed counterclockwise looking along -X.
            rings.append([(x, a, bottom), (x, b, bottom), (x, b, z-chip*1.16),
                          (x, b-chip*.29, z-chip*.41), (x, b-chip, z),
                          (x, b-depth*.22, z), (x, a+edge, z), (x, a, z-edge)])
        w.loft(mat, rings)

    for i in range(7):
        front = .59 + .32*i
        back = front+.32 if i < 6 else 2.79
        top = .116 + i*.152 if i < 6 else 1.027
        joints = [-1.05, -.36+rng.uniform(-.10,.10), .36+rng.uniform(-.1,.10), 1.05]
        for a,b in zip(joints, joints[1:]):
            slab(rng.choice(paving), a, b, front, back, top-.187, top, .009)
        w.finish('Course %02d • three treads' % (i+1))
        for x in (-1.24, 1.24):
            slab(footing, x-.19, x+.19, front, back, -.09, top+.034, .008, True)
            slab(nosing, x-.19, x+.19, front, back, top+.034, top+.136, .011, True)
        w.finish('Course %02d • cheek blocks' % (i+1))


def build():
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Start in an empty Blender scene')
    scene.name = 'Ishimon • 石鳥居'
    scene.unit_settings.system = 'METRIC'
    supports()
    lintels()
    stairs()
    objects = list(scene.collection.objects)
    group = bpy.data.collections.new('石鳥居 • 1986')
    scene.collection.children.link(group)
    for ob in objects:
        scene.collection.objects.unlink(ob)
        group.objects.link(ob)
    bpy.context.view_layer.update()
    DEST.mkdir(parents=True, exist_ok=True)
    from io_scene_gltf2.io.exp import meshopt
    bits = meshopt.EXP_FILTER_BITS
    try:
        meshopt.EXP_FILTER_BITS = max(bits, 17)
        bake('ishimon', group, (0,0,0), DEST)
    finally:
        meshopt.EXP_FILTER_BITS = bits
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        space = area.spaces.active
        space.overlay.show_overlays = False
        space.shading.color_type = 'MATERIAL'
        space.shading.show_cavity = True
        view = space.region_3d
        view.view_rotation = Vector((.45,-1,-.19)).to_track_quat('-Z','Y')
        view.view_location = (0,-.9,1.65)
        view.view_distance = 7
    copy = HERE / '.Ishimon.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(copy), compress=True, copy=True)
    copy.replace(HERE / 'Ishimon.blend')
    print('Editable Ishimon', len(objects), 'objects')


if __name__ == '__main__':
    build()
