"""Build a pair of removable Japanese street elevations in a fresh Blender scene."""
from pathlib import Path
import runpy
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
DEST = ROOT.parents[1] / 'public/assets/models/komorebi'


def build():
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Open an empty Blender scene first')
    scene.name = '木漏れ日 • 1986'
    scene.unit_settings.system = 'METRIC'
    view = bpy.context.view_layer
    kit = runpy.run_path(str(ROOT / 'joinery.py'))
    bake = runpy.run_path(str(ROOT.parent / 'bake.py'))['bake']
    DEST.mkdir(parents=True, exist_ok=True)
    def collection(title):
        group = bpy.data.collections.new(title)
        scene.collection.children.link(group)
        view.active_layer_collection = view.layer_collection.children[title]
        return group

    for name, label, part, x in [('degoshi','01 • 町家の出格子','shop',1.35),('ranma','02 • 旅館の欄間','gallery',-1.30)]:
        group = collection(label)
        kit[part]()
        view.update()
        bake(name,group,(0,0,0),DEST)
        for ob in group.objects:
            ob.location.x = x
            if name == 'ranma':
                ob.location.z = .39
    rig = collection('03 • Studio')
    def point(data, pos, target):
        ob = bpy.data.objects.new(data.name, data)
        rig.objects.link(ob)
        ob.location = pos
        ob.rotation_euler = (Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
        return ob
    for pos, watts, colour in [((1.65,3.2,4),460,(1,.76,.51)),((-2.1,-1,2),210,(1,.6,.32)),((-3,2,2),255,(.65,.81,1))]:
        lamp = bpy.data.lights.new('Kyoto silk',type='AREA')
        lamp.energy, lamp.size, lamp.color = watts, 2.2, colour
        point(lamp,pos,(0,0,.94))
    for name, pos, aim in [('Joinery',(-.93,3.91,.64),(-1.27,0,1.1)),('Alcove',(2.95,3.02,1.15),(1.35,.25,.89)),('Street',(.9,6.96,.61),(.01,.15,.87))]:
        scene.camera = point(bpy.data.cameras.new(name),pos,aim)
        scene.camera.data.lens = 46
    scene.world = bpy.data.worlds.new('Dawn')
    scene.world.color = (.092,.084,.087)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 10
    scene.render.resolution_x,scene.render.resolution_y = 1600,900
    view.active_layer_collection = view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Komorebi.blend'),compress=True)


if __name__ == '__main__':
    build()
