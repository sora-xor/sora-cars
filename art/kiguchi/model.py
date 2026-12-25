"""木口 • Closed shoot and old pruning scar in Blender 5.3.

Run with a clean factory scene. Local +Z follows the wood. Radius at the
last full ring is one, and every cross section is ordered from +X.
"""
from math import exp,hypot,sin,cos,tau,sqrt
from pathlib import Path
from random import Random
import bpy,json
from mathutils import Vector

HERE=Path(__file__).resolve().parent
GAME=HERE.parents[1]/'src/game/three/real/kiguchi.json'
N=96

def measure(scene,out=GAME):
    result={}
    for ob in scene.objects:
        if 'kiguchi' not in ob:continue
        key=ob['kiguchi']
        vertices=ob.data.vertices
        def sample(row):
            return [v.co for v in vertices[row*N:(row+1)*N]]
        # Choose eight vertices for a bough and six for a new shoot.
        # The densest ring at the roll has double that count.
        n=ob['sides']
        w=sample(ob['mouth'])
        h=sample(ob['bend'])
        e=sample(ob['edge'])
        a=sample(ob['scar'])
        b=sample(ob['heart'])
        end=vertices[-1].co
        assert abs(end.z-.8)<1.e-4
        def ring(row,count):
            return [[round(hypot(p.x,p.y),5),round(p.z/end.z,5)] for p in row[::N//count]]
        shaft=ring(w,n)
        roll=ring(h,n*2)
        edge=ring(e,n)
        for j in range(n):
            assert 1.1>shaft[j][0]>roll[2*j][0]>edge[j][0]>.25
            assert .22<roll[2*j][1]<.64<edge[j][1]<.996
        def mean(row):
            return round(sum(hypot(q.x-end.x,q.y-end.y) for q in row)/len(row),5)
        result[key]={'mouth':shaft,'roll':roll,'edge':edge,
            'scar':[mean(a),mean(b)],'drift':[round(end.x,5), round(end.y,5)]}
    assert len(result)==2
    out.write_text(json.dumps(result,sort_keys=True,separators=(',',':'))+'\n')
    print('Kiguchi',len(result),'specimens',sum(len(ob.data.polygons) for ob in scene.objects if ob.type=='MESH'),'faces')

def specimen(scene,key,x,phase,n,mat):
    rng=Random(521+n)
    points=[];quads=[];pigment=[]
    old=n==8
    core=.29 if old else .19
    heart=.104 if old else .069
    dx,dy=(.064,-.036) if old else (-.043,.055)
    lenticels=[(rng.uniform(0,tau),rng.uniform(-4.5,-.08),rng.uniform(.058,.18),rng.uniform(.021,.034)) for _ in range(128)]
    def ring(z,r,tilt,scar=0.):
        start=len(points)
        for i in range(N):
            a=tau*i/N
            ribs=.022*sin(3*a+phase-.12*z)+.012*cos(5*a+.35*phase+.51*z)+.011*sin(a*2-phase)
            striae=.006*sin(13*a+.24*z)+.003*cos(27*a+phase)+rng.uniform(-.003,.003)
            pits=0.
            if z<0:
                for u,v,w,h in lenticels:
                    if abs(z-v)>.12:continue
                    d=((abs((a-u+tau*.5)%tau-tau*.5)/w)**2+((z-v)/h)**2)
                    pits+=.036*exp(-d*1.6)-.009*exp(-((d-1)/.54)**2)
            extent=r*(1+ribs+striae)+pits
            skew=tilt*(.66*sin(2*a+phase)+.34*cos(4*a-phase))
            t=max(z,0)/.8
            points.append((extent*cos(a)+dx*t*t,extent*sin(a)+dy*t*t,z+skew))
            hue=(1.02+.13*sin(5*a+phase)+.07*sin(19*a+phase)+.21*ribs+14*pits)*rng.uniform(.84,1.14)
            tint=(.116,.051,.024) if old else (.164,.058,.019)
            pigment.append(tuple(c*(hue+scar) for c in tint)+(1.,))
            if start:
                j=start+i;l=start+(i+1)%N
                quads.append((j-N,l-N,l,j))
        if not start:quads.append(tuple(reversed(range(N))))
        return start//N
    for j in range(78):
        t=1-j/78
        ring(-4.55*t,1+.56*t+.019*sin(10*t),.011)
    mouth=ring(0.,1.,0)
    for j in range(1,11):
        t=j*.1
        ring(.32*t,1.-.12*t*t,.026*t)
    bend=ring(.354,.848,.028)
    for j in range(1,11):
        q=.29+.036*j
        ring(.8*sin(q*1.45),.85*cos((q-.29)*2.76),.024)
    edge=ring(.709,.455,.016,.12)
    ring(.731,.409,.008,.24)
    ring(.754,.361,.006,.12)
    ring(.765,.332,.006,-.17)
    if not old:
        ring(.769,.299,.005,-.21)
        ring(.774,.253,.006,-.08)
    scar=ring(.778,core,.005,.36)
    ring(.789,.91*core,.004,.41)
    ring(.782,.8*core,.003,-.32)
    ring(.777,.68*core,.003,-.48)
    centre=ring(.791,heart,.002,-.19)
    ring(.797,.5*heart,.001,.15)
    p=len(points)
    points.append((dx,dy,.8));pigment.append((.129,.049,.019,1))
    for i in range(N):quads.append((p-N+i,p-N+(i+1)%N,p))
    mesh=bpy.data.meshes.new(key)
    mesh.from_pydata(points,[],quads);mesh.update()
    assert not mesh.validate()
    mesh.shade_smooth()
    paint=mesh.color_attributes.new(name='Cork',type='FLOAT_COLOR',domain='POINT')
    for i,col in enumerate(pigment):paint.data[i].color=col
    ob=bpy.data.objects.new(key,mesh);scene.collection.objects.link(ob);mesh.materials.append(mat)
    ob.location=(x,0,.1);ob.rotation_euler=(.51 if old else .28,.31 if old else -.18,0.)
    for prop,v in dict(kiguchi=key,mouth=mouth,bend=bend,edge=edge,scar=scar,heart=centre,sides=n).items():ob[prop]=v
    return ob

def build():
    scene=bpy.context.scene
    assert not scene.objects
    scene.name='木口 · Closure of the shoot'
    bark=bpy.data.materials.new('Weathered cork');bark.use_nodes=True
    t=bark.node_tree
    def node(n,x,y):
        out=t.nodes.new('ShaderNode'+n);out.location=(x,y);return out
    paint=node('VertexColor',-490,300);paint.layer_name='Cork'
    tex=node('TexCoord',-1250,80)
    ve=node('VectorMath',-990,84);ve.operation='MULTIPLY';ve.inputs[1].default_value=(2.2,2.2,1)
    t.links.new(tex.outputs['Object'],ve.inputs[0])
    noise=node('TexNoise',-715,86);t.links.new(ve.outputs[0],noise.inputs['Vector'])
    noise.inputs['Scale'].default_value=12
    noise.inputs['Detail'].default_value=4.5
    bsdf=t.nodes.get('Principled BSDF')
    t.links.new(paint.outputs[0],bsdf.inputs[0])
    bump=node('Bump',-345,-96);bump.inputs['Strength'].default_value=.51;bump.inputs['Distance'].default_value=.045
    t.links.new(noise.outputs[0],bump.inputs['Height']);t.links.new(bump.outputs[0],bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value=.67
    a=specimen(scene,'shoot',-1.22,.29,6,bark)
    b=specimen(scene,'bough',1.12,3.54,8,bark)
    def place(d,v,target):
        o=bpy.data.objects.new(d.name,d);scene.collection.objects.link(o);o.location=v
        o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
        return o
    cam=bpy.data.cameras.new('Fold of the cork');cam.type='ORTHO';cam.ortho_scale=5.83
    scene.camera=place(cam,(-1.2,-7.6,3.84),(-.01,0,-.31))
    for name,v,w,size,col in [('Sun',(-3,-4,7),735,3.1,(1.,.82,.63)),('Sky',(2,-1,6),555,5.6,(.69,.84,1.)),('Edge',(3,2,1),480,3,(1,.75,.56))]:
        source=bpy.data.lights.new(name,'AREA');source.energy=w;source.size=size;source.color=col
        place(source,v,(0,0,-.47))
    scene.world=bpy.data.worlds.new('Shade')
    scene.world.color=(.038,.064,.058)
    scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True
    scene.render.resolution_x=1280;scene.render.resolution_y=810
    scene.render.image_settings.file_format='PNG'
    bpy.data.texts.load(str(HERE/'model.py'),internal=True)
    for o in (a,b):o.select_set(True)
    bpy.context.view_layer.objects.active=a
    measure(scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Kiguchi.blend'),compress=True)

if __name__=='__main__':build()
