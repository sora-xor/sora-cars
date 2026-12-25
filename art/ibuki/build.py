"""Build the clock station's detail mesh and a presentation of its base building."""
from pathlib import Path
import json
import re
import runpy
from math import sin, cos, tau
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def studio(scene, kit):
    # The race already supplies the underlying station, signs, clock face
    # and shop atlas. Provide a separate, editable stand-in in the studio.
    col = bpy.data.collections.new('02 • Station context and lighting')
    scene.collection.children.link(col)
    view = bpy.context.view_layer
    view.active_layer_collection = view.layer_collection.children[col.name]
    w = kit['Workshop']('Context')
    pt = kit['pt']
    def block(m,x,y,z,a,b,c):
        w.box(m,*pt(x,y,z),a,c,b)
    plaster=w.paint('Render','bdb09d',.8,.02)
    roof=w.paint('Ridge','3c3f4a',.61,.21)
    trim=w.paint('Cast bronze','282635',.51,.43)
    opal=w.paint('Station sign','ffda99',.38,.05,2.76)
    pane=w.paint('Warm interior','ffb760',.28,.12,1.27)
    pane2=w.paint('Warm interior 2','eb8135',.33,.07,.59)
    panel=w.paint('Glass','493943',.17,.44,.13)
    book=[w.paint('Newsstand stock',color,.48,.17,.21) for color in ('d2b97a','8d332e','446479','d7b093')]
    block(plaster,0,5.173,10,20,10.65,16)
    block(plaster,-18,2.77,11,16,5.67,14)
    block(roof,-18,5.657,10.85,16.38,.231,14.63)
    for s in (-1,1):
        w.sheet(plaster,[pt(0,10.46,2),pt(0,15.17,2),pt(s*10,10.46,2)],(0,1,0))
        w.sheet(roof,[pt(x,15.29-.477*abs(x),z) for x,z in [(0,1.4),(s*10.7,1.4),(s*10.7,18.6),(0,18.6)]],(0,0,1))
    block(plaster,0,3.94,-.4,22,.48,4.8)
    block(trim,-18,3.813,3.04,16.2,.31,2.02)
    for x in (-5.2,0,5.2):
        for j in range(4):
            u=x+(j-1.5)*.85
            for k in range(3):
                block(pane if (j+2*k)%4!=0 else pane2,u,5.454+k*1.295,1.922,.81,1.256,.047)
        for y in (4.8,6.09,7.392,8.687):
            block(trim,x,y,1.83,3.47,.102,.17)
    for x in (-21.1,-14.9,-5.6,0,5.6):
        z=3.843 if x<-10 else 1.875
        block(trim,x,1.81,z,5.56,3.58,.19)
        for j in range(6):
            u=x+(j-2.5)*.914
            block(panel if j%2 else pane2,u,1.72,z-.122,.837,2.84,.065)
            block(pane,u,3.28,z-.143,.839,.291,.052)
            for k in range(3):
                block(trim,u,.71+k*.47,z-.183,.841,.11,.091)
        block(trim,x,1.16,z-.265,5.51,.147,.073)
        # Only the preview needs the platform shop fittings. The game
        # uses its own bookstall and travel agency behind these bays.
        if x < -10:
            for j in range(6):
                for k in range(5):
                    h=.571+k*.426
                    u=x+(j-2.5)*.911
                    block(trim,u,h,z-.237,.869,.065,.176)
                    for i in range(4):
                        v=u+(i-1.5)*.177
                        mat=book[(j+k+2*i+k*i)%4]
                        block(mat,v,h+.168,z-.274,.158,.245-.021*((i+j)%4),.082)
                        block(opal,v,h+.21,z-.324,.113,.024,.015)
        else:
            for d in (-1,1):
                block(trim,x+d*.081,1.58,z-.216,.082,2.839,.141)
                block(trim,x+d*.22,1.19,z-.401,.035,.433,.037)
            for j in (-2,2):
                block(trim,x+j*.922,1.89,z-.232,.715,.992,.069)
                block(book[int(abs(x))%4],x+j*.922,1.89,z-.283,.611,.886,.054)
                for h in (1.62,1.7,2.19):
                    block(pane,x+j*.922,h,z-.32,.496,.039,.05)
    w.finish('Base architecture and shop lights')

    block(trim,0,4.495,-2.831,8.7,1.726,.52)
    block(opal,0,4.49,-3.11,8.46,1.55,.035)
    code=(ROOT/'src/game/three/period-city/sakuragicho.ts').read_text()
    strokes=code.split('const glyphs = ',1)[1].split(' as const;',1)[0]
    strokes=re.sub(r'//[^\n]*','',strokes)
    strokes=re.sub(r'(?<!\d)\.(?=\d)','0.',strokes).replace(',\n  ]','\n  ]')
    for i,glyph in enumerate(json.loads(strokes)):
        for a,b,c,d in glyph:
            def at(x,y):
                return pt(3.4-i*1.86-.122*x,5.1-.122*y,-3.144)
            w.bar(trim,at(a,b),at(c,d),.114,.124)
    w.rod(opal,pt(0,12.4,1.846),pt(0,12.4,1.789),1.038,48)
    def dial(t,r,z):
        return pt(sin(t)*r,12.4+cos(t)*r,z)
    for i in range(12):
        t=i*tau/12
        w.bar(trim,dial(t,.748,1.75),dial(t,.955,1.75),.092)
    for t,r in ((-2.9,.64),(1.09,.832)):
        w.bar(trim,dial(t,-.12,1.742),dial(t,r,1.742),.094)
    w.finish('Station dial and nameboard')

    ground=w.paint('Wet paving','403e4a',.29,.27)
    tree=ground.node_tree
    noise=tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=860
    relief=tree.nodes.new('ShaderNodeBump')
    relief.inputs['Strength'].default_value=.29
    relief.inputs['Distance'].default_value=.016
    tree.links.new(noise.outputs['Fac'],relief.inputs['Height'])
    tree.links.new(relief.outputs['Normal'],tree.nodes['Principled BSDF'].inputs['Normal'])
    block(ground,0,-.133,0,290,.18,290)
    w.finish('Wet apron')

    def put(label,data,loc,target):
        obj=bpy.data.objects.new(label,data)
        col.objects.link(obj)
        obj.location=loc
        obj.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
        return obj
    for pos,power,size,tint,at in [
        ((-19,19,23),6280,22,(.58,.69,1),(-5,0,5)),
        ((4,26,16),5700,11,(1,.73,.47),(0,-1,5)),
        ((14,-16,24),9600,17,(.45,.6,1),(0,-6,7)),
        ((0,5,3),430,6,(1,.51,.17),(0,-1,8)),
        ((-22,6,3),680,8,(1,.54,.21),(-17,-3,4))]:
        data=bpy.data.lights.new('Evening',type='AREA')
        data.color,data.energy,data.size=tint,power,size
        put('Evening',data,pos,at)
    for x in (-8.64,8.64):
        lamp=bpy.data.lights.new('Wash',type='POINT')
        lamp.color,lamp.energy,lamp.shadow_soft_size=(1,.47,.167),138,1.3
        put('Plaza light',lamp,(x,.04,7.26),(0,0,6))
    for name,loc,at,lens in [
        ('03 • Arrival',(-41,20,4.8),(-8,-5,6.12),42),
        ('02 • Clock',(-11,19,7.35),(-1,-1,9.28),40),
        ('01 • Station square',(-24,49,7.46),(-6.51,-4.81,6.27),40)]:
        scene.camera=put(name,bpy.data.cameras.new(name),loc,at)
        scene.camera.data.lens=lens
    scene.world=bpy.data.worlds.new('Blue hour')
    scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.011,.021,.068,1.)
    scene.render.engine='CYCLES'
    scene.cycles.samples=24
    scene.cycles.use_denoising=True
    scene.view_settings.view_transform='AgX'
    scene.render.resolution_x=1920
    scene.render.resolution_y=970
    scene.render.resolution_percentage=100


def build():
    scene=bpy.context.scene
    if scene.objects and not scene.get('ibuki'):
        raise RuntimeError('Use an empty Blender session')
    scene['ibuki']=True
    scene.name='桜木町駅 • 1986'
    for group in list(scene.collection.children):
        for obj in list(group.objects):
            bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.collections.remove(group)
    scene.unit_settings.system='METRIC'
    group=bpy.data.collections.new('01 • Ibuki')
    scene.collection.children.link(group)
    view=bpy.context.view_layer
    view.active_layer_collection=view.layer_collection.children[group.name]
    kit=runpy.run_path(str(HERE/'hall.py'))
    kit['model']()
    view.update()
    dest=ROOT/'public/assets/models/ibuki'
    dest.mkdir(parents=True,exist_ok=True)
    runpy.run_path(str(HERE.parent/'bake.py'))['bake']('ibuki',group,(0,0,0),dest)
    studio(scene,kit)
    view.active_layer_collection=view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Ibuki.blend'),compress=True)


if __name__=='__main__':
    build()
