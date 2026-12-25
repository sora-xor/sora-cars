"""小雨 • A damp taxi square. Only the cab and booth go into the GLBs."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector


def stage(scene):
    name = '03 • 駅前  Platform and cameras'
    root = scene.collection.children
    room = root.get(name)
    if not room:
        room = bpy.data.collections.new(name)
        root.link(room)
    for ob in list(room.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    view = bpy.context.view_layer
    view.active_layer_collection = view.layer_collection.children[name]
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 56
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.resolution_percentage = 100
    scene.render.resolution_x, scene.render.resolution_y = 1920,1080
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = '//station.png'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.world = bpy.data.worlds.get('Yumoto') or bpy.data.worlds.new('Yumoto')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.042,.056,.121,1)
    w = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']('Platform')
    stone = w.paint('Wet stone','55555d',.29,.05)
    asphalt = w.paint('Tar','272935',.16,.089)
    ivory = w.paint('Paint','dfc990',.32,.08)
    navy = w.paint('Mono-pitch canopy','192437',.38,.31)
    rail = w.paint('Rail','88867e',.32,.47)
    sienna = w.paint('Bench','874729',.49,.08)
    oak = w.paint('Oak','533429',.39,.15)
    mask = w.paint('Blue steel','26333e',.3,.43)
    neon = w.paint('Fluorescent','cff3ff',.21,.04,4)
    dusk = w.paint('Shoji','d66028',.47,.02,1.12)
    light = w.paint('Glass','f99149',.47,.03,2.48)
    # Couple texture breakup to roughness at two physical scales.
    tree = asphalt.node_tree
    surface = tree.nodes['Principled BSDF']
    def node(kind,x,y):
        n = tree.nodes.new('ShaderNode'+kind)
        n.location = (x,y)
        return n
    link = tree.links.new
    xyz = node('TexCoord',-1080,160)
    for scale,y in ((2.25,-60),(93,325)):
        n = node('TexNoise',-836,y)
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = 6
        link(xyz.outputs['Object'], n.inputs['Vector'])
        if scale < 4:
            ramp = node('ValToRGB',-465,y)
            for elt,t,v in zip(ramp.color_ramp.elements,(.36,.61),(.045,.48)):
                elt.position = t
                elt.color = (v,v,v,1)
            link(n.outputs['Fac'],ramp.inputs[0])
            link(ramp.outputs[0],surface.inputs['Roughness'])
        else:
            bump = node('Bump',-459,y)
            bump.inputs['Distance'].default_value = .007
            bump.inputs['Strength'].default_value = .44
            link(n.outputs['Fac'],bump.inputs['Height'])
            link(bump.outputs[0],surface.inputs['Normal'])
    w.box(asphalt,0,-4,-.09,38,25,.178)
    w.box(stone,0,2.6,.039,28,4.73,.192)
    # The short end of the island leaves room for the rear overhang.
    for x in range(-11,12):
        w.box(stone,x,.2,.071,.985,.212,.128,.012)
    for y in (-5.24,-4.67):
        w.box(ivory,.3,y,.001,5.1,.096,.002)
    for j in (-2.88,2.88):
        w.box(ivory,j,-2.26,.001,.115,3.48,.002)
    w.finish('Bay lines, granite kerb and wet bitumen')

    for j in range(-4,5):
        x = .5+2.83*j
        w.box(mask,x,3.23,1.74,.182,.206,3.37,.03)
        w.box(rail,x,3.23,.31,.204,.22,.35,.016)
        w.bar(mask,(x,3.23,2.21),(x,.476,3.051),.103,.142)
        w.box(navy,x,2.18,3.076,.196,4.68,.184)
        w.box(mask,x+1.42,.53,2.966,2.28,.145,.126)
        for u in (.48,.578):
            w.rod(neon,(x+.372,u,2.887),(x+2.458,u,2.887),.022,10)
        for y in (1.083,1.197):
            w.rod(rail,(x,y,3.12),(x+2.83,y,3.12),.022)
    w.box(navy,0,2.16,3.249,30,4.67,.143)
    w.box(mask,0,-.139,3.126,30,.091,.43)
    for z in (2.953,3.276):
        w.box(rail,0,-.192,z,30,.049,.037)
    for x in (-2.24,.68,4.856):
        for u in (-.834,.834):
            w.box(mask,x+u,2.45,.336,.094,.541,.389)
            w.bar(mask,(x+u,2.58,.44),(x+u,2.77,1.048),.066,.075)
        for i in range(5):
            w.box(sienna,x,2.171+.116*i,.575,2.15,.102,.061,.024)
        for i in range(3):
            w.box(sienna,x,2.589+i*.043,.68+i*.144,2.161,.053,.124,.015)
    w.finish('Platform, fluorescent strips and benches')

    w.box(navy,0,4.45,2,30,.37,4)
    for i in range(-15,16):
        x=.91*i
        w.box(oak,x,4.08,1.55,.074,.428,3.1)
        if i%7 in (0,1,2,3):
            w.box(dusk if i%3 else light,x+.455,4.18,1.56,.841,.059,1.87)
            for j in range(6):
                w.box(oak,x+.455,4.133,.712+.308*j,.847,.034,.026)
            for j in range(1,4):
                w.box(oak,x+.218*j,4.127,1.571,.02,.044,1.88)
        else:
            for j in range(8):
                w.box(mask,x+.103+.101*j,4.194,1.54,.059,.142,2.71)
    w.finish('Ticket office')

    def pose(data, pos, target):
        ob = bpy.data.objects.new(data.name, data)
        room.objects.link(ob)
        ob.location = pos
        ob.rotation_euler = (Vector(target) - ob.location).to_track_quat('-Z','Y').to_euler()
        return ob
    for i,(loc,aim,col,power,dim) in enumerate((
        ((-3.4,-3.56,4.88),(0,-1,1),(.64,.74,1),360,(3.8,2.21)),
        ((4.66,-3.42,3.58),(0,-.44,.9),(1,.52,.224),433,(2.02,1.23)),
        ((-.3,.07,2.78),(0,-1.65,0),(.66,.84,1),129,(4.1,.21)),
        ((2.48,1.02,2.206),(2.32,.91,1.11),(.66,.97,1),12,(.43,.34)),
        ((-3.21,3.74,1.65),(-1,-1,1),(1,.26,.08),176,(2.76,1.86)),
        ((-4.68,-.11,1.93),(0,-1.2,.86),(1,.37,.16),168,(1,3.24)),
        ((.74,-7.83,1.08),(0,-1.8,1),(.61,.71,.94),91,(3.2,.62)),
    )):
        data = bpy.data.lights.new('灯 %d'%i,'AREA')
        data.shape='RECTANGLE'
        data.size,data.size_y=dim
        data.color,data.energy=col,power
        pose(data,loc,aim)
    for title,pos,target,focal in (
        ('03 • Cab trim',(2.22,-5.27,1.074),(.161,-3.82,.804),54),
        ('02 • Telephone',(3.66,-1.989,1.534),(2.38,.981,1.48),43),
        ('01 • Late train',(6.41,-9.24,1.32),(.46,-1.01,1.089),43)):
        data=bpy.data.cameras.new(title)
        data.lens=focal
        scene.camera=pose(data,pos,target)
    view.active_layer_collection = view.layer_collection
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.region_3d.view_perspective = 'CAMERA'
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
