"""芽吹き · the leaf node and a single spring flower. Blender 5.3."""
import bpy
from pathlib import Path
from math import cos, sin, tau, pi
from mathutils import Vector
import json

here=Path(__file__).resolve().parent
dest=here.parents[1]/'src/game/three/real/mebuki.json'

def export(scene):
    parts={}
    for ob in scene.objects:
        if 'study' not in ob: continue
        data=ob.data
        data.calc_loop_triangles()
        albedo=data.color_attributes['Albedo']
        parts[ob['study']]={
            'p':[round(v,6) for point in data.vertices for v in point.co],
            'i':[i for tri in data.loop_triangles for i in tri.vertices],
            'c':[round(v,4) for dye in albedo.data for v in dye.color[:3]]
        }
        assert all(f.area>1e-11 for f in data.loop_triangles)
        print(ob.name,len(data.vertices),'vertices',len(data.loop_triangles),'triangles')
    assert sorted(parts)==['bloom','wood']
    dest.write_text(json.dumps(parts,sort_keys=True,separators=(',',':'))+'\n')

class Surface:
    def __init__(self):
        self.p=[];self.c=[];self.f=[]
    def vert(self,p,c):
        self.p.append(p); self.c.append(c)
        return len(self.p)-1
    def join(self,one,two,closed=True):
        for i in range(0 if closed else 1,len(one)):
            self.f.append((one[i-1],one[i],two[i],two[i-1]))
    def lathe(self,sections,count):
        # A growing shoot points along Y. The first ring extends into
        # the parent so there is no gap on the inside of a turn.
        rings=[]
        for y,r,c in sections:
            ring=[]
            for k in range(count):
                a=k*tau/count
                w=r*(1+.064*sin(a*3+y)+.053*sin(a*2-3*y))
                light=1+.14*cos(a*4+y)+.1*sin(a*3)
                ring.append(self.vert((cos(a)*w,y,-sin(a)*w),[v*light for v in c]))
            if rings:self.join(rings[-1],ring)
            rings.append(ring)
        self.f.extend([rings[0][::-1],rings[-1]])
    def mesh(self,key,name,location,scale):
        geo=bpy.data.meshes.new(name)
        geo.from_pydata(self.p,[],self.f)
        attr=geo.color_attributes.new(name='Albedo',type='FLOAT_COLOR',domain='POINT')
        for v,c in zip(attr.data,self.c):v.color=(*c,1)
        geo.update()
        assert not geo.validate()
        geo.shade_smooth()
        geo.set_sharp_from_angle(angle=1.09)
        obj=bpy.data.objects.new(name,geo)
        bpy.context.scene.collection.objects.link(obj)
        obj['study']=key
        obj.location=location;obj.scale=scale
        mat=bpy.data.materials.new(name)
        mat.use_nodes=True
        nodes=mat.node_tree.nodes
        shader=nodes['Principled BSDF']
        node=nodes.new('ShaderNodeVertexColor');node.layer_name='Albedo'
        node.location=(-360,250)
        mat.node_tree.links.new(node.outputs[0],shader.inputs['Base Color'])
        shader.inputs['Roughness'].default_value=.56
        if key=='bloom':shader.inputs['Subsurface Weight'].default_value=.07
        geo.materials.append(mat)
        return obj

def node():
    w=Surface()
    oak=(.098,.042,.015);scar=(.154,.077,.025);new=(.166,.111,.034)
    w.lathe([(-.013,.83,oak),(.016,1.12,scar),(.053,1.02,oak),(.29,.87,oak),
             (.82,.7,scar),(.94,.72,new),(.976,.86,scar),(1,.58,new),(1.008,.23,new)],8)
    w.mesh('wood','01 · Leaf node',(-.30,-.48,0),(.034,1,.034))

def flower():
    f=Surface()
    # Five overlapping notched petals, paler and more translucent at
    # their tips. The valley between the lobes follows the centre vein.
    for k in range(5):
        a=k*tau/5+.044*sin(5*k)
        x=Vector((cos(a),sin(a),0))
        y=Vector((-x.y,x.x,0))
        z=Vector((0,0,1))
        previous=[]
        for j,width in enumerate([.026,.069,.136,.188,.201,.179,.141]):
            t=j/6
            row=[]
            for q in [-1,-.72,-.38,0,.38,.72,1]:
                r=.026+t*(.46+.017*sin(3*k))+t**4*(.055*(1-q*q)-.052*(1-abs(q))**3)
                h=.024+.098*t**2+.046*t*q*q+.048*q*t+.02*t*sin(k*7.9+3*q)
                c=(.88+.05*t,.169+.557*(1-(1-t)**3),.236+.54*(1-(1-t)**3))
                row.append(f.vert(x*r+y*(q*width)+z*h,c))
            if previous:f.join(row,previous,False)
            previous=row
    # Receptacle, joined to the pinched bases of the petals.
    prev=[]
    for r,height,c in [(.014,-.09,(.15,.084,.012)),(.052,.002,(.41,.065,.032)),(.068,.031,(.76,.151,.09)),(.032,.048,(.63,.23,.055))]:
        row=[f.vert((r*cos(tau*i/12),r*sin(tau*i/12),height),c) for i in range(12)]
        if prev:f.join(prev,row)
        prev=row
    f.f.append(prev)
    for k in range(15):
        a=k*2.399963
        x=Vector((cos(a),sin(a),0));y=Vector((-x.y,x.x,0))
        h=.157+.039*sin(k*3.3)
        prev=[]
        for t,r in [(0,.004),(.91,.0032),(.94,.012),(1,.008)]:
            p=x*(.019+.104*t**2*(k+3)/18)+Vector((0,0,.036+t*h))
            c=(.98,.65,.48) if t<.94 else (.92,.44,.017)
            row=[f.vert(p+r*(x*cos(tau*i/4)+y*sin(tau*i/4)),c) for i in range(4)]
            if prev:f.join(prev,row)
            prev=row
        f.f.append(prev)
    f.mesh('bloom','02 · Yamazakura',(.32,0,0),(.92,.92,.92))

def study():
    scene=bpy.context.scene
    assert not scene.objects, 'Start in an empty scene'
    scene.name='芽吹き · Mebuki'
    node();flower()
    def face(obj,at=(.16,0,.026)):
        scene.collection.objects.link(obj)
        obj.rotation_euler=(Vector(at)-obj.location).to_track_quat('-Z','Y').to_euler()
    camera=bpy.data.cameras.new('Macro')
    camera.type='ORTHO';camera.ortho_scale=1.75
    scene.camera=bpy.data.objects.new('Study camera',camera);scene.camera.location=(.41,-1.28,3)
    face(scene.camera)
    for v,energy,size,c in [((-1.4,.56,1.84),105,1.52,(1,.9,.8)),((2,-.1,1),42,1.61,(.81,.91,1))]:
        lamp=bpy.data.lights.new('Silk','AREA')
        lamp.energy=energy;lamp.size=size;lamp.color=c
        ob=bpy.data.objects.new('Silk',lamp);ob.location=v;face(ob)
    scene.world=bpy.data.worlds.new('Studio');scene.world.color=(.027,.036,.032)
    scene.render.engine='CYCLES';scene.cycles.samples=16;scene.cycles.use_denoising=True
    scene.render.resolution_x=1232;scene.render.resolution_y=852;scene.render.resolution_percentage=100
    bpy.data.texts.load(str(here/'model.py'),internal=True)
    export(scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(here/'Mebuki.blend'),compress=True)

if __name__=='__main__':study()
