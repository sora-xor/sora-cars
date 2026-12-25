"""若葉 · Small, fully modelled sprays inside the edge of a close tree crown.

Local dimensions are metres. Each spray grows along Y, away from a short
bare internode. The game can stretch that internode back to the real socket.
The rest of the branchlet is independent of the length of the internode.
"""
from math import sin, cos, pi, tau, sqrt
from pathlib import Path
from random import Random
import json
import bpy
from mathutils import Vector

HERE=Path(__file__).resolve().parent
DATA=HERE.parents[1]/'src/game/three/real/wakaba.json'
KINDS=['ginkgo','keyaki','sakura','maple','oak','beech','cherry','plane','sugi','pine']
NAMES=['銀杏','欅','山桜','楓','楢','山毛欅','桜','鈴懸','杉','黒松']
PALETTE=[0xe7b32b,0x708a39,0xffffff,0xc0440e,0x85a346,0xb56622,0x6b9a40,0x96a54b,0x375838,0x407136]
X=Vector((1.,0.,0.))
Y=Vector((0.,1.,0.))
Z=Vector((0.,0.,1.))
WOOD=(.149,.072,.031)

def mix(c,f):
    return tuple(x*f for x in c)

def point(curve,t):
    a=min(len(curve)-2,int(t*(len(curve)-1)))
    return curve[a].lerp(curve[a+1],t*(len(curve)-1)-a)

class Spray:
    def __init__(self,kind):
        self.k=kind
        self.dice=Random(1986+KINDS.index(kind)*37)
        self.pos=[];self.uv=[];self.rgb=[];self.faces=[]
        self.blades=0
        self.flowers=0

    def add(self,p,c,u,v):
        self.pos.append(tuple(p));self.rgb.append(c);self.uv.append((u,v))
        return len(self.pos)-1

    def bridge(self,a,b):
        for i in range(len(a)-1):
            self.faces.append((a[i],a[i+1],b[i+1],b[i]))

    def tube(self,curve,girth,n=5):
        for i,p in enumerate(curve):
            d=(curve[min(i+1,len(curve)-1)]-curve[max(i-1,0)]).normalized()
            axis=d.cross(Z if abs(d.z)<.9 else X).normalized()
            wide=d.cross(axis)
            row=[]
            for j in range(n):
                x=tau*j/n
                offset=(axis*cos(x)+wide*sin(x))*girth[i]*(1.+.083*cos(x*2))
                v=i/(len(curve)-1)
                row.append(self.add(p+offset,mix(WOOD,.84+.38*v+.17*sin(x+.69*i)),3.+.21*sin(x),v))
            if i:self.bridge(prev+[prev[0]],row+[row[0]])
            else:self.faces.append(tuple(reversed(row)))
            prev=row
        self.faces.append(tuple(prev))

    def blade(self,at,along,above,length,kind):
        """Split the lamina along its keel, with asymmetric edges and a bent tip."""
        self.blades+=1
        sense=self.dice.uniform(-1,1)
        wide=along.cross(above).normalized()
        normal=wide.cross(along)
        brightness=self.dice.uniform(.68,1.23)
        tint=(.56,.198,.049) if self.k=='sakura' else (.94+.07*sense,1.+.1*sense,.88-.13*sense)
        fan=kind=='ginkgo'
        def leaf(x,y,z):
            uv=x-3 if fan else x
            pos=at+(wide*(x+.038*sense*y*y)+along*y+normal*(z+.098*sin(y*pi)-.115*y**4+sense*.34*x*y))*length
            c=mix(tint,brightness*(.66+.5*y+.125*sin(8*x+3*y)))
            return self.add(pos,c,uv,y)
        # Two triangles from the node into each stalk.
        stem={'ginkgo':.32,'maple':.26,'plane':.27,'beech':.075}.get(kind,.115)
        root=leaf(0,0,0)
        left=leaf(-.012,stem,.008)
        right=leaf(.012,stem,.008)
        self.faces.append((root,right,left))
        if kind in ('maple','plane'):
            n=7 if kind=='maple' else 5
            radius=.96-stem
            center=leaf(0,stem+.076,.046)
            rim=[left]
            for j in range(n):
                u=2*j/(n-1)-1
                theta=u*(1.68 if n==7 else 1.28)
                h=radius*(1.-(.56 if n==7 else .32)*abs(u)**1.35)
                width=.206 if n==7 else .282
                for off,f in [(width,.62),(0,1),(-width,.66)]:
                    turn=theta-off
                    x=sin(turn)*h*f
                    y=stem+.062+cos(turn)*h*f
                    rim.append(leaf(x,y,.049-.07*abs(u)+(.015 if not off else -.014)))
                if j+1<n:
                    a=theta+(1.68 if n==7 else 1.28)/(n-1)
                    f=.32 if n==7 else .57
                    rim.append(leaf(sin(a)*h*f,stem+.062+cos(a)*h*f,.009))
            rim.append(right)
            for a,b in zip(rim,rim[1:]+rim[:1]):
                self.faces.append((center,b,a))
        elif fan:
            # Three successive folded bands and a central cleft.
            prev=None
            for j in range(11):
                u=(j-5)/5
                a=u*1.16
                h=.66-.097*abs(u)-(.142 if j==5 else .0)
                x,y=sin(a)*h,cos(a)*h
                row=[leaf(x*f,stem+y*f,(.023 if j%2 else -.013)*f-.041*u*u) for f in (.39,1.)]
                if j:
                    self.faces.append((left if j<=5 else right,row[0],prev[0]))
                    if j==6:self.faces.append((left,right,prev[0]))
                    self.bridge(row,prev)
                prev=row
        else:
            # Some teeth are offset to the opposite shoulder.
            profiles={
                'oak':[(.18,.16),(.26,.12),(.4,.235),(.48,.18),(.63,.245),(.72,.19),(.84,.22),(.91,.135)],
                'cherry':[(.13,.124),(.36,.195),(.44,.178),(.53,.202),(.74,.151),(.87,.084)],
                'keyaki':[(.16,.136),(.3,.172),(.36,.141),(.48,.18),(.62,.142),(.68,.16),(.86,.092)],
                'beech':[(.12,.122),(.31,.204),(.48,.219),(.64,.187),(.77,.157),(.91,.085)]
            }
            mid=leaf(0,stem,.02)
            self.faces.append((left,right,mid))
            prev=[left,mid,right]
            for j,(q,w) in enumerate(profiles[kind]):
                y=stem+q*(1.-stem)
                row=[]
                for side in (-1,0,1):
                    x=w*side*(1.+.081*side*sense)
                    t=y+side*.028*sin(j*1.47+.22)
                    row.append(leaf(x,t, .038-.25*abs(x)+.024*side*sin(j*2.21)))
                self.bridge(prev,row)
                prev=row
            tip=leaf(0,1,-.027)
            self.faces.extend([(prev[0],prev[1],tip),(prev[1],prev[2],tip)])

    def blossom(self,at,axis):
        self.flowers+=1
        rim=axis.cross(Y if abs(axis.y)<.91 else X).normalized()
        cross=axis.cross(rim)
        phase=self.dice.random()*tau
        center=self.add(at,(.87,.14,.16),2.,0.)
        for k in range(5):
            x=phase+tau*k/5
            d=rim*cos(x)+cross*sin(x)
            w=axis.cross(d)
            l=self.dice.uniform(.022,.028)
            petals=[]
            for u,v,z in [(-.41,.57,.175),(-.256,.99,.32),(0,.94,.204),(.228,1,.26),(.41,.58,.29)]:
                petals.append(self.add(at+(w*u+d*v+axis*z)*l,(1.,.58+.22*v,.6+.2*v),2.+.5*u,v))
            fold=self.add(at+(d*.51+axis*.076)*l,(1,.47,.59),2.,.5)
            loop=[center]+petals+[center]
            for a,b in zip(loop,loop[1:]):self.faces.append((fold,a,b))
        crown=[]
        for k in range(5):
            x=phase+tau*k/5
            crown.append(self.add(at+(rim*cos(x)+cross*sin(x))*.0037+axis*.007,(1,.52,.052),2.,-1.))
        self.faces.append(tuple(crown))

    def conifer(self):
        pine=self.k=='pine'
        fork=[Vector((.0,-.16,0)),Vector((0,0,0)),Vector((-.006,.085,.014)),Vector((.012,.169,.012)),Vector((.001,.268,.04))]
        self.tube(fork,[.0047,.0038,.0027,.0021,.0011])
        for i in [-1,0,1]:
            if i:
                start=point(fork[1:],.3 if i>0 else .18)
                curve=[start,start+Vector((i*.05,.054,-.005)),start+Vector((i*.078,.14,.038*i))]
                self.tube(curve,[.0024,.0015,.00065],4)
            else:curve=fork[1:]
            count=16 if pine else 44
            for j in range(count):
                t=(j+.69)/count
                if i==0:t=.36+.64*t
                p=point(curve,t)
                axis=(point(curve,t+.018)-p).normalized()
                side=axis.cross(Z).normalized()
                front=side.cross(axis)
                a=j*2.399+1.19*i
                radial=side*cos(a)+front*sin(a)
                upright=radial.cross(axis).normalized()
                for pair in [-1,1] if pine else [0]:
                    self.blades+=1
                    d=(axis*(.27+t)+radial*(1.12-.34*t)+upright*(pair*.143)).normalized()
                    f=(.102 if pine else .028)*(1.16-.25*t)*self.dice.uniform(.79,1.17)
                    width=.0011 if pine else .00168
                    middle=p+f*(d*.54+radial*.093)
                    tint=mix((.71,1,.78),.8+.37*t)
                    r=self.add(p,mix(tint,.6),4.,0.)
                    lo=self.add(middle-upright*width,tint,4.,.5)
                    hi=self.add(middle+upright*width,tint,4.,.5)
                    tip=self.add(p+d*f,mix(tint,1.24),4.,1.)
                    self.faces.extend([(r,lo,hi),(hi,lo,tip)])
        return self

    def grow(self):
        if self.k in ('pine','sugi'):return self.conifer()
        red=self.k=='maple'
        spring=self.k=='sakura'
        wing=self.k in ('beech','keyaki')
        l={'oak':.166,'plane':.171,'maple':.112,'keyaki':.09,'cherry':.111,'beech':.119,'ginkgo':.124,'sakura':.084}[self.k]
        # The flat side branch curls up across the axis of the leader.
        curve=[Vector((0.,-.16,0.)),Vector((0,0,0)),Vector((.009,.085,.013)),Vector((-.013,.155,.037)),Vector((.006,.248,.022))]
        self.tube(curve,[.004,.0033,.0023,.00183,.00084])
        base=point(curve[1:],.24)
        branch=[base,base+Vector((.056,.059,-.027)),base+Vector((.106,.145,-.009))]
        self.tube(branch,[.0024,.0016,.00073],4)
        for j,bough in enumerate([curve[1:],branch]):
            n=(6 if not j else 4) if red else (9 if not j else 6) if wing else (7 if not j else 5)
            if spring:n=6 if not j else 4
            for k in range(n):
                f=(k//2)/(n//2-1) if red else k/(n-1)
                t=.19+.798*f
                pos=point(bough,t)
                axis=(point(bough,t+.01)-pos).normalized()
                side=axis.cross(Z).normalized()
                front=side.cross(axis)
                a=((k//2)*pi*.5+(k%2)*pi if red else k*(pi+.17) if wing else k*2.399)+.17*j+self.dice.uniform(-.19,.19)
                radial=side*cos(a)+front*(sin(a)*.71)
                along=(axis*(.26+.62*f)+radial*(1.19-.33*f)).normalized()
                if spring and k%4!=0:
                    end=pos+along*self.dice.uniform(.031,.062)
                    self.tube([pos,end],[.00078,.00053],3)
                    self.blossom(end,along)
                else:
                    above=(Z+side*self.dice.uniform(-.7,.7)+radial*.27).normalized()
                    self.blade(pos,along,above,l*self.dice.uniform(.84,1.21)*(1.05-.18*f),'cherry' if spring else self.k)
        return self

    def mount(self,group):
        i=KINDS.index(self.k)
        label=f'{i+1:02} · {NAMES[i]} · {self.k}'
        mesh=bpy.data.meshes.new(label)
        mesh.from_pydata(self.pos,[],self.faces)
        mesh.update()
        assert not mesh.validate()
        mesh.shade_smooth()
        dye=mesh.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
        uv=mesh.uv_layers.new(name='Veins')
        for el,col in zip(dye.data,self.rgb):el.color=(*col,1.)
        for el in mesh.loops:uv.data[el.index].uv=self.uv[el.vertex_index]
        ob=bpy.data.objects.new(label,mesh)
        group.objects.link(ob)
        ob['spray']=self.k
        ob['blades']=self.blades
        ob['flowers']=self.flowers
        return ob


def export(scene,target=DATA):
    out={}
    for obj in sorted(scene.objects,key=lambda o:o.name):
        k=obj.get('spray')
        if not k:continue
        assert k not in out and k in KINDS
        m=obj.data
        m.calc_loop_triangles()
        assert all(t.area>1.e-11 for t in m.loop_triangles),k
        col=[round(float(a),4) for c in m.color_attributes['Pigment'].data for a in c.color[:3]]
        uv=[None]*len(m.vertices)
        for l in m.loops:
            key=l.vertex_index
            value=tuple(round(float(a),5) for a in m.uv_layers['Veins'].data[l.index].uv)
            assert uv[key] in (None,value),'Split divergent UVs before export'
            uv[key]=value
        flat=[a for pair in uv for a in pair]
        position=[round(float(a),6) for v in m.vertices for a in v.co]
        faces=[j for t in m.loop_triangles for j in t.vertices]
        assert set(faces)==set(range(len(m.vertices)))
        assert len(col)==len(position) and len(flat)*3==len(col)*2
        out[k]=dict(p=position,i=faces,c=col,u=flat,blades=int(obj['blades']),flowers=int(obj['flowers']))
        print('Spray',k,'triangles',len(faces)//3,'blades',obj['blades'],'flowers',obj['flowers'])
    assert len(out)==len(KINDS)
    Path(target).write_text(json.dumps(out,separators=(',',':'))+'\n')
    return out


def make():
    scene=bpy.context.scene
    if scene.get('wakaba') and bpy.app.driver_namespace.get('wakaba_dir'):
        for ob in list(scene.objects):bpy.data.objects.remove(ob,do_unlink=True)
        for group in list(scene.collection.children):bpy.data.collections.remove(group)
        scene.timeline_markers.clear()
        bpy.data.orphans_purge(do_recursive=True)
    assert not scene.objects
    scene.name='若葉 · Branchlets'
    group=bpy.data.collections.new('若葉 · Sprays')
    scene.collection.children.link(group)
    sprays=[Spray(k).grow().mount(group) for k in KINDS]
    export(scene)
    return scene,sprays


def layout(scene,sprays):
    """A contact sheet with ten extra orthographic cameras for editing."""
    mount=bpy.data.collections.new('台紙 · Paper and headings')
    scene.collection.children.link(mount)
    def place(data,name,position,target=None):
        ob=bpy.data.objects.new(name,data)
        mount.objects.link(ob)
        ob.location=position
        if target is not None:ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
        return ob
    def ink(name,rgb):
        m=bpy.data.materials.new(name)
        m.diffuse_color=(*rgb,1.)
        # Cycles 5 uses the node tree for render colour.
        m.use_nodes=True
        shader=m.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value=(*rgb,1.)
        shader.inputs['Roughness'].default_value=.83
        return m
    paper=ink('鳥の子',(.83,.773,.672))
    printmat=ink('煤',(.012,.023,.018))
    stamp=ink('朱',(.378,.042,.021))
    def strip(x,y,w,h,z,mat):
        mesh=bpy.data.meshes.new(mat.name)
        mesh.from_pydata([(u*w,v*h,0) for u,v in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]],[],[(0,1,2,3)])
        mesh.materials.append(mat)
        return place(mesh,mat.name,(x,y,z))
    strip(0,0,8,8,0,paper)
    fontfile=Path('/System/Library/Fonts/ヒラギノ角ゴシック W5.ttc')
    if not fontfile.exists():fontfile=HERE.parents[1]/'public/assets/fonts/noto-sans-jp.ttf'
    font=bpy.data.fonts.load(str(fontfile))
    letters=[]
    def caption(s,x,y,pt,colour,align='CENTER'):
        data=bpy.data.curves.new(s,'FONT')
        data.body=s
        data.font=font
        data.size=pt
        data.align_x=align
        data.align_y='CENTER'
        data.materials.append(colour)
        letters.append(place(data,s,(x,y,.001)))
    caption('小枝の姿',-1.227,.852,.092,printmat,'LEFT')
    caption('S O R A   C A R S      ／      昭 和 六 十 一 年',1.227,.851,.032,stamp,'RIGHT')
    for y in (.767,-.763):strip(0,y,2.455,.0028,.0002,printmat)
    caption('B R A N C H L E T S      /      道 路 と 森',-1.227,-.845,.034,printmat,'LEFT')
    caption('J A P A N     1 9 8 6',1.227,-.845,.035,stamp,'RIGHT')
    def camera(k,at,target,width):
        cam=bpy.data.cameras.new(k)
        cam.type='ORTHO';cam.ortho_scale=width
        cam.clip_start=.002
        return place(cam,k,at,target)
    scene.camera=camera('00 · Plate',(0,0,3),(0,0,0),2.64)
    scene.timeline_markers.new('Plate',frame=1).camera=scene.camera
    for j,ob in enumerate(sprays):
        k=KINDS[j]; x=(j%5-2)*.492;y=(.5-j//5)*.708
        # Keep stems and flowers independent of the seasonal display tint.
        val=PALETTE[j]
        tint=tuple(((i/255+.055)/1.055)**2.4 for i in [val>>16,(val>>8)&255,val&255])
        dye=ob.data.color_attributes.new(name='Study',type='FLOAT_COLOR',domain='POINT')
        wood=ob.data.color_attributes['Pigment'].data
        uvs=ob.data.uv_layers['Veins'].data
        for loop in ob.data.loops:
            v=loop.vertex_index
            colour=tuple(wood[v].color[:3])
            if uvs[loop.index].uv.x<1.5 or uvs[loop.index].uv.x>3.5:
                colour=tuple(a*b for a,b in zip(colour,tint))
            dye.data[v].color=(*colour,1.)
        material=ink(k,tint)
        m=material.node_tree
        attr=m.nodes.new('ShaderNodeAttribute')
        attr.attribute_name='Study';attr.location=(-390,220)
        surface=m.nodes.get('Principled BSDF')
        m.links.new(attr.outputs[0],surface.inputs['Base Color'])
        surface.inputs['Roughness'].default_value=.68
        ob.data.materials.append(material)
        ob.rotation_euler=(.07,.085*sin(j*2.14),.16+.11*cos(j*1.42))
        coords=[ob.rotation_euler.to_matrix()@v.co for v in ob.data.vertices]
        z=.005-min(v.z for v in coords)
        ob.location=(x-.5*(min(v.x for v in coords)+max(v.x for v in coords)),y+.033-.5*(min(v.y for v in coords)+max(v.y for v in coords)),z)
        caption('%02d'%(j+1),x-.172,y-.281,.038,stamp)
        caption(NAMES[j]+'  '+k.capitalize(),x+.036,y-.281,.038,printmat)
        marker=scene.timeline_markers.new(k,frame=j+2)
        marker.camera=camera(k,(x,y+.032,1),(x,y+.032,0),.81)
    bpy.context.view_layer.update()
    for ob in letters:
        mesh=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        place(mesh,ob.name,ob.location)
        bpy.data.objects.remove(ob,do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    scene.world=bpy.data.worlds.new('North light')
    scene.world.color=(.33,.385,.42)
    for k,at,size,power,col in [('Window',(-1.15,1.4,2.8),1.6,105,(1,.956,.85)),('Bounce',(1.2,-.45,2.1),2.,48,(.82,.91,1.))]:
        light=bpy.data.lights.new(k,'AREA')
        light.size=size;light.energy=power;light.color=col
        place(light,k,at,(0,0,0))
    scene.frame_start=1;scene.frame_end=11;scene.frame_set(1)
    scene.render.engine='CYCLES';scene.cycles.samples=20;scene.cycles.use_denoising=True;scene.cycles.max_bounces=5
    scene.render.resolution_x=1920;scene.render.resolution_y=1350
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.render.filepath='//../../output/realism/thirtyfifth/background/Sprays.png'
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.overlay.show_overlays=False
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.region_3d.view_camera_zoom=6.
    source=bpy.data.texts.get('model.py') or bpy.data.texts.new('model.py')
    source.clear();source.write(Path(__file__).read_text())
    return scene


def build():
    scene,sprays=make()
    layout(scene,sprays)
    marker=scene.get('wakaba')
    if marker:del scene['wakaba']
    try:bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Wakaba.blend'),compress=True)
    finally:
        if marker:scene['wakaba']=True

if __name__=='__main__':build()
