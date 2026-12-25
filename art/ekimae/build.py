"""杉の宿 • Sugi no Yado, a fictional inn at the Nikkō station square, 1986.

Metres from the centre of the site. The entrance faces +Y, Route 119 is
on the +X side. The long balconies turn the corner above the portico.
"""
from math import sin, cos, tau
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/roads'
GROUP = '杉の宿 • Nikkō station square'
kit = runpy.run_path(str(HERE.parent / 'roads/machiya.py'),
                     init_globals={'CART_KIT': True, 'PREFIX': '杉の宿 / '})
Part, finish = kit['Assembly'], kit['finish']
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
rng = Random(119)
X, Y = 5.2, 9.1
LEVELS = (3.21, 6.08, 8.95)


def palette():
    global lime, wood, rafters, cedar, pine, ink, red, brass, copper, slate, stone
    global glass, paper, lamp, lantern, shade, linen, silk, straw, glow
    lime = finish('Shikkui', 'f3e5c8', .88)
    wood = finish('Old chestnut', '542c21', .61)
    rafters = finish('Smoke stained cedar', '321f20', .75)
    cedar = [finish('Oiled cedar', c, .49) for c in ('783c24', '82462a', '994e2b', '6c3322')]
    pine = finish('Planed ends', 'c78a51')
    ink = finish('Sumi', '231c21')
    red = finish('Lacquer', '9e2616', .32)
    brass = finish('Gilt fittings', 'ebaa43', .35, .44, .22)
    copper = finish('Patinated copper', '436360', .39, .47)
    slate = [finish('Smoked tile', c, .33, .22) for c in ('383744', '4f5264', '616272', '393f4a')]
    stone = [finish('Granite', c, .79) for c in ('645e5a', 'a69989', '8c8073', '71685f')]
    glass = finish('Glazed transom', '4f5a66', .16, .35)
    paper = [finish('Washi', c, .71, 0, e) for c, e in [
        ('786666', .12), ('a26339', .37), ('de9451', .79), ('ffbe76', 1.21), ('ffcd90', 1.57)]]
    lamp = finish('Andon paper', 'ffce86', .61, 0, 3.4)
    lantern = finish('Red chōchin', 'ff511b', .54, 0, 2.39)
    shade = finish('Red ribs', '922414', .52, 0, .62)
    linen = finish('Indigo linen', '223d57', .92, 0, .11)
    silk = finish('Undyed silk', 'ffeac2', .75, 0, .43)
    straw = finish('Split bamboo', 'ae6e3f', .76)
    glow = finish('Amber reflected light', 'c16c32', .54, 0, .43)


def crest(a, x, y, z, r, mat):
    """The house mark, three cedar trees within a circle."""
    def p(u, v):
        return (x+r*u, y, z+r*v)
    for j in range(24):
        t, u = tau*j/24, tau*(j+1)/24
        a.sheet(mat, [p(cos(h)*k, sin(h)*k) for h, k in
                      [(t, 1), (u, 1), (u, .895), (t, .895)]], (0, 1, 0))
    for j in (-1, 0, 1):
        size = .94 if j == 0 else .62
        mid = j*.47
        for h in (0, .27, .54):
            a.sheet(mat, [p(mid+du*size, -.39+(h+dv)*size)
                          for du, dv in ((-.32, 0), (0, .64), (.32, 0))], (0, 1, 0))
        a.sheet(mat, [p(mid+du, v) for du, v in
                      ((-.046, -.39), (.046, -.39), (.046, -.59), (-.046, -.59))], (0, 1, 0))


def gable(a, width, y, z, rise, scale, end):
    """Recessed truss, stepped brackets, king post and suspended ridge pendant."""
    b, k = a.box, scale
    a.sheet(lime, [(-width, y, z), (0, y, z+rise), (width, y, z)], (0, 1, 0))
    b(rafters, 0, y+.07*k, z, width*2, .25*k, .29*k)
    b(pine, 0, y+.17*k, z+.16*k, width*2, .08*k, .049*k)
    b(wood, 0, y+.091*k, z+rise*.42, width*1.22, .21*k, .14*k)
    b(wood, 0, y+.14*k, z+.45*rise, .26*k, .29*k, rise)
    for s in (-1, 1):
        for i in (1, 2, 3):
            h = rise*(1-i*.241)
            x = s*width*i*.241
            b(wood, x, y+.08*k, z+h*.5, .146*k, .224*k, h)
            b(cedar[0], x, y+.234*k, z+.14*k, .47*k, .321*k, .19*k)
            b(wood, x, y+.264*k, z+.29*k, .74*k, .25*k, .127*k)
        a.beam(cedar[3], (s*width*.92, y+.187*k, z+.01),
               (0, y+.187*k, z+rise-.195*k), .22*k, .17*k)
        # Thick, layered bargeboard projects well beyond the plaster.
        for h, d, t, colour in [(0, .08, .31, wood), (.108, .026, .065, pine),
                                (-.144, 0, .081, rafters), (.267, 0, .12, slate[1])]:
            a.beam(colour, (0, end-d*k, z+rise+h*k), (s*width, end-d*k, z+h*k), .19*k, t*k)
        for i in range(1, 5):
            x = s*i*width*.215
            h = z+rise*(1-i*.215)
            b(cedar[1], x, (y+end)*.5, h-.19*k, .186*k, end-y, .31*k)
            b(pine, x, end+.013*k, h-.236*k, .16*k, .045*k, .179*k)
    h = z+rise
    a.lathe(wood, 0, end, h, [(-.99*k, .04*k), (-.77*k, .181*k), (-.65*k, .105*k),
                              (-.48*k, .23*k), (-.24*k, .109*k), (.19*k, .17*k)], 8)
    b(wood, 0, end, h-.25*k, .742*k, .38*k, .185*k)
    b(brass, 0, end+.202*k, h-.25*k, .21*k, .051*k, .211*k)
    at = z+rise*.428
    a.tube(rafters, (0, y+.25*k, at), (0, y+.47*k, at), .638*k, 32)
    crest(a, 0, y+.48*k, at, .552*k, brass)


def roof(a, width, back, front, z, rise, k):
    b = a.box
    span = front-back
    mid = (back+front)*.5
    n = round(span/(.35*k))
    for s in (-1, 1):
        a.beam(slate[0], (0, mid, z+rise+.137*k), (s*width, mid, z+.137*k), span, .26*k)
        b(wood, s*width, mid, z, .211*k, span, .25*k)
        b(slate[1], s*width, mid, z+.19*k, .264*k, span, .16*k)
        # Convex tiles, capped at the gutter, with the courses running across them.
        for i in range(n+1):
            y = back + span*i/n
            a.tube(rng.choice(slate[1:]), (0, y, z+rise+.32*k),
                   (s*width, y, z+.32*k), .084*k, 6, False)
            if s > 0 or y > front-2:
                a.tube(slate[1], (s*(width-.08*k), y, z+.304*k),
                       (s*(width+.137*k), y, z+.304*k), .115*k, 6)
                b(rng.choice(cedar), s*(width-.39*k), y, z-.079*k, .932*k, .109*k, .177*k)
        for i in range(1, 16):
            b(slate[3], s*width*i/16, mid, z+rise*(1-i/16)+.29*k, .07*k, span, .042*k)
    for j, w in enumerate((.65, .48, .51, .64)):
        b(slate[(j+1) % 3], 0, mid, z+rise+(.27+j*.106)*k, w*k, span+.22*k, .122*k)
    a.tube(slate[1], (0, back-.143*k, z+rise+.684*k), (0, front+.143*k, z+rise+.684*k), .15*k, 10)
    for y in (back, front):
        b(slate[0], 0, y, z+rise+.614*k, .615*k, .208*k, .65*k)
        a.tube(slate[2], (0, y-.176*k, z+rise+.832*k), (0, y+.176*k, z+rise+.832*k), .202*k, 10)


def shell():
    a = Part('01 • Granite sill and plaster walls')
    a.box(stone[0], 0, 0, .183, 2*X+.33, 2*Y+.41, .366)
    a.box(lime, 0, 0, 6.16, 2*X, 2*Y, 11.66)
    a.sheet(lime, [(-6.68, -Y-.01, 11.65), (0, -Y-.01, 14.28),
                   (6.68, -Y-.01, 11.65)], (0, -1, 0))
    for s in (-1, 1):
        for j in range(13):
            a.box(rng.choice(stone), (j-6)*.847, s*(Y+.179), .206, .837, .341, .412)
        for j in range(23):
            a.box(rng.choice(stone), s*(X+.174), (j-11)*.811, .204, .327, .804, .408)
        # Posts under the projecting corners carry the last bay, with
        # a stone shoe separating the end grain from the wet paving.
        for j in (-1, 1):
            x, y = s*6.077, j*(9.907 if j == 1 else 9.04)
            a.box(stone[2], x, y, .201, .393, .394, .402)
            a.box(wood, x, y, 6.008, .246, .233, 11.551)
            a.box(copper, x, y, .581, .27, .26, .36)
    a.build()
    a = Part('02 • Kawara roof, ridge and rain goods')
    roof(a, 6.68, -10.69, 10.635, 11.65, 2.63, 1)
    for s in (-1, 1):
        a.tube(copper, (6.822*s, -10.5, 11.49), (6.822*s, 10.51, 11.49), .085)
        for j in (-1, 1):
            x, y = s*6.28, j*(9.907 if j == 1 else 9.04)
            a.tube(copper, (x, y, .036), (x, y, 11.16), .064)
            a.tube(copper, (x, y, 11.16), (s*6.823, y, 11.49), .066)
            for z in LEVELS:
                a.tube(brass, (x, y, z+.347), (x, y, z+.443), .079, 6, False)
                a.box(copper, x-s*.072, y, z+.398, .169, .062, .066)
    a.build()
    a = Part('03 • Station square gable and cedar crest')
    gable(a, 6.68, Y+.01, 11.65, 2.63, 1, 10.76)
    a.build()


def screen(a, x, y, z, level, full):
    """A pair of sliding paper screens with the darker leaf set behind the other."""
    b = a.box
    y += .079

    def slat(m, u, v, w, h, d):
        a.sheet(m, [(x+u+i*w/2, y+d, z+v+j*h/2)
                    for i, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))], (0, 1, 0))

    if full:
        b(rafters, x, y, z+1.284, 2.403, .14, 2.326)
    else:
        slat(rafters, 0, 1.284, 2.403, 2.326, .07)
    for j in (-1, 1):
        u, d = j*.557, .116+.022*j
        lit = max(0, min(4, level+(rng.choice((0, -1, 0)) if j > 0 else 0)))
        slat(paper[lit], u, 1.162, 1.064, 1.87, d)
        slat(glass if lit < 2 else paper[lit-1], u, 2.258, 1.063, .221, d)
        if not full:
            continue
        for i in (-1, 0, 1):
            slat(wood, u+i*.266, 1.162, .026, 1.88, d+.018)
        for i in range(-2, 3):
            slat(wood, u, 1.162+i*.311, 1.068, .031, d+.019)
    if full:
        b(cedar[1], x, y+.129, z+1.277, .067, .073, 2.198)
        b(wood, x, y+.134, z+2.13, 2.298, .086, .074)
        if rng.random() < .26:
            # A rolled or partially drawn bamboo blind on the outer track.
            n = rng.choice((5, 10, 15))
            for i in range(n):
                slat(straw if i % 2 else pine, 0, 2.408-i*.067, 2.252, .054, .302)
            for s in (-1, 1):
                slat(wood, s*.775, 2.439-n*.0335, .024, n*.067, .312)
            b(wood, x, y+.305, z+2.416-n*.067, 2.28, .081, .074)


def gallery(name, bays, distance, turn, full):
    """Local +Y points out of each elevation. The two public elevations share a veranda."""
    a = Part(name)
    b = a.box
    half, y = bays*1.3, distance

    def spindle(mat, x, d, z0, z1):
        # The upper and lower ends are mortised into the rails.
        a.loft(mat, [[(x+i*.03, d+j*.033, z)
                      for i, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
                     for z in (z0, z1)], False)
    for i in range(bays+1):
        x = i*2.6-half
        b(wood, x, y+.075, 6.06, .189, .275, 11.68)
        if full:
            b(cedar[0], x, y+.91, 7.49, .157, .164, 8.86)
            for h in (2.89, 5.77, 8.64, 11.49):
                b(rafters, x, y+.597, h, .203, 1.61, .198)
                b(pine, x, y+1.405, h, .174, .046, .149)
                b(wood, x, y+.937, h-.162, .446, .39, .117)
    for j, z in enumerate(LEVELS):
        b(wood, 0, y+.092, z-.152, 2*half, .38, .296)
        if full:
            w = 2*half + (2.31 if turn == 0 else 0)
            b(wood, 0, y+.53, z, w, 1.268, .132)
            b(cedar[2], 0, y+1.153, z-.028, w, .072, .123)
            for h, t, mat in [(.187, .077, wood), (.887, .075, wood), (1.015, .089, cedar[2])]:
                b(mat, 0, y+1.05, z+h, w, .123, t)
            n = round(w/.196)
            for i in range(n+1):
                x = w*(i/n-.5)
                if i % 15 == 0:
                    b(wood, x, y+1.049, z+.53, .12, .126, 1.073)
                    b(copper, x, y+1.049, z+1.097, .149, .159, .081)
                else:
                    spindle(rng.choice(cedar), x, y+1.055, z+.204, z+.879)
            if turn == 0:
                # Return the railing at both gable corners, one meeting
                # the long gallery and the other the end of the veranda.
                for s in (-1, 1):
                    for h in (.187, 1.015):
                        b(wood, s*6.25, y+.5, z+h, .123, 1.091, .093)
                    for i in range(5):
                        spindle(cedar[0], s*6.25, y+.17*i+.151, z+.199, z+1)
            else:
                for h in (.187, 1.015):
                    b(wood, half, y+.5, z+h, .123, 1.13, .093)
                for i in range(5):
                    spindle(cedar[0], half, y+.17*i+.151, z+.199, z+1)
            # Shallow tiled eaves shelter the rooms and cast separate shadow bands.
            a.beam(slate[0], (0, y-.03, z+.036), (0, y+1.421, z-.237), w+.43, .147)
            b(slate[2], 0, y+1.419, z-.212, w+.465, .094, .087)
            b(rafters, 0, y+1.338, z-.343, w+.412, .126, .147)
            b(glow, 0, y+.557, z-.294, 2*half, .585, .077)
        for i in range(bays):
            level = ((3, 2, 4, 3), (1, 3, 2, 0), (3, 4, 1, 3))[j][i] if turn == 0 else rng.choice((0, 1, 1, 2, 2, 3, 4))
            screen(a, (i+.5)*2.6-half, y, z, level, full)
    for i in range(bays):
        x = (i+.5)*2.6-half
        if turn == 0 and abs(x) < 2:
            continue
        screen(a, x, y, .3, rng.choice((2, 3, 4)), full)
        b(wood, x, y+.18, .661, 2.435, .271, .592)
        if full:
            for k in range(-6, 7):
                spindle(rng.choice(cedar), x+k*.178, y+.316, .51, 2.63)
            b(cedar[1], x, y+.318, .919, 2.498, .171, .116)
    if turn:
        c, s = round(cos(turn*tau/4)), round(sin(turn*tau/4))
        a.points = [(x*c-y*s, y*c+x*s, z) for x, y, z in a.points]
    a.build()


def entrance():
    a = Part('08 • Carriage porch, granite steps and sliding doors')
    b = a.box
    for i in range(3):
        b(stone[i+1], 0, 10.06-.139*i, .066+i*.133, 5.861-.165*i, 2.064-.278*i, .131)
    for s in (-1, 1):
        x = 2.381*s
        b(stone[0], x, 10.412, .49, .52, .519, .459)
        b(cedar[1], x, 10.412, 1.755, .239, .256, 2.287)
        b(copper, x, 10.412, .864, .277, .298, .31)
        for h in (.751, .987):
            b(brass, x, 10.412, h, .28, .304, .033)
        for h, w in ((2.452, .361), (2.55, .622), (2.7, .962)):
            b(wood, x, 10.412, h, w, .302, .131)
        b(red, x, 10.064, 2.738, .163, 1.798, .163)
        for u in (.59, 1.788):
            xx = u*s
            b(wood, xx, Y+.2, 1.581, 1.185, .149, 2.387)
            b(paper[3 if u > 1 else 1], xx, Y+.292, 1.793, 1.064, .054, 1.76)
            for i in range(-2, 3):
                b(cedar[0], xx+i*.194, Y+.327, 1.784, .046, .046, 1.765)
            for h in (.912, 1.202, 1.518, 2.481):
                b(wood, xx, Y+.336, h, 1.141, .061, .048)
            for k in (-1, 1):
                b(cedar[0], xx+.552*k, Y+.332, 1.584, .058, .076, 2.354)
        b(brass, s*.101, Y+.389, 1.349, .061, .065, .277)
    b(rafters, 0, 10.412, 2.838, 5.737, .469, .228)
    b(glow, 0, 9.906, 2.81, 4.724, 1.427, .067)
    roof(a, 3.062, 9.26, 10.867, 2.82, 1.241, .46)
    gable(a, 3.062, 10.487, 2.82, 1.241, .46, 10.92)
    a.build()
    a = Part('09 • Split indigo noren and red paper lanterns')
    a.tube(wood, (-2.423, 10.13, 2.584), (2.423, 10.13, 2.584), .039)
    for j in range(-2, 3):
        x = .834*j
        kit['fabric'](a, x, 10.143, 2.58, .811, .786, linen, silk, 2*j)
        crest(a, x, 10.213, 2.234, .214, silk)
        for s in (-1, 1):
            a.box(linen, x+s*.28, 10.123, 2.562, .131, .071, .133)
    for s in (-1, 1):
        x, y = 3.246*s, 10.051
        kit['lantern'](a, x, y, 1.99, .289, 2.89, lantern, shade, [], ink, brass)
        crest(a, x, y+.291, 1.99, .178, silk)
        # Square floor lantern at each granite cheek.
        x, y = 2.035*s, 10.319
        a.box(wood, x, y, .484, .391, .391, .197)
        a.box(lamp, x, y, .867, .289, .289, .59)
        for u in (-1, 1):
            for v in (-1, 1):
                a.box(wood, x+.145*u, y+.145*v, .869, .038, .038, .609)
        a.box(wood, x, y, 1.185, .402, .402, .078)
        a.box(copper, x, y, 1.232, .339, .339, .03)
    a.build()


def stage(scene):
    studio = bpy.data.collections.new('Studio • Station square')
    scene.collection.children.link(studio)
    layer = bpy.context.view_layer
    layer.active_layer_collection = layer.layer_collection.children[studio.name]
    floor = Part('Street')
    floor.box(finish('Rain washed pavement', '383942', .32), 0, 0, -.102, 131, 131, .201)
    floor.build()
    scene.world = bpy.data.worlds.new('First train')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.217, .241, .368, 1)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1600, 1120
    scene.render.resolution_percentage = 100
    scene.view_settings.look = 'AgX - Medium High Contrast'

    def place(data, pos, aim):
        obj = bpy.data.objects.new(data.name, data)
        studio.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (Vector(aim)-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    for name, pos, aim, watts, size, tint in [
        ('East', (-11, 19, 16), (0, 9, 7), 7350, 9, (1, .54, .29)),
        ('Sky', (16, 11, 18), (3, 5, 6), 6320, 12, (.54, .69, 1)),
        ('Rim', (6, -18, 13), (0, -7, 8), 9980, 7, (1, .72, .46)),
        ('Porch', (0, 10.74, 2.64), (0, 10, .5), 167, 3, (1, .51, .19)),
    ]:
        source = bpy.data.lights.new(name, 'AREA')
        source.energy, source.size, source.color = watts, size, tint
        place(source, pos, aim)
    for name, pos, aim, lens in [
        ('Station square', (22, 32, 6.37), (0, 2.2, 7.051), 42),
        ('Gable', (4.91, 25, 9), (0, 9, 11.341), 37),
        ('Noren', (3.661, 19.86, 1.63), (0, 10.27, 2.357), 38),
    ]:
        data = bpy.data.cameras.new(name)
        data.lens = lens
        camera = place(data, pos, aim)
        if name == 'Station square':
            scene.camera = camera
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
        raise ValueError('Build in an empty scene to preserve existing work')
    scene.name = GROUP
    scene.unit_settings.system = 'METRIC'
    group = bpy.data.collections.new(GROUP)
    scene.collection.children.link(group)
    layer = bpy.context.view_layer
    layer.active_layer_collection = layer.layer_collection.children[group.name]
    palette()
    shell()
    gallery('04 • Rooms above the station square', 4, Y, 0, True)
    gallery('05 • Verandas along Route 119', 7, X, -1, True)
    gallery('06 • North rooms', 4, Y, 2, False)
    gallery('07 • East rooms', 7, X, 1, False)
    entrance()
    layer.update()
    DEST.mkdir(parents=True, exist_ok=True)
    bake('ekimae', group, (0, 0, 0), DEST)
    layer.active_layer_collection = layer.layer_collection
    stage(scene)
    if save:
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'Sugi-no-Yado.blend'), compress=True)


if __name__ == '__main__':
    build()
