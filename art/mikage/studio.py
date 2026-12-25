"""Only for the Cycles study. In the race the live city supplies the shell,
office windows, rain-slick ground, lighting and the roofline."""
import bpy
from mathutils import Vector
from random import Random


def stage(scene, group, kit):
    half, bay = kit['HALF'], kit['BAY']
    w = kit['Workshop']('Quayside')
    p, box = w.paint, w.box
    buff = p('Concrete','998977',.86,.025)
    granite = p('Foundation','706764',.77,.11)
    trim = p('Flashing','485559',.43,.43)
    bronze = p('Sashes','3b3633',.36,.39)
    dark = p('Glass','212531',.16,.43)
    on = [p('Occupied '+str(i), col,.31,.19,strength)
          for i,(col,strength) in enumerate([('ffb678',.78),('ffcf99',.94),('ffdfac',1.65),('a8acb1',.53)])]
    rand = Random(86)
    d=21.203
    box(buff,0,-d/2,13.277,half*2,d,26.554)
    box(granite,0,-d/2,.337,half*2+.19,d+.17,.825)
    box(trim,0,-d/2,26.945,half*2+.76,d+.76,.161)
    box(buff,0,-d/2,26.719,half*2+.59,d+.59,.317)
    box(granite,7,-10,27.871,9,8,2.161)
    box(trim,7,-10,29.022,9.48,8.48,.136)
    for i in range(-2,3):
        box(buff,1.9*i,2.1,4.05,.598,.598,8.1)
    box(buff,0,1.3,8.406,8.8,2.6,.6)
    box(granite,0,1.313,-.09,8.68,2.626,.213)
    box(buff,0,2.817,-.047,5.83,.398,.124)
    w.finish('Shell • fourteen bays')
    def glazing(x,z,a,b,side=False):
        def part(m,u,v,w,h,depth):
            if side: box(m,-half-depth,-x-u,z+v,.055,w,h)
            else: box(m,x+u,depth,z+v,w,.055,h)
        part(bronze,0,0,a+.152,b+.155,.049)
        light=rand.random()>.46
        paint=rand.choice(on)
        for s in (-1,1):
            part(paint if light else dark,s*a/4,0,a*.5-.062,b,.085)
            if light:
                for j in range(rand.randrange(1,9)):
                    part(granite,s*a/4,b/2-.057-j*.083,a*.5-.062,.039,.127)
                if rand.random()>.6:
                    part(bronze,s*a/4,-b*.31,a*.214,b*.38,.127)
        part(bronze,0,.26*b,a,.064,.129)
        part(trim,0,-.5*b,a+.218,.078,.146)
    for i in range(-7,7):
        a=(i+.5)*bay
        for j in range(6):
            if abs(a)<4.8 and j<2: continue
            glazing(a,6.175+3.7*j,1.45,1.65)
        if abs(a)>4.5: glazing(a,2.22,1.18,2.65)
    for j in range(6):
        z=6.4+j*3.2
        for i in range(6):
            c=.8+(i+.5)*(d-1.6)/6
            glazing(c,z+1.061,2.33,2.095,True)
    w.finish('Office glass, blinds and cabinets')
    rain=p('Rain on paving','39333a',.29,.26)
    nodes=rain.node_tree.nodes
    noise=nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=570
    noise.inputs['Detail'].default_value=5
    bump=nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.34
    bump.inputs['Distance'].default_value=.021
    link=rain.node_tree.links.new
    link(noise.outputs['Fac'],bump.inputs['Height'])
    link(bump.outputs['Normal'],nodes['Principled BSDF'].inputs['Normal'])
    box(rain,0,0,-.217,350,350,.166)
    w.finish('Quay after the rain')

    def put(label,data,at,target=(0,0,0)):
        obj=bpy.data.objects.new(label,data)
        group.objects.link(obj)
        obj.location=at
        obj.rotation_euler=(Vector(target)-Vector(at)).to_track_quat('-Z','Y').to_euler()
        return obj
    for pos,power,size,tint,at in [
        ((-32,18,28),12800,23,(.67,.77,1),(-7,-4,8)),
        ((-36,-19,20),7400,20,(.34,.48,.86),(-19,-7,6)),
        ((14,19,17),9360,19,(1,.71,.45),(5,0,7)),
        ((0,6,5),1210,7,(1,.54,.25),(0,0,5)),
        ((0,-22,41),18500,24,(.44,.62,1),(0,-10,12))]:
        data=bpy.data.lights.new('Plaza',type='AREA')
        data.color,data.energy,data.size=tint,power,size
        put('Plaza',data,pos,at)
    for x,y,z,watt in [(x,2.96,5.62,91) for x in (-3.8,-1.9,0,1.9,3.8)]+[
        (-21.742,-.8-i*6.534,5.18,186) for i in range(4)]+[
        (s*u,1.05,2.69,81) for s in (-1,1) for u in (8.7,14.64,20.28)]:
        lamp=bpy.data.lights.new('Lantern bounce',type='POINT')
        lamp.color,lamp.energy,lamp.shadow_soft_size=(1,.482,.139),watt,.851
        put('Warm wash',lamp,(x,y,z))
    for name,loc,at,lens in [
        ('03 • Doorway',(-7.1,17.92,3.674),(0,1.4,5.94),33),
        ('02 • Entrance',(-24,32.6,4.09),(-5,0,6.47),38),
        ('01 • Across the canal',(-48,54,7.85),(-2.3,-5,11.7),39)]:
        scene.camera=put(name,bpy.data.cameras.new(name),loc,at)
        scene.camera.data.lens=lens
    scene.world=bpy.data.worlds.new('Yokohama evening')
    scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.014,.022,.071,1.)
    scene.render.engine='CYCLES'
    scene.cycles.samples=24
    scene.cycles.use_denoising=True
    scene.view_settings.view_transform='AgX'
    scene.render.resolution_x=1920
    scene.render.resolution_y=1080
    scene.render.resolution_percentage=100
