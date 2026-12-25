"""Build the retail edition from an empty Blender scene, then save the Cycles study."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector


HERE = Path(__file__).resolve().parent
ART = HERE.parent
DEST = ART.parent/'public'/'assets'/'models'/'mise'
Stock = runpy.run_path(str(HERE/'stock.py'))['Stock']
bake = runpy.run_path(str(ART/'bake.py'))['bake']


def setup(study):
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty Blender scene for the merchant study')
    scene.name = 'Sakagura • 1986'
    group = bpy.data.collections.new('酒屋 • Shōwa 61')
    scene.collection.children.link(group)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[group.name]
    stock = Stock(study,DEST/'sakagura.webp')
    runpy.run_path(str(ART/'mise'/'sakaya.py'),{'stock':stock})
    for ob in group.objects:
        mesh = ob.data
        uv = mesh.uv_layers.new(name='Lithographs') if study else None
        edges = set()
        for f in mesh.polygons:
            m = mesh.materials[f.material_index]
            if m.name in stock.curved and len(f.vertices)<=4:
                f.use_smooth = True
            if study and m.get('kind')==1:
                edges.update(f.edge_keys)
            if uv and m.get('kind')==5:
                for k in f.loop_indices:
                    key = mesh.vertices[mesh.loops[k].vertex_index].co.to_tuple(5)
                    uv.data[k].uv = stock.plates[key]
        if edges:
            weight = mesh.attributes.new('bevel_weight_edge','FLOAT','EDGE')
            weight.data.foreach_set('value',[float(e.key in edges) for e in mesh.edges])
            bevel = ob.modifiers.new('Rounded timber arrises','BEVEL')
            bevel.limit_method = 'WEIGHT'
            bevel.width = .0026
            bevel.segments = 3
            bevel.harden_normals = True
        mesh.update()
    bpy.context.view_layer.update()
    return group,stock


def game():
    group,stock = setup(False)
    def surface(name, tree, positions, normals, materials):
        samples = []
        for p,n,m in zip(positions,normals,materials):
            kind = m.get('kind',0)
            if kind==5:
                u,v = stock.plates[p.to_tuple(5)]
            elif m.get('emit',0)>.8:
                u,v = 0,0
            else:
                # Warm reflection from the nearest ceiling fixture and softer
                # blue spill at the open door. Keep the shadow of the shelf.
                lamp = Vector((min(2.04,max(-2.04,p.x)),-.34 if p.y>-1.1 else -1.97,2.277))
                delta = lamp-p
                ray = delta.normalized()
                u = max(0,n.dot(ray))*.64/(1+delta.length_squared)
                if u and tree.ray_cast(p+n*.003,ray,max(0,delta.length-.045))[0] is not None:
                    u *= .11
                v = .16*max(0,n.y)/(1+.7*abs(p.y))
            samples.extend((u,v,kind))
        return samples
    bake('sakagura',group,(0,0,0),DEST,surface)
    for ob in list(group.objects):
        bpy.data.objects.remove(ob,do_unlink=True)
    bpy.data.collections.remove(group)
    bpy.data.orphans_purge(do_recursive=True)


def aim(ob, target):
    ob.rotation_euler = (Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()


def studio():
    scene = bpy.context.scene
    group,stock = setup(True)
    stock.image.pack()
    stock.image.filepath = '//../../public/assets/models/mise/sakagura.webp'
    for m in bpy.data.materials:
        if m.get('emit'):
            m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = (
                4.1*m['emit'] if m['emit']>.8 else .16*m['emit'])
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection
    def area(name, pos, target, watt, w, h, color):
        ld = bpy.data.lights.new(name,'AREA')
        ld.shape = 'RECTANGLE'
        ld.energy = watt
        ld.size = w
        ld.size_y = h
        ld.color = color
        lamp = bpy.data.objects.new(name,ld)
        scene.collection.objects.link(lamp)
        lamp.location = pos
        aim(lamp,target)
    for x in (-1.42,1.42):
        for y in (-1.97,-.34):
            area('Fluorescent strip',(x,y,2.242),(x,y+.18,.35),14,1.29,.115,(1,.85,.66))
    area('Overcast arcade',(-1.8,2.3,3.15),(.2,-1.3,1.4),233,2.8,3.9,(.72,.86,1))
    area('Street reflection',(2.9,1.4,1.25),(1.4,-1.4,1.3),56,.54,2.65,(1,.71,.49))
    area('Beer case',(-1.69,-.636,1.22),(-1.69,-1.4,1.22),6,1.4,1.2,(.74,.97,1))
    data = bpy.data.cameras.new('Open door / 50 mm')
    cam = bpy.data.objects.new(data.name,data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (-1.11,2.09,1.424)
    aim(cam,(1.10,-1.02,1.193))
    data.lens = 50
    data.dof.use_dof = True
    data.dof.focus_distance = (cam.location-Vector((1.4,-1.15,1.24))).length
    data.dof.aperture_fstop = 6.3
    scene.render.engine = 'CYCLES'
    scene.render.resolution_x,scene.render.resolution_y = 1400,924
    scene.render.resolution_percentage = 100
    scene.cycles.samples = 20
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.transparent_max_bounces = 4
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = '//../../output/real-sakagura/merchant.png'
    scene['source'] = 'art/sakagura/build.py'
    scene['study'] = 'Shōwa 61 • 酒屋'
    count = sum(len(ob.data.loop_triangles) for ob in group.objects)
    print('Study',count,'triangles')
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Sakagura.blend'),compress=True)


if __name__=='__main__':
    game()
    studio()
