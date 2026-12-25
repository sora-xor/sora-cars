"""Rail planters for the onsen galleries. +Y faces the street, Z up."""
from pathlib import Path
import runpy
import random
from math import cos, sin, tau, pi
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
DEST = ROOT.parents[1] / 'public/assets/models/tsutsuji'
Workshop = runpy.run_path(str(ROOT.parent / 'roads/coachworks.py'))['Workshop']


def tsutsuji():
    w = Workshop('躑躅')
    timber = w.paint('Cedar', 'ffdca6', .55, .03)
    timber['dye'] = True
    edge = w.paint('Heartwood','ac6038',.59,.04)
    dark = w.paint('Soil','362523',.94,.01)
    iron = w.paint('Clamps','49322f',.4,.65)
    bronze = w.paint('Studs','cca05c',.33,.72)
    w.box(dark,0,0,.123,1.22,.255,.178,.02)
    for side in (-1,1):
        for z in (.078,.177):
            w.box(timber,0,side*.135,z,1.26,.03,.094,.007)
            w.box(edge,side*.627,0,z,.033,.302,.094,.006)
        w.box(edge,0,side*.136,.216,1.282,.041,.022,.006)
        x = side*.434
        w.box(iron,x,0,.017,.054,.318,.034)
        for s in (-1,1):
            w.box(iron,x,s*.158,.123,.054,.022,.219,.005)
            w.box(iron,x,s*.066,-.076,.054,.017,.166)
            for z in (.075,.183):
                w.rod(bronze,(x,s*.166,z),(x,s*.178,z),.013,6)
    w.finish('Cedar boards and forged rail saddles')
    rng = random.Random(1986)
    leaves = [w.paint('Leaf %d'%i,col,.55,.03,.061) for i,col in enumerate(
        ('385330','748443','52723a','96a94a','4d5427','b5ba56'))]
    branch = w.paint('Stem','675539',.67,.04)
    flowers = [w.paint('Petal %d'%i,col,.78,.01,.24) for i,col in enumerate(
        ('cf2548','f65570','ff8396','ffcfba','f59681'))]
    def leaf(root,a,length,slope):
        v = length*Vector((cos(a),sin(a),slope))
        side = length*Vector((-.32*sin(a),.32*cos(a),0))
        mid = root + .51*v + Vector((0,0,.033))
        tip = root + v
        m = leaves[rng.randrange(len(leaves))]
        for s in (-1,1):
            p = mid+s*side-Vector((0,0,.016))
            f = w.ring([root,mid,p] if s>0 else [root,p,mid])
            w.face(m,f)
            w.face(m,f[::-1])
            f = w.ring([mid,tip,p] if s>0 else [mid,p,tip])
            w.face(m,f)
            w.face(m,f[::-1])

    def flower(c,cream):
        norm = Vector((rng.uniform(-.88,.88),1,rng.uniform(-.43,.7))).normalized()
        u,v = w.axes((0,0,0),norm)
        r = rng.uniform(.041,.063)
        rim=[]
        for j in range(10):
            a = j*tau/10
            rim.append(c+r*((u*cos(a)+v*sin(a))*(1 if j%2 else .63)
                            +norm*(.82 if j%2 else .49)))
        mid = w.ring([c])[0]
        ring = w.ring(rim)
        for j in range(10):
            w.face(flowers[(3+j%2) if cream else rng.randrange(3)], [mid,ring[j-1],ring[j]])

    for i in range(7):
        base = Vector((.175*(i-3),0,.19))
        h = (.213,.305,.234,.194,.28,.352,.24)[i]
        for j in range(4):
            a = j*pi/2 + .8*i
            top = base + Vector((.125*cos(a),.139*sin(a),h*rng.uniform(.61,1.13)))
            w.rod(branch,base,top,.008,4)
            for k in range(7):
                p = base.lerp(top,.4+.1*k)
                leaf(p,a+k*2.4,rng.uniform(.089,.153),rng.uniform(-.26,.64))
            if top.y > -.054:
                flower(top,i in (2,5))
                flower(top+Vector((.052,.033,-.065)),i in (2,5))
        w.finish('Azalea %d'%(i+1))
    for i,(x,count) in enumerate(((-.57,4),(-.325,8),(-.244,5),(.064,4),(.38,7),(.53,3))):
        p = Vector((x,.072,.253))
        for j in range(count):
            q = Vector((x+.046*sin(i+j*.71),.226+.03*sin(j),.25-.085*j))
            w.rod(branch,p,q,.006,4)
            for s in (-1,1):
                leaf(q,.86+s*1.08+.58*sin(i+j),rng.uniform(.081,.125),-.47)
            p = q
    w.finish('Trailing vines')


def studio(scene):
    # The inspection rig stays out of the runtime mesh.
    group = bpy.data.collections.new('Studio')
    scene.collection.children.link(group)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[group.name]
    target = Vector((0, .02, .08))

    def aim(data, pos):
        obj = bpy.data.objects.new(data.name, data)
        group.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (target - Vector(pos)).to_track_quat('-Z','Y').to_euler()
        return obj

    for label,pos,watts,colour in [
            ('Room',(.36,-.89,.88),54,(1,.52,.25)),
            ('Sky',(-.34,.87,1.89),47,(.69,.82,1)),
            ('Lamp',(-1.12,1.47,.04),38,(1,.75,.55))]:
        lamp = bpy.data.lights.new(label,type='AREA')
        lamp.energy, lamp.size, lamp.color = watts, 1.1, colour
        aim(lamp,pos)
    for label,pos in [('Saddle',(-1.93,-1.55,-.36)), ('From the street',(.85,2.84,-.51))]:
        scene.camera = aim(bpy.data.cameras.new(label),pos)
        scene.camera.data.lens = 48
    scene.world = bpy.data.worlds.new('Twilight')
    scene.world.color = (.036,.045,.073)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    scene.render.resolution_x, scene.render.resolution_y = 1400, 1080
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection


def build():
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Open a fresh, empty Blender scene')
    scene.name = '躑躅 • 1986'
    scene.unit_settings.system = 'METRIC'
    view = bpy.context.view_layer
    bake = runpy.run_path(str(ROOT.parent / 'bake.py'))['bake']
    DEST.mkdir(parents=True, exist_ok=True)
    group = bpy.data.collections.new('tsutsuji')
    scene.collection.children.link(group)
    view.active_layer_collection = view.layer_collection.children[group.name]
    tsutsuji()
    view.update()
    bake(group.name,group,(0,0,0),DEST)
    studio(scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Tsutsuji.blend'),compress=True)


if __name__ == '__main__':
    build()
