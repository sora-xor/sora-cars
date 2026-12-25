"""Night-shift workshop for inspecting the bakes. No studio pieces are shipped."""
from pathlib import Path
from math import pi
import runpy

import bpy
from mathutils import Vector


def stage(scene):
    name = '04  工房 • Display fixtures'
    root = scene.collection.children
    room = root.get(name)
    if not room:
        room = bpy.data.collections.new(name)
        root.link(room)
    for obj in list(room.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    view = bpy.context.view_layer
    view.active_layer_collection = view.layer_collection.children[name]
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.render.resolution_percentage = 100
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = '//after-rain.png'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.world = bpy.data.worlds.get('Yumoto') or bpy.data.worlds.new('Yumoto')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.033,.042,.081,1)

    # The bumper faces down +Y in car space. Turn the complete display to
    # face +X without changing the position or shape of any individual part.
    mount = bpy.data.objects.new('Display jig • local car origin', None)
    room.objects.link(mount)
    mount.rotation_euler.z = -pi/2
    mount.location = (-.15,2.035,1.75)
    for obj in root['03  車体 • Lower rear panel'].objects:
        obj.parent = mount

    kit = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))
    w = kit['Workshop']('工房')
    steel = w.paint('Blue steel','384351',.32,.51)
    wood = w.paint('Wood','5a372a',.56,.07)
    rail = w.paint('Copper','a86d44',.28,.63)
    black = w.paint('Rubber','191922',.79,.03)
    brass = w.paint('Brass','c29957',.34,.61)
    floor = w.paint('Wet concrete','42424b',.27,.09)
    ochre = w.paint('Yellow paint','a87224',.36,.16)
    wall = w.paint('Siding','38383e',.46,.29)
    lamp = w.paint('Old glass','ffb36b',.47,.02,3.6)
    stripe = w.paint('Fluorescent','abddff',.27,.05,4.8)
    # A few broad patches are still wet. Narrow grain catches the sign light.
    tree = floor.node_tree
    def tex(kind, x, y):
        node = tree.nodes.new('ShaderNode' + kind)
        node.location = x,y
        return node
    link = tree.links.new
    port = tree.nodes['Principled BSDF'].inputs
    position = tex('TexCoord',-1010,210)
    for scale,z in ((95,300),(1.7,-100)):
        n = tex('TexNoise',-755,z)
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = 5
        link(position.outputs['Object'],n.inputs['Vector'])
        if scale > 10:
            bump = tex('Bump',-464,z)
            bump.inputs['Strength'].default_value = .34
            bump.inputs['Distance'].default_value = .006
            link(n.outputs['Fac'],bump.inputs['Height'])
            link(bump.outputs['Normal'],port['Normal'])
        else:
            ramp = tex('ValToRGB',-444,z)
            for stop,p,v in zip(ramp.color_ramp.elements,(.38,.62),(.085,.51)):
                stop.position = p
                stop.color = (v,v,v,1)
            link(n.outputs['Fac'],ramp.inputs[0])
            link(ramp.outputs[0],port['Roughness'])
    w.box(floor,1,2,-.43,16,20,.12)
    for x in (2.73,2.91):
        w.box(ochre,x,2,-.369,.061,19,.004)
    w.box(steel,-1.11,2,2.02,.12,20,4.84)
    for i in range(107):
        y = -5.9+i*.15
        w.box(wall,-1.032,y,2,.047,.144,4.68)
        w.box(steel,-.994,y,2,.034,.029,4.68)
    for y in (-2.27,2.22,5.98):
        w.box(wood,-.81,y,2.034,.36,.216,4.8)
        w.box(black,-.81,y,-.115,.39,.246,.51)
        for h in (.14,3.48):
            w.box(steel,-.81,y,h,.398,.263,.108)
    for z in (.02,3.81):
        w.box(steel,-.833,2,z,.122,17,.195)
    w.box(steel,0,2.192,1.849,.334,.156,4.43,.024)
    for z in (0,1.32,3.16):
        w.box(steel,-.41,2.19,z,.86,.152,.16)
    for z in (3.44,3.55):
        w.rod(rail,(-.678,-6,z),(-.678,9,z),.024,12)
    for y in (-2,2.06,5.76):
        for z in (3.44,3.55):
            w.rod(brass,(-.678,y-.033,z),(-.678,y+.033,z),.034,12)
    for y in (-1.14,1.14):
        for x in (-.24,.24):
            w.box(steel,x,y,-.338,.21,.218,.063,.018)
    for y in (-2.36,6.02):
        for i in range(5):
            w.box(lamp,-.71,y,.92+i*.39,.069,.24,.355)
        w.box(rail,-.618,y,1.64,.036,.032,1.973)
    for y in (0,4.36):
        w.box(steel,-.55,y,3.69,.26,2.25,.117)
        w.rod(stripe,(-.416,y-1.01,3.678),(-.416,y+1.01,3.678),.031,12)
    w.finish('Corrugated shutters, conduit and lights')

    for y in (1.599,2.471):
        for s in (-1,1):
            w.bar(steel,(1.76+s*.267,y,-.34),(1.76-s*.089,y,.707),.042)
            w.box(black,1.76+s*.267,y,-.334,.126,.068,.073)
        w.box(black,1.765,y,.742,.34,.082,.085)
        w.rod(brass,(1.745,y-.041,.46),(1.745,y+.041,.46),.036,8)
    w.box(steel,1.78,2.035,.042,.055,.93,.055)
    w.finish('Padded scissor stand')

    def pose(data, loc, target):
        ob = bpy.data.objects.new(data.name, data)
        room.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
        return ob

    for i,(pos,target,colour,energy,width,height) in enumerate((
        ((3.1,-2.15,4.13),(0,1,1),(.6,.73,1),265,3.6,1.55),
        ((2.3,5.95,2.2),(0,3,1),(1,.47,.23),195,1.9,2.8),
        ((-.37,.04,3.65),(.83,0,1),(.49,.71,1),82,2.0,.18),
        ((-.37,4.24,3.65),(.63,4.4,1),(.49,.71,1),82,2.0,.18),
        ((2.54,2.07,2.36),(1.78,2.05,.76),(.92,.86,.79),56,2.7,.26),
    )):
        light = bpy.data.lights.new('Strip %d' % i,'AREA')
        light.shape, light.size, light.size_y = 'RECTANGLE',width,height
        light.color, light.energy = colour,energy
        pose(light,pos,target)

    for title,location,target,focal in (
        ('04 • Valance',(4.47,3.36,1.45),(1.84,2,.829),55),
        ('03 • Ryokan',(3.46,5.86,1.61),(0,4.7,1.41),23),
        ('02 • Onsen',(4.9,-1.56,1.81),(0,0,2.214),41),
        ('01 • Sign workshop',(10.52,3.59,2.06),(0,1.86,1.484),47)):
        data = bpy.data.cameras.new(title)
        data.lens = focal
        scene.camera = pose(data,location,target)
    view.active_layer_collection = view.layer_collection
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.region_3d.view_perspective = 'CAMERA'
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
