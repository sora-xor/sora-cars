"""Bake the chase car's rear fittings in an empty Blender scene.

blender -b --factory-startup --python-exit-code 1 --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" -P art/motor/build.py
The dimensions below are millimetres. X is driver's left, Y rearward and Z up.
No source car mesh or textures are copied into this file.
"""
import math
from pathlib import Path
import runpy

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/motor'
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']


def finish(name, colour, metal, roughness, emit=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = tuple((channel / 255) ** 2.2 for channel in bytes.fromhex(colour)) + (1,)
    mat.metallic, mat.roughness = metal, roughness
    mat['emit'] = emit
    return mat


def mesh(group, name, verts, faces, materials, ids=None, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(value * .001 for value in point) for point in verts], [], faces)
    data.update()
    ob = bpy.data.objects.new(name, data)
    group.objects.link(ob)
    for mat in materials:
        data.materials.append(mat)
    if ids:
        data.polygons.foreach_set('material_index', ids)
    if bevel:
        roll = ob.modifiers.new('Edge roll', 'BEVEL')
        roll.width = bevel * .001
        roll.segments = 2
        roll.harden_normals = True
        roll.limit_method = 'ANGLE'
    return ob


def pressing(group, name, centre, size, mat, bevel=0):
    x, y, z = centre
    w, d, h = (n * .5 for n in size)
    points = [(x + i*w, y + j*d, z + k*h) for j in (-1, 1) for i, k in ((1, -1), (-1, -1), (-1, 1), (1, 1))]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7)] + [(i, (i+1)%4, (i+1)%4+4, i+4) for i in range(4)]
    return mesh(group, name, points, faces, [mat], bevel=bevel)


def extrusion(group, name, outline, steps):
    """Carry a stepped profile around a closed outline with one finish per return."""
    verts, faces, ids = [], [], []
    for i, (offset, depth, mat) in enumerate(steps):
        rim = outline(offset, depth)
        n = len(rim)
        verts.extend(rim)
        if i == 0:
            continue
        for j in range(n):
            a, b = n * (i - 1) + j, n * (i - 1) + (j + 1) % n
            faces.append((a, b, b+n, a+n))
            ids.append(i-1)
    mesh(group, name, verts, faces, [s[2] for s in steps[1:]], ids)


def plate(mount, seal, dark, nickel, zinc):
    def outline(offset, depth):
        ring = []
        for corner in range(4):
            quadrant = corner * math.pi * .5
            x, z = 156 * math.copysign(1, math.cos(quadrant+.5)), 73.5 * math.copysign(1, math.sin(quadrant+.5))
            for i in range(5):
                a = quadrant + i * math.pi / 8
                ring.append((x + (9+offset)*math.cos(a), depth, z + (9+offset)*math.sin(a)))
        return ring

    extrusion(mount, 'Number plate • rubber backing and rolled nickel edge', outline, [
        (-3, -3, None), (-3, 1, seal), (-2, 3, dark), (1, 3, zinc), (2.5, 5, nickel),
        (5, 5, zinc), (7, 4, nickel), (8, 1, dark), (10, 0, seal), (10, -6, seal),
    ])
    # The prefectural seal covers the upper left bolt as seen from behind.
    def bolt(x, radius, depth, width, sides, mat, bevel, label):
        points = [(x + radius * math.cos(a * math.tau / sides), y, 48 + radius * math.sin(a * math.tau / sides))
                  for y in (depth, depth+width) for a in range(sides)]
        faces = [tuple(range(sides)), tuple(reversed(range(sides, 2*sides)))]
        faces.extend((i, i+sides, (i+1)%sides+sides, (i+1)%sides) for i in range(sides))
        mesh(mount, label, points, faces, [mat], bevel=bevel)

    for x in (-105, 105):
        bolt(x, 9, -.7, 2.5, 16, dark, .5, 'Washer')
    bolt(-105, 6.5, 1, 5, 6, zinc, .65, 'Hex head')
    for size in ((1, .5, 7), (7, .5, 1)):
        pressing(mount, 'Cross recess', (-105, 6, 48), size, seal)
    bolt(105, 13, .5, 11, 20, nickel, 1.2, 'Registration seal')
    bolt(105, 11, 11, 2.4, 20, dark, .6, 'Recess')
    bolt(105, 10, 12, 2, 20, zinc, .5, 'Pressed cap')


def bezel(group, sign, rubber, satin, chrome):
    # Measured from the tail. The amber ends turn the corner towards the rear quarters.
    curve = [(278, 1975), (289, 1985), (300, 2001), (312, 2012), (336, 2016), (380, 2015),
             (465, 2010), (590, 2002), (652, 1995), (695, 1979), (715, 1961), (735, 1922), (744, 1901)]

    def depth(x):
        for (x0, y0), (x1, y1) in zip(curve, curve[1:]):
            if x <= x1:
                return y0 + (x-x0) * (y1-y0) / (x1-x0)
        return curve[-1][1]

    def outline(grow, step):
        out = []
        for side in (-1, 1):
            xs = [299-grow, 303-grow, 312, 336, 380, 465, 590, 652, 695, 715, 725+grow, 729+grow]
            for i, x in enumerate(xs if side < 0 else reversed(xs)):
                corner = min(i, len(xs)-1-i)
                z = 677 + side * (66 + grow - (6 if corner == 0 else 1 if corner == 1 else 0))
                y = depth(x) + step - .22 * (z-677) - .00125 * (z-677)**2
                out.append((sign*x, y, z))
        return out if sign > 0 else out[::-1]

    extrusion(group, 'Combination lamp • stepped weather seal', outline, [
        (-2, -5, None), (-2, 5, rubber), (0, 7, satin), (2, 8, chrome), (4, 7, satin),
        (8, 1, rubber), (10, -10, rubber),
    ])


def tail(group, rubber, dark, nickel, zinc):
    acrylic = finish('Satin black acrylic', '35343b', .28, .26)
    reflector = finish('Plate lamp • prismatic glass', 'ccad85', .18, .18, .94)
    for sign in (-1, 1):
        bezel(group, sign, rubber, acrylic, nickel)
        # End caps project from the dark recess and cast their light horizontally inward.
        x = sign * 209
        pressing(group, 'Lamp • gasket', (x, 1980, 655), (60, 33, 115), rubber, 6)
        pressing(group, 'Lamp • body', (x, 2004, 655), (53, 46, 100), dark, 6)
        pressing(group, 'Lamp • rolled flange', (x, 2025, 655), (48, 7, 92), acrylic, 3)
        pressing(group, 'Lamp • glass', (x-sign*25, 2017, 655), (10, 25, 79), reflector, 2)
        for i in range(-3, 4):
            pressing(group, 'Lamp • flute', (x-sign*25, 2028, 655+10*i), (7, 6, 3), zinc, 1)
        pressing(group, 'Lamp • latch', (x, 2029, 655), (6, 3, 65), rubber, 1)
        # A single long bright return along each lamp, on the dark lip above the glass.
        path = [(181, 1996), (344, 1992), (480, 1987), (585, 1981), (658, 1972), (695, 1959), (720, 1935)]
        verts = [(sign*x, y+dy, 760+dz) for x, y in path for dy, dz in ((-6, -5), (3, -4), (5, 0), (4, 2), (-5, 6))]
        faces = [(j, j+1, j+6, j+5) for i in range(len(path)-1) for j in range(i*5, i*5+4)]
        mesh(group, 'Hatch • anodised reveal', verts, faces if sign < 0 else [f[::-1] for f in faces],
             [rubber, acrylic, nickel, dark], [0, 1, 2, 3] * (len(path)-1))

        # The black infill below each lens bends away at the corners. The
        # overhang shadows the lower face and picks up a fine coloured glint.
        path = [(296, 2009), (315, 2020), (360, 2022), (477, 2018), (590, 2011),
                (656, 2002), (695, 1988), (714, 1976), (725, 1961)]
        profile = [(-7, 565), (2, 566), (4, 572), (3, 589), (6, 592), (6, 597), (-6, 602)]
        verts = [(sign*x, y+dy, z) for x, y in path for dy, z in profile]
        faces = [(j, j+1, j+8, j+7) for i in range(len(path)-1) for j in range(i*7, i*7+6)]
        mesh(group, 'Combination lamp • smoked lower moulding', verts,
             faces if sign < 0 else [f[::-1] for f in faces],
             [rubber, dark, acrylic], [0, 1, 2, 0, 1, 2] * (len(path)-1))


def save_project(scene):
    """Frame the assembled lamp set and save a standalone editable copy."""
    dest = HERE / 'Motor.blend'
    if len(bpy.data.scenes) > 1:
        # Never bundle an unrelated open scene with the fittings.
        bpy.data.libraries.write(str(dest), {scene}, compress=True)
        return
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        space = area.spaces.active
        space.overlay.show_overlays = False
        space.shading.color_type = 'MATERIAL'
        space.shading.show_cavity = True
        space.region_3d.view_location = (0, 2, .658)
        space.region_3d.view_rotation = Vector((.15, -1, -.16)).to_track_quat('-Z', 'Y')
        space.region_3d.view_distance = 1.25
    copy = HERE / '.Motor-new.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(copy), compress=True, copy=True)
    copy.replace(dest)


def build():
    scene = bpy.context.scene
    if scene.objects:
        raise ValueError('Start in a fresh, empty scene')
    scene.name = 'Motor • rear fittings'
    scene.unit_settings.system = 'METRIC'
    DEST.mkdir(parents=True, exist_ok=True)
    rubber = finish('EPDM', '11121b', .01, .74)
    dark = finish('Black anodised alloy', '292b34', .35, .34)
    nickel = finish('Bright nickel', 'c5bdb0', .76, .2)
    zinc = finish('Satin zinc', 'bcbcb5', .45, .32)
    for name, generate in (('plate', plate), ('tail', tail)):
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
        generate(group, rubber, dark, nickel, zinc)
        bpy.context.view_layer.update()
        bake(name, group, (0, 0, 0), DEST)
        if name == 'plate':
            # Save the editable set assembled. The exported plate remains
            # centred so the garage can fit it to any of the five other shells.
            pose = Matrix.Translation((0, 1.986, .648)) @ Matrix.Rotation(.158, 4, 'X')
            for ob in group.objects:
                ob.matrix_world = pose @ ob.matrix_world
    save_project(scene)


if __name__ == '__main__':
    build()
