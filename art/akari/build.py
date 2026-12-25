"""Build the coupe's front fittings in an empty Blender scene.

Dimensions are in millimetres in the car frame (+X driver's left, +Z ahead).
The lamp openings and bumper crown follow measurements on the in-game car.
No part of the base car is included in this project.
"""
from math import cos, pi, sin, tau
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/akari'
motor = runpy.run_path(str(HERE.parent / 'motor/build.py'))
finish, mesh, extrusion = (motor[key] for key in ('finish', 'mesh', 'extrusion'))
bake = motor['bake']


def build_half(group, side, paints):
    black, rubber, gunmetal, satin, nickel, zinc = paints

    def part(name):
        return ('L • ' if side > 0 else 'R • ') + name

    def pod(x, height, depth):
        # The raised lamps toe out by six degrees. Each rim follows its own lens.
        return x, -(1992 - .106 * (abs(x) - 512) + depth), height

    def bumper(x, height, depth):
        # In section the valance recedes to a waist at 290 mm. Shorten
        # the lower return there and ease the outer corners into the shell.
        if height < 380:
            depth = -64 + .58*(depth + 33) + .35*max(height-314, 0) + .34*max(286-height, 0)
            x += side * max(0, 320-height) * .13
        return x, -(2088 - .000077 * x*x + depth), height

    def surround(name, point, cx, cy, width, height, radius, steps):
        def ring(offset, d):
            pts = []
            for corner, (u, v) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                x, y = side*cx + u * (width/2 - radius), cy + v * (height/2 - radius)
                for i in range(4):
                    a = (corner + i/3) * pi/2
                    pts.append(point(x + cos(a)*(radius + offset), y + sin(a)*(radius + offset), d))
                # Keep long edges on the curved bumper between the corners.
                if v == u:
                    for i in range(1, 5):
                        pts.append(point(side*cx + u*(width/2 - radius)*(1-i*.4),
                                         cy + v*(height/2 + offset), d))
            return pts
        extrusion(group, part(name), ring, steps)

    def fastener(point, x, y, d):
        def circle(r, depth):
            return [point(x + r*cos(tau*i/6), y + r*sin(tau*i/6), d + depth) for i in range(6)]
        extrusion(group, part('Aiming screw • captive washer'), circle, [
            (8, -3, None), (8, 0, black), (5, 0, gunmetal),
            (5, 3, zinc), (2.6, 3, satin), (2.6, 0, black),
        ])
        mesh(group, part('Socket'), circle(2.6, 0) + [point(x, y, d)],
             [(i, (i+1) % 6, 6) for i in range(6)], [black])

    # Open rolled-steel reflector retaining ring. Keep the convex fluted
    # optical centre clear. The dark outer reveal sits down inside the lid.
    surround('Sealed beam • folded retainer', pod, 512, 695, 194, 145, 19, [
        (21, -20, None), (21, 6, rubber), (18, 9, gunmetal), (12, 9, rubber),
        (10, 6, black), (9, 3, black), (7, 4, satin), (5, 5, nickel),
        (1, 5, zinc), (-1, 3, nickel), (-2, -2, gunmetal), (-2, -19, rubber),
    ])
    for x in (393, 631):
        fastener(pod, side*x, 695, 9)

    # The turn signal's housing and screws sit over the amber glass shoulder.
    surround('Indicator • smoked gasket', bumper, 523, 474, 197, 70, 8, [
        (11, -16, None), (11, 0, rubber), (8, 3, gunmetal), (4, 3, black),
        (2, 1, satin), (0, 1, gunmetal), (-1, -8, rubber),
    ])
    for x in (440, 606):
        fastener(bumper, side*x, 474, 0)

    # A pair of recessed cooling ducts flank the number plate. Roll the
    # inlet into the moulding, step the inner walls back to the radiator.
    surround('Air duct • return and gasket', bumper, 419, 303, 353, 89, 12, [
        (23, -155, None), (21, -77, black), (13, -43, rubber),
        (9, -35, rubber), (5, -33, gunmetal), (2, -33, rubber),
        (0, -36, black), (-4, -47, gunmetal), (-7, -71, black),
    ])

    def blade(name, left, right, profile, steps=5):
        # Carry the section along the bumper, from lower to upper edge.
        a, b = sorted((side*left, side*right))
        points = [bumper(a + (b-a)*i/steps, y, depth)
                  for i in range(steps+1) for y, depth, _ in profile]
        n = len(profile)
        faces = [(j, j+n, j+n+1, j+1) for i in range(steps) for j in range(i*n, i*n+n-1)]
        mesh(group, part(name), points, faces, [p[2] for p in profile[1:]], list(range(n-1))*steps)

    def core(d, mat):
        return [(259, d, None), (286, d, mat), (314, d, mat), (347, d, mat)]

    blade('Radiator • recess', 246, 590, core(-68, black))
    for i in range(22):
        x = 253 + i*15.5
        blade('Radiator • fins', x-2, x+2, core(-64, rubber), 1)
    for x in (337, 505):
        blade('Louvre • stanchion', x-5, x+5, core(-56, gunmetal), 1)
    for y in (278, 303, 328):
        blade('Louvre • hollow section', 246, 590, [
            (y-6, -69, None), (y-6, -45, black), (y-4, -41, black),
            (y, -40, rubber), (y+2, -42, gunmetal), (y+7, -67, rubber),
        ])

    # Two folded shadow lines in the pop-up's lower apron.
    for y in (583, 594):
        blade('Pod • sill', 392, 630, [
            (y-4, -84, None), (y-2, -73, rubber),
            (y+1, -73, gunmetal), (y+3, -88, black),
        ])

    # Satin edges on the existing upper grille. Leave the badge visible.
    for y in (444, 502):
        blade('Upper grille • bright edge', 5, 403, [
            (y-5, -72, None), (y-4, -25, black), (y, -20, rubber),
            (y+2, -20, gunmetal), (y+6, -59, rubber),
        ])


def save_project(scene):
    path = HERE / 'Akari.blend'
    if len(bpy.data.scenes) > 1:
        bpy.data.libraries.write(str(path), {scene}, compress=True)
        return
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
            view.region_3d.view_location = (0, -2, .515)
            view.region_3d.view_rotation = Vector((.31, 1, -.22)).to_track_quat('-Z', 'Y')
            view.region_3d.view_distance = 1.27
    temp = HERE / '.Akari-new.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(temp), compress=True, copy=True)
    temp.replace(path)


def build():
    scene = bpy.context.scene
    if scene.objects:
        raise ValueError('Start in an empty scene')
    scene.name = 'Akari • front fittings'
    scene.unit_settings.system = 'METRIC'
    DEST.mkdir(parents=True, exist_ok=True)
    paints = (
        finish('Radiator black', '10121a', .05, .82),
        finish('Weatherstrip', '25252b', .03, .72),
        finish('Anthracite', '4a4d56', .31, .33),
        finish('Satin chrome', '8d8d90', .61, .31),
        finish('Nickel', 'e3ddcf', .83, .17),
        finish('Zinc', 'bdbfc4', .54, .32),
    )
    # The baker reads the viewport colours. Match them in Cycles as well,
    # including the different highlights on rubber and polished fasteners.
    for mat in paints:
        rgba, metal, rough = tuple(mat.diffuse_color), mat.metallic, mat.roughness
        mat.use_nodes = True
        inputs = mat.node_tree.nodes['Principled BSDF'].inputs
        inputs['Base Color'].default_value = rgba
        inputs['Metallic'].default_value = metal
        inputs['Roughness'].default_value = rough
    group = bpy.data.collections.new('Front fittings')
    scene.collection.children.link(group)
    for side in (1, -1):
        build_half(group, side, paints)
    bpy.context.view_layer.update()
    bake('nose', group, (0, 0, 0), DEST)
    save_project(scene)


if __name__ == '__main__':
    build()
