"""Kohaku • moulded combination-lamp inserts for the coupe. Blender 5.3.

Work in millimetres (+X driver's left, +Y to tail, +Z up). The optical
windows remain open for the car's original running and brake lamps.
"""
from math import cos, sin, tau
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/kohaku'
motor = runpy.run_path(str(HERE.parent / 'motor/build.py'))

# Sampled at 677 mm on the outside of the rear cover, between the bevels.
# The outboard 80 mm curves through the amber quarter. A second, vertical
# crown rolls the moulding under the bottom of the cover.
SECTION = [(300, 1997), (315, 2013), (350, 2011), (403, 2009),
           (465, 2007), (520, 2004), (555, 2002), (595, 1998),
           (635, 1994), (660, 1990), (675, 1985), (688, 1979),
           (698, 1972), (707, 1965), (720, 1948), (730, 1932)]


def profile(x, z, out):
    for (a, t), (b, s) in zip(SECTION, SECTION[1:]):
        if x <= b:
            h = z-677
            return t + (s-t)*(x-a)/(b-a) - .226*h - .0015*h*h + out
    raise ValueError(x)


def finish(name, rgb, metal, rough, glow=0):
    mat = motor['finish'](name, rgb, metal, rough, glow)
    # The shared bake reads viewport swatches. Set the Cycles inputs to the
    # very same linear paint, finish and night-time return in the .blend.
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for key, value in [('Base Color', mat.diffuse_color), ('Metallic', metal),
                       ('Roughness', rough), ('Emission Color', mat.diffuse_color),
                       ('Emission Strength', glow)]:
        bsdf.inputs[key].default_value = value
    return mat


def cluster(group, side, finishes):
    seal, nickel, ruby, vermilion, red, amber, orange, clear = finishes

    def part(name, points, faces, materials, indices):
        # In the x,z drawing plane a clockwise face points towards the eye.
        vertices = [(side*x, profile(x, z, depth), z) for x, z, depth in points]
        if side < 0:
            faces = [face[::-1] for face in faces]
        motor['mesh'](group, ('L • ' if side > 0 else 'R • ') + name,
                      vertices, faces, materials, indices)

    def strip(name, a, b, centre, section, vertical=False):
        # Sweep a folded section along each change of curvature. The final
        # material in each step belongs to the face leading up to that step.
        stations = [616, 637, 661, 681, 708, 731] if vertical else [k[0] for k in SECTION]
        path = [a] + [s for s in stations if a+2 < s < b-2] + [b]
        points = [(centre+d, k, f) if vertical else (k, centre+d, f)
                  for k in path for d, f, _ in section]
        n = len(section)
        faces = [(j, j+1, j+n+1, j+n) for i in range(len(path)-1) for j in range(i*n, i*n+n-1)]
        if vertical:
            faces = [face[::-1] for face in faces]
        part(name, points, faces, [p[2] for p in section[1:]], list(range(n-1))*(len(path)-1))

    def prisms(name, a, b, bottom, top, cols, rows, colors):
        # Serrated facets face alternately up and down, with the inner
        # vertex displaced towards the road to catch the sky on the top cut.
        points, faces, indices = [], [], []
        dx, dz = (b-a)/cols, (top-bottom)/rows
        for i in range(cols):
            for j in range(rows):
                x, z = a+i*dx, bottom+j*dz
                base = len(points)
                points.extend([(x, z, 4), (x, z+dz, 4), (x+dx, z+dz, 4), (x+dx, z, 4),
                               (x+dx*(.44 if j % 2 else .56), z+dz*.42, 7.6)])
                faces.extend((base+k, base+(k+1)%4, base+4) for k in range(4))
                indices.extend((0, 1, 2, 3) if i % 2 else (2, 1, 0, 3))
        part(name, points, faces, colors, indices)

    def bolt(x, z):
        points, faces, indices = [], [], []
        for k, (r, depth) in enumerate(((6, 2), (6, 7), (4.3, 8.6), (2.6, 8.6), (2.6, 6))):
            points.extend((x+r*cos(i*tau/6), z+r*sin(i*tau/6), depth) for i in range(6))
            if not k:
                continue
            for i in range(6):
                a, b = (k-1)*6+i, (k-1)*6+(i+1)%6
                faces.append((b, a, a+6, b+6))
                indices.append((0, 1, 1, 0)[k-1])
        points.append((x, z, 6))
        for i in range(6):
            faces.append((24+(i+1)%6, 24+i, 30))
            indices.append(0)
        part('Countersunk screw', points, faces, [seal, nickel], indices)

    # Two open red chambers, with the junction and the corner gasket at
    # 39.05 and 77 percent of the projected lens width respectively.
    for x, base, cap in ((463, 671, red), (632, 616, amber)):
        strip('Divider • folded seat', base, 739, x, [
            (-7, -1, None), (-5, 4, ruby), (-2, 6, red),
            (2, 6, seal), (5, 4, cap), (7, -1, ruby),
        ], True)
    for x1, x2, dye, flash in ((310, 456, red, vermilion), (470, 625, red, vermilion),
                                (639, 721, amber, orange)):
        strip('Lens • top return', x1, x2, 733, [
            (-6, 0, None), (-4, 4, dye), (-1, 7, flash), (2, 7, dye), (5, 0, ruby),
        ])
        prisms('Lens • scalloped teeth', x1, x2, 716, 727, round((x2-x1)/10), 1,
               [dye, flash, dye, ruby])
    for x1, x2, hue, y in ((310, 627, red, 666), (637, 724, amber, 672)):
        strip('Horizontal divider', x1, x2, y, [
            (-6, 0, None), (-4, 5, ruby), (-2, 7, hue),
            (2, 7, seal), (4, 5, hue), (6, 0, ruby),
        ])

    # Lower retroreflectors and a silvered return around the reversing pane.
    for a, b in ((313, 418), (508, 625)):
        prisms('Ruby reflector • crossed facets', a, b, 622, 659, 10, 3,
               [red, vermilion, red, ruby])
        strip('Reflector • bottom roll', a, b, 619, [
            (-4, 0, None), (-2, 4, ruby), (2, 5, red), (3, 2, ruby),
        ])
    for x in (423, 503):
        strip('Reverse • silvered seam', 616, 660, x, [
            (-5, 0, None), (-3, 5, ruby), (-1, 7, seal), (1, 7, nickel),
            (3, 5, clear), (5, 0, ruby),
        ], True)
    for bottom in (618, 651):
        prisms('Reverse • clear flutes', 429, 497, bottom, bottom+8, 8, 1,
               [clear, nickel, clear, seal])
    # Fold over onto the quarter. The bulb and amber upper row stay open.
    prisms('Corner • amber prisms', 640, 720, 620, 665, 8, 3, [amber, orange, amber, ruby])
    for x in (320, 609, 696):
        bolt(x, 688)


def build():
    scene = bpy.context.scene
    if scene.objects:
        raise ValueError('Start in a fresh empty scene')
    scene.name = 'Kohaku • rear combination lamps'
    scene.unit_settings.system = 'METRIC'
    scene.render.engine = 'CYCLES'
    colors = (
        finish('Divider • phenolic', '371b23', .08, .46),
        finish('Satin aluminium', 'b9b2a4', .67, .25),
        finish('Deep garnet', '771626', .17, .23, .05),
        finish('Ruby • sky cut', 'e6362b', .14, .16, .24),
        finish('Ruby • flank', 'b70f23', .14, .21, .16),
        finish('Amber • flank', 'ba4816', .17, .24, .10),
        finish('Amber • sky cut', 'f89c39', .17, .17, .14),
        finish('Silvered flutes', '86828a', .31, .23),
    )
    group = bpy.data.collections.new('Kohaku • acrylic inserts')
    scene.collection.children.link(group)
    for side in (-1, 1):
        cluster(group, side, colors)
    bpy.context.view_layer.update()
    DEST.mkdir(parents=True, exist_ok=True)
    # Centre the export 2 m behind the car origin for sub-millimetre depth
    # precision on the small screws. Restore that offset once when decoding.
    motor['bake']('inserts', group, (0, 2, 0), DEST)
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active
                view.overlay.show_overlays = False
                view.shading.color_type = 'MATERIAL'
                view.shading.show_cavity = True
                view.region_3d.view_location = (0, 2, .675)
                view.region_3d.view_rotation = Vector((.13, -1, -.16)).to_track_quat('-Z', 'Y')
                view.region_3d.view_distance = 1.46
    dest = HERE / 'Kohaku.blend'
    if len(bpy.data.scenes) > 1:
        bpy.data.libraries.write(str(dest), {scene}, compress=True)
    else:
        temp = HERE / '.Kohaku-new.blend'
        bpy.ops.wm.save_as_mainfile(filepath=str(temp), compress=True, copy=True)
        temp.replace(dest)


if __name__ == '__main__':
    build()
