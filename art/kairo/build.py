"""Kairō veranda and eave details for the hot spring streets."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
DEST = ROOT.parents[1] / 'public/assets/models/kairo'


def build(dest=DEST, source=ROOT/'Kairo.blend'):
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Open a fresh empty Blender scene')
    scene.name = '廻廊 • 1986'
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

    for name,title,x,h in [('kouran','高欄',-1.19,3.33),('nokigawara','軒瓦',-1.19,2.84),
                           ('himaku','日幕',-1.19,2.42),('ishidoro','石灯籠',.83,0)]:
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
    for name,pos,focus in [('Porch',(-1.63,4.1,1.57),(.816,0,1.7)),
                           ('Gallery',(.11,3.08,2.72),(-1.19,0,3.37)),
                           ('Street',(-3.92,6.74,1.69),(-.49,0,2.724))]:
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
