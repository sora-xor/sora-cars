"""Build the Kogarashi block in an empty Blender session and export the game mesh."""
import runpy
from pathlib import Path
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parents[1]/'public/assets/models/kogarashi'


def studio(scene,group,kit):
    image=bpy.data.images.load(str(PUBLIC/'glass.webp'),check_existing=False)
    image.pack()
    for obj in group.objects:
        mesh=obj.data
        layer=mesh.uv_layers.new()
        for poly in mesh.polygons:
            mat=mesh.materials[poly.material_index]
            if 'window' not in mat:
                continue
            for i in poly.loop_indices:
                layer.data[i].uv=kit['uv'](mat,mesh.vertices[mesh.loops[i].vertex_index].co)
        for mat in mesh.materials:
            if 'window' in mat:
                graph=mat.node_tree
                tex=graph.nodes.new('ShaderNodeTexImage')
                tex.image=image
                tex.location=(-430,340)
                for channel in ('Base Color','Emission Color'):
                    graph.links.new(tex.outputs['Color'],graph.nodes['Principled BSDF'].inputs[channel])
    rig=bpy.data.collections.new('Studio • cladding, pavement and lights')
    scene.collection.children.link(rig)
    layer=bpy.context.view_layer
    layer.active_layer_collection=layer.layer_collection.children[rig.name]
    w=kit['Workshop']('Studio')
    dark=w.paint('Wall','393b45',.67,.09)
    street=w.paint('Asphalt','292227',.22,.23)
    w.box(dark,0,-1.25,6,16,1.15,12.8)
    w.box(street,0,9,-.094,63,39,.184)
    for s in (-1,1):
        w.box(dark,s*5.6,0,6,3.,1.36,12.8)
        for i in range(18):
            w.box(dark,s*(4.14+i*.15),.711,1.77,.117,.069,3.54)
    for i in range(7):
        w.box(dark,0,.27,3.77+i*.391,8.2,1.426,.37)
    w.finish('Context')
    def place(data,pos,target):
        ob=bpy.data.objects.new(data.name,data)
        rig.objects.link(ob)
        ob.location=pos
        ob.rotation_euler=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
        return ob
    for pos,target,color,watts,r in [
        ((-2,8,9),(0,1,2),(.52,.68,1),852,8),
        ((6,5,3),(1,1,2),(1,.48,.25),165,2),
        ((-5,3,2),(-2,0,1),(1,.12,.06),121,3),
        *[((x,.61,2.347),(x,.33,.4),(.84,1,.91),43,1.25) for x in (-3,-1.5,0,1.5,3)]]:
        light=bpy.data.lights.new('Street light',type='AREA')
        light.color,light.energy,light.size=color,watts,r
        place(light,pos,target)
    for name,pos,target,lens in [
            ('Machines',(.77,3.14,1.757),(2.644,0,1.46),45),
            ('Entrance',(4.15,10.08,2.48),(.48,.25,1.71),40)]:
        camera=bpy.data.cameras.new(name)
        camera.lens=lens
        scene.camera=place(camera,pos,target)
    scene.world=bpy.data.worlds.new('Tokyo')
    scene.world.color=(.046,.071,.139)
    scene.render.engine='CYCLES'
    scene.cycles.samples=18
    scene.cycles.use_denoising=True
    scene.render.resolution_x,scene.render.resolution_y=1920,1080
    scene.render.image_settings.file_format='PNG'


def build():
    scene=bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty scene')
    scene.name='Kogarashi • 1986'
    scene.unit_settings.system='METRIC'
    group=bpy.data.collections.new('Kogarashi • 銀河')
    scene.collection.children.link(group)
    view=bpy.context.view_layer
    view.active_layer_collection=view.layer_collection.children[group.name]
    kit=runpy.run_path(str(HERE/'hall.py'))
    kit['build']()
    view.update()
    bake=runpy.run_path(str(HERE.parent/'bake.py'))['bake']
    bake('hall',group,(0,0,0),PUBLIC,surface=kit['samples'])
    studio(scene,group,kit)
    view.active_layer_collection=view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Kogarashi.blend'),compress=True)


if __name__=='__main__':
    build()
