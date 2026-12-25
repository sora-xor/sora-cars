"""Hashira gable, tiled eave and sliding screens for the mountain streets."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
DEST = ROOT.parents[1] / 'public/assets/models/hashira'


def build(dest=DEST, source=ROOT/'Hashira.blend'):
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Open a fresh empty Blender scene')
    scene.name = '柱 • 1986'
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

    for name,title,h in [('hafu','破風',2.59),('hisashi','庇',2.29),('tsumado','妻窓',0)]:
        group = collection(title)
        kit[name]()
        view.update()
        bake(name,group,(0,0,0),dest)
        for ob in group.objects:
            ob.location.z += h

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
    for name,pos,focus in [('Sash',(-1.32,3.68,.88),(0,0,1.21)),
                           ('Gable',(1.66,8.32,2.87),(0,0,3.71)),
                           ('Square',(-3.18,10.87,1.54),(0,0,2.66))]:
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
