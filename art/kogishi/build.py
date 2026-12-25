"""Build the Kogishi gallery fittings from a new, empty Blender scene."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
DEST = ROOT.parents[1] / 'public/assets/models/kogishi'


def build(dest=DEST, source=ROOT/'Kogishi.blend'):
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty scene so the studio remains separate')
    scene.name = '小岸 • Nikkō and Hakone'
    scene.unit_settings.system = 'METRIC'
    view = bpy.context.view_layer
    kit = runpy.run_path(str(ROOT/'fittings.py'))
    bake = runpy.run_path(str(ROOT.parent/'bake.py'))['bake']
    dest.mkdir(parents=True,exist_ok=True)

    def collection(title):
        group = bpy.data.collections.new(title)
        scene.collection.children.link(group)
        view.active_layer_collection = view.layer_collection.children[title]
        return group

    for name,title,x,y,z in [('momijibachi','紅葉鉢',-.42,0,0),
                             ('bonbori','雪洞',.42,0,0)]:
        group = collection(title)
        kit[name]()
        view.update()
        bake(name,group,(0,0,0),dest)
        for ob in group.objects:
            ob.location = (x,y,z)

    rig = collection('Studio')
    def aim(data,pos,at):
        obj = bpy.data.objects.new(data.name,data)
        rig.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (Vector(at)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
        return obj
    for name,power,colour,pos in [('Sun',340,(1,.62,.36),(-2.8,3.5,3.7)),
                                  ('Tatami',90,(1,.47,.14),(.33,-1,1.1)),
                                  ('Sky',149,(.67,.78,1),(3.6,2.1,1.55))]:
        light = bpy.data.lights.new(name,type='AREA')
        light.energy, light.color, light.size = power, colour, 2.7
        aim(light,pos,(0,.35,1.25))
    for name,pos,focus in [('Maple',(-.92,1.73,1.41),(-.42,0,1.1)),
                           ('Shade',(.89,1.3,1.61),(.42,0,1.417)),
                           ('Gallery',(1.19,3.24,1.21),(0,0,.89))]:
        scene.camera = aim(bpy.data.cameras.new(name),pos,focus)
        scene.camera.data.lens=42
    scene.world = bpy.data.worlds.new('Gallery')
    scene.world.color=(.047,.044,.071)
    scene.render.engine='CYCLES'
    scene.cycles.samples=16
    scene.render.resolution_x, scene.render.resolution_y=1420,944
    view.active_layer_collection = view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)


if __name__ == '__main__':
    build()
