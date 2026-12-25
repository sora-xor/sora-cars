"""木口 • Anatomy of a rounded twig end. Run from an empty Blender 5.3 scene."""
import bpy,json
from math import pi,cos,sin,tau,atan2,hypot
from mathutils import Vector
from pathlib import Path

HERE=Path(__file__).resolve().parent
EXPORT=HERE.parents[1]/'src/game/three/real/komi.json'

def profile(scene,out=EXPORT):
    # Sample the geometric mean surface slope across each circular band.
    result={}
    for ob in scene.objects:
        if not ob.get('komi'):continue
        positions=ob.data.vertices
        def read(first,n):
            return [positions[i].co for i in range(first,first+n)]
        def measure(first,n):
            points=read(first,n)
            return sum(p.z for p in points)/n,sum(hypot(p.x,p.y) for p in points)/n
        sides=ob['sides']
        height=positions[ob['apex']].co.z
        assert .4<height<2
        rows=[measure(ob['mouth'],sides),measure(ob['roll'],2*sides),measure(ob['crown'],sides),(height,0)]
        values=[]
        for i in range(3):
            z,r=rows[i]
            u,v=rows[i+1]
            assert z<u and r>v
            before=atan2(rows[i-1][1]-r,z-rows[i-1][0]) if i>0 else 0.
            after=atan2(r-v,u-z)
            angle=(before+after)*.5
            values.append([round(z/height,6),round(r,6),round(cos(angle),6),round(sin(angle),6)])
        result[ob['komi']]=values
    assert set(result)=={'shoot','bough'}
    out.write_text(json.dumps(result,sort_keys=True,separators=(',',':'))+'\n')
    print('Measured',result)

def specimen(scene,name,n,pos,roll,crown,angle,mat):
    verts=[]; faces=[]
    def ring(z,r,k):
        start=len(verts)
        for q in range(k):
            a=q*tau/k
            verts.append((r*cos(a),r*sin(a),z))
        return [start+i%k for i in range(k+1)]
    prior=None
    for z,r in [(-5.5,1.55),(-3.31,1.36),(-1.99,1.28),(-1.11,1.244),(-.53,1.13),(0,1)]:
        cur=ring(z,r,n)
        if prior is not None:
            for i in range(n):
                faces.append((prior[i],prior[i+1],cur[i+1],cur[i]))
        else:faces.append(tuple(reversed(cur[:-1])))
        prior=cur
    a=cur;b=ring(*roll,n*2);c=ring(*crown,n);pole=len(verts)
    verts.append((0,0,.8))
    for i in range(n):
        k=2*i
        faces.extend([(a[i],b[k+1],b[k]),(a[i],a[i+1],b[k+1]),(b[k+2],b[k+1],a[i+1]),
                      (b[k],b[k+1],c[i]),(b[k+1],c[i+1],c[i]),(c[i+1],b[k+1],b[k+2]),
                      (c[i],c[i+1],pole)])
    g=bpy.data.meshes.new(name);g.from_pydata(verts,[],faces);g.update()
    assert not g.validate()
    g.shade_smooth()
    o=bpy.data.objects.new(name,g);scene.collection.objects.link(o)
    for key,value in dict(komi=name,sides=n,mouth=a[0],roll=b[0],crown=c[0],apex=pole).items():o[key]=value
    o.location=pos;o.rotation_euler=(.24,angle,0)
    g.materials.append(mat)
    return o

def build():
    scene=bpy.context.scene
    assert not scene.objects
    scene.name='木口 • End turns'
    bark=bpy.data.materials.new('Cortex');bark.use_nodes=True
    t=bark.node_tree
    def node(n,x,y):
        out=t.nodes.new('ShaderNode'+n);out.location=(x,y);return out
    tex=node('TexCoord',-1220,90)
    ve=node('VectorMath',-960,91);ve.operation='MULTIPLY'
    ve.inputs[1].default_value=(2.6,2.6,1)
    t.links.new(tex.outputs['Generated'],ve.inputs[0])
    noise=node('TexNoise',-710,92)
    t.links.new(ve.outputs[0],noise.inputs['Vector'])
    noise.inputs['Scale'].default_value=18
    noise.inputs['Detail'].default_value=4.5
    ramp=node('ValToRGB',-445,143)
    strip=ramp.color_ramp;strip.elements[0].position=.16;strip.elements[0].color=(.038,.012,.003,1)
    strip.elements[1].position=.79;strip.elements[1].color=(.268,.11,.023,1)
    t.links.new(noise.outputs[0],ramp.inputs[0])
    bsdf=t.nodes.get('Principled BSDF')
    t.links.new(ramp.outputs[0],bsdf.inputs[0])
    bump=node('Bump',-330,-150);bump.inputs['Strength'].default_value=.53;bump.inputs['Distance'].default_value=.042
    t.links.new(noise.outputs[0],bump.inputs['Height']);t.links.new(bump.outputs[0],bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value=.64
    a=specimen(scene,'shoot',6,(-1.75,0,.21),(.358,.833),(.694,.423),.27,bark)
    b=specimen(scene,'bough',8,(1.65,.15,.08),(.32,.851),(.679,.458),.27,bark)
    def place(d,v,target):
        o=bpy.data.objects.new(d.name,d);scene.collection.objects.link(o);o.location=v
        o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
        return o
    camera=bpy.data.cameras.new('End grain')
    camera.type='ORTHO';camera.ortho_scale=7.16
    scene.camera=place(camera,(1.6,-8.2,2.4),(-.13,0,-.59))
    for name,v,w,size,col in [('Sun',(-3,-5,7),945,3.1,(1.,.82,.57)),('Sky',(2,-1,6),536,5.6,(.69,.84,1.)),('Edge',(3,1,2),364,3,(1,.73,.49))]:
        source=bpy.data.lights.new(name,'AREA');source.energy=w;source.size=size;source.color=col
        place(source,v,(0,0,-.52))
    scene.world=bpy.data.worlds.new('Shade')
    scene.world.color=(.042,.062,.063)
    scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True
    scene.render.resolution_x=1280;scene.render.resolution_y=810
    scene.render.image_settings.file_format='PNG'
    bpy.data.texts.load(str(HERE/'model.py'),internal=True)
    for o in (a,b):o.select_set(True)
    bpy.context.view_layer.objects.active=a
    profile(scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Komi.blend'),compress=True)

if __name__=='__main__':build()
