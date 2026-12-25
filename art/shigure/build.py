"""Build the flight model, then add studio-only lighting and flank graphics."""
from pathlib import Path
import runpy
from math import sin, cos, pi
import bpy
from mathutils import Vector

HERE=Path(__file__).resolve().parent
DEST=HERE.parents[1]/'public/assets/models/shigure'


def studio(scene, hull_point):
    col=bpy.data.collections.new('02 • Sky studio')
    scene.collection.children.link(col)
    def put(label, data, p, target=None):
        ob=bpy.data.objects.new(label,data)
        col.objects.link(ob)
        ob.location=p
        if target is not None:
            ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
        return ob

    # Match the runtime ink position, projecting the existing SORA transfer
    # onto each flank in opposite reading directions.
    art=bpy.data.images.load(str(HERE/'transfer.png'))
    art.pack()
    mat=bpy.data.materials.new('Flight graphics')
    mat.use_nodes=True
    tree=mat.node_tree
    strip=tree.nodes.new('ShaderNodeTexImage')
    strip.image=art
    shader=tree.nodes['Principled BSDF']
    tree.links.new(strip.outputs[0],shader.inputs['Base Color'])
    tree.links.new(strip.outputs[1],shader.inputs['Alpha'])
    shader.inputs['Roughness'].default_value=.73
    for s in (1,-1):
        points=[]
        faces=[]
        for j in range(21):
            a=(j/20-.5)*1.298-.112
            for i in range(41):
                u=i/40
                points.append(hull_point(1.76-s*30*(u-.5),a if s==1 else pi-a,.038))
                if i<40 and j<20:
                    k=len(points)-1
                    faces.append([k,k+1,k+42,k+41])
        mesh=bpy.data.meshes.new('Transfer')
        mesh.from_pydata(points,[],faces)
        mesh.materials.append(mat)
        uv=mesh.uv_layers.new()
        for f in mesh.polygons:
            f.use_smooth=True
            for index in f.loop_indices:
                k=mesh.loops[index].vertex_index
                uv.data[index].uv=((k%41)/40,(k//41)/20)
        put('SORA',mesh,(0,0,0))
    for p,size,power,tint in [
        ((19,20,38),32,37400,(1,.745,.518)),((-17,-19,22),21,41200,(.38,.52,1)),
        ((-4,25,-22),19,12170,(.44,.48,.86)),((-28,13,0),16,4377,(.99,.346,.132))]:
        key=bpy.data.lights.new('Reflection',type='AREA')
        key.size,key.energy,key.color=size,power,tint
        put('Softbox',key,p,(0,0,0))
    for name,loc,at,lens in [('03 • Broadcast cabin',(15,28,-14),(0,0,-8.21),44),
                             ('02 • Empennage',(-51,31,9),(-21,0,-1.26),49),
                             ('01 • Port view',(30,74,-15),(0,0,-1.06),40)]:
        scene.camera=put(name,bpy.data.cameras.new(name),loc,at)
        scene.camera.data.lens=lens
    scene.world=bpy.data.worlds.new('Blue hour')
    scene.world.color=(.008,.012,.044)
    scene.render.engine='CYCLES'
    scene.cycles.samples=32
    scene.cycles.use_denoising=True
    scene.view_settings.view_transform='AgX'
    scene.render.resolution_x=2048
    scene.render.resolution_y=940
    scene.render.resolution_percentage=100


def build():
    scene=bpy.context.scene
    if scene.objects and not scene.get('shigure'):
        raise RuntimeError('Use a new empty Blender scene')
    scene['shigure']=True
    scene.name='中継飛行船 • 1986'
    for group in list(scene.collection.children):
        for obj in list(group.objects):
            bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.collections.remove(group)
    scene.unit_settings.system='METRIC'
    group=bpy.data.collections.new('01 • 中継飛行船')
    scene.collection.children.link(group)
    view=bpy.context.view_layer
    view.active_layer_collection=view.layer_collection.children[group.name]
    air=runpy.run_path(str(HERE/'ship.py'))
    air['make']()
    view.update()
    DEST.mkdir(parents=True,exist_ok=True)
    runpy.run_path(str(HERE.parent/'bake.py'))['bake']('shigure',group,(0,0,0),DEST)
    studio(scene,air['hull_point'])
    view.active_layer_collection=view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Shigure.blend'),compress=True)


if __name__=='__main__':
    build()
