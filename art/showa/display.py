"""Evening light and rain-washed kerb, for viewing the Blender originals only."""
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Vector


def stage(scene):
    view = bpy.context.view_layer
    name = '06  夕暮れ • Display and cameras'
    stage = scene.collection.children.get(name)
    if stage is None:
        stage = bpy.data.collections.new(name)
        scene.collection.children.link(stage)
    for ob in list(stage.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    view.active_layer_collection = view.layer_collection.children[name]
    scene.render.engine = 'CYCLES'
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    scene.render.resolution_percentage = 100
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = '//evening-service.png'
    scene.world = bpy.data.worlds.get('Indigo sky') or bpy.data.worlds.new('Indigo sky')
    scene.world.color = (.048, .064, .143)
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.046,.074,.18,1)
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.film_transparent = False
    Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']
    w = Workshop('駅前')
    random = Random(1986)

    def mineral(m, scale, rough, wet):
        tree = m.node_tree
        new, link = tree.nodes.new, tree.links.new
        bsdf = tree.nodes['Principled BSDF']
        pos = new('ShaderNodeTexCoord')
        pos.location = (-990,260)
        for i, size in enumerate((scale, .88)):
            noise = new('ShaderNodeTexNoise')
            noise.location = (-750,300 - i*376)
            noise.inputs['Scale'].default_value = size
            noise.inputs['Detail'].default_value = 4.
            link(pos.outputs['Object'],noise.inputs['Vector'])
            if not i:
                bump = new('ShaderNodeBump')
                bump.location = (-464,240)
                bump.inputs['Strength'].default_value = .47
                bump.inputs['Distance'].default_value = .004
                link(noise.outputs['Fac'],bump.inputs['Height'])
                link(bump.outputs['Normal'],bsdf.inputs['Normal'])
            else:
                ramp = new('ShaderNodeValToRGB')
                ramp.location = (-515,-63)
                for element, at, value in zip(ramp.color_ramp.elements,(.38,.619),(wet,rough)):
                    element.position = at
                    element.color = (value,value,value,1)
                link(noise.outputs['Fac'],ramp.inputs[0])
                link(ramp.outputs[0],bsdf.inputs['Roughness'])
        return m

    road = mineral(w.paint('Rain on asphalt','232328',.23,.06),94,.32,.085)
    curb = mineral(w.paint('Granite nose','7f7974',.63,.04),52,.6,.26)
    pavers = [mineral(w.paint('Terrazzo',tone,.43,.08),54,.48,.17)
              for tone in ('5f5553','655d56','645650','74645a','675856')]
    pale = mineral(w.paint('Edge marking','b0a998',.28,.02),58,.41,.18)
    yellow = mineral(w.paint('Bay line','e4ac34',.36,.05),52,.51,.21)
    steel = w.paint('Drains','373436',.31,.51)
    joint = w.paint('Bitumen','16161c',.64,.1)
    w.box(road,0,6,-.236,34,18,.21)
    w.box(joint,0,-3.65,-.143,16,12,.22)
    for i in range(-15,15):
        x = i*.512
        for j in range(5):
            w.box(random.choice(pavers),x,j*.442+.126,-.023,.506,.435,.046,.009)
        w.box(curb,x,2.232,-.111,.508,.22,.232,.017)
    for i in range(-7,9):
        x = i*.987
        w.box(curb,x,2.481,-.15,.977,.248,.042,.012)
        if i%4 == 1:
            w.box(joint,x,2.478,-.126,.69,.214,.012)
            for j in range(-8,9):
                w.box(steel,x+j*.039,2.478,-.117,.024,.206,.008)
    w.box(pale,0,2.906,-.13,18,.106,.003)
    for i in range(-3,3):
        w.box(yellow,i*2,5.648,-.13,1.5,.096,.003)
    w.finish('Platform and taxi bay')

    # The two anonymous buildings frame the model in the street camera.
    # Retain a recessed alley, fascia lights and separate window reveals.
    terracotta = w.paint('Tile', '523732', .46, .09)
    wall = w.paint('Render', '53525b', .82, .05)
    bronze = w.paint('Joinery', '493b38', .31, .51)
    fascia = w.paint('Cobalt', '17355c', .32, .24)
    folded = w.paint('Shutter', '454347', .33, .61)
    lamps = [w.paint('Rooms',c,.32,.09,v) for c,v in
             [('172139',.25),('ffa65d',1.1),('e9b889',.51),('405370',.24)]]
    glass = w.paint('Window glass', '131927', .153, .53)
    for s in (-1,1):
        x = s*7.09
        w.box(terracotta if s < 0 else wall,x,-4.57,4.82,6.8,8,9.65)
        for z in (.23,3.07,6.42,9.57):
            w.box(steel,x,-.462,z,6.83,.39,.163)
        for i in range(4):
            a = x + (i-1.5)*1.612
            for z in (4.76,8.06):
                w.box(bronze,a,-.496,z,1.53,.257,2.2)
                w.box(random.choice(lamps),a,-.35,z,1.394,.035,2.01)
                for dx in (-.32,.32):
                    w.box(bronze,a+dx,-.29,z,.049,.098,2.03)
                for h in (-.941,.525):
                    w.box(steel,a,-.31,z+h,1.566,.192,.063)
                for j in range(random.randint(4,13)):
                    w.box(folded,a,-.304,z+.98-j*.096,1.4,.038,.055)
        w.box(fascia,x,-.17,2.934,6.79,.93,.28)
        for j in range(9):
            w.box(bronze,x+(j-4)*.81,-.158,2.73,.042,.842,.085)
        for j in (-1,1):
            a = x+j*1.627
            w.box(steel,a,-.474,1.41,3.108,.231,2.81)
            if j == s:
                for i in range(34):
                    w.box(folded,a,-.335,.04+i*.08,2.952,.074,.075)
            else:
                w.box(glass,a,-.309,1.34,2.927,.03,2.55)
                for dx in (-1.212,0,1.212):
                    w.box(bronze,a+dx,-.246,1.34,.065,.09,2.61)
                for h in (.28,1.16,2.21):
                    w.box(bronze,a,-.221,h,2.983,.183,.059)
                w.box(lamps[1],a,-.182,2.53,2.629,.145,.093)
        w.rod(steel,(x-s*3.24,-.18,0),(x-s*3.24,-.18,9.3),.078)
        for h in (.86,1.95,3.38,4.94,6.34):
            w.box(bronze,x-s*3.24,-.21,h,.199,.197,.057)
    for h, dx, sag in ((5.1,.22,1.1),(5.6,-.2,1.1),(6.9,.18,.9),(8.62,-.6,.55),(8.62,.6,.55)):
        w.tube(joint,[(-3.35+dx+i,1.99, h-.13-4*sag*t*(1-t))
                      for i in range(-16,17) for t in [abs(i)/32]],.019)
    w.finish('Neighbouring windows and shutters')

    # A low stand for the hatch parts, away from the kerb and the camera.
    w.box(steel,-8.13,4.91,.331,1.92,1.08,.923,.045)
    w.box(curb,-8.13,4.91,.802,1.977,1.14,.039,.045)
    for x in (-8.54,-7.72):
        w.box(joint,x,4.91,.884,.095,.147,.136)
    # Cutaway of the stamping, following the lock angle and badge surface
    # from hatch.py. This backing stays on the stand when the GLB is baked.
    sample = w.paint('Pearl white', 'd5cec3', .245, .32)
    sections = []
    for i in range(-24,25):
        u = .689*i/24
        def front(z):
            return 3.01 + 1.967 - .442*(z-.83) - .014*(u/.614)**4
        sections.append([(-8.13+u,y,.22+z) for y,z in [
            (4.66,.721), (front(.721)-.021,.721), (front(.746),.746),
            (front(.91),.91), (front(.91)-.012,.919), (4.69,.919), (4.66,.895)]])
    w.loft(sample,sections)
    w.finish('Hatch display plinth')

    def aim(ob, target):
        ob.rotation_euler = (Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()

    def place(data, position, target):
        label = data.name
        if label[-4:-3] == '.' and label[-3:].isdigit():
            label = label[:-4]
        ob = bpy.data.objects.new(label, data)
        stage.objects.link(ob)
        ob.location = position
        aim(ob, target)
        return ob

    def source(label, position, target, width, height, energy, rgb):
        light = bpy.data.lights.new(label, 'AREA')
        light.shape = 'RECTANGLE'
        light.size, light.size_y = width, height
        light.energy, light.color = energy,rgb
        place(light,position,target)

    source('Twilight',(-4,6,10),(0,1,0),8,6,720,(.43,.54,1))
    source('Clouds',(7.5,-1,9),(2,4,1),7,4,1265,(.93,.65,.47))
    source('Street windows',(2,10,3),(0,4,1),5,1,286,(.64,.785,1))
    source('Distant inn',(-7,3.65,3.2),(-1,4,.78),1.2,3.6,338,(1,.32,.115))
    source('Awning',(-.12,1.04,2.025),(0,.4,1),5.7,.19,105,(1,.56,.247))
    source('Window spill',(.4,.58,1.71),(-.45,4.6,.38),4.89,1,177,(1,.506,.204))
    source('Lamp glow',(3.19,2.05,3.39),(2.22,3.24,.04),1.17,.46,105,(1,.557,.216))
    source('Blue edge',(-6,-1,10),(-1,3,1),4,1.62,658,(.43,.68,1))
    for label, position, target, lens in [
        ('01 • Last call',(5.02,10.9,1.23),(.18,2.14,1.87),32),
        ('02 • Station cab',(6.89,8.41,.91),(.69,4.09,.75),49),
        ('03 • Coffee house',(-2.02,12.5,2.1),(0,0,3.27),32),
        ('04 • Copper and milk glass',(4.475,4.79,4.443),(3.18,2.06,3.76),50),
        ('05 • Feed lines',(-.59,6.771,7.6),(-3.261,1.99,7.21),43),
        ('06 • Hatch detail',(-7.74,7.41,1.626),(-8.13,4.91,1.07),48),
    ]:
        data = bpy.data.cameras.new(label)
        data.lens = lens
        ob = place(data,position,target)
        if label.startswith('01'):
            scene.camera = ob
    view.active_layer_collection = view.layer_collection
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
                space.shading.show_cavity = True
                space.shading.light = 'STUDIO'
                space.region_3d.view_perspective = 'CAMERA'
                space.region_3d.view_camera_zoom = 6
    view.update()
