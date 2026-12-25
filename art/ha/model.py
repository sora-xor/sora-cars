"""Build the Blender leaf plate and export the mesh data used in Real."""
from pathlib import Path
from math import pi, tau, sin, cos, radians
import runpy
import json
import bpy
from mathutils import Vector

HERE=Path(__file__).resolve().parent
DATA=HERE.parents[1]/'src/game/three/real/ha.json'
KIT=runpy.run_path(str(HERE/'blades.py'))
KINDS=KIT['KINDS']
WORDS={'maple':'楓','cherry':'桜','keyaki':'欅','beech':'山毛欅','ginkgo':'銀杏',
       'oak':'楢','plane':'鈴懸','sugi':'杉','pine':'松'}


def sculpt(blade,group):
    name=WORDS[blade.key]+' · '+blade.key.capitalize()
    data=bpy.data.meshes.new(name)
    data.from_pydata(blade.points,[],blade.faces)
    data.update()
    assert not data.validate()
    data.shade_smooth()
    shade=data.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
    for target,value in zip(shade.data,blade.tint):
        target.color=(*value,1.)
    layer=data.uv_layers.new(name='Veins')
    for corner in data.loops:
        layer.data[corner.index].uv=blade.veins[corner.vertex_index]
    ob=bpy.data.objects.new(name,data)
    group.objects.link(ob)
    ob['blade']=blade.key
    return ob


def sample(scene, output=DATA):
    bpy.context.view_layer.update()
    values={}
    for o in scene.objects:
        if not o.get('blade'): continue
        k=o['blade']
        assert k not in values and k in KINDS
        mesh=o.data
        mesh.calc_loop_triangles()
        v=mesh.vertices
        layer=mesh.uv_layers['Veins']
        u=[None]*len(v)
        for corner in mesh.loops:
            uv=tuple(round(float(t),5) for t in layer.data[corner.index].uv)
            j=corner.vertex_index
            if u[j] is not None and u[j]!=uv:
                raise ValueError('Split discontinuous UVs first')
            u[j]=uv
        shade=mesh.color_attributes['Pigment'].data
        pos=[round(float(t),5) for p in v for t in p.co]
        ix=[j for face in mesh.loop_triangles for j in face.vertices]
        surface=[x for pair in u for x in pair]
        c=[round(float(x),3) for p in shade for x in p.color[:3]]
        assert len(pos)==len(c)==len(v)*3 and len(surface)==len(v)*2
        assert set(ix)==set(range(len(v)))
        assert abs(max(pos[1::3])-1)<.002
        values[k]=dict(p=pos,i=ix,c=c,u=surface)
        print('Sampled',k,len(v),'vertices',len(ix)//3,'triangles')
    Path(output).write_text(json.dumps(values,separators=(',',':'))+'\n')
    return values

def build():
    """Build in a fresh Blender file or the isolated MCP workshop."""
    scene=bpy.context.scene
    workshop=scene.get('ha33') and bpy.app.driver_namespace.get('ha33_dir')
    if len(scene.objects)>0 and not workshop:
        raise RuntimeError('Start with a new empty file.')
    if workshop:
        for ob in list(scene.objects):
            bpy.data.objects.remove(ob,do_unlink=True)
        for group in list(scene.collection.children):
            bpy.data.collections.remove(group)
        scene.timeline_markers.clear()
        bpy.data.orphans_purge(do_recursive=True)
    scene.name='葉 • Ha'
    group=bpy.data.collections.new('葉 • Templates')
    scene.collection.children.link(group)
    leaves={k:sculpt(KIT['blade'](k),group) for k in KINDS}
    runpy.run_path(str(HERE/'plate.py'))['place'](scene,leaves)
    for name in ('model.py','blades.py','plate.py'):
        text=bpy.data.texts.get(name) or bpy.data.texts.new(name)
        text.clear()
        text.write((HERE/name).read_text())
    return scene


def publish(scene):
    target=HERE/'Ha.blend'
    assert set(o.get('blade') for o in scene.objects if o.get('blade'))==set(KINDS)
    assert len(scene.timeline_markers)==10
    workshop=scene.get('ha33')
    if workshop: del scene['ha33']
    try:
        bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
    finally:
        if workshop: scene['ha33']=True
    return target


if __name__=='__main__':
    scene=build()
    sample(scene)
    publish(scene)
