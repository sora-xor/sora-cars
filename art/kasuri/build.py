"""Kasuri • seat-space haircut. Build in an empty Blender 5.3 scene."""
from pathlib import Path
import json
import runpy
import bpy
import numpy as np
from mathutils import Vector

HERE=Path(__file__).resolve().parent
PROJECT=HERE.parents[1]
FIBRE=runpy.run_path(str(HERE/'fibres.py'))
LOCKS=runpy.run_path(str(HERE/'locks.py'))['set_hair']
GUIDES=PROJECT/'src/game/three/real/kasuri.generated.json'
ATLAS=PROJECT/'public/assets/models/kasuri/comb.png'

def blender(p):
    x,y,z=p
    return Vector((x,-z,y-1085.8))*.001

def seat(v):
    return [round(v.x*1000,3),round(v.z*1000+1085.8,3),round(-v.y*1000,3)]

def clay(name,tone,rough):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    m.diffuse_color=(*tone,1)
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=m.diffuse_color
    bs.inputs['Roughness'].default_value=rough
    return m

def fit_model(path,collection,ink):
    for key,part in json.loads(path.read_text()).items():
        geo=bpy.data.meshes.new(part['name'])
        geo.from_pydata(part['points'],[],part['triangles'])
        geo.update()
        ob=bpy.data.objects.new(part['name'],geo)
        collection.objects.link(ob)
        geo.materials.append(ink if key=='6' else clay('Modelling clay',(.28,.195,.137) if key=='0' else (.158,.117,.095),.68))
        if key=='6':
            # Retain only the scalp-facing cut in the fitting model.
            # Original cutouts stay on the in-game head.
            ob.hide_render=True
            ob.hide_set(True)
        for face in geo.polygons: face.use_smooth=True

def guides(collection):
    for i,(w,n,s,pattern,a,b,c,d) in enumerate(LOCKS()):
        path=bpy.data.curves.new('Part %02d'%(i+1),'CURVE')
        path.dimensions='3D'
        path.resolution_u=24
        bez=path.splines.new('BEZIER')
        bez.bezier_points.add(1)
        p,q=bez.bezier_points
        for point in (p,q): point.handle_left_type=point.handle_right_type='FREE'
        p.co=blender(a);p.handle_right=blender(b);p.handle_left=2*p.co-p.handle_right
        q.co=blender(d);q.handle_left=blender(c);q.handle_right=2*q.co-q.handle_left
        ob=bpy.data.objects.new('Sweep %02d'%(i+1),path)
        collection.objects.link(ob)
        ob['half_width']=w
        ob['stations']=n
        ob['facets']=s
        ob['bundle']=pattern
        ob.show_in_front=True

def read_curve(ob):
    p,q=ob.data.splines[0].bezier_points
    return [ob[k] for k in ['half_width','stations','facets','bundle']]+[seat(ob.matrix_world@v) for v in [p.co,p.handle_right,q.handle_left,q.co]]

def fibres(guide):
    width,_,_,tile,a,b,c,d=guide
    t=np.linspace(0.,1.,33)[None,:]
    x,r,_=FIBRE['bundle'](tile,t)
    u=t.T
    pt=(1.-u)**3*a+3*u*(1.-u)**2*b+3*u*u*(1.-u)*c+u**3*d
    def norm(v):
        return v/np.maximum(.0001,np.linalg.norm(v,axis=-1,keepdims=True))
    tang=norm(np.gradient(pt,axis=0))
    rad=norm((pt-[0,1088,-220])*[1.66,1.,1.])
    across=norm(np.cross(rad,tang))
    half=width*(.69+.31*np.sin(np.pi*t))*(1.-.43*t**3)
    h=half*.225*(1.-x*x) + np.random.default_rng(abs(int(a[0]*371))).uniform(-1.1,1.3,(len(x),1))
    co=pt+(half*x)[...,None]*across+h[...,None]*rad
    co=co[...,[0,2,1]]
    co[...,2]-=1085.8
    co[...,1]*=-1.
    return co*.001,r*.000069

def bake():
    strands=bpy.data.collections['03 | Fibres']
    for item in list(strands.objects):
        bpy.data.hair_curves.remove(item.data)
    comb=bpy.data.collections['02 | Guides']
    bpy.context.view_layer.update()
    bank=[read_curve(o) for o in sorted(comb.objects,key=lambda o:o.name)]
    cost=sum(n*s*6 for w,n,s,*_ in bank)
    assert 0<cost<1800, cost
    count=0
    for i,guide in enumerate(bank):
        co,rr=fibres(guide)
        size=(rr>0.).sum(1)
        keep=rr>0.
        curves=bpy.data.hair_curves.new('Fibre group %02d'%(i+1))
        curves.add_curves(size.tolist())
        curves.attributes['position'].data.foreach_set('vector',co[keep].astype('f').ravel())
        curves.attributes.new('radius','FLOAT','POINT').data.foreach_set('value',rr[keep].astype('f').ravel())
        curves.materials.append(bpy.data.materials['Chestnut black'])
        strands.objects.link(bpy.data.objects.new(curves.name,curves))
        count+=len(size)
    bpy.context.scene['fibres']=count
    bpy.context.scene['indices']=cost
    ATLAS.parent.mkdir(parents=True,exist_ok=True)
    FIBRE['save_data'](ATLAS,FIBRE['atlas']())
    GUIDES.write_text('[\n'+',\n'.join('  '+json.dumps(g,separators=(',',':')) for g in bank)+'\n]\n')
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Kasuri.blend'),compress=True)

def build(fit):
    scene=bpy.context.scene
    assert not scene.objects
    scene.name='絣 • Kasuri'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='MILLIMETERS'
    def create(label):
        c=bpy.data.collections.new(label)
        scene.collection.children.link(c)
        return c
    ink=clay('Chestnut black',(.014,.011,.010),.36)
    fit_model(fit,create('01 | Seated fit'),ink)
    guides(create('02 | Guides'))
    create('03 | Fibres')
    if bpy.context.screen:
        for a in bpy.context.screen.areas:
            if a.type=='VIEW_3D':
                v=a.spaces.active
                v.overlay.show_overlays=False
                v.shading.color_type='MATERIAL'
                v.shading.show_cavity=True
                v.region_3d.view_location=(0,.21,0)
                v.region_3d.view_rotation=Vector((.4,.95,-.15)).to_track_quat('-Z','Y')
                v.region_3d.view_distance=.47
    bake()

if __name__=='__main__':
    build(PROJECT/'output/real-kasuri/head-fit.json')
