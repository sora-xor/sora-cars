"""A small souvenir shop on the opposite corner of the station drive.

The entrance is towards Route 119 (+Y) and the kokeshi case faces the
station forecourt (+X). The game inserts three paintings behind the cases.
"""
from math import cos, sin, tau
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/roads'
GROUP = 'おみやげ • By the station'
kit = runpy.run_path(str(HERE.parent / 'roads/machiya.py'),
                     init_globals={'CART_KIT': True, 'PREFIX': 'みやげ / '})
Part, finish = kit['Assembly'], kit['finish']
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
rng = Random(4319)

# Brush strokes in reading order, measured left to right in each sign square.
LETTERS = {
    'お': [[(6, 35), (23, 34), (51, 27)], [(33, 8), (32, 40), (33, 81), (31, 87),
            (22, 85), (11, 76), (13, 69), (28, 58), (49, 50), (67, 49), (79, 54),
            (85, 65), (81, 78), (68, 86), (53, 82)], [(66, 16), (82, 23), (91, 31)]],
    'み': [[(15, 18), (49, 15), (39, 40), (28, 66), (19, 78), (11, 77), (7, 68), (9, 58),
            (19, 51), (32, 48), (53, 50), (71, 56), (93, 70)],
           [(76, 31), (73, 52), (67, 71), (57, 84), (44, 92)]],
    'や': [[(6, 52), (41, 36), (60, 30), (73, 29), (85, 33), (91, 43), (87, 55),
            (76, 62), (58, 61)], [(47, 6), (59, 17), (61, 26)], [(21, 16), (43, 60), (56, 92)]],
    'げ': [[(16, 13), (11, 38), (10, 64), (15, 84), (23, 60)],
           [(34, 41), (53, 41), (84, 36)], [(65, 14), (67, 55), (65, 71), (58, 83), (46, 92)],
           [(75, 9), (83, 23)], [(86, 5), (94, 17)]],
}


def palette():
    global ivory, green, blue, black, copper, brass, glass, light, silk, red, gold, oak, floors, boxes, linen
    ivory = finish('Painted clapboard', 'e2d1ad', .72)
    green = finish('Enamel', '176059', .36, .17)
    blue = finish('Deep moulding', '193f42', .44, .14)
    black = finish('Japan black', '212329', .39, .26)
    copper = finish('Standing seam', '49726b', .44, .41)
    brass = finish('Brass trim', 'da9f52', .35, .59)
    glass = [finish('Glazing', c, .24, .1, e) for c, e in [
        ('5a5359', .14), ('aa765a', .41), ('f0a355', .73), ('ffbd7d', 1.24)]]
    light = finish('Counter tubes', 'ffdeaa', .42, 0, 2.86)
    silk = finish('Opal glass', 'fff2c9', .51, 0, 1.41)
    red = finish('Vermilion', 'bd2f1e', .37, .09, .23)
    gold = finish('Sunflower', 'ffad39', .55, 0, .31)
    oak = finish('Honey oak', '8c5034', .51)
    linen = finish('Bone linen', 'fff3d3', .84, 0, .09)
    floors = [finish('Basalt', c, .58) for c in ('595654', '867a71', 'a49884')]
    boxes = [finish('Wrapping', c, .72, 0, .18) for c in ('b33e25', 'eeb756', 'f4dbb9', '476595', '618a63')]


def shell():
    a = Part('01 • Stone base and weatherboard upper house')
    b = a.box
    b(floors[0], 0, 0, .068, 9.23, 5.95, .136)
    b(ivory, 0, 0, 4.545, 9, 5.76, 3.582)
    b(oak, -.512, -.42, 1.442, 7.902, 4.551, 2.739)
    b(green, -4.4, 0, 1.465, .205, 5.792, 2.677)
    b(green, 0, -2.76, 1.478, 9.001, .244, 2.746)
    for i in range(13):
        b(rng.choice(floors), (i-6)*.711, 3.041, .069, .7, .744, .138)
    for i in range(9):
        b(rng.choice(floors), 4.751, (i-4)*.687, .069, .644, .675, .138)
    for i in range(14):
        z = 3.681 + .19*i
        b(ivory, 0, 0, z, 9.048, 5.787, .059)
    for s in (-1, 1):
        for t in (-1, 1):
            b(blue, 4.448*s, 2.823*t, 3.143, .197, .194, 6.236)
        b(green, 0, 0, 3.292+s*.38, 9.261, 5.979, .087)
        b(blue, 0, 0, 6.116+s*.103, 9.331, 6.038, .11)
        a.sheet(ivory, [(s*4.49, y, z) for y, z in
                        [(-3.05, 6.19), (0, 7.626), (3.05, 6.19)]], (s, 0, 0))
    a.build()
    a = Part('02 • Standing seam roof, vents and rainwater pipes')
    b = a.box
    for s in (-1, 1):
        a.beam(copper, (0, s*3.426, 6.046), (0, 0, 7.625), 9.857, .148)
        for i in range(-12, 13):
            x = i*.409
            a.beam(blue, (x, s*3.441, 6.119), (x, 0, 7.704), .039, .07)
        b(green, 0, s*3.419, 6.001, 9.96, .098, .178)
        a.tube(blue, (-4.961, s*3.457, 5.908), (4.961, s*3.457, 5.908), .069)
        for t in (-1, 1):
            x = s*4.936
            a.beam(green, (x, t*3.475, 6.005), (x, 0, 7.582), .134, .209)
            a.beam(ivory, (x+.066*s, t*3.475, 6.062), (x+.066*s, 0, 7.64), .041, .044)
            a.beam(blue, (s*4.57, t*2.947, 6.113), (s*4.57, 0, 7.565), .137, .123)
            a.tube(green, (s*4.631, t*2.839, .117), (s*4.631, t*2.839, 5.627), .056)
            a.tube(green, (s*4.631, t*2.839, 5.627), (s*4.631, t*3.448, 5.915), .055)
        b(blue, s*4.536, 0, 6.674, .118, 1.217, .716)
        for i in range(6):
            b(green, s*4.606, 0, 6.406+i*.108, .146, 1.123, .058)
    b(blue, 0, 0, 7.708, 10.046, .283, .161)
    a.build()


def sign(a, y, h, width):
    b = a.box
    b(blue, 0, y, h, width, .211, .768)
    b(green, 0, y+.102, h, width-.086, .086, .697)
    for s in (-1, 1):
        b(brass, 0, y+.149, h+s*.296, width-.11, .018, .021)
    for j, char in enumerate('おみやげ'):
        x = (1.5-j)*.658
        for path in LETTERS[char]:
            kit['brush'](a, silk, path, 9.1, lambda u, v: (x+.00571*(50-u), y+.161, h+.00571*(50-v)))
    for s in (-1, 1):
        x = s*1.921
        a.tube(silk, (x, y+.147, h), (x, y+.162, h), .249, 24)
        a.tube(red, (x-.067, y+.164, h+.067), (x-.067, y+.175, h+.067), .114, 16)
        for u, size in [(-.062, .144), (.085, .137)]:
            a.sheet(green, [(x+u+size*du, y+.179, h+size*dv)
                            for du, dv in ((-1, -.62), (0, .56), (1, -.62))], (0, 1, 0))


def counter(a, x, y, length, dolls):
    b = a.box
    b(blue, x, y, .534, length, .542, .821)
    b(green, x, y+.254, .518, length-.078, .064, .618)
    b(oak, x, y, .95, length+.093, .636, .076)
    b(brass, x, y+.327, .957, length+.083, .028, .038)
    for s in (-1, 1):
        b(brass, x+(.5*length-.042)*s, y+.21, 1.343, .023, .029, .747)
    b(blue, x, y, 1.737, length+.051, .604, .079)
    b(light, x, y+.187, 1.683, length-.113, .079, .037)
    if dolls:
        for i in range(7):
            xx = x+(i-3)*.248
            k = rng.uniform(.72, 1.08)
            def turn(c, profile):
                a.lathe(c, xx, y, 1.004, [(h*k, r*k) for h, r in profile], 9)
            turn(boxes[2], [(0, .083), (.22, .056), (.279, .077), (.315, .064),
                            (.356, .101), (.432, .11), (.519, .067)])
            turn(black, [(.432, .111), (.486, .101), (.527, .061), (.536, .016)])
            for h in (.037, .097, .236):
                turn(red if i % 2 else green, [(h, .083), (h+.022, .081)])
            for s in (-1, 1):
                b(black, xx+.032*s*k, y+.105*k, 1.004+.4*k, .014, .015, .012)
    else:
        for i in range(6):
            xx = x+(i-2.5)*.287
            for j in range(rng.randrange(2, 5)):
                z = 1.054+.125*j
                b(boxes[i % len(boxes)], xx, y, z, .269, .369, .118)
                b(linen, xx, y, z, .076, .38, .124)
                b(red, xx, y+.191, z, .031, .007, .058)


def facade(name, bays, y, side=False):
    a = Part(name)
    b = a.box
    width = 5.61 if side else 8.88
    pitch = width/bays
    sign(a, y+.134, 3.288, width)
    for i in range(bays):
        x = (i+.5)*pitch-width*.5
        b(blue, x, y+.053, 4.815, pitch-.221, .133, 1.929)
        b(green, x, y+.157, 3.865, pitch-.103, .335, .12)
        b(ivory, x, y+.163, 5.769, pitch-.071, .35, .119)
        mood = (2, 3, 1) if side else (3, 2, 1, 3)
        for j in (-1, 1):
            u = x+j*(pitch-.35)/4
            b(glass[mood[i]], u, y+.138, 4.814, (pitch-.461)/2, .045, 1.682)
            b(blue, u, y+.176, 4.821, .041, .039, 1.702)
            b(green, x+j*(pitch-.371)*.5, y+.142, 4.81, .085, .113, 1.816)
        for h in (4.481, 5.262):
            b(green, x, y+.174, h, pitch-.335, .076, .061)
        for h in (4.005, 4.516):
            a.tube(black, (x-pitch*.444, y+.326, h), (x+pitch*.444, y+.326, h), .027, 6)
        for j in range(-4, 5):
            b(black, x+j*pitch*.097, y+.324, 4.255, .026, .023, .526)
        for s in (-1, 1):
            b(black, x+s*pitch*.426, y+.241, 4.184, .041, .199, .67)
    # Alternating canvas wedges with scalloped valances and two folding arms.
    n = 19 if side else 31
    span = width/n
    for i in range(n):
        x = span*(i+.5)-width*.5
        m = green if i % 2 == 0 else linen
        a.beam(m, (x, y+.165, 2.933), (x, y+.724, 2.534), span, .046)
        a.sheet(m, [(x+span*u, y+.728, 2.563+v) for u, v in
                    [(-.5, 0), (.5, 0), (.5, -.143), (.336, -.193),
                     (0, -.219), (-.336, -.193), (-.5, -.143)]], (0, 1, 0))
    for i in range(bays+1):
        x = pitch*i-width*.5
        b(green, x, y, 1.498, .125, .141, 2.786)
        b(brass, x, y+.08, 1.517, .019, .021, 2.631)
        b(blue, x, y, .34, .173, .181, .444)
        a.tube(brass, (x, y, 2.121), (x, y+.714, 2.528), .026, 6)
    b(light, 0, y-.047, 2.659, width-.231, .148, .079)
    for s in (-1, 1):
        x = s*(width*.5-.375)
        a.tube(black, (x, y+.449, 2.061), (x, y+.449, 2.67), .016, 6)
        a.lathe(red, x, y+.45, 2.131, [(0, .19), (.089, .125), (.155, .061)], 10)
        a.lathe(light, x, y+.45, 2.119, [(-.128, .035), (-.075, .105), (.029, .109)], 10)
        counter(a, s*pitch, y-.036, 1.738, side and s < 0)
    if side:
        a.points = [(v, -u, z) for u, v, z in a.points]
    a.build()


def build(save=True):
    scene = bpy.context.scene
    if scene.objects:
        raise ValueError('Start with an empty scene to preserve existing work')
    scene.name = GROUP
    scene.unit_settings.system = 'METRIC'
    group = bpy.data.collections.new(GROUP)
    scene.collection.children.link(group)
    layer = bpy.context.view_layer
    layer.active_layer_collection = layer.layer_collection.children[group.name]
    palette()
    shell()
    facade('03 • Road windows and wrapped sweets', 4, 2.88)
    facade('04 • Kokeshi on the station drive', 3, 4.5, True)
    layer.update()
    DEST.mkdir(parents=True, exist_ok=True)
    bake('miyage', group, (0, 0, 0), DEST)
    studio = bpy.data.collections.new('Studio • Souvenir shop')
    scene.collection.children.link(studio)
    layer.active_layer_collection = layer.layer_collection.children[studio.name]
    a = Part('Street')
    a.box(floors[0], 0, 0, -.081, 157, 157, .16)
    a.build()
    scene.world = bpy.data.worlds.new('Sunset')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.246, .289, .395, 1)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.max_bounces = 16, 3
    scene.render.resolution_x, scene.render.resolution_y = 1500, 990
    scene.view_settings.look = 'AgX - Medium High Contrast'
    for title, pos, aim, power, colour in [
        ('Sun', (13, 3, 9), (4, 0, 3), 2150, (1, .601, .336)),
        ('Sky', (-5, 12, 10), (0, 0, 4), 2340, (.66, .785, 1)),
        ('Square', (15, 12, 4.293), (0, 0, 3.731), 0, None),
        ('Display', (8.423, 1.85, 1.527), (4.5, .802, 1.54), 0, None),
    ]:
        if power:
            data = bpy.data.lights.new(title, 'AREA')
            data.energy, data.size, data.color = power, 7, colour
        else:
            data = bpy.data.cameras.new(title)
            data.lens = 39 if title == 'Square' else 26
        obj = bpy.data.objects.new(title, data)
        studio.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (Vector(aim)-obj.location).to_track_quat('-Z', 'Y').to_euler()
        if title == 'Square':
            scene.camera = obj
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
                space.shading.show_cavity = True
                space.region_3d.view_perspective = 'CAMERA'
    layer.active_layer_collection = layer.layer_collection
    layer.update()
    if save:
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'Miyage.blend'), compress=True)


if __name__ == '__main__':
    build()
