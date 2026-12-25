"""Lighting, camera bookmarks and display pier for the editable harbour study."""
from mathutils import Vector
import bpy
from math import radians


def stage(scene, collection, source):
    group = collection('Studio')
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1800
    scene.render.resolution_y = 1000
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .19
    world = bpy.data.worlds.new('Blue hour')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.13, .185, .28, 1)
    scene.world = world

    def surface(name, rgb, rough=.65, metal=.1, grain=0):
        m = bpy.data.materials.new(name)
        m.diffuse_color = (*rgb, 1)
        m.use_nodes = True
        t = m.node_tree
        shader = t.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = m.diffuse_color
        shader.inputs['Roughness'].default_value = rough
        shader.inputs['Metallic'].default_value = metal
        if grain:
            noise = t.nodes.new('ShaderNodeTexNoise')
            noise.location = (-750, 0)
            noise.inputs['Scale'].default_value = grain
            noise.inputs['Detail'].default_value = 3
            tex = t.nodes.new('ShaderNodeTexCoord')
            tex.location = (-970, 0)
            t.links.new(tex.outputs['Object'], noise.inputs['Vector'])
            bump = t.nodes.new('ShaderNodeBump')
            bump.location = (-410, -210)
            bump.inputs['Strength'].default_value = .27
            bump.inputs['Distance'].default_value = .063
            t.links.new(noise.outputs['Fac'], bump.inputs['Height'])
            t.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
        return m

    def box(mat, x, y, z, w, d, h, radius=.0):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x,y,z))
        ob = bpy.context.object
        ob.name = mat.name
        ob.data.materials.append(mat)
        for vert in ob.data.vertices:
            vert.co.x *= w
            vert.co.y *= d
            vert.co.z *= h
        if radius:
            mod = ob.modifiers.new('Soft edge', 'BEVEL')
            mod.width = radius
            mod.segments = 2
        return ob

    sea = surface('Tidal basin', (.012, .075, .115), .22, .42, 2.7)
    paving = surface('Quay concrete', (.096, .104, .119), .44, .06, 15)
    rail = surface('Polished track', (.32, .295, .28), .24, .81)
    black = surface('Rubber', (.013, .014, .019))
    yellow = surface('Quay markings', (.82, .44, .047))
    box(sea, 0, -4, -2.245, 600, 600, .09)
    box(paving, 0, 66, -1.56, 170, 138, 3)
    for s in [-1, 1]:
        box(black, 0, 3+s*.5335, -.045, 170, .16, .036)
        box(rail, 0, 3+s*.5335, -.03, 170, .081, .06, .007)
        box(yellow, 0, 3+s*2.1, -.057, 170, .096, .006)
    for k in range(-16, 17):
        x = 5*k
        box(black, x, -2.87, -.017, 4.98, .24, .15, .02)
        for i in range(4):
            box(yellow, x+1.25*i-1.89, -2.87, -.006, .625, .259, .147, .017)
        box(black, x, -3.17, -1.28, .63, .46, 1.92, .084)
        box(black, x, 10, -.059, .022, 24, .002)
        box(yellow, x, 11.5, -.057, 2, .135, .006)
    for k in range(0, 5):
        box(black, 0, 7.5+k*6, -.059, 120, .016, .003)
    # Linked loads couple the same box to the wagon and road chassis.
    for ob in bpy.data.collections['04   /   KAI dry freight'].objects:
        load = ob.copy()
        load.location += Vector((-2.5-1.21-3.075, 9.25-3, 1.36-.06-1.125))
        group.objects.link(load)
        for slot in load.material_slots:
            if slot.material.get('tint'):
                plate = slot.material.name.startswith('Box frame')
                slot.link = 'OBJECT'
                name = 'Ochre frame' if plate else 'Ochre enamel'
                slot.material = bpy.data.materials.get(name) or surface(name,
                    (.24, .097, .012) if plate else (.75, .39, .065), .47, .23)
        twin = ob.copy()
        twin.location.x -= 6.15
        group.objects.link(twin)
        for slot in twin.material_slots:
            if slot.material.get('tint'):
                plate = slot.material.name.startswith('Box frame')
                slot.link = 'OBJECT'
                name = 'Marine frame' if plate else 'Marine enamel'
                slot.material = bpy.data.materials.get(name) or surface(name,
                    (.018, .078, .13) if plate else (.029, .213, .293), .46, .22)

    def aim(ob, subject):
        ob.rotation_euler = (Vector(subject) - ob.location).to_track_quat('-Z', 'Y').to_euler()

    def area(name, pos, target, size, power, colour):
        light = bpy.data.lights.new(name, 'AREA')
        light.shape = 'DISK'
        light.energy, light.size, light.color = power, size, colour
        ob = bpy.data.objects.new(name, light)
        group.objects.link(ob)
        ob.location = pos
        aim(ob, target)

    area('Quay flood', (20, 9, 24), (5, 0, 0), 21, 16900, (1, .86, .72))
    area('Blue rim', (-13,-34,27), (-10,-4,6), 23, 39800, (.46,.69,1))
    area('Gantry lamp', (-22, 9, 15), (-14, 5, 5), 9, 5700, (1,.74,.46))
    area('Pier light', (42, -7, 17), (26, -10, 2), 12, 11200, (.85,.89,1))
    area('Cloud cover', (0,16,35), (0,0,0), 46, 28800, (.61,.76,1))
    area('Cab light', (5, -1, 7), (9,4,1), 4.5, 1040, (1,.61,.34))

    for name, target, angle, scale in [
        ('01   Dockside', (2,-5,7.65), (.53,1,.47), 91),
        ('02   D58', (9.45,3,1.91), (.8,1,.39), 17.3),
        ('03   Carrier', (-14,6,5.76), (.75,1,.36), 24.8),
        ('04   Bow', (29,-11,3.8), (.86,1,.3), 31),
        ('05   Cargo', (0,3,1.8), (-.49,1,.4), 16.35),
        ('07   Road freight', (-2.5,9.25,1.95), (.84,1,.36), 12.3),
        ('06   Bridge', (-26,-12,9.4), (.55,1,.39), 33),
    ]:
        data = bpy.data.cameras.new(name)
        data.type, data.ortho_scale = 'ORTHO', scale
        cam = bpy.data.objects.new(name, data)
        group.objects.link(cam)
        cam.location = Vector(target) + Vector(angle).normalized()*130
        aim(cam, target)
        if name.startswith('01'):
            scene.camera = cam
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
                space.shading.show_cavity = True
                space.region_3d.view_perspective = 'CAMERA'
                space.region_3d.view_camera_zoom = 9
    bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True)
