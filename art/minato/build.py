"""三栄倉庫 • Night freight, Yokohama 1986. The quay is +Y, metres."""
from pathlib import Path
from math import sin, cos, pi, tau
from random import Random
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/minato'
kit = runpy.run_path(str(HERE.parent / 'roads/machiya.py'),
                     init_globals={'CART_KIT': True, 'PREFIX': '三栄倉庫 / '})
Part, finish = kit['Assembly'], kit['finish']
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
rng = Random(8609)


def palette():
    global iron, steel, zinc, rust, post, yellow, shade, bright, tube, lamp, green, red
    global timber, label, stamp, blue, shutter, wall, paper, glass, amber
    iron = finish('Tar varnish', '25202b', .38, .32)
    steel = finish('Galvanised', '85827a', .33, .47)
    zinc = finish('Exposed fasteners', 'cbc2ad', .24, .62)
    rust = finish('Weathered oxide', '743c2a')
    post = finish('Red lead', 'aa4a26', .42, .26)
    yellow = finish('Safety yellow', 'f8b536', .45, .16)
    shade = finish('Enamelled iron', '233e42', .22, .22)
    bright = finish('Porcelain', 'ffd094', .21, .13, .81)
    tube = finish('Fluorescent', 'd6f3ef', .49, 0, 3.71)
    lamp = finish('Tungsten', 'ffac54', .45, 0, 5.62)
    green = finish('Pilot light', '68ffd5', .25, 0, 1.2)
    red = finish('Fire red', 'c11e13', .25, .21)
    timber = [finish('Lumber', c) for c in ['93532c','b57134','855027','bf8351','9a6038']]
    label = finish('Manifest', 'f0d6aa')
    stamp = finish('Stencil', '39271d')
    blue = finish('Drum', '245985', .26, .21)
    shutter = finish('Sliding door', 'cccccc', .29, .19)
    shutter['tint'] = True
    wall = finish('Smoke white', 'b3a894', .87)
    paper = finish('Canteen screens', 'ffb55e', .45, 0, .92)
    glass = finish('Wire glass', '628384', .15, .31)
    amber = finish('Sodium backlight', 'ee8032', .38, 0, .47)


def pendant(a, x, y, top, h):
    a.tube(iron, (x,y,h+.27), (x,y,top), .026)
    a.lathe(shade, x,y,h, [(.035,.35),(.075,.35),(.18,.215),(.21,.098),(.325,.091)], 16)
    a.lathe(bright, x,y,h, [(.021,.334),(.051,.345)], 16)
    a.lathe(lamp, x,y,h, [(-.101,.043),(-.066,.086),(.034,.106)])
    for side in (-1,1):
        a.tube(iron, (x+side*.094,y,h-.1),(x+side*.124,y,h+.029),.009,5)


def doorway():
    a = Part('01 • Sliding fire doors and overhead track')
    b = a.box
    for s in (-1,1):
        x = s*3.24
        b(iron,x,0,2.28,.29,.67,4.17)
        b(steel,x,.32,2.34,.33,.06,4.25)
        for i in range(6):
            z = .26 + .48*i
            a.sheet(yellow, [(x-.14,.37,z), (x+.14,.37,z+.21), (x+.14,.37,z+.44),
                             (x-.14,.37,z+.23)], (0,1,0))
        # Each leaf hangs from two rollers and slides on the brickwork.
        mid = s*(3.38 if s>0 else 2.82)
        b(iron,mid,.451,2.27,3.09,.16,4.04)
        for i in range(15):
            u=mid+.193*(i-7)
            a.loft(shutter, [[(u+dx,.537+dy,z) for dx,dy in
                              [(.096,0),(.067,.04),(-.067,.04),(-.096,0)]]
                            for z in (.35,4.19)],False)
        for z in (.42,2.11,4.12):
            b(steel,mid,.59,z,3,.055,.082)
            for j in range(9):
                u=mid+.35*(j-4)
                a.tube(zinc,(u,.616,z),(u,.639,z),.023,6)
        for dx in (-1,1):
            u=mid+dx*1.46
            b(iron,u,.59,2.29,.102,.11,4.05)
            v=mid+dx*1.08
            b(rust,v,.63,4.265,.166,.06,.67)
            a.tube(iron,(v,.57,4.49),(v,.69,4.49),.14,12)
            a.tube(zinc,(v,.69,4.49),(v,.74,4.49),.058)
        u=mid-s*1.23
        b(iron,u,.605,1.47,.19,.06,.71)
        for z in (1.23,1.69):
            a.tube(steel,(u,.6,z),(u,.77,z),.037)
        a.tube(zinc,(u,.77,1.2),(u,.77,1.72),.038)
        b(yellow,u,.653,1.061,.092,.074,.137)
        # Louvred high lights.
        b(iron,mid,.61,3.32,2.37,.105,.84)
        for i in range(5):
            b(iron,mid+.378*(i-2),.724,3.32,.036,.051,.694)
        for z in (3.13,3.37,3.61):
            b(shade,mid,.739,z,2.31,.046,.026)
    for z in (4.365,4.69):
        b(steel,0,.45,z,11.72,.31,.064)
    b(iron,0,.413,4.515,11.68,.077,.302)
    a.build()


def gallery():
    a = Part('02 • Access gallery, cleats and rain hoods')
    b=a.box
    for i in range(9):
        b(steel if i%3 else rust,0,.32+i*.143,4.88,11.61,.129,.104)
    for y in (.24,1.51):
        b(iron,0,y,4.77,11.82,.14,.232)
        b(post,0,y+.083,4.896,11.87,.04,.067)
    for i in range(9):
        x=(i-4)*1.45
        b(iron,x,.88,4.69,.126,1.5,.139)
        b(shade,x,1.54,5.39,.066,.076,1.18)
        for z in (4.714,4.817):
            a.tube(zinc,(x,1.58,z),(x,1.635,z),.03,6)
        if abs(i-4) in (0,2,4):
            a.tube(steel,(x,1.45,4.84),(x,.08,6.95),.035)
            b(iron,x,.055,6.95,.26,.173,.34)
    for z in (5.03,5.52,5.94):
        a.tube(shade,(-5.27,1.54,z),(5.89,1.54,z),.037)
        for s in (-1,1):
            a.tube(shade,(s*5.8,.05,z),(s*5.8,1.54,z),.036)
    # Paired iron ladders continue above the platform edge.
    for x in (-5.83,-5.27):
        a.tube(rust,(x,1.73,.21),(x,1.73,5.91),.039)
        for z in (.55,2.5,4.83):
            b(steel,x,.865,z,.06,1.83,.09)
    for i in range(17):
        a.tube(steel,(-5.8,1.73,.59+.307*i),(-5.3,1.73,.59+.307*i),.028,6)
    for x in (-3.64,3.64):
        pendant(a,x,1.31,4.84,3.82)
    for x in (-4.14,-1.39,1.39,4.14):
        b(steel,x,.255,5.214,1.96,.44,.079)
        for s in (-1,1):
            b(rust,x+s*.923,.106,6.408,.11,.251,2.42)
        # Keystones and voussoirs on the segmental brick arches.
        for i in range(13):
            lo, hi = i*pi/13+.009, (i+1)*pi/13-.009
            k = 1.16 if i == 6 else 1.057
            a.loft(wall if i == 6 else (post if i%3 else rust),
                   [[(x+r*cos(t),y,7.574+.553*r*sin(t)) for t,r in
                     [(lo,.777),(hi,.777),(hi,k),(lo,k)]] for y in (.012,.29)])
    a.build()


def hoist():
    a=Part('03 • Travelling chain block and tackle')
    b=a.box
    for z in (3.87,4.14):
        b(yellow,.73,-1.22,z,.27,7.19,.063)
    b(post,.73,-1.22,4,.089,7.12,.24)
    for y in (-.54,-2.45,-4.69):
        b(iron,.73,y,4.154,.36,.245,.062)
        for s in (-1,1):
            a.tube(zinc,(.73+s*.14,y,4.099),(.73+s*.14,y,4.215),.028,6)
    for s in (-1,1):
        a.tube(steel,(.73,2.291,4.107),(.73+s*.59,.82,4.72),.037)
        b(yellow,.73+s*.154,1.92,3.823,.046,.51,.298)
        for y in (1.761,2.079):
            a.tube(iron,(.73+s*.11,y,3.94),(.73+s*.222,y,3.94),.084,10)
    for start,end,r,m in [(.51,.886,.196,iron),(.886,.964,.152,post),(.964,.998,.075,zinc)]:
        a.tube(m,(start,1.92,3.625),(end,1.92,3.625),r,16)
    for i in range(2):
        y=1.856+i*.128
        a.tube(iron,(.73,y,2.69),(.73,y,3.51),.019,6)
        for j in range(11):
            a.tube(steel,(.73,y,2.718+.07*j),(.73,y,2.741+.07*j),.026,5)
    b(yellow,.73,1.92,2.648,.129,.207,.27)
    a.tube(iron,(.62,1.92,2.68),(.83,1.92,2.68),.059)
    def hook(t):
        return (.73,1.868+.11*cos(t),2.421+.11*sin(t))
    a.tube(steel,(.73,1.92,2.59),hook(.93),.031)
    for j in range(9):
        a.tube(steel,hook(.93-.49*j),hook(.93-.49*(j+1)),.027,6)
    a.build()


def crate(a,x,y,z):
    b=a.box
    for dx in (-.44,.44):
        b(timber[0],x+dx,y,z+.049,.14,.85,.098)
    for i in range(6):
        b(rng.choice(timber),x,y,z+.159+.142*i,1.17,.846,.14)
    for s in (-1,1):
        for h in (.16,.88):
            b(timber[3],x,y+s*.441,z+h,1.2,.036,.107)
        b(iron,x+s*.422,y,z+.524,.057,.942,.876)
    for s in (-1,1):
        a.beam(timber[3],(x+s*.62,y-.387,z+.1),(x+s*.62,y+.38,z+.919),.066,.127)
        a.tube(iron,(x+s*.516,y+.451,z+.88),(x+s*.516,y+.477,z+.88),.02,6)
    b(label,x+.112,y+.431,z+.593,.338,.014,.236)
    for i in range(4):
        b(stamp,x+.103,y+.442,z+.65-.043*i,.261 if i%2 else .18,.017,.015)


def sorting():
    a=Part('04 • Bonded floor and dispatch counter')
    b=a.box
    b(iron,0,-3.31,4.443,6.37,6.97,.19)
    b(wall,0,-6.63,2.3,6.46,.15,4.3)
    b(steel,0,-3.29,.216,6.45,6.68,.076)
    for s in (-1,1):
        b(shade,s*3.23,-3.26,2.29,.16,6.62,4.2)
        for z in (.72,2.54,3.72):
            b(wall,s*3.141,-3.29,z,.076,6.58,.087)
    for y in (-.54,-2.45,-4.69):
        b(steel,0,y,4.26,6.34,.175,.195)
        for s in (-1,1):
            b(rust,s*3.01,y,2.19,.167,.171,4.31)
            a.beam(iron,(s*3.01,y,3.24),(s*2.02,y,4.26),.111,.107)
            b(wall,s*1.68,y,4.13,1.427,.251,.076)
            for dy in (-.07,.07):
                a.tube(tube,(s*1.68-.661,y+dy,4.071),(s*1.68+.661,y+dy,4.071),.029,6)
    b(shade,0,-6.34,1.68,6.11,.22,2.98)
    for i in range(8):
        x=(i-3.5)*.736
        b(paper if i!=5 else glass,x,-6.214,2.153,.691,.047,1.42)
        b(steel,x-.367,-6.137,2.161,.054,.1,1.49)
        for j in range(6+i%4):
            b(steel,x,-6.158,2.811-.086*j,.685,.065,.036)
    b(timber[2],0,-6.025,1.385,6.08,.564,.104)
    for i in range(3):
        for j in range(3-i%2):
            crate(a,2.33,-1.13-1.02*i,.254+.97*j)
    for i in range(3):
        crate(a,-1.815,-3.55,.254+.97*i)
    for i in range(3):
        crate(a,-2.34+i*1.23,-4.65,.254)
    for i,(x,y) in enumerate([(-1.4,.96),(-1.966,1.53),(-.89,1.49),(-2.76,.964),(-2.73,1.88)]):
        z=.218
        a.lathe(blue if i%2 else post,x,y,z,[(0,.285),(.046,.296),(.848,.296),(.889,.283)],14)
        for h in (.02,.288,.612,.863):
            a.lathe(steel,x,y,z,[(h-.017,.297),(h,.311),(h+.017,.297)],14,False)
        b(label,x,y+.293,z+.456,.185,.019,.165)
        a.tube(zinc,(x+.159,y,z+.884),(x+.159,y,z+.914),.041)
        for j in range(3):
            b(stamp,x,y+.307,z+.417+.035*j,.106 if j!=1 else .07,.007,.012)
    crate(a,2.583,1.27,.213)
    crate(a,1.349,1.33,.213)
    crate(a,2.496,1.24,1.186)
    a.build()


def utilities():
    a = Part('05 • Alarm, service conduit and fuse panel')
    b = a.box
    # Cast porcelain penetrations in the wall above the fire bell.
    for i in range(3):
        x=5.27+.151*i
        a.tube(steel,(x,.284,2.13),(x,.284,4.64),.026)
        for h in (2.15,2.77,4.463):
            a.tube(iron,(x,.284,h),(x,.284,h+.064),.047)
        b(steel,x,.151,4.313,.065,.318,.063)
    b(shade,5.434,.246,1.736,.83,.53,1.32)
    b(steel,5.434,.518,1.736,.762,.066,1.235)
    for x in (5.254,5.617):
        b(iron,x,.568,2,.292,.061,.252)
        b(label,x,.605,2,.243,.026,.176)
        a.beam(iron,(x,.624,1.936),(x-.031,.624,2.061),.014,.019)
        b(shade,x,.566,1.695,.173,.062,.213)
        b(iron,x,.629,1.667,.074,.115,.083)
    for i in range(4):
        b(shade,5.435,.557,1.207+.054*i,.558,.033,.022)
    a.tube(iron,(5.389,.175,2.987),(5.389,.476,2.987),.192,16)
    a.tube(red,(5.389,.476,2.987),(5.389,.546,2.987),.178,16)
    a.tube(zinc,(5.389,.546,2.987),(5.389,.573,2.987),.057)
    # Fire extinguisher on a low bracket.
    a.lathe(red,5.926,.639,.236,[(0,.11),(.044,.134),(.61,.134),(.73,.081),(.78,.035)])
    a.lathe(steel,5.926,.639,1.016,[(0,.039),(.083,.041)])
    b(iron,5.856,.639,1.131,.227,.067,.038)
    b(label,5.926,.773,.622,.14,.016,.201)
    for x in (-.612,.465):
        b(steel,x,-5.932,1.643,.215,.122,.379)
        b(iron,x,-5.842,1.675,.166,.071,.207)
        b(green,x,-5.795,1.582,.061,.052,.035)
    a.build()


def studio(scene):
    """Reconstruct the host wall for the Blender file. The game supplies
    this separately, including the seamed roof, masonry and arched sash."""
    collection = bpy.data.collections.new('Wharf • preview wall and harbour lights')
    scene.collection.children.link(collection)
    layer = bpy.context.view_layer
    layer.active_layer_collection = layer.layer_collection.children[collection.name]

    a = Part('06 • North quay and bonded warehouse')
    mortar = finish('Lime joints', '5d4340', .83)
    bricks = [finish('Kiln fired red', c, .64) for c in
              ['884930', '955138', '8c3d2c', '964630', 'a94c32', '9c452f', '9a4a34', '90482d']]
    roof = finish('Welsh slate', '353b47', .34, .18)
    stone = finish('Salt-stained rock', '656477', .62)
    wet = finish('Wet pavement', '242533', .19, .16)
    b=a.box
    b(stone,0,-6.95,.08,14,20.02,.26)
    b(mortar,0,-8,6.555,13.84,15.958,4.39)
    for s in (-1,1):
        b(mortar,s*5,-8,2.286,3.84,15.958,4.15)
        a.beam(roof,(0,-7.96,12.86),(s*7.08,-7.96,8.761),17,.237)
        b(iron,s*6.708,.045,4.285,.297,.22,8.65)
        a.tube(steel,(s*6.71,.32,.212),(s*6.71,.32,8.82),.088)
        for h in (.51,3.61,6.33,8.46):
            b(iron,s*6.71,.205,h,.25,.46,.1)
    a.sheet(mortar,[(-6.92,-.03,8.735),(6.92,-.03,8.735),(0,-.03,12.84)],(0,1,0))
    # Stretcher bond with broken edges along the gable.
    for j in range(154):
        h=.251+.082*j
        limit=min(6.92,(12.835-h)/.584)
        recess=3.08 if h<4.36 else 0
        for i in range(-31,32):
            x=.235*(i+.5*(j%2))
            left,right=max(-limit,x-.112),min(limit,x+.112)
            if right-left<.018 or abs(x)<recess:
                continue
            b(rng.choice(bricks),(left+right)*.5,-.033,h,right-left,.081+rng.random()*.014,.075)
    b(iron,0,.047,10.3,.96,.16,2.162)
    for j in range(13):
        b(steel,0,.142,9.326+j*.158,.889,.147,.065)
    for j,x in enumerate((-4.14,-1.39,1.39,4.14)):
        b(iron,x,.079,6.401,1.74,.201,2.354)
        pane = amber if j in (1,2) else glass
        b(pane,x,.182,6.434,1.49,.036,2.223)
        for h in (5.37,6.12,6.84,7.56):
            b(iron,x,.207,h,1.651,.097,.078)
        for s in (-1,0,1):
            b(iron,x+s*.78,.207,6.47,.107,.103,2.201)
        for i in range(13):
            p=i*pi/13
            q=(i+1)*pi/13
            a.sheet(pane,[(x,.184,7.56),(x+.748*cos(p),.184,7.56+.419*sin(p)),
                          (x+.748*cos(q),.184,7.56+.419*sin(q))],(0,1,0))
            if i%3==2:
                a.tube(iron,(x,.215,7.56),(x+.757*cos(p),.215,7.56+.42*sin(p)),.018,5)
        if j%2:
            for i in range(8):
                b(shade,x,.269,7.456-.093*i,1.46,.062,.037)
    for mid in (-2.82,3.38):
        for i in range(6):
            b(amber if i%4 else glass,mid+.378*(i-2.5),.67,3.32,.335,.026,.679)
    for x in (3.56,5.67):
        b(iron,x,1.54,4.025,.07,.08,1.69)
    b(iron,4.62,1.59,3.01,3.12,.24,.9)
    b(finish('Cobalt sign','142c65',.41,.08,.83),4.62,1.72,3.015,3,.036,.75)
    # Brush the company name on the preview lamp box. The driving view
    # keeps its period-city sign atlas so both warehouses share lettering.
    lettering=finish('Opal glass','ffdf94',.57,0,2.87)
    marks=[
        [[(1,1),(8,1)],[(2,4),(7,4)],[(.1,7.8),(8.9,7.8)]],
        [[(1,0),(2.1,1.4)],[(3.8,0),(4.45,1.59)],[(7.9,0),(6.92,1.55)],
         [(.6,3.77),(.6,2.22),(8.35,2.22),(8.35,3.7)],[(.6,4.69),(8.4,4.69)],
         [(4.5,2.94),(4.5,8.73)],[(4.27,4.74),(2.83,6.18),(.21,7.77)],
         [(4.61,4.74),(6.22,6.33),(8.74,7.73)]],
        [[(.22,3),(2.49,1.81),(4.48,.14),(6.57,1.78),(8.83,3)],
         [(3,2.2),(6,2.2)],[(.42,8.45),(1.65,6.28),(1.88,3.35),(7.28,3.35),
          (7.28,5.61),(1.89,5.61)],[(1.84,4.48),(7.29,4.48)],
         [(2.41,8.54),(2.41,6.68),(7.47,6.68),(7.47,8.51),(2.41,8.51)]],
        [[(4.64,0),(4.64,1.05)],[(.32,8.42),(1.22,6.04),(1.29,1.11),(8.7,1.11)],
         [(1.94,2.58),(8.56,2.58)],[(2.76,6.56),(2.76,3.6),(7.85,3.6),
          (7.85,6.56),(2.76,6.56)],[(2.76,5.09),(7.85,5.09)],[(5.29,1.74),(5.29,8.94)],
         [(1.65,7.7),(8.94,7.7)]]]
    for j,paths in enumerate(marks):
        for line in paths:
            kit['brush'](a,lettering,line,.673,lambda u,v: (5.29-.464*j-.044*u,1.741,3.279-.044*v))
    lettering_data=bpy.data.curves.new('Sanei Warehouse','FONT')
    lettering_data.body='SANEI  WAREHOUSE'
    lettering_data.align_x='CENTER'
    lettering_data.size=.154
    lettering_data.materials.append(lettering)
    company=bpy.data.objects.new('Enamel sign',lettering_data)
    company.rotation_euler=(pi/2,0,pi)
    company.location=(4.62,1.741,2.732)
    collection.objects.link(company)
    b(wet,0,0,-.112,160,160,.22)
    a.build()
    # Broken highlights in the reflected industrial lighting.
    nodes = wet.node_tree.nodes
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 540.
    noise.inputs['Detail'].default_value = 5.
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .21
    bump.inputs['Distance'].default_value = .046
    wet.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
    wet.node_tree.links.new(bump.outputs['Normal'],nodes['Principled BSDF'].inputs['Normal'])
    # Match the enamel on the third bay. The game tints this material per instance.
    shutter.diffuse_color = (.046,.132,.169,1)
    shutter.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = shutter.diffuse_color

    scene.world = bpy.data.worlds.new('Bay at dusk')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.052,.066,.151,1)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1800,1125
    scene.render.resolution_percentage = 100
    scene.view_settings.look = 'AgX - Medium High Contrast'

    def place(data, pos, aim):
        obj = bpy.data.objects.new(data.name, data)
        collection.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (Vector(aim)-obj.location).to_track_quat('-Z','Y').to_euler()
        return obj

    def light(name, pos, aim, energy, size, tint):
        source = bpy.data.lights.new(name,'AREA')
        source.energy, source.size, source.color = energy,size,tint
        place(source,pos,aim)

    light('Quayside',(-2,7,10),(0,0,4),620,4,(1,.47,.162))
    light('Harbour sky',(11,8,15),(0,0,5.33),4010,12,(.48,.66,1))
    light('Passing lights',(-12,3.85,3.41),(0,.63,2.74),900,5,(.57,.69,1))
    light('Clerks',(0,-5.89,2.43),(0,.1,1.42),89,2.33,(1,.54,.196))
    for x in (-3.64,3.64):
        light('Warehouse pendants',(x,1.29,3.674),(x,.51,2.11),145,.46,(1,.432,.14))
    for y in (-.54,-2.45,-4.69):
        light('Work lights',(0,y,3.922),(0,y,0),152,2.05,(.71,.881,1))
    for name,pos,aim,lens in [
        ('Night freight',(-6.66,17.6,2.01),(0,0,4.07),40),
        ('Dispatch',(-2.06,9.8,1.59),(.36,0,2.39),46),
        ('Pier',(-15.1,21.96,5.71),(0,-3.92,5.5),39),
    ]:
        data = bpy.data.cameras.new(name)
        data.lens = lens
        cam = place(data,pos,aim)
        if name=='Night freight':
            scene.camera = cam
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.shading.color_type='MATERIAL'
                space.shading.show_cavity=True
                space.region_3d.view_perspective='CAMERA'
    layer.active_layer_collection = layer.layer_collection
    layer.update()


def build(save=True):
    scene = bpy.context.scene
    if scene.objects:
        raise ValueError('The freight house requires an empty scene')
    scene.name = '三栄倉庫 • Yokohama, 1986'
    scene.unit_settings.system = 'METRIC'
    layer = bpy.context.view_layer
    group = bpy.data.collections.new('三栄倉庫 • Wharf equipment')
    scene.collection.children.link(group)
    layer.active_layer_collection = layer.layer_collection.children[group.name]
    palette()
    doorway()
    gallery()
    hoist()
    sorting()
    utilities()
    layer.update()
    DEST.mkdir(parents=True, exist_ok=True)
    bake('sanei',group,(0,0,0),DEST)
    layer.active_layer_collection = layer.layer_collection
    studio(scene)
    if save:
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Sanei.blend'),compress=True)


if __name__ == '__main__':
    build()
