"""A rain-slicked lane outside the sign painter's workshop. Display collection only."""
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Vector


def studio(group):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = 32
    s.cycles.max_bounces = 4
    s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = 2400, 1350
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.render.film_transparent = False
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = .05
    s.world = bpy.data.worlds.new('Cloud after midnight')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (.026, .039, .08, 1)
    h = runpy.run_path(str(Path(__file__).parent.parent/'roads'/'coachworks.py'))['Workshop']('Midnight')
    rng = Random(601)

    def paving(name, rgb, rough, distance, scale):
        m = h.paint(name, rgb, rough, .24)
        tree = m.node_tree
        nodes, link = tree.nodes, tree.links.new
        coords = nodes.new('ShaderNodeTexCoord')
        coords.location = -910, -111
        noise = nodes.new('ShaderNodeTexNoise')
        noise.location = -650, -132
        noise.inputs['Scale'].default_value = scale
        noise.inputs['Detail'].default_value = 6
        bump = nodes.new('ShaderNodeBump')
        bump.location = -260, -200
        bump.inputs['Strength'].default_value = .48
        bump.inputs['Distance'].default_value = distance
        link(coords.outputs['Object'], noise.inputs['Vector'])
        link(noise.outputs['Fac'], bump.inputs['Height'])
        link(bump.outputs['Normal'], nodes['Principled BSDF'].inputs['Normal'])
        return m

    road = paving('Rain', '151a22', .162, .009, 14)
    edge = paving('Granite', '60636a', .37, .012, 29)
    tiles = [paving('Bluestone %d' % i, rgb, .25, .007, 10)
             for i, rgb in enumerate(('343e4d','2a3241','283444','364152','313d46'))]
    steel = h.paint('Galvanised iron','525963',.29,.72)
    hatch = h.paint('Junction box','535b5a',.33,.51)
    seam = h.paint('Casing','171921',.36,.52)
    lead = h.paint('Rubber','1c1a21',.68,0)
    tube = h.paint('Warm white','ffd697',.24,0,3.1)
    h.box(road,0,13,-.235,65,38,.22)
    h.box(seam,0,1.17,-.114,52,2.47,.19)
    for i in range(-18,19):
        h.box(edge,i*1.02,2.49,-.08,1.015,.185,.16,.009,2)
        for j in range(5):
            for k in [0,1]:
                h.box(rng.choice(tiles),i*1.02+.51*k-.255,.236+.48*j,-.036,.506,.476,.072,.003)
    for x in (-6.5, -.994, 3.9, 8.9):
        h.box(seam,x,2.89,-.125,.828,.468,.021,.004)
        for n in range(24):
            h.box(steel,x+(n-11.5)*.033,2.89,-.12,.017,.44,.016,.003)
    h.finish('Pavement and rain channel')
    h.box(seam,0,-.386,5,45,.3,10.4)
    for i in range(-99,100):
        h.box(steel,i*.173,-.222,3.8,.044,.069,7.8,.005)
    for z in (.14,1.93,3.91,4.966,5.99,6.28):
        h.box(steel,0,-.136,z,40,.097,.066,.006)
        for i in range(-9,10):
            h.box(hatch,i*1.015,-.094,z,.088,.055,.105,.005)
    for i in range(-8,9):
        x = i*1.015+.001
        h.rod(steel,(x,-.044,.035),(x,-.044,3.91),.021)
        h.box(hatch,x,-.043,.747,.078,.086,.199,.009)
        if i<8:
            h.tube(lead,[(x+1.015*t/10,-.042,3.886-.0019*t*(10-t))
                         for t in range(11)],.008)
    for x in (-8.48,8.48):
        h.box(hatch,x,.014,1.4,.44,.316,.79,.025)
        h.box(steel,x,.182,1.4,.4,.03,.75,.009)
        for z in (1.18,1.21,1.24,1.27,1.65):
            h.box(seam,x,.201,z,.307,.021,.013,.005)
        for k in (-.12,0,.12):
            for a,b in [(.01,1.01),(1.79,6.31)]:
                h.rod(steel,(x+k,.067,a),(x+k,.067,b),.018)
    h.finish('Folded wall, trunking and switchgear')
    for x in range(-9,10,3):
        for dx in (-.5,.5):
            h.rod(steel,(x+dx,-.19,6.29),(x+dx,.53,6.29),.017)
        h.box(hatch,x,.5,6.24,1.32,.144,.112,.022)
        h.rod(tube,(x-.606,.50,6.17),(x+.606,.50,6.17),.027,12)
    h.finish('Soffit lights')

    def aim(o,p):
        o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()

    def area(name,origin,focus,power,size,rgb):
        light=bpy.data.lights.new(name,'AREA')
        light.energy,light.color,light.size=power,rgb,size
        o=bpy.data.objects.new(name,light)
        group.objects.link(o)
        o.location=origin
        aim(o,focus)

    area('Streetlamp',(6.1,4.8,5.7),(4.6,1.3,1.1),454,3.1,(1,.69,.43))
    area('Shop across the street',(-5.8,7,5.3),(-1,0,2.5),780,6,(.47,.68,1))
    area('Overcast',(0,3,10),(0,1,1.1),660,8,(.57,.65,.86))
    for label,eye,point,lens in [
        ('01   /   Last bus', (3.62,16.65,2.12),(-.91,.31,2.42),34.5),
        ('02   /   Bent glass', (5.18,2.85,1.62),(3.08,0,2.03),35),
        ('03   /   Games room', (-5.24,2.94,4.53),(-4.55,0,5.07),42),
        ('04   /   Timetable', (6.6,6.17,1.4),(4.53,1.21,1.23),43),
        ('05   /   Relay test', (-7.3,3,2.73),(-4.85,0,2.4),27),
        ('06   /   Electrodes', (6.71,.53,5.14),(6.21,0,5.46),55),
    ]:
        camera = bpy.data.cameras.new(label)
        camera.lens = lens
        o = bpy.data.objects.new(label,camera)
        group.objects.link(o)
        o.location=eye
        aim(o,point)
        if label.startswith('01'):
            camera.shift_x = -.108
            s.camera = o
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type == 'VIEW_3D':
                v = a.spaces.active
                v.overlay.show_overlays = False
                v.shading.color_type = 'MATERIAL'
                v.shading.show_cavity = True
                v.region_3d.view_perspective = 'CAMERA'
                v.region_3d.view_camera_zoom = 8
    bpy.context.view_layer.update()
