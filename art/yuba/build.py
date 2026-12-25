"""Yamabuki, a family yuba shop on the approach to the shrines, Nikkō.

Build in an empty Blender scene. Coordinates are metres from the threshold.
+Y is the street, +X reads left when standing on the pavement.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Vector


HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/roads'
GROUP = '山吹 • Nikkō, 1986'
kit = runpy.run_path(str(HERE.parent / 'roads/machiya.py'),
                     init_globals={'CART_KIT': True, 'PREFIX': '山吹 / '})
Part, finish = kit['Assembly'], kit['finish']
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
rng = Random(1986)


def palette():
    global plaster, grey, stones, cedar, wood, end, pine, dark, ink, iron, brass, copper, roof, red
    global silk, ochre, indigo, rim, light, fire, shoji, tungsten, glazed, milk, green, rice, tea
    plaster = finish('Lime plaster', 'dcceb0', .87)
    grey = finish('Granite foundation', '68605a', .77)
    stones = [finish('Split stone', c, .73) for c in ('998c76', 'b1a592', 'aa9984', '918778')]
    cedar = [finish('Cedar', c, .53) for c in ('824b33', '633120', '703c2a', '5b352e', '8e4727')]
    wood = finish('Stained posts', '502917')
    end = finish('Cut end grain', 'bc8c57')
    pine = finish('Planed pine', 'cd834a', .52, 0, .27)
    dark = finish('Smoked beams', '342222')
    ink = finish('Sumi ink', '181319')
    iron = finish('Oxidised iron', '3e3532', .44, .65)
    brass = finish('Stove brass', 'bc833b', .29, .66)
    copper = finish('Aged copper', '46635d', .49, .42)
    roof = [finish('Ibushi tile', c, .34, .21) for c in ('464756', '595969', '3a4354', '393940')]
    red = finish('Vermilion lacquer', 'af251b', .28, .08, .28)
    silk = finish('Reserve dye', 'fff0c8', .76, 0, .23)
    ochre = finish('Embroidery', 'eab349', .59, .15, .36)
    indigo = finish('Indigo cotton', '1c3756', .82, 0, .09)
    rim = finish('Lantern ribs', 'a33916', .46, 0, .58)
    light = finish('Lampshade', 'ffda9c', .46, 0, 3.55)
    fire = finish('Tōchin paper', 'ff5621', .45, 0, 2.16)
    shoji = [finish('Translucent paper', c, .69, 0, glow)
             for c, glow in [('ffb362', 1.16), ('de8044', .92), ('e9a861', .72), ('9a6951', .47)]]
    tungsten = finish('Warm soffit', 'c47339', .44, 0, .73)
    glazed = finish('Lacquer tray', '3e2019', .21, .19, .22)
    milk = finish('Porcelain', 'e4d4ac', .24, 0, .25)
    green = finish('Celadon', '7ba792', .25, .18, .22)
    rice = finish('Soy curd', 'ffd184', .68, 0, .49)
    tea = finish('Hōjicha', '874d14', .21, .18, .41)


def shell():
    a = Part('01 • Foundation and timber bays')
    b = a.box
    b(grey, 0, -4.48, .07, 7.7, 8.95, .14)
    b(dark, 0, -6.3, 1.73, 7.6, 5.18, 3.19)
    b(wood, 0, -4.74, 4.73, 7.54, 8.34, 3.42)
    b(wood, 0, -1.86, 3.18, 7.6, 3.92, .42)
    for s in (-1, 1):
        b(plaster, s*3.74, -4.5, 3.26, .19, 8.84, 6.3)
        for i in range(23):
            b(rng.choice(cedar), s*3.842, -.29-i*.38, 1.46, .035, .37, 2.67)
        for y in (-.21, -2.41, -4.49, -6.75, -8.76):
            b(dark, s*3.846, y, 3.19, .092, .14, 6.16)
        for z in (2.76, 3.27, 5.88, 6.29):
            b(wood, s*3.854, -4.46, z, .104, 8.8, .167)
        a.sheet(plaster, [(s*3.827, y, z) for y, z in
                           [(-8.91, 6.4), (-4.06, 8.04), (-.08, 6.4)]], (s, 0, 0))
        b(dark, s*3.85, -4.06, 7, .117, .18, 1.91)
    for i in range(16):
        b(rng.choice(stones), (i-7.5)*.484, .21, .066, .477, .628, .132)
    b(stones[2], 0, .448, .046, 2.25, .344, .092)
    for x in (-3.69, -1.23, 1.23, 3.69):
        b(wood, x, -.118, 3.19, .191, .225, 6.04)
        b(stones[1], x, -.092, .299, .254, .29, .334)
        b(copper, x, -.113, .533, .211, .249, .157)
        for h in (.46, .607):
            b(brass, x, -.113, h, .224, .266, .02)
    for z in (2.46, 2.85, 3.26, 3.52, 5.69, 6.03):
        b(dark, 0, -.134, z, 7.78, .222, .15)
    a.build()


def roofwork():
    a = Part('02 • Tiled gable, verge caps and shop eave')
    b = a.box
    for y, z, depth, rise in [(.91, 6.09, -4.97, 2.09), (-9, 6.09, 4.94, 2.09), (.96, 2.83, -1.42, .54)]:
        def span(x, lift=0):
            return ((x, y, z+lift), (x, y+depth, z+rise+lift))
        a.beam(roof[3], *span(0), 7.87, .123)
        b(wood, 0, y, z-.076, 7.89, .13, .149)
        b(dark, 0, y, z-.147, 7.93, .165, .049)
        for i in range(29):
            x = (i-14)*.277
            a.tube(rng.choice(roof), *span(x, .086), .067, 8)
            if depth > 0:
                continue
            a.tube(roof[1], (x, y-.048, z+.066), (x, y+.052, z+.066), .081, 10)
            a.tube(roof[0], (x, y-.056, z+.066), (x, y-.047, z+.066), .049, 8)
            a.beam(rng.choice(cedar), (x, y-.03, z-.164), (x, -.34, z+.338), .087, .114)
            b(end, x, y-.06, z-.161, .072, .044, .092)
        for i in range(1, round(abs(depth)/.33)):
            f = i/round(abs(depth)/.33)
            b(roof[3], 0, y+f*depth, z+rise*f+.072, 7.82, .038, .029)
    for h, width in ((8.22, .371), (8.313, .273), (8.377, .356)):
        b(roof[0], 0, -4.06, h, 7.89, width, .095)
    a.tube(roof[1], (-3.95, -4.06, 8.45), (3.95, -4.06, 8.45), .118, 10)
    for s in (-1, 1):
        x = s*3.804
        a.tube(copper, (x, .107, .24), (x, .107, 5.53), .053)
        for z in (.53, 1.37, 2.54, 3.52, 4.67, 5.36):
            a.tube(brass, (x, .107, z), (x, .107, z+.039), .064)
        for z in (2.59, 5.84):
            a.tube(copper, (x, .107, z-.33), (x, .98, z), .053)
    for z in (2.59, 5.84):
        a.tube(copper, (-3.868, .98, z), (3.868, .98, z), .063)
    a.build()


def upper_floor():
    a = Part('03 • Upper rooms, sudare and balustrade')
    b = a.box
    for j, glow in enumerate([2, 3, 0, 1, 3, 2]):
        x = (j-2.5)*1.23
        y = -.49 + .064*(j % 2)
        b(wood, x, y, 4.63, 1.225, .141, 2.3)
        b(shoji[glow], x, y+.083, 4.63, 1.14, .033, 2.09)
        for i in range(-2, 3):
            b(cedar[1], x+i*.19, y+.117, 4.63, .031, .04, 2.095)
        for i in range(-3, 4):
            b(wood, x, y+.112, 4.63+i*.267, 1.15, .055, .024)
        for i in (-1, 1):
            b(cedar[1], x+i*.592, y+.091, 4.63, .065, .12, 2.29)
    for x, n in [(-2.46, 11), (0, 5), (2.46, 19)]:
        b(plaster, x, -.209, 5.857, 2.33, .08, .21)
        for j in range(n):
            b(rng.choice([end, cedar[4], cedar[0]]), x, -.067, 5.657-.046*j, 2.18, .027, .038)
        for k in (-1, 1):
            b(wood, x+.79*k, -.041, 5.68-.023*n, .028, .022, .046*n)
            b(dark, x+.965*k, -.04, 5.68-.023*n, .018, .022, .046*n)
        a.tube(cedar[2], (x-1.1, -.067, 5.673-.046*n), (x+1.1, -.067, 5.673-.046*n), .049)
    b(cedar[1], 0, .122, 3.455, 7.63, .876, .123)
    for h in (3.61, 4.31, 4.381):
        b(wood, 0, .474, h, 7.549, .102, .074)
    b(cedar[0], 0, .475, 4.424, 7.65, .175, .073)
    for i in range(-24, 25):
        x = .154*i
        if i % 8:
            b(rng.choice(cedar), x, .467, 3.946, .051, .078, .679)
        else:
            b(wood, x, .459, 3.923, .113, .141, 1.057)
            b(copper, x, .459, 4.475, .146, .17, .065)
    for s in (-1, 1):
        b(wood, s*3.696, .167, 4.425, .106, .593, .069)
        for i in range(3):
            b(cedar[2], s*3.695, .063+i*.131, 3.954, .064, .048, .889)
    a.build()


def rooms():
    a = Part('04 • Shop floor and kitchen hatch')
    b = a.box
    for i in range(16):
        b(rng.choice(cedar), .46*(i-7.5), -1.936, .143, .456, 3.61, .081)
    for y in (-2.32, -.814):
        b(dark, 0, y, 2.782, 7.35, .142, .24)
    for x in (-3.52, -1.27, 0, 1.27, 3.52):
        b(wood, x, -2.372, 1.471, .18, .151, 2.71)
    for x in (-2.46, 2.46):
        b(wood, x, -.169, .348, 2.351, .162, .389)
        for j in range(11):
            b(rng.choice(cedar), x+(j-5)*.201, -.071, .345, .19, .039, .34)
        for j in (-1, 0, 1):
            b(wood, x+1.091*j, -.172, 1.464, .058, .069, 1.887)
        for z in (.541, 2.146, 2.35):
            b(cedar[1], x, -.152, z, 2.291, .072, .07)
        for j in range(-6, 7):
            b(cedar[1], x+.157*j, -.135, 2.243, .027, .038, .179)
        # Pendants are seen at different depths from the road.
        for dx in (-.58, .58):
            y = -1.29+dx*.23
            a.tube(ink, (x+dx, y, 2.151), (x+dx, y, 2.972), .013, 6)
            a.lathe(iron, x+dx, y, 2.061, [(0, .158), (.058, .106), (.104, .039), (.153, .042)], 12)
            a.lathe(light, x+dx, y, 2.061, [(-.101, .065), (-.084, .104), (0, .144)], 12)
        # Kitchen side walls return behind the painted back of the room.
        for j in range(6):
            b(rng.choice(cedar), 3.635*(x/2.46), -.357-j*.358, .637, .077, .346, .918)
        b(wood, 3.604*(x/2.46), -1.322, 1.114, .109, 2.496, .09)
        b(shoji[2], 3.61*(x/2.46), -1.322, 1.822, .071, 2.381, 1.354)
        for j in range(9):
            b(wood, 3.563*(x/2.46), -.195-j*.275, 1.822, .05, .046, 1.38)
        for z in (1.46, 1.82, 2.18):
            b(wood, 3.582*(x/2.46), -1.31, z, .044, 2.247, .038)
    for s in (-1, 1):
        # Door leaves pulled open, exposing a clear passage between them.
        x = .851*s
        for dx in (-.266, .266):
            b(wood, x+dx, -.166, 1.28, .066, .085, 2.206)
        for z in (.236, .649, 1.126, 2.321):
            b(wood, x, -.166, z, .563, .079, .083)
        b(cedar[2], x, -.176, .442, .533, .042, .367)
        for i in range(-2, 3):
            b(cedar[1], x+i*.08, -.154, 1.49, .023, .045, 1.633)
        b(brass, x-.268*s, -.093, 1.073, .045, .052, .254)
        b(ink, x-.268*s, -.064, 1.073, .021, .009, .196)
    for j in range(3):
        b(brass, 0, -.226+j*.059, .185, 2.266, .033, .03)
    b(wood, 0, -.122, 2.376, 2.389, .155, .12)
    b(tungsten, 0, -.517, 2.919, 6.943, 1.072, .069)
    a.build()


def serving():
    a = Part('05 • Lacquer trays, bowls, rolled yuba and tea')
    b = a.box
    # Right bay, display case with three sample courses.
    b(dark, -2.44, -.63, .479, 2.049, .679, .579)
    b(pine, -2.44, -.63, .765, 2.146, .733, .081)
    for x in (-3.47, -1.41):
        for y in (-.319, -.916):
            b(brass, x, y, 1.173, .036, .036, .757)
    b(wood, -2.44, -.61, 1.553, 2.161, .756, .119)
    b(light, -2.44, -.337, 1.486, 1.963, .041, .029)
    for i in (-1, 0, 1):
        x = -2.44+i*.667
        b(glazed, x, -.61, .827, .58, .446, .054)
        for dy in (-.206, .206):
            b(red, x, -.61+dy, .859, .574, .023, .034)
        for k in (-1, 1):
            xx = x+k*.136
            a.lathe((green, red, milk)[(i+k) % 3], xx, -.562, .854,
                    [(0, .052), (.027, .056), (.061, .094), (.097, .112), (.131, .119)], 14)
            a.lathe(ochre, xx, -.562, .972, [(0, .119), (.006, .12)], 14, False)
            a.lathe(tea if k == -1 else rice, xx, -.562, .985, [(0, .109), (.01, .109)], 10)
            if k < 0:
                for u in (-1, 1):
                    a.tube(rice, (xx+u*.04, -.631, .991), (xx+u*.04, -.496, .991), .036, 7)
            else:
                a.lathe(milk, xx, -.562, .995, [(0, .104), (.029, .084), (.043, .059)], 12)
                a.lathe(red, xx, -.562, 1.038, [(0, .017), (.011, .012)], 8)
            a.lathe(green, xx+.074, -.75, .854, [(0, .036), (.074, .041), (.082, .046)], 8)
            a.lathe(tea, xx+.074, -.75, .936, [(0, .037), (.004, .037)], 8)
        for j in (0, 1):
            a.tube(pine, (x-.17, -.425-j*.016, .889), (x+.17, -.425-j*.016, .889), .006, 5)
        b(silk, x+.112, -.263, .699, .184, .019, .111)
        for j, char in enumerate('湯波'):
            glyph(a, char, ink, lambda u, v: (x+.185-.076*j-.071*u, -.25, .736-.073*v))
        b(red, x+.033, -.25, .672, .016, .005, .023)
    # Left bay, freshly wrapped packs and nested cedar tubs.
    b(wood, 2.47, -.727, .506, 2.21, .84, .679)
    b(pine, 2.47, -.706, .861, 2.26, .925, .071)
    for i in range(5):
        b(cedar[i], 2.47+(i-2)*.423, -.283, .621, .393, .067, .354)
        b(brass, 2.47+(i-2)*.423, -.236, .738, .092, .039, .03)
    for x, n in [(1.76, 3), (2.38, 2)]:
        for i in range(n):
            z = .899+i*.184
            a.lathe(pine, x, -.692, z, [(0, .241), (.165, .262), (.185, .254)], 18)
            for j in range(-4, 5):
                t = j*tau/18
                a.sheet(end if j % 2 else cedar[4],
                        [(x+r*sin(t+dt), -.692+r*cos(t+dt), z+h)
                         for dt, r, h in [(0, .244, 0), (.027, .244, 0), (.027, .265, .165), (0, .265, .165)]],
                        (sin(t), cos(t), 0))
            for h in (.043, .133):
                a.lathe(wood, x, -.692, z+h, [(0, .249+h*.12), (.023, .252+h*.12)], 18, False)
        a.lathe(end, x, -.692, z+.186, [(0, .274), (.023, .272)], 18)
        for dx in (-.088, .088):
            b(pine, x+dx, -.692, z+.228, .041, .411, .038)
    for j in range(3):
        for i in range(3-j):
            x, z = 3.096+(i-1+j*.5)*.218, .95+.103*j
            b([milk, green, pine][j], x, -.581, z, .211, .311, .096)
            b(red, x, -.581, z, .052, .317, .099)
    a.build()


# Painted with a pressed brush. Coordinates inside each 100-unit square
# run left to right and top to bottom, as seen from the street.
GLYPHS = {
    '山': [(11, (13, 39), (15, 85), (84, 80)), (13, (48, 7), (50, 82)),
          (10, (86, 31), (83, 93))],
    '吹': [(8, (6, 24), (8, 76)), (7, (6, 24), (30, 20), (29, 69)), (8, (7, 65), (29, 62)),
          (9, (55, 4), (45, 30), (34, 45)), (8, (49, 26), (89, 22), (77, 44)),
          (10, (62, 35), (58, 60), (46, 80), (26, 93)),
          (10, (60, 50), (73, 74), (94, 90))],
    '日': [(10, (19, 12), (20, 92)), (10, (18, 14), (78, 10), (77, 91)),
          (8, (20, 48), (74, 46)), (9, (21, 83), (76, 80))],
    '光': [(10, (49, 4), (49, 41)), (9, (15, 14), (30, 33)), (9, (83, 10), (67, 31)),
          (8, (6, 45), (94, 40)), (10, (39, 43), (34, 68), (23, 83), (5, 94)),
          (10, (60, 43), (58, 82), (65, 89), (87, 87), (92, 72))],
    '湯': [(8, (9, 8), (23, 17)), (9, (5, 32), (19, 41)), (10, (9, 89), (27, 56)),
          (7, (39, 8), (39, 42)), (7, (38, 9), (84, 6), (82, 41)),
          (6, (39, 23), (80, 21)), (6, (40, 37), (81, 35)), (7, (26, 52), (97, 47)),
          (7, (48, 49), (40, 60), (27, 69)), (7, (42, 62), (90, 59), (85, 82), (81, 93), (70, 90)),
          (7, (54, 62), (44, 79), (30, 88)), (7, (71, 61), (63, 78), (49, 93))],
    '波': [(9, (9, 8), (22, 17)), (9, (5, 33), (19, 41)), (10, (8, 89), (26, 56)),
          (8, (38, 18), (36, 61), (31, 78), (22, 92)), (7, (38, 21), (92, 16), (82, 33)),
          (9, (63, 4), (62, 45)), (8, (37, 48), (82, 44), (72, 64), (55, 81), (37, 92)),
          (8, (48, 48), (61, 69), (75, 81), (94, 90))],
}


def glyph(a, char, mat, point, normal=(0, 1, 0)):
    for width, *path in GLYPHS[char]:
        points = [Vector(xy) for xy in path]
        prev = None
        for i, p in enumerate(points):
            d = (points[min(i+1, len(points)-1)] - points[max(i-1, 0)]).normalized()
            half = Vector((-d.y, d.x))*width*(.61 if i == 0 else .39 if i == len(points)-1 else .5)
            pair = [point(*(q*.01)) for q in (p-half, p+half)]
            if prev:
                a.sheet(mat, prev + pair[::-1], normal)
            prev = pair


def crest(a, mat, project):
    # Five petals of the yellow yamabuki blossom, with a central disc.
    def disc(x, y, r, count):
        a.sheet(mat, [project(x+r*cos(tau*i/count), y+r*sin(tau*i/count))
                      for i in range(count)], (0, 1, 0))
    disc(0, 0, .21, 10)
    for i in range(5):
        disc(.627*sin(i*tau/5), .627*cos(i*tau/5), .342, 10)


def noren():
    a = Part('06 • Split indigo curtains and dyed crest')
    a.tube(wood, (-1.285, .179, 2.301), (1.285, .179, 2.301), .03)
    for s in (-1, 1):
        a.box(iron, s*1.226, .101, 2.312, .043, .263, .044)
    for i, char in enumerate('日光湯波'):
        x = (1.5-i)*.546
        def thread(u, v, offset=0):
            # Slightly heavier outer panels, curling toward the road.
            y = .193 + .033*sin(8*u+i*2.2)*(.4+v) + .076*v*v
            return (x+.524*(.5-u)+.028*v, y+offset, 2.254-.744*v+.025*v*sin(i*1.31+4*u))
        for j in range(10):
            left, right = j/10, (j+1)/10
            for v0, v1 in [(0, .42), (.42, 1)]:
                corners = [thread(left, v0), thread(right, v0), thread(right, v1), thread(left, v1)]
                a.sheet(indigo, corners, (0, 1, 0))
                a.sheet(indigo, corners, (0, -1, 0))
            for v, w in ((.883, .018), (.926, .009)):
                a.sheet(ochre, [thread(left, v, .004), thread(right, v, .004),
                                thread(right, v+w, .004), thread(left, v+w, .004)], (0, 1, 0))
        for dx in (-.181, 0, .181):
            a.box(indigo, x+dx, .184, 2.284, .088, .064, .107)
        glyph(a, char, silk, lambda u, v: thread(.147+.715*u, .206+.5*v, .021))
    a.build()


def signs():
    a = Part('07 • Double-faced blade and carved nameboard')
    b = a.box
    # The vertically lettered light box can be read from both approaches.
    x, y = 3.383, 1.054
    for h in (3.633, 5.28):
        b(iron, x, .354, h, .076, .948, .082)
        b(iron, x, -.055, h, .221, .198, .263)
    b(iron, x, y, 4.451, .201, .691, 2.142)
    for s in (-1, 1):
        b(light, x+s*.101, y, 4.451, .022, .61, 2.041)
        for j, char in enumerate('日光湯波'):
            size = .364 if j < 2 else .509
            h = (5.218, 4.815, 4.304, 3.741)[j]
            glyph(a, char, red if j < 2 else ink,
                  lambda u, v: (x+.12*s, y+size*s*(u-.5), h+size*(.5-v)), (s, 0, 0))
        b(brass, x, y, 4.451+s, .228, .711, .053)
        b(tungsten, x, 1.404, 4.451+s*.52, .144, .019, .894)
    a.build()
    # Stained plaque below the gutter, over the front entrance.
    a = Part('08 • Carved nameboard')
    b = a.box
    for dx in (-.65, .65):
        a.tube(iron, (dx, .586, 2.523), (dx, .586, 2.907), .016, 6)
    b(wood, 0, .58, 2.479, 1.763, .107, .489)
    b(wood, 0, .647, 2.479, 1.674, .038, .415)
    for s in (-1, 1):
        b(ochre, 0, .67, 2.479+s*.186, 1.63, .011, .011)
        b(ochre, s*.809, .67, 2.479, .011, .011, .37)
    crest(a, ochre, lambda u, v: (.563-.148*u, .681, 2.479+.148*v))
    for j, char in enumerate('山吹'):
        glyph(a, char, silk, lambda u, v: (.306-.442*j-.36*u, .684, 2.642-.326*v))
    b(red, -.651, .681, 2.397, .103, .012, .116)
    for j in (-1, 0, 1):
        b(silk, -.651+.023*j, .689, 2.395, .011, .004, .076)
    a.points = [(xx, yy, zz-.072) for xx, yy, zz in a.points]
    a.build()


def lights():
    a = Part('09 • Paper lanterns and pleated ribs')
    for x, paper, r in ((-3.264, light, .199), (1.339, fire, .221), (3.243, light, .199)):
        y, z = .446, 1.949
        kit['lantern'](a, x, y, z, r, 2.936, paper, rim, [], ink, brass)
        for j in range(-4, 5):
            h = z+j*.182*r
            a.lathe(rim, x, y, h, [(0, r+.0019), (.004, r+.0019)], 16, False)
        def drum(u, v):
            return (x-r*.784*u, y+r*(1-(.784*u)**2)**.5+.013, z+r*.784*v)
        crest(a, ink, drum)
    a.build()


def alley():
    a = Part('10 • Alley, kitchen vents and painted end wall')
    b = a.box
    # The approach exposes the kitchen gable beyond the adjoining lot.
    # Two small glazed openings with drip edges sit above the splash boards.
    for y in (-1.264, -3.476):
        b(dark, 3.874, y, 4.52, .104, 1.535, 1.492)
        b(shoji[3] if y < -2 else shoji[2], 3.93, y, 4.52, .021, 1.411, 1.361)
        for j in range(-3, 4):
            b(wood, 3.943, y+.174*j, 4.52, .052, .042, 1.36)
        for z in (4.157, 4.5, 4.868):
            b(wood, 3.941, y, z, .051, 1.381, .041)
        b(copper, 3.907, y, 5.316, .176, 1.814, .059)
        b(cedar[2], 3.916, y, 3.736, .167, 1.628, .081)
        b(iron, 3.885, y, 2.072, .063, 1.397, .713)
        for j in range(8):
            b(copper, 3.937, y, 1.822+j*.076, .078, 1.284, .038)
    # Galvanised conduit with saddle clips, old meter and ceramic fuses.
    x, y = 3.891, -1.91
    for dh in (0, .116):
        a.tube(iron, (x, y+dh, .144), (x, y+dh, 1.297), .022, 6)
        for h in (.46, .917):
            b(brass, x, y+dh, h, .055, .073, .029)
    b(copper, x, y+.051, 1.435, .14, .281, .321)
    a.tube(ink, (x+.061, y+.051, 1.469), (x+.086, y+.051, 1.469), .095, 12)
    a.tube(stones[1], (x+.084, y+.051, 1.469), (x+.088, y+.051, 1.469), .076, 12)
    b(ink, x+.089, y+.051, 1.481, .005, .102, .028)
    # Porcelain enamel advertising panel next to the service entrance.
    b(iron, 3.905, -.624, 1.194, .051, .498, .871)
    b(plaster, 3.935, -.624, 1.194, .012, .462, .828)
    for i, char in enumerate('山吹'):
        glyph(a, char, red, lambda u, v: (3.948, -.793+.338*u, 1.551-.372*i-.332*v), (1, 0, 0))
    a.build()


def garden():
    a = Part('11 • Glazed pots and garden bamboo')
    leaves = [finish('Bamboo leaf', c, .68) for c in ('586539', '4f683c', '859355', '78803b')]
    for x, height in [(-3.34, .457), (-2.88, .292), (1.64, .341)]:
        y = .228
        a.lathe(green if x > 0 else glazed, x, y, .13,
                [(0, .133), (.065, .158), (height-.064, .197), (height, .182)], 12)
        a.lathe(tea, x, y, height+.13, [(-.041, .201), (.005, .2)], 12)
        a.lathe(ink, x, y, height+.135, [(0, .185), (.004, .179)], 12)
        for j in range(7):
            t = j*tau/7
            start = Vector((x+.031*cos(t), y+.031*sin(t), height+.14))
            end = start + Vector((.155*cos(t), .134*sin(t), rng.uniform(.54, 1.6)*height))
            a.tube(cedar[1], start, end, .006, 4, False)
            for k in range(5):
                angle = t+k*2.26
                d = Vector((cos(angle), sin(angle), .88))
                side = Vector((sin(angle), -cos(angle), .19))*.036
                root = start.lerp(end, .3+k*.175)
                bend = root+d*.103
                tip = bend+d*.099-Vector((0, 0, .144))
                points = [root, bend-side, tip, bend+side]
                for s in (-1, 1):
                    a.sheet(rng.choice(leaves), points, (0, 0, s))
    a.build()


def stage(scene):
    group = bpy.data.collections.new('Studio • Street and lighting')
    scene.collection.children.link(group)
    layer = bpy.context.view_layer
    layer.active_layer_collection = layer.layer_collection.children[group.name]
    ground = Part('Paving')
    ground.box(grey, 0, 0, -.12, 16, 21, .24)
    ground.build()
    scene.world = bpy.data.worlds.new('Violet dawn')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.193, .218, .326, 1)
    for name, location, aim, colour, watts, size in [
        ('Sunrise', (-7, 5, 8), (0, 0, 2), (1, .56, .28), 1850, 4),
        ('Sky', (5, 2, 11), (0, -1, 3), (.57, .69, 1), 2350, 6),
        ('Kitchen', (0, -1, 2.48), (0, .1, .5), (1, .52, .21), 113, 3.6),
    ]:
        source = bpy.data.lights.new(name, 'AREA')
        source.color, source.energy, source.size = colour, watts, size
        ob = bpy.data.objects.new(name, source)
        group.objects.link(ob)
        ob.location = location
        ob.rotation_euler = (Vector(aim)-ob.location).to_track_quat('-Z', 'Y').to_euler()
    for name, location, target, lens in [
        ('Full elevation', (8.8, 13.6, 5.8), (0, -1.3, 3.69), 39),
        ('At the threshold', (2.48, 6.62, 1.52), (0, 0, 1.42), 32),
    ]:
        data = bpy.data.cameras.new(name)
        data.lens = lens
        ob = bpy.data.objects.new(name, data)
        group.objects.link(ob)
        ob.location = location
        ob.rotation_euler = (Vector(target)-ob.location).to_track_quat('-Z', 'Y').to_euler()
        if name == 'Full elevation':
            scene.camera = ob
    scene.render.resolution_x, scene.render.resolution_y = 1600, 1050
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


def build(save=True):
    scene = bpy.context.scene
    if scene.objects:
        raise ValueError('Start in an empty scene to keep other work untouched')
    scene.name = GROUP
    scene.unit_settings.system = 'METRIC'
    group = bpy.data.collections.new(GROUP)
    scene.collection.children.link(group)
    layer = bpy.context.view_layer
    layer.active_layer_collection = layer.layer_collection.children[group.name]
    palette()
    shell()
    roofwork()
    upper_floor()
    rooms()
    serving()
    noren()
    signs()
    lights()
    alley()
    garden()
    layer.update()
    DEST.mkdir(parents=True, exist_ok=True)
    bake('yuba', group, (0, 0, 0), DEST)
    layer.active_layer_collection = layer.layer_collection
    if save:
        stage(scene)
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'Yamabuki.blend'), compress=True)


if __name__ == '__main__':
    build()
