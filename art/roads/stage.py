"""Street display, lighting and camera bookmarks for the Wayside source scene."""
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Vector


def stage(scene):
    group = scene.collection.children.get('Studio')
    if group is None:
        group = bpy.data.collections.new('Studio')
        scene.collection.children.link(group)
    else:
        for ob in list(group.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
    view = bpy.context.view_layer
    view.active_layer_collection = view.layer_collection.children[group.name]
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 2100
    scene.render.resolution_y = 1180
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .27
    scene.world = bpy.data.worlds.new('Wayside • Last light')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.166, .226, .366, 1)

    kit = runpy.run_path(str(Path(__file__).with_name('machiya.py')),
                         init_globals={'CART_KIT': True, 'PREFIX': 'Studio / '})
    surface, assembly = kit['finish'], kit['Assembly']
    rng = Random(511)

    def mineral(name, tint, roughness, scale, strength=.23):
        mat = surface(name,tint,roughness)
        tree = mat.node_tree
        nodes, link = tree.nodes, tree.links.new
        coords = nodes.new('ShaderNodeTexCoord')
        coords.location = -841, -221
        noise = nodes.new('ShaderNodeTexNoise')
        noise.location = -611, -221
        noise.inputs['Scale'].default_value = scale
        noise.inputs['Detail'].default_value = 3
        bump = nodes.new('ShaderNodeBump')
        bump.location = -284, -221
        bump.inputs['Strength'].default_value = strength
        bump.inputs['Distance'].default_value = .018
        link(coords.outputs['Object'],noise.inputs['Vector'])
        link(noise.outputs['Fac'],bump.inputs['Height'])
        link(bump.outputs['Normal'],nodes['Principled BSDF'].inputs['Normal'])
        return mat

    ground = surface('Background','1b2836',.78)
    plinth = surface('Lacquered cedar','141f2c',.39)
    trim = surface('Beaten copper','cd8e4d',.32,.55)
    paving = [mineral('Flagstone '+str(i), colour,.528,8) for i,colour in
              enumerate(('77767a','817e78','7e7973','7b7976','7c7673','727272'))]
    concrete = mineral('Kerb','95968f',.56,15)
    ballast = mineral('Raked gravel','817768',.783,28,.47)
    asphalt = mineral('Asphalt','374350',.405,14,.426)
    white = surface('Faded white','e1d9be',.423)
    yellow = surface('School yellow','efa72f',.407)
    black = surface('Flushed joints','343439',.62)
    metal = surface('Bollards','354450',.326,.36)
    shade = surface('Lantern cap','42372f',.427,.35)
    glow = surface('Path lights','ffb360',.52,0,3.24)

    base = assembly('01 · Display block')
    base.box(ground,0,0,-1.217,350,350,.23)
    base.box(plinth,-.5,1.75,-.632,45.9,25.4,.946)
    base.box(trim,-.5,1.75,-.753,45.958,25.462,.034)
    base.box(black,-.5,-2.097,-.144,45.864,17.648,.218)
    base.box(asphalt,-.5,10.538,-.205,45.88,7.799,.13)
    base.box(ballast,-15.445,-2.162,-.046,15.969,17.41,.064)
    base.build()
    m = bpy.context.collection.objects[-1].modifiers.new('Soft outer edges','BEVEL')
    m.width = .052
    m.segments = 2

    # Large flags over the commercial side. A single path continues along the
    # edge of the gravel garden, turning in at each of the timber pavilions.
    paving_set = assembly('02 · Slab joints and stone walks')
    box = paving_set.box
    for i in range(19):
        for j in range(7):
            box(rng.choice(paving),-6.681+i*1.546,-.235+j*1.018,-.026,1.53,1.002,.052)
        for j in range(5):
            box(rng.choice(paving),-6.681+i*1.546,-1.739-j*2.012,-.026,1.53,1.998,.052)
    for i in range(16):
        for j in range(2):
            box(rng.choice(paving),-7.955-.996*i,4.896+j*.956,-.028,.973,.935,.056)
    for x in (-11.17,-18.08):
        for j in range(6):
            box(rng.choice(paving),x,.215+.713*j,-.019,1.741,.668,.038)
    # Thin stone skirting at the border of the gravel.
    for i in range(16):
        box(paving[1],-7.955-.996*i,4.384,-.003,.974,.144,.052)
    for i in range(46):
        box(concrete,-23+i,6.517,-.088,.985,.254,.199)
    # Far edge of the road in the foreground.
    for i in range(46):
        box(paving[1],-23+i,14.285,-.118,.984,.289,.16)
    paving_set.build()
    m = bpy.context.collection.objects[-1].modifiers.new('Worn corners','BEVEL')
    m.width = .011
    m.segments = 2

    street = assembly('03 · Bus stand and pedestrian crossing')
    box = street.box
    for y in (6.954,13.843):
        box(white,-.5,y,-.137,45.79,.091,.006)
    for i in range(-5,6):
        x=4*i+.28
        if abs(x+11.22)>3:
            box(white,x,10.429,-.137,2.094,.112,.006)
    for j in range(9):
        box(white,-10.841,7.331+j*.764,-.136,3.644,.414,.008)
    for x,y in [(-13.94,12.173),(-7.705,8.676)]:
        box(white,x,y,-.136,.307,3.16,.008)
    # Faint black gulley and drain covers between the carriageway and curb.
    for x in (-20.24,-15.52,-6.91,-2.4,3.5,9,14.81,19.7):
        box(black,x,6.756,-.135,.837,.197,.01)
        for i in range(10):
            box(metal,x-.376+i*.082,6.756,-.126,.042,.194,.016)
    # Left-hand traffic. The bus pulls into the foreground bay with its
    # passenger door on the kerb side. The opposite lane points downhill.
    for i in range(12):
        box(yellow,2.522+i*1.01,10.751,-.136,.718,.085,.008)
    for x in (2.11,14.07):
        box(yellow,x,12.196,-.136,.089,2.891,.008)
    for x in (-4.982,15.039):
        box(white,x,8.676,-.134,1.82,.158,.009)
        street.sheet(white,[(x-.91,8.163,-.13),(x-1.828,8.676,-.13),
                           (x-.91,9.189,-.13)],(0,0,1))
    street.build()

    furniture = assembly('04 · Bronze markers and kerb bollards')
    for x in (-21.77,-18.38,-15.02,-13.613,-7.102,-4.31,-1.73,14.021,16.669,19.18):
        furniture.lathe(metal,x,6.084,0,[(0,.146),(.093,.146),(.138,.104),(.761,.104),(.813,.082)])
        furniture.lathe(yellow,x,6.084,.633,[(0,.109),(.051,.109)],caps=False)
        furniture.lathe(trim,x,6.084,.782,[(0,.093),(.033,.077)])
    for x,y in [(-21.772,1.041),(-16.574,1.044),(-14.334,3.417),(-8.225,.945)]:
        furniture.box(shade,x,y,.248,.28,.28,.508)
        furniture.box(glow,x,y,.673,.292,.292,.346)
        for i in (-1,1):
            for j in (-1,1):
                furniture.box(shade,x+.149*i,y+.149*j,.673,.032,.032,.369)
        furniture.box(shade,x,y,.906,.419,.419,.133)
    furniture.build()

    def aim(ob,target):
        ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()

    def softbox(name, pos, target, size, power, colour):
        source = bpy.data.lights.new(name,'AREA')
        source.shape = 'DISK'
        source.size, source.energy, source.color = size, power, colour
        ob=bpy.data.objects.new(name, source)
        group.objects.link(ob)
        ob.location=pos
        aim(ob,target)

    softbox('Soft key', (10,13,24), (0,0,1), 18, 7650, (1,.799,.591))
    softbox('Garden glow', (-19,9,14), (-13,-3,3), 11, 4360, (.715,.826,1))
    softbox('Sunset rim', (-16,-16,20), (-4,-2,5), 16, 15300, (1,.531,.276))
    softbox('Night sky', (18,-16,22), (8,-3,9), 17, 13800, (.42,.618,1))
    softbox('Coach bodywork', (13,18,7), (6,9,2), 9, 1820, (.553,.762,1))
    softbox('Street reflection', (-2,1,7), (-2,10,0), 7, 460, (1,.585,.277))
    softbox('Stop light', (2.5,6.12,4.69), (2.6,4.36,.88), 3.1, 263, (1,.509,.223))

    for name,target,view_angle,scale in [
        ('01  •  Wayside',(-.75,1.5,4.44),(.46,1,.518),56.1),
        ('02  •  Kanda',(14,-.79,7.963),(.414,1,.354),33.2),
        ('03  •  Aizu',(5.5,-1.3,4.88),(.207,1,.469),17.87),
        ('04  •  Gion',(-3,-1.22,4.517),(.288,1,.464),17.78),
        ('05  •  Yamato',(-14.26,-2.68,3.176),(.437,1,.46),17.86),
        ('06  •  Last coach',(8.65,12.17,1.82),(.58,1,.352),12.36),
        ('07  •  Evening noodles',(-4.66,4.03,1.346),(.521,1,.311),5.94),
        ('08  •  Morning editions',(-10.62,3.96,2.228),(.61,1,.293),9.37),
        ('09  •  Cedar shade',(-19.76,3.83,1.46),(.57,1,.274),6.67),
        ('10  •  Akabeko',(3.387,.0,1.55),(.151,1,.387),4.44),
        ('11  •  Telephone',(18.87,3.17,1.29),(.39,1,.319),6.14),
        ('12  •  Shelter',(.86,4.12,1.55),(-.44,1,.321),7.22),
        ('13  •  Fern bank',(-17.54,-7.945,1.66),(.15,1,1.01),11.82),
        ('14  •  Water basin',(-18.08,-1.56,1.932),(.626,1,.415),8.75),
    ]:
        data=bpy.data.cameras.new(name)
        data.type = 'ORTHO'
        data.ortho_scale = scale
        camera = bpy.data.objects.new(name,data)
        group.objects.link(camera)
        camera.location = Vector(target)+Vector(view_angle).normalized()*130
        aim(camera,target)
        if name.startswith('01'):
            scene.camera=camera

    bpy.ops.object.select_all(action='DESELECT')
    view.active_layer_collection = view.layer_collection
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space = area.spaces.active
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
                space.shading.show_cavity = True
                space.region_3d.view_perspective = 'CAMERA'
                space.region_3d.view_camera_zoom = 9
    view.update()
