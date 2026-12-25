"""夕立のあと • Camera studies of the street after an evening shower.

These buildings, fittings, lamps and calligraphy belong to the Studio collection.
No display geometry is baked into a shop.
"""
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Matrix, Vector


# Sign painter's brush lines, on a ten-square body. Horizontal boards are read
# from the street. The same lettering can run down both sides of a blade.
LETTERS = {
    '古':'1 3 9 3/5 1 5 6/2 9 2 6 8 6 8 9 2 9',
    '本':'1 3 9 3/5 1 5 9/5 3 3 6 1 8/5 3 7 6 9 8/3 7 7 7',
    '山':'1 3 1 9 9 9 9 3/5 1 5 9',
    '田':'1 1 9 1 9 9 1 9 1 1/1 5 9 5/5 1 5 9',
    'ノ':'7 1 6 5 4 7 1 9',
    'カ':'1 3 9 3 8 8 7 9 6 9/5 1 4 5 3 7 1 9',
    'メ':'8 1 6 5 4 7 1 9/2 3 5 5 8 8',
    'ラ':'2 1 8 1/1 4 9 4 8 6 6 8 3 9',
    '中':'1 3 9 3 9 7 1 7 1 3/5 1 5 9',
    '華':'1 2 9 2/3 1 3 3/7 1 7 3/2 4 8 4/1 5.5 9 5.5/2 7 8 7/3 4 3 7/7 4 7 7/5 4 5 9.5/1 8.5 9 8.5',
    'そ':'2 1 7 1 1 5.5 9 4.5/7 4.75 5 5.5 4 6.5 4 7.5 5 8.5 8 9',
    'ば':'2 1 1 5 1.5 9 2.5 7/4 4 9 4/6.5 1 7 7 6.5 8.5 5 9 4 8.5 4 7 5.5 6.5 9 8/8 1.2 8.4 2.4/9.3 1 9.7 2.2',
    '八':'3.5 2 3 5 2 7 1 9/6 1 7 5 8 7 9 9',
    '百':'1 1 9 1/5 1 4 3/2 3 8 3 8 9 2 9 2 3/2 6 8 6',
    '市':'5 1 5 3/1 3 9 3/5 3 5 9.5/2 8 2 5 8 5 8 8 7 8',
    '茶':'1 2 9 2/3 1 3 3/7 1 7 3/1 5.5 3 4.5 5 3 7 4.5 9 5.5/2 6 8 6/5 5 5 9.5/3 7 1 9/7 7 9 9',
    '屋':'1 9 2 6 2 1 9 1 9 3 2 3/3 4.4 9 4.4/5 4.4 3.5 6 8 5.7/7 5 9 6/6 6 6 9/3 7.5 9 7.5/2 9 9.5 9',
    '酒':'1 1 2.5 2/1 4 2.5 5/1 9 2.5 7/3.5 1 9 1/3.5 3 9 3 9 9 3.5 9 3.5 3/5.5 1 5.5 4 4.5 5.5/7 1 7 5 9 5/4 7 9 7',
    '店':'1 9 2 6 2 2 9 2/5.5 .5 5.5 2/6 3 6 6/6 4 9 4/4 6 9 6 9 9 4 9 4 6',
    'コ':'1 2 9 2 9 8 1 8',
    'ー':'1 5 9 5',
    'ヒ':'2 1 2 8 3 9 9 9/2 5 8 3',
    'リ':'2 1 2 5/8 1 8 6 7 8 4 9',
    'ン':'1 2 4 4/1.5 9 5 8 8 5 9 2',
    'ト':'3 1 3 9/3 4 8 6',
    'プ':'1 3 8 3 7 6 5 8 2 9/8 1 9 .5 9.5 1.5 8.5 2 8 1',
}


def stage(group, *, close=False):
    s = bpy.context.scene
    view = bpy.context.view_layer
    view.active_layer_collection = view.layer_collection.children[group.name]
    s.render.engine = 'CYCLES'
    s.cycles.samples = 32
    s.cycles.max_bounces = 5
    s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = 2400, 1350
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.render.film_transparent = False
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = .15
    s.world = bpy.data.worlds.new('Violet sky • 18時')
    s.world.use_nodes = True
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.145, .211, .387, 1)
    h = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads'/'coachworks.py'))['Workshop']('夕立のあと')
    rng = Random(198661)
    paint, b, r = h.paint, h.box, h.rod

    def stone(name, tint, rough, distance, scale, gloss=0):
        m=paint(name,tint,rough,.08)
        tree=m.node_tree
        node, link=tree.nodes.new, tree.links.new
        coords=node('ShaderNodeTexCoord')
        coords.location=(-980,-240)
        noise=node('ShaderNodeTexNoise')
        noise.location=(-740,-180)
        noise.inputs['Scale'].default_value=scale
        noise.inputs['Detail'].default_value=5
        bump=node('ShaderNodeBump')
        bump.location=(-360,-140)
        bump.inputs['Strength'].default_value=.4
        bump.inputs['Distance'].default_value=distance
        bsdf=tree.nodes['Principled BSDF']
        link(coords.outputs['Object'],noise.inputs['Vector'])
        link(noise.outputs['Fac'],bump.inputs['Height'])
        link(bump.outputs['Normal'],bsdf.inputs['Normal'])
        if gloss:
            # Smooth pools surrounded by patches of damp aggregate.
            damp=node('ShaderNodeTexNoise')
            damp.location=(-720,160)
            damp.inputs['Scale'].default_value=.83
            damp.inputs['Detail'].default_value=5
            remap=node('ShaderNodeMapRange')
            remap.location=(-450,270)
            for i,v in enumerate([.34,.64,rough,gloss],1):
                remap.inputs[i].default_value=v
            link(coords.outputs['Object'],damp.inputs['Vector'])
            link(damp.outputs['Fac'],remap.inputs[0])
            link(remap.outputs[0],bsdf.inputs['Roughness'])
        return m

    road=stone('Wet macadam','171b22',.075,.008,24,.305)
    shell=stone('Cold render','7b7372',.73,.015,7)
    clay=stone('Ochre lime','b28b69',.84,.011,8)
    concrete=stone('Cement','64616a',.52,.014,16)
    floor=stone('Paved base','312e38',.38,.015,10)
    paving=[stone('Terracotta '+str(i),c,.18,.012,13,.37) for i,c in enumerate(('705444','544243','7e5949','70534b','675050'))]
    black=paint('Rubber','161626',.47)
    chrome=paint('Zinc','949595',.34,.68)
    wire=paint('Cable sheath','201d26',.48,.28)
    wood=paint('Hinoki','724433',.62)
    cedar=paint('Oiled frame','362124',.5)
    frame=paint('Enamel frame','394249',.26,.47)
    tile=paint('Gloss tile','41516a',.28,.35)
    brass=paint('Bronze','b47f45',.32,.45)
    white=paint('Ivory','eee5cf',.52,.07)
    bone=paint('Opal face','ffedce',.34,.11,.97)
    lemon=paint('Lemon lamp','ffbd53',.3,.04,1.8)
    tube=paint('Strip light','ffe6ba',.25,.05,5.3)
    cyan=paint('Ice','a1eeff',.32,0,2.8)
    red=paint('Vermilion','c52c15',.41,.15,.48)
    teal=paint('Spruce','15655a',.41,.13,.52)
    blue=paint('Cobalt','164990',.27,.19,.61)
    window=paint('Dusk reflection','193452',.16,.57,.13)
    glass=paint('Drawn curtains','eaab64',.57,.06,.29)
    sign=paint('Painted ivory','ffedc7',.29,.14,2.15)
    line=paint('Thermoplastic','aba7a2',.4)
    b(floor,0,5,-.51,29,20,.582,.185,2)
    b(road,0,5,-.218,28.84,7.024,.184)
    for sgn in [1,-1]:
        y0=0 if sgn==1 else 10
        b(floor,0,y0-1.65*sgn,-.137,28.8,6.29,.256)
        for i in range(-14,14):
            x=(i+.5)*1.024
            b(concrete,x,y0+1.445*sgn,-.079,1.016,.164,.158,.012)
            for j in range(6):
                for k in range(4):
                    x0=x+(k-1.5)*.256
                    b(rng.choice(paving),x0,y0+(.119+j*.226)*sgn,-.025,.251,.221,.05,.004)
        b(line,0,y0+1.98*sgn,-.124,28.62,.119,.003)
        for x in (-10.7,-4.9,1.84,6.8,11.3):
            y=y0+1.73*sgn
            b(black,x,y,-.124,.845,.32,.019)
            for i in range(18):
                b(chrome,x+(i-8.5)*.045,y,-.112,.025,.296,.015)
        for x in (-13.24,13.24):
            for i in range(6):
                b(line,x,y0+(1.9+i*.55)*sgn,-.121,1.88,.299,.003)
    for x,y in [(5.9,5.94),(-8.1,3.42)]:
        r(black,(x,y,-.139),(x,y,-.12),.354,40)
        r(frame,(x,y,-.12),(x,y,-.113),.312,40)
        for i in range(20):
            for a in [.123,.257]:
                u,v=x+a*cos(i*tau/20),y+a*sin(i*tau/20)
                r(chrome,(u,v,-.113),(u,v,-.108),.015,5)
    h.finish('01 • Brick walk, storm drains and wet lane')

    def caption(word,m,x,y,z,body,pitch,side=1,blade=False):
        for i,c in enumerate(word):
            for stroke in LETTERS[c].split('/'):
                pts=list(map(float,stroke.split()))
                def position(j):
                    u=(pts[j]-5)*body/10
                    v=(5-pts[j+1])*body/10
                    d=(i-(len(word)-1)*.5)*pitch
                    if blade:
                        return (x,y+u*side,z-d+v)
                    return (x-side*(d+u),y,z+v)
                for j in range(0,len(pts)-2,2):
                    a,e=position(j),position(j+2)
                    direction=(Vector(e)-Vector(a)).normalized()
                    amount=.042*body
                    h.bar(m,Vector(a)-direction*amount,Vector(e)+direction*amount,.089*body,.089*body)

    def billboard(x,y,word,ground,ink,edge,sgn):
        b(frame,x,y+.09*sgn,2.983,5.47,.264,.501,.019)
        b(ground,x,y+.224*sgn,2.983,5.35,.03,.461)
        for z in (2.785,3.181):
            b(edge,x,y+.244*sgn,z,5.29,.016,.018)
        for d in (-1,1):
            for i in range(3):
                b(edge,x+d*(1.735+i*.098),y+.246*sgn,2.983,.046,.021,.259)
            b(edge,x+d*2.291,y+.248*sgn,2.983,.791,.021,.026)
            b(chrome,x+d*2.52,y+.14*sgn,2.699,.037,.172,.074)
        caption(word,ink,x,y+.262*sgn,2.983,.358,.622,sgn)
        if x!=-8.4:
            r(tube,(x-2.35,y+.165*sgn,2.686),(x+2.35,y+.165*sgn,2.686),.016)
        h.finish('看板 • '+word)

    def blade(x,word,ground,ink):
        b(frame,x,.918,4.04,.231,.708,2.336,.033)
        for sgn in [-1,1]:
            b(ground,x+.122*sgn,.918,4.04,.019,.632,2.247)
            caption(word,ink,x+.14*sgn,.918,4.04,.386,.476,sgn,True)
            for z in (3.029,5.05):
                b(ink,x+.135*sgn,.918,z,.028,.519,.022)
                b(frame,x,.263,z,.115,.739,.069)
        h.finish('袖看板 • '+word)

    billboard(8.4,0,'古本山田',bone,cedar,red,1)
    billboard(2.8,0,'山ノカメラ',blue,sign,cyan,1)
    billboard(-2.8,0,'中華そば',red,sign,lemon,1)
    billboard(-8.4,0,'八百市',teal,sign,lemon,1)
    billboard(8.4,10,'山田酒店',cedar,bone,brass,-1)
    billboard(2.8,10,'茶ノ山',bone,teal,brass,-1)
    blade(5.61,'コーヒー',red,bone)
    blade(.032,'プリント',bone,blue)
    blade(-11.16,'八百市',teal,lemon)

    # Enclose each module without adding a second window in front of it.
    def block(x,side,top,m,upper=False):
        y=0 if side>0 else 10
        def wall(material,u,v,z,w,d,height):
            b(material,x+u,y+v*side,z,w,d,height)
        wall(m,0,-3.55,top/2,5.59,2.025,top)
        wall(black,0,-1.26,0,5.54,2.54,.037)
        for k in (-1,1):
            wall(m,2.747*k,-1.241,top/2,.092,2.601,top)
            wall(cedar,2.746*k,.094,1.343,.087,.068,2.681)
            wall(chrome,2.746*k,.118,.131,.105,.09,.262)
        wall(m,0,-1.19,2.929,5.49,2.413,.604)
        if upper:
            wall(m,0,-1.246,(top+3.24)/2,5.49,2.473,top-3.24)
            for u in (-1.148,1.148):
                wall(frame,u,.04,4.65,2.105,.148,1.553)
                for i in [-1,1]:
                    wall(rng.choice([glass,window,window]),u+i*.508,.128,4.65,.949,.053,1.402)
                    wall(chrome,u+i*.02,.174,4.65,.031,.034,1.481)
                wall(tile,u,.151,5.47,2.24,.384,.093)
                wall(frame,u,.128,3.849,2.197,.249,.094)
                if side<0:
                    for i in range(20):
                        wall(wood,u+(i-9.5)*.098,.206,4.652,.036,.095,1.416)
                    for z in (4.025,4.786,5.261):
                        wall(cedar,u,.251,z,2.114,.058,.065)
        elif x!=8.4:
            wall(m,0,-1.316,4.458,5.49,2.425,2.48)
        if top>5.84:
            wall(m,0,-1.246,(top+5.84)/2,5.49,2.56,top-5.84)
        for d in (2.711,-2.711):
            x0=x+d
            h.tube(frame,[(x0,y+.122*side,.045),(x0,y+.122*side,2.386),
                (x0,y+.277*side,2.645),(x0,y+.277*side,3.267),
                (x0,y+.12*side,3.42),(x0,y+.12*side,top-.283),
                (x0,y+.301*side,top-.19)],.034,8)
            for z in (.21,1.8,3.61,4.8,top-.39):
                wall(chrome,d,.123,z,.097,.094,.038)
        wall(tile,0,-2.161,top+.013,5.62,5.16,.14)
        wall(cedar,0,.341,top-.112,5.516,.205,.132)
        for j in range(42):
            wall(frame,(j-20.5)*.13,-2.166,top+.093,.023,5.115,.028)
        for k in range(14):
            wall(m,(k-6.5)*.38,.12,top-.163,.084,.536,.183)
        h.finish('躯体 • '+str(x)+' / '+str(side))

    block(8.4,1,6.59,clay)
    block(2.8,1,6.127,shell)
    block(-2.8,1,6.036,wood)
    block(-8.4,1,6.43,clay,True)
    block(8.4,-1,6.02,wood,True)
    block(2.8,-1,6.244,clay,True)
    block(-2.8,-1,6.762,shell,True)
    # Rail across the open coffee room above the bookseller.
    for x in (5.76,8.4,11.06):
        b(cedar,x,.096,4.514,.105,.15,2.62)
    for z in (3.303,4.035,5.446,5.826):
        b(brass,8.4,.158,z,5.34,.061,.068)
    for j in range(36):
        b(cedar,5.91+.142*j,.121,3.675,.029,.044,.728)
    h.finish('喫茶室 • Coffee gallery')
    # Shop merchandise at the pass is an instance of the neighbouring tea room.
    source=next((c for c in s.collection.children if c.name.startswith('和菓子')),None)
    if source:
        align=Matrix.Translation((-8.4,8.50,.006)) @ Matrix.Diagonal((.8315,1,.98077,1)) @ Matrix.Translation((-2.8,-10,-.02))
        for piece in source.objects:
            duplicate=piece.copy()
            duplicate.name='峠の茶屋 • '+piece.name
            group.objects.link(duplicate)
            duplicate.matrix_world=align @ piece.matrix_world

    # Stage wings with lit rows of small windows, framing the ends of the arcade.
    for side in [-1,1]:
        for k in (-1,1):
            x=side*12.773
            y=0 if k>0 else 10
            if side<0 and k<0:
                continue
            top=rng.uniform(6,8)
            b(shell,x,y-2.374*k,top/2,3.122,4.61,top)
            b(frame,x,y-1.96*k,top,3.14,5.52,.22)
            for i in range(32):
                b(chrome,x+(i-15.5)*.092,y+.018*k,1.346,.048,.087,2.622)
            for z in [2.81,3.17,5.46]:
                b(frame,x,y+.02*k,z,3.06,.568,.124)
            for j in range(5):
                b(rng.choice([window,window,glass]),x+(j-2)*.522,y+.031*k,4.448,.484,.1,1.53)
    h.finish('Street ends')
    for x in (-11.645,11.74):
        y=1.179
        r(concrete,(x,y,-.045),(x,y,8.32),.131,14)
        for i in range(6):
            r(black,(x,y,.34+i*.225),(x,y,.45+i*.225),.148,14)
            r(brass,(x,y,.45+i*.225),(x,y,.565+i*.225),.148,14)
        for z in [2.71,3.68,4.81,5.74,6.9,7.08,7.38]:
            r(chrome,(x,y,z),(x,y,z+.055),.151,12)
        for z in [5.73,7.52]:
            b(frame,x,y+.248,z,.107,1.99,.128)
            for u in (-.595,.182,1.11):
                for i in range(4):
                    r(white,(x,y+u,z+.066+i*.046),(x,y+u,z+.09+i*.046),.056,7)
        b(frame,x,y+.18,2.34,.357,.219,.565,.023)
        b(chrome,x,y+.259,2.34,.324,.086,.51)
        for col in (-.13,.13):
            r(wire,(x+col,y,1.46),(x+col,y,5.6),.019)
        h.tube(chrome,[(x,y,4.741),(x,y+.2,5.28),(x,y+.452,5.36),(x,y+1.51,5.36)],.047)
        b(frame,x,y+1.51,5.269,.333,1.02,.151,.056)
        b(tube,x,y+1.51,5.187,.286,.892,.08,.068)
    for u,z,bow,radius in [(-.58,7.74,.443,.011),(.18,7.74,.514,.011),
            (1.11,7.74,.546,.011),(.18,5.96,.723,.021),(1.11,5.96,.82,.017),
            (-.58,5.96,.671,.014),(.18,5.91,.734,.012)]:
        h.tube(wire,[(-11.645+23.385*i/30,1.179+u,z-bow*i*(30-i)/225) for i in range(31)],radius)
    for x0 in [-11.645,11.74]:
        for q,x in enumerate([2.76,8.4]):
            x*=1 if x0>0 else -1
            h.tube(wire,[(x0+(x-x0)*i/19,1.36*(1-i/19),5.87+q*.36-.015*i*(19-i)) for i in range(20)],.013)
    h.finish('電柱 • Feeders and lamps')

    def aim(o,p):
        o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()

    def area(name,origin,focus,power,size,rgb,height=0):
        light=bpy.data.lights.new(name,'AREA')
        light.energy,light.color,light.size=power,rgb,size
        if height:
            light.shape='RECTANGLE'
            light.size_y=height
        o=bpy.data.objects.new(name,light)
        group.objects.link(o)
        o.location=origin
        aim(o,focus)

    tungsten=(1,.58,.31)
    fluorescent=(.73,.89,1)
    for x,y,z,k,col in [(8.4,0,0,1,tungsten),(8.4,0,3.22,1,tungsten),(2.8,0,0,1,fluorescent),
            (-2.8,0,0,1,(1,.69,.43)),(-8.4,0,0,1,(1,.87,.61)),
            (8.4,10,0,-1,tungsten),(2.8,10,0,-1,(1,.75,.52)),(-8.4,8.5,0,-1,tungsten)]:
        area('店内 • Display', (x,y+.14*k,2.25+z),(x,y-.88*k,z+.68),152,3.48,col,.34)
        area('軒灯 • Street spill', (x,y+.309*k,2.56+z),(x,y+1.5*k,z),76,3.19,col,.22)
    area('Cool sky',(1,5,13),(1,4,0),1220,12,(.53,.67,1))
    area('Across the street',(1,7.21,5.86),(0,0,3.1),762,9,(.46,.56,.93))
    for x in (-11.645,11.74):
        area('街灯',(x,2.69,5.11),(x,4.18,.1),263,.8,tungsten)

    views=[
        ('01 • 夕立のあと', (7.72,9.56,1.73),(3.87,0,2.48),17.5),
        ('02 • Shopping street',(19.2,17.82,16),(0,5,2.06),0),
        ('03 • 古本', (7.34,4.65,1.41),(8.4,-.41,1.44),31),
        ('04 • 写真', (4.263,4.8,1.661),(2.86,-.39,1.46),32),
        ('05 • 中華そば', (-1.35,4.056,1.39),(-2.63,-.43,1.34),29),
        ('06 • 八百市', (-6.17,4.26,1.58),(-8.49,-.44,1.28),31),
        ('07 • コーヒー', (9.58,3.03,4.847),(8.43,-.7,4.43),27),
        ('08 • 物干し', (4.61,4.88,3.86),(2.7,.196,4.44),30),
        ('09 • 格子', (-4.42,5.326,3.72),(-2.74,.33,4.353),32),
        ('10 • 酒店', (7.22,4.81,1.63),(8.37,10.34,1.576),32),
        ('11 • 茶舗', (4.17,5.66,1.38),(2.8,10.44,1.54),29),
        ('12 • 閉店', (-4.11,5.78,1.502),(-2.8,10,1.302),24),
        ('13 • 峠の茶屋', (-10.97,1.853,1.389),(-8.39,9.454,1.72),36),
        ('14 • At dusk', (-9.81,4.33,1.48),(-1.82,.011,2.37),27),
    ]
    if close:
        # Street side views in world metres. The caddy study is taken
        # from behind the counter on the far side of the lane.
        views.extend([
            ('15 • 雑誌', (9.94,.845,1.32),(10.22,-.116,1.18),47),
            ('16 • 中古カメラ', (3.89,.56,1.253),(3.614,-.222,1.096),49),
            ('17 • 食品サンプル', (-1.055,.56,1.104),(-1.249,-.144,.812),43),
            ('18 • りんご', (-10.136,.45,1.08),(-10.619,-.289,.661),47),
            ('19 • キャベツ', (-9.777,.49,1.06),(-9.47,-.31,.676),43),
            ('20 • 珈琲', (9.22,.012,4.59),(8.975,-.80,4.28),46),
            ('21 • サイフォン', (10.43,.084,4.661),(10.055,-.997,4.523),33),
            ('22 • 生菓子', (3.392,9.91,1.239),(3.471,10.677,.979),39),
            ('23 • 茶筒', (1.705,11.14,1.825),(1.516,12.081,1.791),42),
            ('24 • 天ぷらそば', (-1.205,.49,1.938),(-.746,-.142,1.804),50),
        ])
    for index,(label,eye,point,lens) in enumerate(views):
        camera=bpy.data.cameras.new(label)
        if lens:
            camera.lens=lens
        else:
            camera.type='ORTHO'
            camera.ortho_scale=42
        o=bpy.data.objects.new(label,camera)
        group.objects.link(o)
        o.location=eye
        aim(o,point)
        if index>=14:
            camera.clip_start=.025
            camera.dof.use_dof=True
            camera.dof.focus_distance=(Vector(point)-o.location).length
            camera.dof.aperture_fstop=11
        if label.startswith('01'):
            s.camera=o
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.shading.color_type='MATERIAL'
                space.shading.show_cavity=True
                space.region_3d.view_perspective='CAMERA'
                space.region_3d.view_camera_zoom=7
    view.update()
