"""霞 • Pavement models, in Blender metres. Local +Y faces the road."""
from pathlib import Path
import bpy, runpy
from mathutils import Vector

HERE=Path(__file__).resolve().parent
DEST=HERE.parents[1]/'public/assets/models/kasumi'
BAKE=runpy.run_path(str(HERE.parent/'bake.py'))['bake']
MODELS={
    'nanten':('南天 • Nandina',(-1.41,0,0)),
    'satsuki':('皐月 • Azalea',(-.58,0,0)),
    'ajisai':('紫陽花 • Hydrangea',(.62,0,0)),
    'kago':('ビール箱 • P-box',(1.55,0,0)),
    'yubin':('郵便 • Pillar',(2.26,0,0)),
    'shika':('鹿 • Sika',(0,4,0)),
}

def collection(label):
    scene=bpy.context.scene
    if scene.objects and not scene.get('kasumi'):
        raise RuntimeError('Start with an empty scene or open Kasumi.blend')
    scene['kasumi']=True
    scene.unit_settings.system='METRIC'
    group=scene.collection.children.get(label)
    if group is None:
        group=bpy.data.collections.new(label)
        scene.collection.children.link(group)
    for ob in list(group.objects):bpy.data.objects.remove(ob,do_unlink=True)
    layer=bpy.context.view_layer
    layer.active_layer_collection=layer.layer_collection.children[label]
    return group

def surface(name,tree,points,normals,materials):
    data=[]
    for p,n,m in zip(points,normals,materials):
        # Also drives wind and two-sided transmission. On petals preserve
        # the world-up orientation separately from the camera-facing normal.
        data.extend((m.get('hana',0),round(n.z*127)/127,round(min(1,p.z)*255)/255))
    return data

def generate(key):
    label,origin=MODELS[key]
    g=collection(label)
    garden=key in ('ajisai','satsuki')
    generator=runpy.run_path(str(HERE/(('hana' if garden else key)+'.py')))
    if garden: generator['build'](g,key=='satsuki')
    else: generator['build'](g)
    for obj in g.objects:obj.location+=Vector(origin)
    bpy.context.view_layer.update()
    export(key)

def export(key):
    DEST.mkdir(parents=True,exist_ok=True)
    label,offset=MODELS[key]
    group=bpy.context.scene.collection.children[label]
    if key=='shika':
        runpy.run_path(str(HERE/'rig.py'))['export'](group,offset,DEST)
    else:
        BAKE(key,group,offset,DEST,surface)

def save():
    runpy.run_path(str(HERE/'stage.py'))['build'](collection('Street'),MODELS)
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Kasumi.blend'),compress=True)

if __name__=='__main__':
    for name in MODELS:generate(name)
    save()
