"""Turned fittings for the shopping streets. Local origin is the centre of the paper."""
from math import cos, sin, pi, tau
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/roads'
Workshop = runpy.run_path(str(HERE.parent / 'roads/coachworks.py'))['Workshop']
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']


def fittings(w):
    black = w.paint('Black urushi', '362122', .31, .05)
    foot = w.paint('Vermilion undercoat', '7a3423', .37, .08)
    # The bright edges face the paper and catch its light even at dusk.
    copper = w.paint('Rim wear', 'ca9150', .43, .64, .16)
    shadow = w.paint('Recess', '20191b', .64, .06)
    iron = w.paint('Bail', '645446', .44, .64)
    bronze = w.paint('Rivets', 'bd8a4b', .37, .69, .095)
    # Mirror the profile order as well as the height to preserve winding.
    # The two returns hide the ends of the paper where it enters the collar.
    profile = [
        (.384, .167, black), (.388, .175, foot), (.396, .175, black),
        (.401, .165, copper), (.437, .165, black), (.446, .17, black),
        (.452, .161, foot), (.452, .128, black), (.441, .122, shadow)
    ]
    n = 18
    for side, name in [(1, 'Upper socket'), (-1, 'Foot ring')]:
        rings = []
        for height, r, _ in profile:
            rings.append(w.ring([(r*cos(tau*i/n), r*sin(tau*i/n), height*side)
                                 for i in range(n)]))
        if side < 0:
            rings = [loop[::-1] for loop in rings]
        w.face(shadow, rings[0][::-1])
        for i in range(1, len(rings)):
            w.bridge(profile[i][2], rings[i-1], rings[i])
        w.face(shadow, rings[-1])
        w.finish(name)
        data = bpy.data.objects[w.label+' / '+name].data
        for face in data.polygons:
            face.use_smooth = len(face.vertices) == 4
        for edge in data.edges:
            a,b = edge.vertices
            edge.use_edge_sharp = a//n == b//n

    # Two pins secure the bent wire to the upper socket. The eye passes
    # over the wire at the crown and returns into the wooden rail.
    for side in (-1, 1):
        x = side * .146
        w.rod(bronze, (x,0,.449), (x,0,.463), .013, 7)
    w.finish('Brass eyes')
    w.tube(iron, [(-.146,0,.455),(-.143,0,.473),(-.121,0,.497),
                  (-.067,0,.515),(0,0,.521),(.067,0,.515),
                  (.121,0,.497),(.143,0,.473),(.146,0,.455)], .0062, 5)
    w.finish('Bent wire')
    w.tube(iron, [(0,0,.568),(0,0,.545),(0,.014,.539),(0,.019,.525),
                  (0,.013,.508),(0,0,.505),(0,-.014,.509),(0,-.019,.523),
                  (0,-.013,.534)], .005, 5)
    w.rod(black, (0,0,.439), (0,0,.52), .007, 6)
    w.finish('Hook and flex')

    # Brass tacks through the turned rims hold the paper edge in place.
    # The pair of narrow highlights reads even when the wire disappears.
    for sign in (-1, 1):
        for i in range(8):
            a = (i+.5)*tau/8
            def at(r):
                return (r*cos(a), r*sin(a), .42*sign)
            w.rod(bronze, at(.161), at(.17), .009, 6)
        w.tube(copper, [(.166*cos(tau*i/n), .166*sin(tau*i/n), sign*.435)
                        for i in range(n)], .0032, 4, True)
    w.finish('Edge beading and tacks')

    # The bottom ring is recessed into the socket. Keep the binding
    # short enough to stay above the sliding door. The loose silk ends
    # spread out below the binding and vary in length around the knot.
    silk = w.paint('Twisted silk', 'b12d19', .63, 0, .105)
    silk_dark = w.paint('Shadow strands', '751920', .73, 0, .065)
    w.rod(black, (0,0,-.466), (0,0,-.44), .033, 9)
    w.rod(copper, (0,0,-.47), (0,0,-.461), .036, 9)
    w.rod(silk_dark, (0,0,-.508), (0,0,-.469), .013, 7)
    for j in range(2):
        turns = [(pi*j + k*pi/3, -.47 - .0052*k) for k in range(8)]
        w.tube(silk, [(.014*cos(a),.014*sin(a),z) for a,z in turns], .0052, 4)
    w.rod(bronze, (0,0,-.515), (0,0,-.501), .021, 8)
    w.finish('Braided silk and ferrule')
    for j in range(10):
        a = j*tau/10
        w.bar(silk if j % 3 else silk_dark,
              (.012*cos(a), .012*sin(a), -.514),
              (.028*cos(a+.15)+.006, .028*sin(a+.15), -.577+.006*sin(4*a)), .011, .013)
    w.rod(silk_dark, (.004,0,-.574), (0,0,-.514), .016, 7)
    w.finish('Silk fringe')


def shade(w):
    """Removable studio paper. Runtime paper is built and printed in town-eaves.ts."""
    colour = w.paint('Washi', 'f0c581', .85, 0, .38)
    cane = w.paint('Rib', '9a5c26', .73, 0)
    # A fine curl between successive ribs. Positions match the game's
    # fitted shade, including the underlap within each lacquered rim.
    profile = [(-.395,.44),(-.352,.59),(-.285,.81),(-.14,.97),(0,1),
               (.14,.97),(.285,.81),(.352,.59),(.395,.44)]
    def radius(z):
        for (a,r),(b,s) in zip(profile,profile[1:]):
            if z <= b:
                return .336 * (r + (s-r)*(z-a)/(b-a))
        return .336 * .44
    n = 96
    rings = []
    for i in range(17*8+1):
        z = -.395 + .79*i/(17*8)
        r = radius(z)+.0022*sin(pi*i/8)**2
        rings.append([(r*cos(tau*j/n),r*sin(tau*j/n),z) for j in range(n)])
    w.loft(colour, rings, False)
    w.finish('Removable washi')
    for face in bpy.data.objects[w.label+' / Removable washi'].data.polygons:
        face.use_smooth = True
    for i in range(1,17):
        z = -.395 + .79*i/17
        r = radius(z)
        w.tube(cane, [(r*cos(tau*j/n),r*sin(tau*j/n),z) for j in range(n)], .0017, 6, True)
    w.finish('Split bamboo')


def build():
    scene = bpy.context.scene
    if len(scene.objects):
        raise RuntimeError('Start in an empty Blender scene')
    scene.name = 'Chōchin • 提灯'
    scene.unit_settings.system = 'METRIC'
    w = Workshop('Chōchin')
    def collect(name, model):
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
        model(w)
        for ob in list(scene.collection.objects):
            scene.collection.objects.unlink(ob)
            group.objects.link(ob)
        bpy.context.view_layer.update()
        return group
    frame = collect('Fittings', fittings)
    DEST.mkdir(parents=True, exist_ok=True)
    from io_scene_gltf2.io.exp import meshopt
    bits = meshopt.EXP_FILTER_BITS
    try:
        meshopt.EXP_FILTER_BITS = max(bits, 17)
        bake('chochin', frame, (0,0,0), DEST)
    finally:
        meshopt.EXP_FILTER_BITS = bits
    collect('Paper • studio', shade)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.color_type = 'MATERIAL'
            space.shading.show_cavity = True
            view = space.region_3d
            view.view_rotation = Vector((.36,-1,-.17)).to_track_quat('-Z','Y')
            view.view_location = (0,0,.053)
            view.view_distance = 1.92
    copy = HERE / '.Chochin.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(copy), compress=True, copy=True)
    copy.replace(HERE / 'Chochin.blend')
    print('Chōchin',len(scene.objects),'objects')


if __name__ == '__main__':
    build()
