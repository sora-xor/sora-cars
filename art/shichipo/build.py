"""Shichipo • die-cast SORA club pins. Blender 5.3. Millimetres, face towards -Y."""
from math import cos, sin, tau
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/shichipo'
Workshop = runpy.run_path(str(HERE.parent / 'roads/coachworks.py'))['Workshop']
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']


def build():
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Start in an empty Blender scene')
    scene.name = '七宝 • Shichipo'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    w = Workshop('七宝')
    gasket = w.paint('Neoprene seal', '18151b', .74, .03)
    black = w.paint('Blackened brass', '39343a', .45, .61)
    nickel = w.paint('Satin nickel', 'aca49a', .31, .76)
    chrome = w.paint('Bright edge', 'efe9d9', .18, .89)
    gilt = w.paint('Warm strike', 'c29c62', .32, .73)
    red = w.paint('Red vitreous enamel', 'c8312b', .23, .12)
    milk = w.paint('Ivory enamel', 'f5efdf', .24, .10)
    cast = bpy.data.collections.new('01 • Die castings')
    art = bpy.data.collections.new('02 • Enamel faces • studio only')
    scene.collection.children.link(cast)
    scene.collection.children.link(art)

    def finish(label, group=cast):
        w.finish(label)
        ob = bpy.context.collection.objects[-1]
        bpy.context.collection.objects.unlink(ob)
        group.objects.link(ob)
        return ob

    for x, r, n, label in [(-52, 46.5, 52, 'Hatch'), (52, 27., 40, 'Grille')]:
        def point(u, v, relief):
            return ((x+u)*.001, -relief*.001, v*.001)

        def circle(radius, depth):
            return [point(radius*cos(t),radius*sin(t),depth) for t in (i*tau/n for i in range(n))]

        def turning(profile):
            prev = None
            for radius, depth, mat in profile:
                now = w.ring(circle(radius, depth))
                if prev is not None:
                    w.bridge(mat, prev, now)
                prev = now

        # The projected hatch face sits 0.9–3.5 mm behind the tangent
        # plane. A recessed inner wall closes the gap all the way round.
        back = -5.0 if x < 0 else -3.3
        turning([(r+.4,back,gasket),(r+2.2,back,gasket),(r+2.5,-.6,gasket),
                 (r+2.3,-.13,black),(r+.4,-.13,gasket),(r+.4,back,gasket)])
        finish(label+' • Rolled gasket')
        turning([(r+1.5,-.5,black),(r+1.5,.84,nickel),(r+1.18,1.24,chrome),
                 (r+.87,1.37,nickel),(r+.67,1.12,black),(r+.24,1.12,black),
                 (r-.08,1.59,gilt),(r-1.21,1.66,chrome),(r-1.79,1.42,nickel),
                 (r-2.05,.89,gilt),(r-2.05,back,black),(r+1.5,-.5,black)])
        finish(label+' • Recessed double lip')

        if x > 0:
            # The grille artwork spans a slot about 16 mm proud of the
            # two horizontal slats. A shallow stamping and two folded
            # clips seat it on those slats. Keep metal behind the print.
            w.loft(black,[circle(r-.6,-5),circle(r+.7,-4.3),circle(r+.7,-2.6),
                          circle(r-1,-1.1)])
            finish(label+' • Pressed carrier')
            for h in (-16,16):
                w.box(nickel,.052,.0105,h*.001,.023,.013,.002,.0008)
                w.box(black,.052,.0167,h*.001,.028,.003,.007,.0012)
                for u in (-8,8):
                    w.rod(nickel, point(u,h,-18),point(u,h,-20),.0024,8)
                    w.rod(black, point(u,h,-19.8),point(u,h,-20.5),.0013,6)
                finish(label+' • Spring clip %+.0f' % h)

        # The client supplies the exact mark and colour through its own
        # decal draw. These faces are editable in Blender and excluded
        # from the GLB. UV proportions follow src/game/three/sora-emblem.
        depth = -1.65 if x < 0 else 0
        radius = r*.915
        w.loft(red,[circle(r-1.98,depth-.75),circle(r-1.98,depth)])
        finish(label+' • Fired red field',art)
        def stroke(poly):
            w.loft(milk,[[point((u-.5)*2*radius,(.5-v)*2*radius,d)
                            for u,v in poly[::-1]] for d in (depth-.04,depth+.12)])
        for a,b in [(.25,.332),(.417,.4995)]:
            stroke([(.194,a),(.8055,a),(.8055,b),(.194,b)])
        stroke([(.45875,.332),(.54125,.332),(.54125,.417),(.45875,.417)])
        stroke([(.4585,.4995),(.5415,.4995),(.805,.893),(.737,.937),
                (.5,.5836),(.263,.937),(.195,.893)])
        finish(label+' • SORA inlay',art)

    bpy.context.view_layer.update()
    DEST.mkdir(parents=True,exist_ok=True)
    # Preserve the tiny clearance between the rolled inner edge and
    # the printed disc at the grille end of the sheet.
    from io_scene_gltf2.io.exp import meshopt
    bits = meshopt.EXP_FILTER_BITS
    try:
        meshopt.EXP_FILTER_BITS = max(bits, 17)
        bake('badge', cast, (0,0,0), DEST)
    finally:
        meshopt.EXP_FILTER_BITS = bits
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.clip_start=.0001
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.overlay.show_overlays=False
            view=space.region_3d
            view.view_rotation=Vector((-.18,1,-.21)).to_track_quat('-Z','Y')
            view.view_perspective='ORTHO'
            view.view_location=(-.01,0,0)
            view.view_distance=.175
    temp=HERE/'.Shichipo.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(temp),compress=True,copy=True)
    temp.replace(HERE/'Shichipo.blend')
    print('Shichipo',len(cast.objects),'mounts and',len(art.objects),'display parts')


if __name__=='__main__':
    build()
