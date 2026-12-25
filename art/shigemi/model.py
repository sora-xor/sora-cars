"""茂み • Study the cross sections of the Wakaba branches in a full crown.
Run from an empty Blender file. Coordinates are metres with +Z up.
"""
import bpy,math,json
from math import sin,cos,tau,pi
from mathutils import Vector
from pathlib import Path
from random import Random

HERE=Path(__file__).resolve().parent
GAME=HERE.parents[1]/'src/game/three/real'
KINDS=['ginkgo','keyaki','sakura','maple','oak','beech','cherry','plane','sugi','pine']
DYES=[(1,.64,.032),(.24,.47,.095),(1,.67,.67),(.74,.054,.012),(.21,.354,.065),
      (.53,.224,.043),(.155,.29,.058),(.305,.48,.102),(.062,.159,.079),(.057,.133,.079)]

def mix(a,b,t):return a+(b-a)*t
def clipped(f,a,b):return max(a,min(b,f))
def quant(values,t):
    a=sorted(values)
    return a[round(t*(len(a)-1))]

class Branches:
    def __init__(self,form):
        self.form=form
        self.xyz=[];self.faces=[];self.colors=[];self.cut=[]
    def shoot(self,foot,direction,roll,scale,tone):
        m=direction.normalized()
        v=m.cross(Vector((0,1,0)) if abs(m.y)<.95 else Vector((0,0,1))).normalized()
        u=m.cross(v).normalized()
        x=v*cos(roll)+u*sin(roll)
        z=x.cross(m)
        a=self.form['p'];uv=self.form['u'];c=self.form['c'];ix=self.form['i']
        start=len(self.xyz)
        for i in range(len(a)//3):
            j=3*i
            self.xyz.append(foot+scale*(a[j]*x+(a[j+1]+.16)*m+a[j+2]*z))
            wood=2.5<uv[2*i]<3.5
            self.cut.append(not wood)
            self.colors.append(tuple(min(1,c[j+k]*(.88 if wood else tone[k])) for k in range(3))+(1,))
        self.faces.extend([tuple(start+ix[j+k] for k in range(3)) for j in range(0,len(ix),3)])
    def place(self,key,offset,col,mat):
        data=bpy.data.meshes.new('枝葉 · '+key)
        data.from_pydata(self.xyz,[],self.faces)
        data.update()
        assert not data.validate()
        color=data.color_attributes.new(name='Leaf dye',type='FLOAT_COLOR',domain='POINT')
        mask=data.attributes.new(name='blade',type='BOOLEAN',domain='POINT')
        for i,leaf in enumerate(self.cut):
            color.data[i].color=self.colors[i];mask.data[i].value=leaf
        data.materials.append(mat)
        ob=bpy.data.objects.new(key,data);ob['shigemi']=key
        col.objects.link(ob);ob.location=offset
        return ob

def sample(scene,output=GAME/'shigemi.json'):
    profiles={}
    for obj in scene.objects:
        if 'shigemi' not in obj:continue
        mesh=obj.data
        name=obj['shigemi']
        mask=mesh.attributes['blade'].data
        points=[p.co.copy() for p in mesh.vertices if mask[p.index].value]
        assert len(points)>360
        # The four wedges follow the upper and lower pairs of shoots.
        # X spans the fan, Z runs from collar to apex. Y measures thickness.
        if name!='matsu':
            x,y,z=zip(*points)
            lo,hi=quant(z,.05),quant(z,.95)
            left,right=quant(x,.05),quant(x,.95)
            depth=quant(y,.94)-quant(y,.06)
            radius=((hi-lo)+(right-left))*.25
            mid=Vector((mix(left,right,.5),0,mix(lo,hi,.5)))
            bends=[]
            for sx,sz in [(-1,-1),(1,-1),(1,1),(-1,1)]:
                wedge=[p for p in points if sx*(p.x-mid.x)>0 and sz*(p.z-mid.z)>0]
                assert len(wedge)>28
                bends.append((quant([p.y for p in wedge],.87)-quant([p.y for p in wedge],.13))/(2*radius))
            # Keep the two diagonal centres fixed. Use the RMS thickness
            # of the four wedges and measure their lateral bias.
            spread=math.sqrt(sum(d*d for d in bends)/4)
            fold=clipped(spread*.81,.206,.485)
            roll=(bends[0]+bends[3]-bends[1]-bends[2])*.31
            twist=(bends[0]+bends[1]-bends[2]-bends[3])*.31
            profiles[name]=[round(d,5) for d in (fold,roll,twist,depth/(radius*2))]
        else:
            # Sample the pruned pine in 16 directions, excluding isolated
            # long needles. Neighbouring sectors overlap across the seam.
            ring=[]
            for k in range(16):
                a=tau*k/16
                rays=[(p.x*cos(a)+p.y*sin(a),p.z) for p in points if
                      p.x*cos(a)+p.y*sin(a)>.47 and abs(p.x*sin(a)-p.y*cos(a))<.189]
                assert len(rays)>18
                r,h=zip(*rays)
                ring.append([round(t,5) for t in (quant(r,.925),quant(h,.09),quant(h,.91))])
            profiles[name]=ring
    assert sorted(profiles)==sorted(KINDS+['matsu'])
    output.write_text(json.dumps(profiles,sort_keys=True,separators=(',',':'))+'\n')
    print('Measured',len(profiles),'profiles',sum(len(o.data.polygons) for o in scene.objects if o.type=='MESH'),'faces')
    return profiles

def build():
    scene=bpy.context.scene
    assert not scene.objects
    scene.name='茂み · Layers of the canopy'
    clusters=bpy.data.collections.new('枝葉 · Crown specimens')
    pad=bpy.data.collections.new('黒松 · Black pine')
    for col in (clusters,pad):scene.collection.children.link(col)
    scene.world=bpy.data.worlds.new('Morning')
    scene.world.color=(.147,.194,.218)
    mat=bpy.data.materials.new('Young foliage')
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    col=nodes.new('ShaderNodeVertexColor');col.layer_name='Leaf dye';col.location=(-675,290)
    bs=nodes.get('Principled BSDF')
    mat.node_tree.links.new(col.outputs['Color'],bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value=.79
    forms=json.loads((GAME/'wakaba.json').read_bytes())
    for i,k in enumerate(KINDS):
        sprays=Branches(forms[k])
        rng=Random(i*177+16)
        # Seven shoots break at successive angles about a shared stem.
        for j in range(7):
            sign=1 if j%2 else -1
            yaw=sign*(.29+.22*(j//2)) if j else .035
            depth=sin(2.39996*j+.51*i)*(.39+.033*(i%4))
            direction=Vector((sin(yaw),depth,cos(yaw)))
            roll=sign*(.19+.18*(j%3))+.13*sin(i)
            light=.83+.19*rng.random()
            sprays.shoot(Vector((0,0,0)),direction,roll,1.05-.028*j,tuple(c*light for c in DYES[i]))
        sprays.place(k,((i%5-2)*.877,-2.45,.11 if i<5 else -.567),clusters,mat)
    p=Branches(forms['pine']);rng=Random(9182)
    for j in range(16):
        a=j*tau/16
        r=.575+.072*cos(5*a)+.048*sin(3*a)
        h=.056*cos(3*a+.34)+.028*sin(7*a)
        for n in range(7):
            t=n*tau/7
            b=a+.36*sin(t)+.036*rng.uniform(-1,1)
            z=.22+.58*sin(t)+.32*rng.random()
            parent=Vector((r*.84*cos(a),r*.84*sin(a),h-.104))
            direction=Vector((cos(b),sin(b),z))
            p.shoot(parent,direction,rng.uniform(-1.6,1.6),.95+.185*rng.random(),tuple(c*(.9+.19*z) for c in DYES[-1]))
    for j in range(48):
        a=j*2.39996
        r=.31*math.sqrt((j+.5)/48)
        p.shoot(Vector((r*cos(a),r*sin(a),-.14)),Vector((.44*cos(a),.44*sin(a),1)),a,.85+rng.random()*.28,DYES[-1])
    p.place('matsu',(0,0,0),pad,mat)
    def put(obj,pt,target):
        scene.collection.objects.link(obj);obj.location=pt
        obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
    for i,(name,eye,at,w) in enumerate([
            ('Sprays',(0,-8,1.18),(0,-2.45,.043),4.55),
            ('Kuro matsu',(2.51,-3.54,.56),(0,0,.041),2.28),
            ('Needles',(1.95,-2.47,1.18),(.39,-.68,.048),.77)],1):
        camera=bpy.data.cameras.new(name)
        camera.type='ORTHO';camera.ortho_scale=w
        obj=bpy.data.objects.new(name,camera)
        put(obj,eye,at)
        scene.timeline_markers.new(name,frame=i).camera=obj
        if i==1:scene.camera=obj
        for group,hidden in [(pad,i==1),(clusters,i!=1)]:
            for ob in group.objects:
                ob.hide_render=hidden;ob.keyframe_insert(data_path='hide_render',frame=i)
    for name,pt,energy,size,color in [('Sun',(-3.15,-3.28,4.4),540,1.86,(1,.81,.58)),('Sky',(2.48,-4,2.52),235,3.78,(.72,.84,1)),('Rim',(.8,2.86,1.26),365,1.76,(1,.92,.75))]:
        d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.size=size;d.color=color
        put(bpy.data.objects.new(name,d),pt,(0,-1,0))
    scene.frame_end=3;scene.frame_set(1)
    scene.render.engine='CYCLES';scene.cycles.samples=18;scene.cycles.use_denoising=True
    scene.render.resolution_x=1728;scene.render.resolution_y=910
    scene.render.image_settings.file_format='PNG'
    bpy.context.view_layer.update()
    bpy.data.texts.load(str(HERE/'model.py'),internal=True)
    print(sample(scene))
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Shigemi.blend'),compress=True)
if __name__=='__main__':build()
