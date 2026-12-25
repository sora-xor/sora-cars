"""Bake the cinema for the game and light its editable scene for Cycles."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1]/'public/assets/models/suisen'


def studio(scene, group, kit):
    # Share the game's print sheet. Its UV mapping is part of the vertex
    # payload in the game, and a native UV map for editing in Blender.
    image = bpy.data.images.load(str(ASSETS/'bill.webp'), check_existing=False)
    image.pack()
    for obj in group.objects:
        mesh=obj.data
        uvs=mesh.uv_layers.new()
        for polygon in mesh.polygons:
            mat=mesh.materials[polygon.material_index]
            if 'print' not in mat:
                continue
            for idx in polygon.loop_indices:
                uvs.data[idx].uv=kit['uv'](mat, mesh.vertices[mesh.loops[idx].vertex_index].co)
        for mat in mesh.materials:
            if 'print' in mat:
                graph=mat.node_tree
                tex=graph.nodes.new('ShaderNodeTexImage')
                tex.image=image
                tex.location=(-430,340)
                ports=graph.nodes['Principled BSDF'].inputs
                for channel in ('Base Color','Emission Color'):
                    graph.links.new(tex.outputs['Color'],ports[channel])
    lighting=bpy.data.collections.new('05 • Studio')
    scene.collection.children.link(lighting)
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection.children[lighting.name]
    w=kit['Workshop']('Studio')
    floor=w.paint('Pavement','655e60',.24,.21)
    tile=w.paint('Stone','544e49',.7,.23)
    window=w.paint('Bronze','28252a',.21,.57)
    frame=w.paint('Spandrel','4e4544',.44,.48)
    w.box(floor,0,5,-.171,41,31,.18)
    w.box(tile,0,-2.623,8,25,5,16)
    for storey in range(3):
        h=6.844+storey*3.78
        for j in range(14):
            x=(j-6.5)*1.7
            w.box(window,x,-.087,h,1.613,.1,2.57)
            for dz in (-1.3,.487,1.3):
                w.box(frame,x,-.027,h+dz,1.7,.23,.056)
    w.finish('Context')
    def place(name,data,position,look):
        obj=bpy.data.objects.new(name,data)
        obj.location=position
        obj.rotation_euler=(Vector(look)-Vector(position)).to_track_quat('-Z','Y').to_euler()
        lighting.objects.link(obj)
        return obj

    for key,at,to,power,size,rgb in [
        ('Rain',(-3,11,14),(0,0,5),1160,12,(.49,.65,1)),
        ('Streetlight',(11,8,6),(6,0,3),534,5,(1,.63,.36)),
        ('Blade light',(8.56,1.98,8.6),(6.5,0,8.6),82,5,(1,.153,.062)),
        *[('Lobby light',(x,1.986,2.964),(x,1.28,.3),111,1.8,(1,.54,.29)) for x in (-7,-3,0,3,7)]]:
        light=bpy.data.lights.new(key,'AREA')
        light.energy=power
        light.size=size
        light.color=rgb
        place(key,light,at,to)
    for name,eye,aim,focal in [
        ('Blade',(17,10,6),(8.8,1.62,9.164),24),
        ('Lobby',(-3.3,9,1.524),(-.861,.76,1.851),35),
        ('Box office',(8.2,19,1.754),(.18,1.53,3.01),32)]:
        cam=bpy.data.cameras.new(name)
        cam.lens=focal
        scene.camera=place(name,cam,eye,aim)
    scene.world=bpy.data.worlds.new('Yokohama')
    scene.world.color=(.066,.078,.139)
    scene.render.engine='CYCLES'
    scene.cycles.samples=18
    scene.cycles.max_bounces=5
    scene.cycles.use_denoising=True
    scene.render.resolution_x,scene.render.resolution_y=1920,1080
    scene.render.image_settings.file_format='PNG'


def build():
    scene=bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty Blender scene')
    scene.unit_settings.system='METRIC'
    scene.name='水仙座 • 1986'
    group=bpy.data.collections.new('Suisen • cinema')
    scene.collection.children.link(group)
    view=bpy.context.view_layer
    view.active_layer_collection=view.layer_collection.children[group.name]
    kit=runpy.run_path(str(HERE/'cinema.py'))
    kit['assembly']()
    view.update()
    bake=runpy.run_path(str(HERE.parent/'bake.py'))['bake']
    bake('cinema',group,(0,0,0),ASSETS,surface=kit['plates'])
    studio(scene,group,kit)
    view.active_layer_collection=view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Suisen.blend'),compress=True)


if __name__ == '__main__':
    build()
