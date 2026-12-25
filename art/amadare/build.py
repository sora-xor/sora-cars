"""Build the Amadare gallery details from a new, empty Blender scene."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
DEST = ROOT.parents[1] / 'public/assets/models/amadare'


def build(dest=DEST, source=ROOT/'Amadare.blend'):
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty scene so the studio remains separate')
    scene.name = '雨垂 • Nikkō and Hakone'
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

    for name,title,x,y,z in [('amadoi','雨樋',0,.65,3.004),
                             ('shusui','集水器',1.048,.65,3.004),
                             ('misu','御簾',-.214,.456,2.836),
                             ('hanaakari','花灯',-.001,.601,1.564)]:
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
    for name,pos,focus in [('Blind',(-1.12,3.31,2.63),(-.107,.55,2.368)),
                           ('Lamp',(-.469,1.864,1.095),(.012,.601,1.147)),
                           ('Spout',(2.553,3.251,2.746),(.81,.683,1.951)),
                           ('Street',(2.52,4.869,1.047),(.02,.481,1.781))]:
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
