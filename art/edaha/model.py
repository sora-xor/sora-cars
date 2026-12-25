"""枝葉 · Layered boughs in local metres. Bake from +XZ, looking down +Y."""
from pathlib import Path
from math import sin,cos,pi,tau
from random import Random
from struct import pack
from zlib import compress,crc32
import bpy,json,runpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
TARGET=ROOT/'public/assets/r37/nature/edaha.png'
TILES=['oak','maple','beech','maple','keyaki','ginkgo','plane','cherry','sakura','sakura','pine','pine','pine','pine','sugi','sugi']
N=256
X,Y,Z=(V(a) for a in ((1,0,0),(0,1,0),(0,0,1)))
DYE={'oak':(.184,.27,.065),'maple':(.66,.053,.011),'beech':(.51,.21,.048),
     'keyaki':(.117,.255,.047),'ginkgo':(.78,.58,.025),'plane':(.21,.38,.07),
     'cherry':(.142,.282,.079),'sakura':(.98,.86,.9),'pine':(.073,.177,.074),'sugi':(.065,.172,.096)}
def unit(v):return v.normalized()
def point(seq,t):
    k=t*(len(seq)-1);n=min(int(k),len(seq)-2)
    return seq[n].lerp(seq[n+1],k-n)

class Bough:
    def __init__(self,i):
        self.i=i;self.kind=TILES[i]
        self.u=Random(1986+i*271).uniform
        self.vertices=[];self.faces=[];self.colors=[];self.tissue=[]
        self.tone=DYE[self.kind]
        self.count=0
    def add(self,p,light,pigment=None):
        self.vertices.append(p)
        self.colors.append(tuple(min(1,a*light) for a in (pigment or self.tone))+(1.,))
        self.tissue.append(-.68 if pigment else light)
        return len(self.vertices)-1
    def join(self,a,b):
        for i in range(1,len(a)):
            self.faces.append((a[i-1],a[i],b[i],b[i-1]))
    def twig(self,start,end,r,bow,steps=5,n=6):
        x=unit((end-start).cross(Y))
        path=[]
        for j in range(steps+1):
            t=j/steps
            p=start.lerp(end,t)+bow*(4*t*(1-t))
            path.append(p)
            y=unit(x.cross(end-start+bow*(4-8*t)))
            ring=[]
            for k in range(n):
                a=k*tau/n
                v=p+(cos(a)*x+sin(a)*y)*r*(1-.8*t)
                ring.append(self.add(v,.68+.2*cos(a)+.31*t,(.159,.086,.031)))
            if j:self.join(prev+[prev[0]],ring+[ring[0]])
            else:self.faces.append(tuple(reversed(ring)))
            prev=ring
        self.faces.append(tuple(ring))
        return path
    def shoot(self,form,base,d,roll,scale):
        forward=unit(d)
        right=unit(forward.cross(Y))
        axis=right*cos(roll)+forward.cross(right)*sin(roll)
        normal=axis.cross(forward)
        p,c,u,ix=[form[k] for k in ('p','c','u','i')]
        root=len(self.vertices)
        curl=self.u(-.44,.35)
        tint=self.u(.74,1.16)
        for n in range(0,len(p),3):
            x,y,z=p[n:n+3];y+=.16
            pos=base+scale*(axis*(x+curl*y*y)+forward*y+normal*(z+.095*sin(8*y)*x))
            dye=c[n:n+3]
            wood=2.5<u[n//3*2]<3.5
            light=(.77+.49*y)*tint
            self.add(pos,light,dye if wood else None)
            if not wood:
                self.colors[-1]=tuple(min(1,dye[k]*self.tone[k]*light) for k in range(3))+(1.,)
                self.tissue[-1]*=.49+.51*max(dye)
        self.faces.extend(tuple(root+ix[k+j] for j in range(3)) for k in range(0,len(ix),3))
        self.count+=1
    def needle(self,p,d,up,L,bright,r):
        # Paired, arched needles have separate bases and a shallow keel.
        u=self.u
        x=unit(d.cross(up));n=unit(x.cross(d))
        tip=u(-.205,.28)
        for j in range(5):
            t=j*.25
            v=p+L*(d*t+n*(.16*sin(pi*t)+tip*t*t))
            w=r*(1-.91*t**3)
            row=[self.add(v+w*(x*k+n*(1-abs(k))*.72),bright*(.66+.55*t+.145*k)) for k in (-1,0,1)]
            if j:self.join(prev,row)
            prev=row
        self.count+=1
    def pine(self):
        u=self.u
        top=self.i>=12
        root=V((u(-.08,.08),.03,-.015 if top else -.32))
        for j in range(12):
            a=j*2.39996
            if top:
                end=V((.255*cos(a),u(-.18,.18),.263*sin(a)))
            else:
                f=(j-5.5)/5.5
                end=V((.294*f,u(-.16,.19),.108-.12*f*f+u(-.094,.078)))
            shaft=self.twig(root,end,.009,V((.026,.029,-.041)),6)
            for k in range(3):
                base=point(shaft,.48+.26*k)
                d=unit(end-root)+V((u(-.67,.67),u(-.41,.41),u(-.42,.77)))
                d=unit(d)
                tip=base+.128*d
                bud=self.twig(base,tip,.006,V((.004,.006,.012)),4,5)
                x=unit(d.cross(Y));n=x.cross(d)
                for h in range(27):
                    f=h/26
                    phi=h*2.39996
                    p=point(bud,.21+.78*f)
                    outward=x*cos(phi)+n*sin(phi)
                    length=u(.066,.158)
                    bright=u(.73,1.28)
                    for sign in [-1,1]:
                        v=unit(d*(.52+.69*f)+outward*(.75-.49*f)+.068*sign*x)
                        self.needle(p,v,Y,length*u(.92,1.05),bright,u(.00091,.00153))
    def grow(self,forms):
        u=self.u
        if self.kind=='pine':
            self.pine()
            return
        root=V((u(-.132,.127),.02,-.405))
        stem=self.twig(root,V((u(-.067,.071),-.046,.147)),.011,V((.028,-.038,.012)),10,7)
        for j in range(7):
            side=-1 if j%2==0 else 1
            base=point(stem,.108+.141*j)
            tip=base+V((side*u(.068,.157),u(-.057,.054),u(.027,.119)))
            branch=self.twig(base,tip,.007,V((0,.013,-.02)),6,5)
            for k in range(3):
                bud=point(branch,.24+.38*k)
                direction=V((side*(.36+.3*k+u(-.45,.27)),u(-1.1,1.09),u(-.224,1.01)+j*.075))
                self.shoot(forms[self.kind],bud,direction,u(-1.34,1.33),u(.56,.83))
        for j in range(3):
            self.shoot(forms[self.kind],stem[-1],V((.58*(j-1),u(-.53,.53),1)),u(-1.12,1.12),.736)
    def place(self,collection,mat):
        # Fit the front projection without stretching leaf aspect ratios.
        v=self.vertices
        centre=V((0,0,0))
        for k in range(3):centre[k]=.5*(max(a[k] for a in v)+min(a[k] for a in v))
        scale=.468/max(max(abs(a[k]-centre[k]) for a in v) for k in [0,2])
        name=f'{self.i+1:02} · {self.kind}'
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata([(v-centre)*scale for v in self.vertices],[],self.faces)
        mesh.update()
        assert not mesh.validate()
        mesh.materials.append(mat)
        tint=mesh.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
        tint.data.foreach_set('color',[v for c in self.colors for v in c])
        dye=mesh.attributes.new(name='Tissue',type='FLOAT',domain='POINT')
        dye.data.foreach_set('value',self.tissue)
        obj=bpy.data.objects.new(name,mesh)
        collection.objects.link(obj)
        obj.location=((self.i%4-1.5)*1.11,0,(self.i//4-1.5)*1.14)
        obj['tile']=self.i;obj['shoots_or_needles']=self.count
        return obj

def studio(scene,items):
    def add(name,data,pos,aim):
        ob=bpy.data.objects.new(name,data);scene.collection.objects.link(ob)
        ob.location=pos;ob.rotation_euler=(V(aim)-ob.location).to_track_quat('-Z','Y').to_euler()
        return ob
    for i,(name,light,where,size,col) in enumerate([('Sun',465,(-1.72,-3.4,3.66),2.35,(1,.84,.62)),('Sky',230,(2,-4,1.58),4,(.71,.82,1)),('Transmission',560,(0,2,2),2.15,(1,.86,.68))]):
        l=bpy.data.lights.new(name,'AREA');l.size=size;l.color=col;l.energy=light
        add(name,l,where,(0,0,0))
    scene.world=bpy.data.worlds.new('Overcast sky');scene.world.color=(.175,.19,.205)
    for i,(name,index,width) in enumerate([('Crown studies',None,4.68),('Aki',1,1.04),('Black pine',10,1.055),('Sakura',8,.96)],1):
        cam=bpy.data.cameras.new(name);cam.type='ORTHO';cam.ortho_scale=width
        at=V((0,0,0)) if index is None else items[index].location
        ob=add(name,cam,at+V((.0,-3,0) if index is None else (1.4,-3,.8)),at)
        scene.timeline_markers.new(name,frame=i).camera=ob
        if i==1:scene.camera=ob
        for obj in items:
            obj.hide_render=index is not None and obj!=items[index]
            obj.keyframe_insert(data_path='hide_render',frame=i)
    scene.frame_end=4;scene.frame_set(1)
    scene.render.resolution_x=scene.render.resolution_y=1600
    scene.render.image_settings.file_format='PNG'
    scene.render.engine='CYCLES';scene.cycles.samples=16;scene.cycles.use_denoising=True

def build():
    scene=bpy.context.scene
    assert not scene.objects
    scene.name='枝葉 · Layers of a bough'
    group=bpy.data.collections.new('昭和六十一年 · 1986')
    scene.collection.children.link(group)
    mat=bpy.data.materials.new('Leaf pigment');mat.use_nodes=True
    tree=mat.node_tree
    col=tree.nodes.new('ShaderNodeVertexColor');col.layer_name='Pigment'
    bs=tree.nodes.get('Principled BSDF')
    tree.links.new(col.outputs['Color'],bs.inputs['Base Color']);bs.inputs['Roughness'].default_value=.74
    forms=json.loads((ROOT/'src/game/three/real/wakaba.json').read_bytes())
    items=[]
    for i in range(16):
        b=Bough(i);b.grow(forms);items.append(b.place(group,mat))
    studio(scene,items)
    bpy.context.view_layer.update()
    bpy.data.texts.load(str(HERE/'model.py'),internal=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Edaha.blend'),compress=True)
    print('Saved',sum(len(o.data.polygons) for o in items),'faces',flush=True)

def chunk(k,d):
    return pack('>I',len(d))+k+d+pack('>I',crc32(k+d))
def byte(x):return max(0,min(255,int(.5+255*x)))

def sample(scene,output=TARGET):
    atlas=bytearray(3*16*N*N)
    items=sorted([o for o in scene.objects if 'tile' in o],key=lambda o:o['tile'])
    assert len(items)==16
    rays=[V(d).normalized() for d in [(-.4,-.61,.92),(.53,-.19,.9),(.25,.62,.73),(-.8,.27,.62)]]
    for i,ob in enumerate(items):
        mesh=ob.data
        verts=[v.co.copy() for v in mesh.vertices]
        fields=mesh.attributes['Tissue'].data
        faces=[tuple(p.vertices) for p in mesh.polygons]
        age=[sum(fields[j].value for j in f)/len(f) for f in faces]
        tree=BVHTree.FromPolygons(verts,faces)
        hits=0
        for y in range(N):
            for x in range(N):
                count=0;lit=0.;tissue=0.
                for j,sun in enumerate(rays):
                    p,n,k,_=tree.ray_cast(V(((x+.25+(j%2)*.5)/N-.5,-1,(y+.25+(j//2)*.5)/N-.5)),Y)
                    if p is None:continue
                    count+=1
                    d=tree.ray_cast(p+sun*.0012,sun,.36)[3]
                    light=1 if d is None else .15+.83*d/(d+.084)
                    lit+=light*(.67+.33*abs(n.dot(sun)))
                    # Low blue values mark a woody axis. A tall shoot
                    # facing the lens receives a lighter, younger tint.
                    tissue+=max(.044,min(.98,.49*age[k]+.23-.62*p.y))
                hits+=count
                u=3*((4*N-1-(i//4*N+y))*4*N+i%4*N+x)
                atlas[u:u+3]=bytes((byte(count*.25),byte(lit*.25),byte(tissue*.25)))
        print(i,ob.name,len(mesh.polygons),ob['shoots_or_needles'],round(hits/(4*N*N),5),flush=True)
    data=b''.join(b'\0'+atlas[i:i+12*N] for i in range(0,len(atlas),12*N))
    output.parent.mkdir(exist_ok=True,parents=True)
    output.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',pack('>IIBBBBB',4*N,4*N,8,2,0,0,0))+chunk(b'IDAT',compress(data,9))+chunk(b'IEND',b''))
if __name__=='__main__':
    build();sample(bpy.context.scene)
