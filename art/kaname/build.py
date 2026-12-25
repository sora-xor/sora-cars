"""Build inside an empty Blender scene. The game provides the animated body."""
import bpy
import runpy
from pathlib import Path
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/models/kaname'
OUTPUT = HERE / 'Kaname.blend'
scene = bpy.context.scene


def swatches(group):
    # Use the same linear vertex paint for camera renders and modelling.
    # The sleeve and torso share a dye but have separate joint metadata.
    for material in {ob.data.materials[0] for ob in group.objects}:
        material.use_nodes=True
        graph=material.node_tree
        shader=next(node for node in graph.nodes if node.type=='BSDF_PRINCIPLED')
        paint=graph.nodes.new('ShaderNodeVertexColor')
        paint.layer_name='Cloth'
        paint.location=(shader.location.x-250, shader.location.y)
        graph.links.new(paint.outputs['Color'], shader.inputs['Base Color'])
        shader.inputs['Roughness'].default_value=material.roughness
        shader.inputs['Metallic'].default_value=.68 if material.roughness < .3 else 0.


def studio():
    scenes = bpy.data.collections.new('Tailor shop • lights and camera')
    scene.collection.children.link(scenes)
    for name, pos, aim, lens in [
            ('Fitting', (.82,-2.16,1.49), (.04,0,1.19), 68),
            ('Welt', (-.28,-.97,1.27), (.02,-.10,1.10), 51),
            ('Eyewire', (.32,-.55,1.71), (0,-.062,1.566), 69)]:
        cam=bpy.data.cameras.new(name)
        cam.lens = lens
        obj=bpy.data.objects.new(name,cam)
        scenes.objects.link(obj)
        obj.location=pos
        obj.rotation_euler=(Vector(aim)-obj.location).to_track_quat('-Z','Y').to_euler()
        if name=='Fitting':
            scene.camera=obj
    for name, pos, watts, tint in [('Sill', (.78,-1.1,1.93), 38, (1,.89,.74)),
                                   ('Sky', (-.7,-.54,1.51), 20, (.72,.84,1)),
                                   ('Lamp', (.32,.48,1.81), 46, (1,.65,.28))]:
        lamp=bpy.data.lights.new(name,type='AREA')
        lamp.color, lamp.energy, lamp.size = tint, watts, .48
        obj=bpy.data.objects.new(name,lamp)
        scenes.objects.link(obj)
        obj.location=pos
        obj.rotation_euler=(Vector((0,0,1.28))-obj.location).to_track_quat('-Z','Y').to_euler()
    scene.render.resolution_x, scene.render.resolution_y = 900, 800
    scene.render.resolution_percentage = 100
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                v=area.spaces.active
                v.overlay.show_overlays=False
                v.shading.color_type='VERTEX'
                v.shading.show_cavity=True
                v.region_3d.view_perspective='CAMERA'


def build():
    assert not len(bpy.data.objects), 'Run in a new, empty Blender file'
    scene.name='要 • Kaname'
    scene.unit_settings.system='METRIC'
    group=bpy.data.collections.new('Club supporters • 1986')
    scene.collection.children.link(group)
    vertices, faces, normals, colour, joints, cut = [], [], [], [], [], []
    for panel in runpy.run_path(str(HERE/'tailor.py'))['garment']():
        ob=panel.link(group)
        data=ob.data
        data.calc_loop_triangles()
        base=len(vertices)
        faces += [tuple(i+base for i in tri.vertices) for tri in data.loop_triangles]
        for v, rgb, uv in zip(data.vertices, panel.colour, panel.uv):
            vertices.append(v.co.copy())
            normals.append(v.normal.copy())
            colour.extend([*rgb, 1.])
            joints.extend([ob['joint'], ob['swatch'], panel.swatch[1]])
            cut.extend(uv)
    DEST.mkdir(parents=True,exist_ok=True)
    print(len(vertices), 'source vertices')
    runpy.run_path(str(HERE.parent/'bake.py'))['write_model'](
        'supporter', DEST, vertices, normals, faces, colour, joints, cut)
    swatches(group)
    studio()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT))


if __name__=='__main__':
    build()
