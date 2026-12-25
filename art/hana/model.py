"""花 · A wild cherry flower for the closest shoots in Sora Cars.
The base is the end of the flower stalk. The flower opens towards +Z.
"""
from pathlib import Path
from math import sin, cos, pi, tau, exp
from mathutils import Vector
import bpy, json

HERE=Path(__file__).resolve().parent
TARGET=HERE.parents[1]/'src/game/three/real/hana.json'
Z=Vector((0,0,1))
def radial(a):
    return Vector((cos(a),sin(a),0))

class Part:
    def __init__(self):
        self.p=[]; self.c=[]; self.f=[]; self.uv=[]
    def add(self,point,colour,q=0,t=-1):
        self.p.append(tuple(point))
        self.c.append(colour)
        self.uv.append((2+.25*q,t))
        return len(self.p)-1
    def band(self,a,b,closed=False):
        for j in range(0 if closed else 1,len(b)):
            self.f.append((a[j-1],a[j],b[j],b[j-1]) if closed else (a[j-1],b[j-1],b[j],a[j]))
    def rings(self,rows,n,x=Vector((1,0,0)),y=Vector((0,1,0))):
        prev=None
        for pt,rx,ry,c in rows:
            row=[self.add(pt+rx*x*cos(i*tau/n)+ry*y*sin(i*tau/n),c) for i in range(n)]
            if prev is None:self.f.append(tuple(reversed(row)))
            else:self.band(prev,row,True)
            prev=row
        self.f.append(tuple(prev))
    def link(self,label,col,rough=.47,trans=.0):
        mesh=bpy.data.meshes.new(label)
        mesh.from_pydata(self.p,[],self.f)
        mesh.update()
        assert not mesh.validate()
        dye=mesh.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
        for v,c in zip(dye.data,self.c):v.color=(*c,1.)
        area=mesh.uv_layers.new(name='Petal')
        for corner in mesh.loops:area.data[corner.index].uv=self.uv[corner.vertex_index]
        mesh.shade_smooth()
        obj=bpy.data.objects.new(label,mesh);col.objects.link(obj)
        obj['hana']=label
        mat=bpy.data.materials.new(label)
        mat.use_nodes=True
        nodes=mat.node_tree.nodes
        attr=nodes.new('ShaderNodeVertexColor');attr.layer_name='Pigment';attr.location=(-400,300)
        shader=nodes.get('Principled BSDF')
        mat.node_tree.links.new(attr.outputs[0],shader.inputs['Base Color'])
        shader.inputs['Roughness'].default_value=rough
        if trans:
            out=nodes.get('Material Output')
            fade=nodes.new('ShaderNodeMixShader');fade.inputs[0].default_value=trans;fade.location=(442,130)
            back=nodes.new('ShaderNodeBsdfTranslucent');back.location=(53,-468)
            mat.node_tree.links.new(attr.outputs[0],back.inputs[0])
            mat.node_tree.links.new(shader.outputs[0],fade.inputs[1])
            mat.node_tree.links.new(back.outputs[0],fade.inputs[2])
            mat.node_tree.links.new(fade.outputs[0],out.inputs[0]);out.location=(725,100)
        mesh.materials.append(mat)
        return obj

def petal(k,col):
    f=Part()
    a=tau*k/5+.035*sin(k*8.9)
    along,across=radial(a),radial(a+pi/2)
    length=.459+.016*sin(k*2.94+.43)
    # Curl one margin upwards and roll its neighbour under it. The last
    # two stations turn into two rounded lips on either side of the cleft.
    rows=[(0,.015),(.09,.044),(.21,.083),(.35,.126),(.49,.166),(.62,.19),(.73,.199),
          (.81,.196),(.885,.185),(.941,.163),(.972,.138),(.993,.11),(1,.084)]
    prev=None
    for t,w in rows:
        row=[]
        for q in (-1,-.84,-.66,-.5,-.31,-.15,0,.15,.31,.5,.66,.84,1):
            u=q*w*(1+.043*sin(2*k+q))
            s=u+.021*t*sin(2.7*t+k*2.7)
            # Recess the centre of the lip, taking the notch back into
            # the bowl. The right lobe is usually a little shorter.
            r=.018+t*length+.012*t*q*sin(7*k+.43)-.037*t**9*exp(-abs(q)*5.6)
            r+=.021*t**3*(1-q*q)+.0019*t**3*sin(11*q+k)
            fold=.013*sin(4*q+1.6*k-.97*t)+.004*cos(8*q+.7*k+1.35*t)
            z=.022+.053*t**1.27+t*(.065*q*q+.061*q)+.03*t*t*sin(7.7*k-.43)
            z+=t*fold+.042*t**5-.007*t*exp(-q*q*31)
            z+=.0029*sin(5*q*pi+t*1.86)*t*t
            pale=1-(1-t)**3.6
            channel=.035*sin(q*9+2*t)*t-.035*exp(-q*q*43)
            hue=.032*sin(k*4.31)
            c=(.73+.203*pale+.045*t,.088+(.66+hue)*pale+channel,.177+(.59+hue)*pale+channel)
            row.append(f.add(r*along+s*across+z*Z,c,q,t))
        if prev:f.band(prev,row)
        prev=row
    f.link('Petal %02d'%(k+1),col,.51,.24)

def calyx(col):
    f=Part()
    f.rings([(Z*z,r,r,c) for z,r,c in [
      (-.075,.015,(.116,.089,.018)),(-.034,.031,(.222,.115,.031)),(-.006,.051,(.307,.065,.033)),
      (.015,.071,(.464,.079,.053)),(.031,.064,(.632,.139,.107)),(.044,.045,(.518,.181,.073)),
      (.045,.024,(.416,.226,.071))]],14)
    for k in range(5):
        a=tau*(k+.5)/5
        prev=None
        for t,w in [(0,.017),(.33,.025),(.68,.017),(1,.001)]:
            row=[]
            for q in (-1,0,1):
                pt=radial(a)*(.034+.146*t)+radial(a+pi/2)*w*q+Z*(-.019-.01*t+.009*q*q+.018*sin(pi*t))
                row.append(f.add(pt,(.182+.061*t,.091+.045*t,.031)))
            if prev:f.band(prev,row)
            prev=row
    f.link('Receptacle and sepals',col,.61)

def centre(col):
    f=Part()
    f.rings([(Z*z+Vector((.006*t*t,0,0)),rx,ry,c) for t,z,rx,ry,c in [
        (0,.038,.012,.012,(.245,.21,.042)),(.43,.079,.006,.006,(.492,.55,.137)),
        (.88,.185,.004,.004,(.83,.78,.356)),(.95,.201,.011,.009,(.69,.49,.083)),
        (1,.208,.008,.007,(.944,.719,.143))]],8)
    f.link('Pistil and stigma',col)
    for k in range(19):
        f=Part()
        a=k*2.399963
        x,y=radial(a),radial(a+pi/2)
        length=.109+.047*(.5+.5*sin(3.31*k+.37))
        extent=.091+.063*sin(.84*k+.2)
        def at(t):return x*(.029+t*t*extent)+y*(.012*sin(t*2.4+.77*k))+Z*(.038+t*length)
        rows=[(at(t),r,r,c) for t,r,c in [
            (0,.0046,(.69,.248,.153)),(.47,.0034,(.91,.577,.387)),
            (.79,.0028,(.967,.81,.543)),(1,.0026,(.915,.652,.281))]]
        f.rings(rows,5,x,y)
        h=at(1)
        f.rings([(h+Z*z,r,r*1.38,c) for z,r,c in [
             (-.004,.005,(.561,.136,.006)),(.002,.01,(.996,.423,.013)),
             (.009,.009,(.98,.619,.059)),(.012,.0038,(.753,.287,.004))]],6,x,y)
        f.link('Filament and anther %02d'%(k+1),col,.52,.065)

def export(scene,out=TARGET):
    data={k:[] for k in ('p','c','u','i')}
    objects=[o for o in scene.objects if o.get('hana')]
    for ob in sorted(objects,key=lambda o:o['hana']):
        m=ob.data
        m.calc_loop_triangles()
        assert all(f.area>1.e-12 for f in m.loop_triangles),ob.name
        first=len(data['p'])//3
        uv=[None]*len(m.vertices)
        layer=m.uv_layers['Petal'].data
        for corner in m.loops:
            tup=tuple(round(v,6) for v in layer[corner.index].uv)
            i=corner.vertex_index
            if uv[i] is not None:assert uv[i]==tup
            uv[i]=tup
        data['u'].extend(v for pair in uv for v in pair)
        data['p'].extend(round(v,6) for p in m.vertices for v in (ob.matrix_world@p.co))
        data['c'].extend(round(v,5) for tint in m.color_attributes['Pigment'].data for v in tint.color[:3])
        data['i'].extend(first+i for f in m.loop_triangles for i in f.vertices)
    assert len(objects)==26
    out.write_text(json.dumps({'bloom':data},separators=(',',':'),sort_keys=True)+'\n')
    print('Hana',len(data['p'])//3,'vertices',len(data['i'])//3,'triangles',len(objects),'parts')

def build():
    s=bpy.context.scene
    assert not s.objects
    s.name='山桜 · Wild cherry'
    col=bpy.data.collections.new('花 · Flower')
    s.collection.children.link(col)
    calyx(col)
    for i in range(5):petal(i,col)
    centre(col)
    def place(ob,loc):
        s.collection.objects.link(ob)
        ob.location=loc
        ob.rotation_euler=(Vector((0,0,.075))-ob.location).to_track_quat('-Z','Y').to_euler()
    def camera(name,at,scale):
        cam=bpy.data.cameras.new(name)
        ob=bpy.data.objects.new(name,cam);place(ob,at)
        cam.type='ORTHO';cam.ortho_scale=scale
        return ob
    for i,(name,at,scale) in enumerate([('Corolla',(.4,-.59,2.35),1.14),('Anthers',(.11,-1.57,1.47),.48),('Sepals',(.65,-1.47,-1.36),1.18)]):
        ob=camera(name,at,scale)
        s.timeline_markers.new(name,frame=i+1).camera=ob
        if not i:s.camera=ob
    for name,at,e,size,c in [('Daylight',(-1.36,-.6,1.6),61,1.25,(1,.88,.78)),
        ('Sky',(1,1,1.4),32,1.75,(.69,.83,1)),('Rim',(.39,1.09,-1),56,1.15,(1,.806,.646))]:
        lamp=bpy.data.lights.new(name,'AREA')
        lamp.energy=e;lamp.size=size;lamp.color=c
        ob=bpy.data.objects.new(name,lamp);place(ob,at)
    s.world=bpy.data.worlds.new('Pine shade');s.world.color=(.027,.052,.042)
    s.frame_end=3;s.frame_set(1)
    s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=True
    s.render.resolution_x=1400;s.render.resolution_y=1400;s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG'
    bpy.data.texts.load(str(HERE/'model.py'),internal=True)
    bpy.context.view_layer.update()
    export(s)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Hana.blend'),compress=True)
if __name__=='__main__':build()
