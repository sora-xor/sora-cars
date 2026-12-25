"""Build the meshopt dispenser and save an editable Cycles lighting study."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector


HERE = Path(__file__).resolve().parent
ART = HERE.parent
DEST = ART.parent/'public'/'assets'/'models'/'kyuyu'
build = runpy.run_path(str(HERE/'dispenser.py'))['dispenser']
bake = runpy.run_path(str(ART/'bake.py'))['bake']


def setup(study):
    scene=bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty scene to build the dispenser')
    scene.name='Kyuyu • 1986'
    group=bpy.data.collections.new('旭光石油 / AS-61')
    scene.collection.children.link(group)
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection.children[group.name]
    image,plates=build(study,DEST/'meter.webp')
    for ob in group.objects:
        mesh=ob.data
        uv=mesh.uv_layers.new(name='Signwriting') if study else None
        for f in mesh.polygons:
            m=mesh.materials[f.material_index]
            kind=m['kind']
            if kind==2 or kind==6:
                f.use_smooth=True
            if uv and kind>=4:
                for k in f.loop_indices:
                    key=mesh.vertices[mesh.loops[k].vertex_index].co.to_tuple(5)
                    uv.data[k].uv=plates[key]
        if study:
            bevel=ob.modifiers.new('Pressed sheet edges','BEVEL')
            bevel.limit_method='ANGLE'
            bevel.width=.00115
            bevel.segments=4
            bevel.harden_normals=True
            ob.modifiers.new('Polished normals','WEIGHTED_NORMAL')
        mesh.update()
    bpy.context.view_layer.update()
    return group,image,plates


def game():
    group,image,plates=setup(False)
    def surface(name,tree,positions,normals,materials):
        out=[]
        for p,m in zip(positions,materials):
            kind=m['kind']
            uv=plates[p.to_tuple(5)] if kind>=4 else (0,0)
            out.extend((*uv,kind))
        return out
    bake('kyuyu',group,(0,0,0),DEST,surface)
    for ob in list(group.objects):
        bpy.data.objects.remove(ob,do_unlink=True)
    bpy.data.collections.remove(group)
    bpy.data.orphans_purge(do_recursive=True)


def aim(ob,target):
    ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()


def studio():
    scene=bpy.context.scene
    group,image,_=setup(True)
    image.pack()
    image.filepath='//../../public/assets/models/kyuyu/meter.webp'
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
    # Concrete plinth and diffuse floor, separate from the exported model.
    w=runpy.run_path(str(ART/'roads'/'coachworks.py'))['Workshop']('Studio')
    concrete=w.paint('Poured concrete','98938a',.76,0)
    yellow=w.paint('Bay edge','d89c2c',.55,.02)
    floor=w.paint('Floor','414648',.46,.01)
    w.box(concrete,0,0,-.1,2.42,1.034,.2,.186,10)
    w.box(yellow,0,0,-.074,2.422,1.036,.096,.187,10)
    w.box(floor,0,0,-.29,60,60,.18)
    w.finish('Plinth')
    scene.world=bpy.data.worlds.new('Arcade')
    scene.world.color=(.12,.16,.21)
    def light(name,pos,target,watt,width,height,tint):
        ld=bpy.data.lights.new(name,'AREA')
        ld.shape='RECTANGLE'
        ld.energy=watt
        ld.size=width
        ld.size_y=height
        ld.color=tint
        ob=bpy.data.objects.new(name,ld)
        scene.collection.objects.link(ob)
        ob.location=pos
        aim(ob,target)
    light('Strip A',(1.52,1.18,3.5),(0,0,.6),92,1.812,.147,(.86,.92,1))
    light('Strip B',(-1.16,-.89,3.54),(0,0,.6),139,1.806,.172,(.98,.88,.73))
    light('Road',(-2.42,1.05,1.32),(0,0,1),57,.76,2.23,(.98,.65,.34))
    light('Blue sky',(.7,-2.13,2.03),(0,0,.83),81,1.4,2.37,(.66,.78,1))
    light('Meter preview',(.61,2.77,1.61),(0,0,1),42,2.41,1.67,(.98,.86,.72))
    lens=bpy.data.cameras.new('Meter / 59 mm')
    camera=bpy.data.objects.new(lens.name,lens)
    scene.collection.objects.link(camera)
    camera.location=(-1.87,3.76,1.81)
    lens.lens=59
    aim(camera,(0,0,.942))
    scene.camera=camera
    scene.render.engine='CYCLES'
    scene.render.resolution_x,scene.render.resolution_y=1120,1376
    scene.render.resolution_percentage=100
    scene.cycles.samples=16
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=6
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.render.image_settings.file_format='PNG'
    scene.render.filepath='//../../output/real-kyuyu/pump.png'
    scene['source']='art/kyuyu/build.py'
    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    count=sum(len(ob.evaluated_get(deps).data.loop_triangles) for ob in group.objects)
    print('Studio dispenser',count,'triangles',flush=True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Kyuyu.blend'),compress=True)


if __name__=='__main__':
    game()
    studio()
