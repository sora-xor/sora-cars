"""Kumiko gatehouse and display assemblies for the hot spring streets."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
DEST = ROOT.parents[1] / 'public/assets/models/kumiko'


def build(dest=DEST, source=ROOT/'Kumiko.blend'):
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Open a fresh empty Blender scene')
    scene.name = '組子 • 1986'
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

    for name,title,x,h in [('yakuimon','薬医門',-1.242,0),('itabei','板塀',.767,0),
                           ('shoin','書院',-1.242,3.57),('chatansu','茶箪笥',1.527,3.991)]:
        group = collection(title)
        kit[name]()
        view.update()
        bake(name,group,(0,0,0),dest)
        for ob in group.objects:
            ob.location.z += h
            ob.location.x += x

    rig = collection('Studio')
    def aim(data,pos,at):
        obj = bpy.data.objects.new(data.name,data)
        rig.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (Vector(at)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
        return obj
    for name,power,colour,pos in [('Dawn',570,(1,.71,.43),(-3.6,2.6,6.4)),
                                 ('Room',380,(1,.41,.18),(.23,-1.8,1.4)),
                                 ('Sky',250,(.68,.81,1),(3.2,4.4,2.3))]:
        lamp = bpy.data.lights.new(name,type='AREA')
        lamp.energy, lamp.color, lamp.size = power, colour, 3.2
        aim(lamp,pos,(0,0,2.44))
    for name,pos,focus in [('Gate',(-2.79,5.7,1.5),(-.56,0,1.47)),
                           ('Display',(2.48,4.28,4.29),(1.53,0,4.91)),
                           ('Street',(-2.34,11.82,2.6),(0,0,2.929))]:
        scene.camera = aim(bpy.data.cameras.new(name),pos,focus)
        scene.camera.data.lens=40
    scene.world = bpy.data.worlds.new('Daybreak')
    scene.world.color=(.099,.091,.112)
    scene.render.engine='CYCLES'
    scene.cycles.samples=16
    scene.render.resolution_x, scene.render.resolution_y=1600,1000
    view.active_layer_collection = view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)


if __name__ == '__main__':
    build()
