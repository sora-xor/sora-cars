"""屋根 • Equipment and joinery for a 1986 skyline. Local +Y faces the street."""
from math import cos, sin, pi, tau
from pathlib import Path
from runpy import run_path
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/models/nokiba'
Workshop = run_path(str(HERE.parent/'roads/coachworks.py'))['Workshop']
bake = run_path(str(HERE.parent/'bake.py'))['bake']

def palette():
    p=Workshop('Nokiba').paint
    global patina,nickel,coal,wire,enamel,zinc,cedar,ash,glaze,rust,lip,ceramic
    patina=p('Patinated copper','587472',.51,.32)
    nickel=p('Drawn aluminium','c0bdb0',.33,.61)
    coal=p('Recess','201e21',.87,.04)
    wire=p('Feeder','42393a',.64,.04)
    enamel=p('Enamel','a8a994',.42,.17)
    enamel['dye']=True
    zinc=p('Galvanized rail','828583',.44,.48)
    cedar=p('Planed cedar','774b32',.73,.02)
    ash=p('Charred lath','442d22',.78,.02)
    glaze=p('Smoked clay','454751',.36,.16)
    lip=p('Tile rim','77777a',.43,.09)
    rust=p('Rinsed iron','7d4837',.71,.28)
    ceramic=p('Porcelain','e4d3ae',.36,.04)

def kemuri():
    w=Workshop('Kemuridashi')
    # The weather skirt intersects both tiled slopes. The socket below
    # the opening fits over a raised ridge cap up to 26 cm high.
    w.box(ash,0,0,-.014,1.82,.98,.65)
    w.box(patina,0,0,.22,1.944,1.136,.139)
    w.box(coal,0,0,.661,1.71,.908,.752)
    for s in [-1,1]:
        for j in range(5):
            w.box(cedar,0,.489*s,.391+j*.126,1.71,.095,.066)
            w.box(ash,.882*s,0,.391+j*.126,.092,1.034,.071)
        for x in (-.847,0,.847):
            w.box(ash,x,.508*s,.679,.089,.135,.887)
        for y in (-.52,0,.52):
            w.box(cedar,.91*s,y,.681,.077,.079,.877)
    w.box(cedar,0,0,1.061,2.05,1.241,.121)
    w.finish('Louvres and copper apron')
    for s in (-1,1):
        w.box(ash,0,.702*s,1.026,2.39,.132,.154)
        w.bar(glaze,(-.581,0,1.332),(-.581,s*.846,1.102),1.215,.096)
        w.bar(glaze,(.602,0,1.332),(.602,s*.846,1.102),1.153,.096)
        for j in range(11):
            x=(j-5)*.227
            w.rod(glaze,(x,0,1.393),(x,s*.838,1.153),.063,6)
            w.rod(lip,(x,s*.836,1.153),(x,s*.875,1.147),.077,8)
    w.rod(glaze,(-1.258,0,1.421),(1.258,0,1.421),.127,10)
    for s in (-1,1):
        w.rod(lip,(1.236*s,0,1.421),(1.287*s,0,1.421),.14,10)
        w.rod(glaze,(1.272*s,0,1.421),(1.31*s,0,1.421),.096,9)
    w.finish('Overlapping pantiles and barge ends')

def onigawara():
    w=Workshop('Kawara')
    # Side-facing ridge end. The finial is a cast peony and two scrolls.
    w.box(glaze,0,0,.12,.427,.46,.329,.05)
    for i in range(3):
        w.box(lip,0,0,.061+i*.11,.47,.51,.045)
    w.rod(glaze,(-.29,0,.354),(.237,0,.354),.157,10)
    w.rod(glaze,(.164,0,.29),(.316,0,.29),.299,14)
    w.rod(lip,(.312,0,.297),(.35,0,.297),.223,13)
    w.rod(glaze,(.341,0,.297),(.407,0,.297),.11,8)
    for i in range(7):
        a=i*tau/7
        w.rod(glaze,(.345,.13*cos(a),.297+.13*sin(a)),(.39,.163*cos(a),.297+.163*sin(a)),.046,5)
    for s in (-1,1):
        w.tube(glaze,[(.23,s*y,z) for y,z in [(.06,.42),(.23,.33),(.387,.18),(.51,.147),(.561,.207),(.513,.257),(.47,.238)]],.064,6)
        w.rod(glaze,(.13,s*.09,.22),(.13,s*.448,.052),.123,7)
    w.finish('Cast ridge finial')

def yagi():
    w=Workshop('Television')
    # A separate VHF array below a UHF array on a tubular mast. Use
    # polygonal cross sections on these subpixel components.
    w.rod(zinc,(0,0,-.46),(0,0,2.886),.037,7)
    for s in (-1,1):
        for t in (-1,1):
            w.rod(zinc,(0,0,.743),(s*.343,t*.315,-.22),.022,5)
        w.rod(wire,(0,0,1.304),(s*.85,0,-.09),.009,4)
    for z in (.14,.74,1.32,2.02,2.687):
        w.rod(rust,(0,0,z-.042),(0,0,z+.043),.058,7)
    for z,length,count,width in [(2.018,1.603,6,1.59),(2.698,1.16,10,.43)]:
        w.rod(zinc,(-length*.34,0,z),(length*.73,0,z),.027,6)
        for j in range(count):
            x=length*(j/(count-1)-.32)
            h=width*.5*(1.13 if j==0 else .89-j/count*.19)
            w.rod(nickel,(x,-h,z+.025),(x,h,z+.025),.018,5)
            if j==1:
                w.box(coal,x,0,z+.036,.115,.184,.111)
                w.box(ceramic,x,.071,z+.037,.12,.041,.083)
    w.tube(wire,[(-.21,0,2.691),(-.106,.063,2.304),(-.196,.07,2.036),
        (-.05,.056,1.735),(-.058,.04,.621),(-.218,.045,.092),(-.662,.043,-.044)],.015,5)
    w.finish('Mast, insulator, feed and directors')

def monitor():
    w=Workshop('Monitor')
    w.box(coal,0,0,.127,3.754,1.17,1.56)
    for s in (-1,1):
        w.box(enamel,1.887*s,0,.11,.109,1.25,1.57)
        for x in (-1.803,-.9,0,.9,1.803):
            w.box(zinc,x,.655*s,.24,.102,.13,1.46)
        for j in range(6):
            w.box(zinc,0,.656*s,.13+j*.133,3.753,.092,.076)
            w.box(enamel,0,.723*s,.155+j*.133,3.74,.058,.033)
        w.box(rust,0,.71*s,.041,3.924,.13,.106)
        w.bar(enamel,(0,.91*s,.922),(0,0,1.174),4.174,.1)
        for x in range(-4,5):
            w.bar(zinc,(x*.466,.934*s,.975),(x*.466,0,1.237),.047,.078)
    w.box(zinc,0,0,1.247,4.2,.227,.134)
    w.finish('Louvred factory roof lantern')

def cooler():
    w=Workshop('Water plant')
    for x in (-.79,.79):
        for y in (-.73,.73):
            w.box(zinc,x,y,.279,.179,.18,.68)
            w.box(ash,x,y,.073,.31,.297,.161)
    for z,h,r,m in [(.52,.142,1.37,zinc),(.726,.298,1.297,enamel),
                    (1.547,1.367,1.192,coal),(2.33,.294,1.343,enamel),
                    (2.494,.041,1.36,zinc),(2.576,.15,1.21,enamel),
                    (2.754,.297,.864,enamel),(2.921,.058,.91,zinc)]:
        w.rod(m,(0,0,z-h/2),(0,0,z+h/2),r,16)
    for j in range(11):
        z=.927+.116*j
        w.rod(patina,(0,0,z-.04),(0,0,z+.029),1.294,16)
    for j in range(10):
        a=j*tau/10
        x,y=1.29*cos(a),1.29*sin(a)
        w.rod(enamel,(x,y,.836),(x,y,2.26),.057,5)
    w.rod(coal,(0,0,2.942),(0,0,2.969),.809,18)
    for j in range(6):
        a=pi*j/6
        x,y=.84*cos(a),.84*sin(a)
        w.rod(zinc,(-x,-y,2.981),(x,y,2.981),.016,4)
    w.rod(enamel,(0,0,2.965),(0,0,3.079),.18,9)
    w.finish('Cooling vessel and guard')
    for y in (-.227,.227):
        w.tube(zinc,[(1.485,y,.072),(1.485,y,2.681),(1.399,y,2.796),(1.2,y,2.744),(1.16,y,2.461)],.039,6)
        for z in (.775,2.31):
            w.rod(zinc,(1.206,y,z),(1.497,y,z),.047,6)
    for j in range(9):
        w.rod(zinc,(1.488,-.24,.237+.265*j),(1.488,.24,.237+.265*j),.03,5)
    w.tube(patina,[(-1.081,0,2.301),(-1.472,0,2.301),(-1.587,0,2.171),
            (-1.587,0,.471),(-1.53,0,.325),(-1.04,0,.245),(-.96,0,-.08)],.091,8)
    for z in (.57,2.018):
        w.rod(rust,(-1.587,0,z),(-1.587,0,z+.065),.133,7)
    w.finish('Access ladder and pipework')

def build():
    scene=bpy.context.scene
    assert not scene.objects
    scene.name='屋根 • District roofs'
    scene.unit_settings.system='METRIC'
    DEST.mkdir(exist_ok=True,parents=True)
    palette()
    view=bpy.context.view_layer
    for name,make,at in [('kemuri',kemuri,(.7,1.8,0)),('onigawara',onigawara,(-1.92,2,.38)),
                  ('yagi',yagi,(4.67,.3,0)),('monitor',monitor,(.5,-1.82,0)),('cooler',cooler,(-3.95,-1.06,0))]:
        group=bpy.data.collections.new(name)
        scene.collection.children.link(group)
        view.active_layer_collection=view.layer_collection.children[name]
        make()
        for ob in group.objects:
            ob.location=at
            for f in ob.data.polygons:
                f.use_smooth=True
            ob.data.set_sharp_from_angle(angle=.88)
        view.update()
        bake(name,group,at,DEST)
        for ob in group.objects:
            bevel=ob.modifiers.new('Edge return','BEVEL')
            bevel.width=.006
            bevel.segments=3
            bevel.angle_limit=.84
            bevel.harden_normals=True
    view.active_layer_collection=view.layer_collection
    scene.world=bpy.data.worlds.new('Warm grey')
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.185,.224,.265,1)
    scene.render.engine='CYCLES'
    scene.cycles.samples=24
    scene.render.resolution_x=1650
    scene.render.resolution_y=990
    scene.render.resolution_percentage=100
    def aim(data,pt):
        ob=bpy.data.objects.new(data.name,data)
        scene.collection.objects.link(ob)
        ob.location=pt
        ob.rotation_euler=(Vector((0,0,1))-Vector(pt)).to_track_quat('-Z','Y').to_euler()
        return ob
    for name,at,rgb,energy in [('Sun',(-5,6,10),(1,.82,.648),3600),('Sky',(3,-5,7),(.76,.81,1),2520)]:
        light=bpy.data.lights.new(name,'AREA')
        light.size=5.8
        light.color,light.energy=rgb,energy
        aim(light,at)
    camera=bpy.data.cameras.new('Rooftops')
    camera.type='ORTHO'
    camera.ortho_scale=13
    scene.camera=aim(camera,(6,18,8))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                v=area.spaces.active
                v.region_3d.view_perspective='CAMERA'
                v.shading.color_type='MATERIAL'
                v.overlay.show_overlays=False
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Nokiba.blend'),compress=True)

if __name__=='__main__':
    build()
