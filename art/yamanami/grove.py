"""Six tree studies. Reduce their branch joints and projected crowns for the Real renderer."""
from math import cos, sin, sqrt, pi, tau
from pathlib import Path
from random import Random
from runpy import run_path
import json
import bpy
from mathutils import Vector as V

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1]/'src/game/three/real'
Workshop = run_path(str(HERE.parent/'roads/coachworks.py'))['Workshop']
SPECS = [
    # Nominal height, maximum half width, clear bole, sun and shade leaves.
    ('sugi', 20, 2.72, 5.7, ['263b30','345043','46634d','597654','75915d']),
    ('sugiYoung', 18, 2.16, 3.8, ['1d362d','274138','3d614a','55724b','789758']),
    ('sugiOld', 21, 3.15, 7.4, ['23332e','30473d','3f5a4c','537155','78965b']),
    ('oak', 13, 4.27, 4.2, ['263b20','3b552c','5b733a','78843b','9e9b50']),
    ('beech', 13.5, 4.06, 4.6, ['584321','896626','aa8124','c9942a','e3b63c']),
    ('maple', 9.5, 5.05, 2.1, ['5a2019','882e23','af3c21','d24c22','ef7830']),
]
UP = V((0,0,1))
def ray(a):
    return V((cos(a),sin(a),0))

def cm(p):
    # Convert Blender to the right handed game frame, Y up.
    return [round(c*100) for c in (p.x,p.z,-p.y)]

def tree(index, spec):
    name, H, R, base, colours = spec
    rand = Random(8608+index)
    dice, u = rand.random, rand.uniform
    cedar = index < 3
    w = Workshop(name)
    bark = w.paint('Bole','584432' if index!=4 else '897763',.92,0)
    leaf = [w.paint('Shoot %s'%k,c,.8,0) for k,c in enumerate(colours)]
    skeleton, clusters = [], []
    def limb(points,radii,segments=5,keep=False):
        if keep:
            skeleton.append([cm(p)+[round(r*1000)] for p,r in zip(points,radii)])
        initial = None
        for j,p in enumerate(points):
            axis = (points[min(j+1,len(points)-1)]-points[max(0,j-1)]).normalized()
            if initial is None:
                initial = axis.orthogonal().normalized()
            v = axis.cross(initial).normalized()
            initial = v.cross(axis)
            row = w.ring([p+radii[j]*(initial*cos(a*tau/segments)+v*sin(a*tau/segments)) for a in range(segments)])
            if j:
                w.bridge(bark,prev,row)
            prev=row
        w.face(bark,row)
    def sprig(p, direction, size, light):
        # Narrow fans of cedar scales or alternating ovoid broad leaves.
        side = direction.cross(UP).normalized()
        bend = UP*u(-.12,.35)
        tip = p+(direction+bend)*size
        for k in range(7):
            f = (k+.4)/7
            spur = side*(1 if k%2 else -1)
            begin = p.lerp(tip,f)
            if cedar:
                v = (direction*.36+spur*(.34-.18*f)+UP*.13)*size
                h = (UP+spur*u(-1,1))*(size*.106)
            else:
                v = (direction*.26+spur*.29+UP*u(-.11,.35))*size
                h = (UP*u(-.7,.75)+direction)*size*.135
            mid = begin+v*.45
            tint = max(0,min(4,int(light+u(-.8,1.45))))
            w.face(leaf[tint],w.ring((begin,mid+h,begin+v,mid-h)))
    def tuft(root,axis,width,height,light):
        clusters.append(cm(root)+[round(width*100),round(height*100),round(100*light)])
        for k in range(11 if cedar else 24):
            a = k*2.39996 + u(-.35,.35)
            pole = ray(a)
            breadth = sqrt(dice())
            offset = pole*(width*breadth)+UP*(height*(u(-.32,.98)-breadth*.31))
            tip = root+offset
            mid = root+offset*.52-UP*height*.16
            limb([root,mid,tip],[.018,.012,.004],3)
            for j in range(6):
                end = (axis*.5+ray(a+j*2.4)*.81+UP*u(-.17,.52)).normalized()
                sprig(mid.lerp(tip,j/5),end,width*u(.47,.76),light+offset.z*.89)
    lean=ray(dice()*tau)*u(.19,.51)
    def core(z):
        return UP*z + lean*((z/H)**1.38 if z>0 else 0) + ray(z*.52)*(.062*sin(z))
    if cedar:
        levels=[-.42,.12,base*.75,base,base+(H-base)*.39,base+(H-base)*.77,H]
        limb([core(z) for z in levels],[.025+.342*(1-z/H)**.94 for z in levels],10,True)
        for j in range(22):
            t=j/22
            z=base+(H-base)*t
            span=R*((1-t)**.86)*(.69+.31*min(1,t*6))
            for i in range(4 if t<.8 else 3):
                a = j*2.4+i*pi*.5+u(-.26,.26)
                out=ray(a)
                start=core(z+u(-.15,.15))
                mid=start+out*(span*.37)-UP*(.47*(1-t))
                tip=start+out*(span*u(.62,.96))+UP*(t*.85-.42+u(-.29,.19))
                limb([start,mid,tip],[.045*(1-t)+.009,.024,.004],4)
                tuft(tip,out,max(.17,span*.34),.62-.34*t,1.16+t*1.9+u(-.4,.4))
                if t<.87:
                    tuft(mid.lerp(tip,.32),out,max(.18,span*.26),.49,1+t)
        for j in range(14):
            tuft(core(H-j*.37),UP,.16+.047*j,.43,2.85-j*.05)
    else:
        # Carry the stem through a series of staggered crotches. Set the
        # weight of the maple to one side, as at the edge of a clearing.
        spread=H-base
        sway=ray(dice()*tau)*(.67 if name!='maple' else 1.12)
        stem=[core(-.45),core(.14),core(base*.63)-sway*.24,core(base)]
        for j in range(1,5):
            stem.append(core(base+j*.127*spread)+sway*j*.28+ray(j*2.32)*.283)
        limb(stem,[.37,.288,.254,.208,.171,.146,.098,.046],9,True)
        # Low, wide scaffold limbs under a maple. Taller leaders and
        # smaller raised fans in the upper part of a beech or oak.
        for j in range(12):
            a = j*2.39996+u(-.22,.22)
            f = j/11
            origin=stem[3+round(4*f)]
            aim = core(base+spread*(.29+.51*f))+ray(a)*(R*(.68-.51*f))+sway*(f*.85)
            mid = origin.lerp(aim,.41)+ray(a+u(-1,1))*.52
            elbow=mid.lerp(aim,.48)+ray(a+pi*.5)*u(-.54,.43)-UP*.22
            limb([origin,mid,elbow,aim],[.108-.037*f,.073,.052,.039],6,True)
            for s in [-1,1]:
                shoot=elbow+ray(a+s*1.34)*R*u(.16,.37)+UP*spread*u(.092,.182)
                limb([elbow,shoot],[.038,.007],4)
                tuft(shoot,ray(a+s),R*u(.16,.23),u(.68,1.13),.74+f*1.3)
            for k in range(3):
                turn=a+(k-1)*.91+u(-.51,.51)
                target=aim+ray(turn)*R*u(.17,.32)+UP*(H-base)*u(.034,.176)
                elbow=aim.lerp(target,.48)-UP*u(.04,.27)+ray(turn-1.5)*.18
                limb([aim,elbow,target],[.047,.031,.013],4)
                for l in range(3):
                    end=target+ray(turn+l*2.4)*u(.29,.66)+UP*u(-.34,.38)
                    limb([target,end],[.025,.009],3)
                    tuft(end,ray(turn),R*u(.13,.192),u(.61,.99),1.13+f*1.54+u(-.44,.34))
    w.finish('Whorls' if cedar else 'Scaffold and terminal fans')
    ob=list(bpy.context.collection.objects)[-1]
    ob.location.x=[-18,-11,-4,5.4,16,27.3][index]
    # Orthographic skyline, taking the highest projected vertex in each bin.
    xz=[(v.co.x,v.co.z) for v in ob.data.vertices]
    lo=min(x for x,z in xz)
    hi=max(x for x,z in xz)
    profile=[0.]*128
    for x,z in xz:
        col=min(127,int(128*(x-lo)/(hi-lo)))
        profile[col]=max(z,profile[col])
    top=max(profile)
    print(name,len(ob.data.vertices),round(hi-lo,2),round(top,2),len(clusters),flush=True)
    return [round(z/top,3) for z in profile],dict(limbs=skeleton,fans=clusters)

def studio(scene):
    scene.world=bpy.data.worlds.new('High overcast')
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.65,.731,.83,1)
    scene.render.engine='CYCLES'
    scene.cycles.samples=6
    scene.render.resolution_x=2048
    scene.render.resolution_y=910
    scene.render.resolution_percentage=100
    def aim(data,at,look):
        ob=bpy.data.objects.new(data.name,data)
        bpy.context.collection.objects.link(ob)
        ob.location=at
        ob.rotation_euler=(V(look)-V(at)).to_track_quat('-Z','Y').to_euler()
        return ob
    sun=bpy.data.lights.new('Winter sun','SUN')
    sun.energy=3.8
    sun.angle=.15
    sun.color=(1,.812,.617)
    aim(sun,(-8,-8,14),(0,0,0))
    camera=bpy.data.cameras.new('Elevation')
    camera.type='ORTHO'
    camera.ortho_scale=57
    scene.camera=aim(camera,(5.9,-67,10.3),(5.9,0,10.3))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                v=area.spaces.active
                v.region_3d.view_perspective='CAMERA'
                v.shading.color_type='MATERIAL'
                v.overlay.show_overlays=False

def build():
    scene=bpy.context.scene
    assert not scene.objects
    scene.name='山並み • Forest studies'
    scene.unit_settings.system='METRIC'
    rigs,profiles={},{'cedar':[],'broad':[]}
    for i,spec in enumerate(SPECS):
        silhouette, rig=tree(i,spec)
        profiles['cedar' if i<3 else 'broad'].append(silhouette)
        rigs[spec[0]]=rig
    note='// Generated by art/yamanami/grove.py from six Blender tree studies.\n'
    source=note+'export const treeProfiles = '+json.dumps(profiles,separators=(',',':'))+';\n'
    (SRC/'nature-profiles.ts').write_text(source)
    (SRC/'yamanami.json').write_text(json.dumps(rigs,separators=(',',':'))+'\n')
    studio(scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Yamanami.blend'),compress=True)

if __name__=='__main__':
    build()
