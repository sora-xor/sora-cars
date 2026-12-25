"""Kogane • stamped extractor pair for the SORA club coupe.

Blender axes are +X driver’s left, +Y aft, +Z up. Work in millimetres.
The centre stations below follow the paint between both rear windows.
"""
from math import cos, sin, tau
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
Workshop = runpy.run_path(str(HERE.parent/'roads/coachworks.py'))['Workshop']
bake = runpy.run_path(str(HERE.parent/'bake.py'))['bake']


def build(folder=HERE, dest=HERE.parents[1]/'public/assets/models/kogane'):
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty Blender scene')
    scene.name = '黄金 • Kogane'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    parts = bpy.data.collections.new('固 • Fixed quarter trim')
    scene.collection.children.link(parts)
    view = bpy.context.view_layer
    view.active_layer_collection = view.layer_collection.children[parts.name]

    w = Workshop('Kogane')
    seal = w.paint('Weather strip', '211f22', .73, .03)
    throat = w.paint('Intake shadow', '101015', .83, .04)
    black = w.paint('Black oxide', '2e2c32', .45, .32)
    graphite = w.paint('Stove enamel', '46454a', .32, .35)
    satin = w.paint('Satin aluminium', '908b86', .36, .66)
    gold = w.paint('Champagne anodising', 'cba676', .31, .71)
    edge = w.paint('Polished return', 'e5d8c0', .21, .84)
    red = w.paint('Vermilion', 'd62c23', .23, .12)
    ivory = w.paint('Porcelain', 'fff8e8', .22, .08)

    def finish(label):
        # Along the pillar, the centre moves out 63 mm over a 404 mm run.
        # Tilt the raised metal towards the tail, normal to the panel.
        # Mirror the centreline only so both pieces retain outward winding.
        def fit(u, aft, h):
            d = aft - 1500
            x = side*(614 + .158*d) + u
            z = 1011 - .388*d - .000037*d*d
            return (x*.001, (aft+.36*h)*.001, (z+.933*h)*.001)
        w.verts = [fit(*p) for p in w.verts]
        w.finish(('Left' if side > 0 else 'Right')+' • '+label)

    def bezel():
        # Break up each straight leg so the weather strip and metal roll
        # both follow the crown. The underside returns into the paint.
        previous = None
        for width, depth, r, h, m in [
            (52,404,11,-6,seal), (52,404,11,1.7,seal), (50,402,10,2.6,seal),
            (48,400,9,2.6,black), (47,399,8.5,7.2,black), (45,397,7.5,8.3,satin),
            (43,395,6.5,8.3,gold), (41,393,5.5,7.2,graphite), (41,393,5.5,2,black)]:
            path = w.rect(0,1424,width,depth,r,3)
            ring = []
            for i, (x,y) in enumerate(path):
                a,b = path[i-1]
                if abs(y-b) > 100:
                    ring.extend((x,b+(y-b)*j/8,h) for j in range(1,8))
                ring.append((x,y,h))
            now = w.ring(ring)
            if previous:
                w.bridge(m, previous, now)
            previous = now
        # The black backing closes off the original body colour under the
        # openings. Narrow transverse strips keep it seated along the curve.
        for i in range(8):
            a = 1226 + i*49.5
            w.sheet(throat, [(-22,a,3.8),(22,a,3.8),(22,a+49.5,3.8),(-22,a+49.5,3.8)], (0,0,1))
        finish('Gasket and rolled surround')

    def bank(start, count):
        # An open slot below the folded rear edge of each stamped blade.
        # Lower the two end cheeks onto the backing. The rolled lip tapers
        # towards the corners, leaving a fine specular line across the top.
        for i in range(count):
            aft = start + 30*i
            previous = None
            for y,h,mat in [(-12,3,black),(-10,6,black),(-7,8.4,graphite),
                            (8,15,graphite),(10,15.2,satin),(11,14,black),(10,11.5,black)]:
                now = w.ring([(x,aft+y,3+(h-3)*weight) for x,weight in
                              [(-21,0),(-18,.86),(-15,1),(15,1),(18,.86),(21,0)]])
                if previous:
                    for j in range(1,len(now)):
                        w.face(mat if 1 < j < 5 else black,
                               [previous[j-1],previous[j],now[j],now[j-1]])
                previous = now
        finish('Folded vanes • '+str(count))

    def hardware():
        for y in (1239,1435,1611):
            w.box(graphite,0,y,5.6,43,14,4.2,3,2)
            w.box(gold,0,y-4.8,7.6,40,1.6,1)
            for x in (-13,13):
                w.rod(black,(x,y,7.4),(x,y,8.1),4.3,10)
                w.rod(satin,(x,y,8),(x,y,9.15),3.1,10)
                w.box(throat,x,y,9.2,4.5,1,.3)
        finish('Clips and slotted screws')

    def badge():
        # A small roundel below the last blade. Span the two bases of
        # the tangent plane so the circle resists the rake of the pillar.
        def point(x,y,h):
            return (x-side*.158*y,1578+y,h)

        def circle(r,h):
            return [point(r*cos(t),r*.932*sin(t),h) for t in (i*tau/24 for i in range(24))]

        w.loft(black,[circle(17.9,3.1),circle(17.9,8),circle(17.2,9)])
        w.loft(edge,[circle(16.9,8.7),circle(16.9,9.5),circle(16.3,10.2)])
        w.loft(red,[circle(14.9,10),circle(14.9,10.65)])
        # Master proportions from src/game/three/sora-emblem.ts.
        def stroke(poly):
            w.loft(ivory,[[point((x-.5)*29.8,(y-.5)*27.78,h) for x,y in poly]
                          for h in (10.55,10.97)])
        for a,b in [(.25,.332),(.417,.4995)]:
            stroke([(.194,a),(.8055,a),(.8055,b),(.194,b)])
        stroke([(.45875,.332),(.54125,.332),(.54125,.417),(.45875,.417)])
        stroke([(.4585,.4995),(.5415,.4995),(.805,.893),(.737,.937),
                (.5,.5836),(.263,.937),(.195,.893)])
        finish('SORA enamel and nickel pin')

    for side in (-1,1):
        bezel()
        bank(1266,6)
        bank(1460,4)
        hardware()
        badge()

    view.update()
    dest.mkdir(exist_ok=True, parents=True)
    # Keep the enamel and screw slots intact after vertex compression.
    from io_scene_gltf2.io.exp import meshopt
    previous = meshopt.EXP_FILTER_BITS
    try:
        meshopt.EXP_FILTER_BITS = max(previous, 18)
        bake('extractors',parts,(0,1.424,0),dest)
    finally:
        meshopt.EXP_FILTER_BITS = previous
    view.active_layer_collection = view.layer_collection
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                v = area.spaces.active
                v.overlay.show_overlays = False
                v.shading.color_type = 'MATERIAL'
                v.shading.show_cavity = True
                v.region_3d.view_location = (0,1.424,1.04)
                v.region_3d.view_rotation = Vector((.21,-.67,-1)).to_track_quat('-Z','Y')
                v.region_3d.view_distance = 1.86
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Kogane.blend'), compress=True)


if __name__ == '__main__':
    build()
