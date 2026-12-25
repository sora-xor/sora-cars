"""Review the soda cabinet and the cabs under the same platform lights."""
import bpy
from pathlib import Path
from math import pi
from mathutils import Vector

HERE = Path(__file__).resolve().parent


def stage(scene):
    # Bring a copy of the platform into this file. Nothing is linked back
    # to the original and none of the station goes into the soda GLB.
    root = scene.collection.children
    if not root.get('03 • 駅前  Platform and cameras'):
        with bpy.data.libraries.load(str(HERE.parent/'yakou/Night shift.blend')) as (src, dst):
            dst.collections = [n for n in src.collections if n.startswith(('01 •','02 •','03 •'))]
        for group in dst.collections:
            root.link(group)
    room = root['03 • 駅前  Platform and cameras']
    for o in root['01 • ラムネ'].objects:
        o.location = 1.404,1.574,.135
        o.rotation_euler.z = pi
    # The two smaller benches sit behind the phone and vending machine.
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 56
    scene.cycles.max_bounces = 6
    scene.cycles.use_denoising = True
    scene.render.resolution_percentage = 100
    scene.render.resolution_x,scene.render.resolution_y = 1920,1080
    scene.render.filepath = '//ramune.png'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.world = bpy.data.worlds.get('Soda stand') or bpy.data.worlds.new('Soda stand')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.042,.056,.121,1)
    fill = bpy.data.lights.new('Tube return', 'AREA')
    fill.energy,fill.color,fill.size = 11,(.74,.84,1),.61
    fixture = bpy.data.objects.new('Canopy strip',fill)
    room.objects.link(fixture)
    fixture.location = 1.29,.589,2.364
    for name,pos,focus,lens in (
        ('05 • Sample shelf',(1.038,-.49,1.67),(1.386,.872,1.416),52),
        ('04 • Soda stand',(2.904,-2.546,1.318),(1.764,1.073,1.232),31)):
        data = bpy.data.cameras.new(name)
        data.lens = lens
        ob = bpy.data.objects.new(name,data)
        room.objects.link(ob)
        ob.location = pos
        ob.rotation_euler = (Vector(focus)-ob.location).to_track_quat('-Z','Y').to_euler()
        scene.camera = ob
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.region_3d.view_perspective = 'CAMERA'
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
