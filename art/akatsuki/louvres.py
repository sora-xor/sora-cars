"""Kakeru engine lid hardware. Run in an empty Blender scene with Node on PATH."""
from pathlib import Path
import json
import runpy
import subprocess

import bpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
Workshop = runpy.run_path(str(HERE.parent / 'roads/coachworks.py'))['Workshop']


def assembly():
    w = Workshop('Kakeru')
    rubber = w.paint('Sealing bead', '191c20', .69, .03)
    frame = w.paint('Satin anodised alloy', '505355', .38, .68)
    rolled = w.paint('Worn edges', '93948c', .29, .79)
    shadow = w.paint('Intake throat', '101419', .8, .16)
    zinc = w.paint('Passivated steel', 'bdb4a2', .32, .8)
    screen = w.paint('Insect screen', '414649', .61, .38)

    # The two sets of body-colour pressings are part of the game's lid.
    # Span their original six stations so both edges follow the same crown.
    def cross(m, x, y, half, section, cuts=5):
        w.loft(m, [[(x + half*(2*i/cuts-1), y+u, h) for u,h in section]
                   for i in range(cuts+1)])

    def screw(x, y, height):
        w.rod(rubber, (x,y,height-.002), (x,y,height+.001), .008, 10)
        w.rod(zinc, (x,y,height+.001), (x,y,height+.003), .0059, 8)
        w.bar(shadow, (x-.003,y-.002,height+.0032), (x+.003,y+.002,height+.0032), .0017, .0005)

    for side, label in ((-1,'運転席'), (1,'助手席')):
        x, y0 = side*.288, 1.1585
        # Recessed screen, sandwiched between the painted ribs and the lid.
        cross(shadow, x, y0, .242, [(-.211,-.006),(.211,-.006),(.211,.003),(-.211,.003)])
        for end in (-1,1):
            a = x+end*.241
            w.box(rubber, a,y0,0, .032,.446,.014, .012,3)
            w.box(frame, a,y0,.007, .024,.439,.009, .009,3)
            w.box(rolled, a+end*.0085,y0,.011, .002,.415,.002)
            for t in (-1,1):
                screw(a, y0+t*.205, .0115)
            cross(frame, x,y0+end*.211,.233,
                  [(-.009,0),(.009,0),(.008,.007),(.004,.011),(-.004,.011),(-.008,.007)])
        w.finish(label + ' • carriers and grommets')
        for i in range(6):
            y = .986+i*.069
            # Fold wraps over just the trailing 5 mm of each painted fin.
            cross(frame, x,y,.232, [(.009,.013),(.018,.005),(.022,.005),
                                      (.021,.014),(.016,.019),(.009,.018)])
            cross(rolled, x,y,.23, [(.013,.018),(.017,.018),(.017,.0194),(.013,.0194)])
            for offset in (.029,.037):
                cross(screen,x,y+offset,.23,[(-.001,.002),(.001,.002),(.001,.005),(-.001,.005)])
        for j in range(-9,10):
            w.box(screen,x+j*.023,.986+.194,.005,.0018,.365,.002)
        for j in (-1,1):
            w.box(frame,x+j*.091,y0,.012,.006,.393,.016,.002)
        w.finish(label + ' • rolled lips and gauze')

    # Quarter-turn lock behind the vents.
    w.box(rubber,0,1.451,.002,.102,.055,.011,.022,4)
    w.box(frame,0,1.451,.007,.098,.05,.008,.021,4)
    w.rod(rolled,(0,1.451,.011),(0,1.451,.014),.017,16)
    w.rod(zinc,(0,1.451,.014),(0,1.451,.018),.013,16)
    w.box(shadow,0,1.451,.018,.019,.004,.001,.001)
    for s in (-1,1):
        screw(.035*s,1.451,.011)
    w.finish('Engine lid • cam lock')


def build():
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty Blender scene')
    scene.name = '翔 • Engine lid'
    scene.unit_settings.system = 'METRIC'
    col = bpy.data.collections.new('Kakeru • 1986')
    scene.collection.children.link(col)
    view = bpy.context.view_layer
    view.active_layer_collection = view.layer_collection.children[col.name]
    assembly()
    vertices = [v for obj in col.objects for v in obj.data.vertices]
    heights = json.loads(subprocess.check_output(
        ['node', '--import', 'tsx', str(HERE/'lid.mjs')], cwd=ROOT,
        input=json.dumps([tuple(v.co) for v in vertices]), text=True))
    for v, height in zip(vertices, heights, strict=True):
        v.co.z = height
    for obj in col.objects:
        obj.data.update()
    view.update()
    dest = ROOT / 'public/assets/models/akatsuki'
    dest.mkdir(parents=True, exist_ok=True)
    bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
    bake('louvres', col, (0, 1.2, 0), dest)
    view.active_layer_collection = view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Kakeru.blend'), compress=True)


if __name__ == '__main__':
    build()
