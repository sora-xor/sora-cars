"""表通り • A street after rain, late Shōwa. All set dressing lives in Street."""
from pathlib import Path
from math import pi, tau, cos, sin, atan2, sqrt
from random import Random
import runpy

import bpy
from mathutils import Matrix, Vector


HERE = Path(__file__).resolve().parent
showcase = runpy.run_path(str(HERE/'showcase.py'))
Workshop = showcase['Workshop']
letters = runpy.run_path(str(HERE.parent/'mise/stage.py'))['LETTERS']
letters.update(showcase['signs'])
letters.update({
    '川': '1.8 .9 1.8 5.4 1.4 7.9 .5 9.6/5 1.4 5 8.4/8.6 .6 8.6 9.5',
    '音': '5 .5 5 1.9/1 1.9 9 1.9/2.5 2 3.1 3.9/7.5 2 6.9 3.9/.3 4 9.7 4/1.8 9.7 1.8 5.3 8.2 5.3 8.2 9.7/2 7.2 8 7.2/1.8 9.2 8.2 9.2',
    '電': '1.35 .5 8.65 .5/.6 3.8 .6 2.1 9.4 2.1 9.4 3.8/5 .5 5 8.8 5.55 9.4 9 9.4 9.6 8.5/1.7 3.2 3.8 3.2/1.7 4.3 3.8 4.3/6.2 3.2 8.3 3.2/6.2 4.3 8.3 4.3/1.5 8.4 1.5 5.4 8.5 5.4 8.5 8.1 1.5 8.1/1.5 6.75 8.5 6.75',
    '器': '1 1 4 1 4 3.5 1 3.5 1 1/6 1 9 1 9 3.5 6 3.5 6 1/.45 5 9.55 5/5 3.8 3.85 5.25 .45 6.7/5.5 5 9.55 6.7/1 6.9 4 6.9 4 9.35 1 9.35 1 6.9/6 6.9 9 6.9 9 9.35 6 9.35 6 6.9',
    '楽': '4.9 .3 4 1.5/3.1 1.5 6.9 1.5 6.9 5.35 3.1 5.35 3.1 1.5/3.1 3.4 6.9 3.4/1 1.4 2.2 2.55/.6 5.1 2.3 4.1/7.8 2.55 9.1 1.35/7.9 4 9.5 5.1/.6 6.65 9.4 6.65/5 5.15 5 9.65/4.65 6.65 2.95 8.1 .65 9.1/5.35 6.65 7 8.1 9.4 9.1',
    '呉': '3 1 8.65 1 8.65 3.6 3 3.6 3 1/3 3.6 3 5.3 8 5.3 8 7.1/1.3 2.4 1.3 7.1/.35 7.1 9.65 7.1/3.9 8 1.1 9.65/6.35 8 9.1 9.65',
    '服': '1 1 4 1 4 9.4 2.7 9.4/1 1 1 6 .5 9.3/1 3.5 4 3.5/1 6 4 6/5.35 9.6 5.35 1 9.05 1 8.8 3.25 7.5 3.25/5.35 4.6 9 4.6 8 7.35 6.15 9.5/6.5 4.8 7.5 7.25 9.55 9.3',
    '玉':'1 1.3 9 1.3/5 1.3 5 8.8/1.5 4.7 8.5 4.7/.5 8.8 9.5 8.8/6.8 6.25 8.15 7.6',
    '乃':'1 1.2 7 1.2 6 4.55 9 4.55 8.25 8.7 7.2 9.25 5.8 9/3.7 1.2 3.55 4.25 2.6 7.35 .75 9.3',
    '月':'1 9.4 2.2 6.7 2.2 1 8.5 1 8.5 9.1 6.7 9.1/2.3 3.6 8.5 3.6/2.3 6.35 8.5 6.35',
    '館':'.25 3 2 .5 4 2.5/2 2.2 2 3.1/.95 9.1 .95 3.2 3.6 3.2 3.6 6.55 .95 6.55/1 4.85 3.6 4.85/.45 9.35 3.35 8.25/2.8 7.4 4 9.25/4.7 3 4.7 1.55 9.4 1.55 9.4 3/7 .35 7 1.55/5.45 9.6 5.45 3.2 8.8 3.2 8.8 5.35 5.45 5.35/5.45 6.65 9.15 6.65 9.15 9.25 5.45 9.25',
    '陶': '.7 9.6 .7 1 3.45 1 2.4 3.8 3.3 5.65 3.15 6.75 2.3 7.15/5.1 .45 3.6 3/4.9 1.6 9.4 1.6 9.1 8.6 8.65 9.4 7.35 9.4/5.45 2.55 4.2 4.2/5.15 3.35 8.25 3.35/3.95 5.25 8.3 5.25/6.3 3.5 6.3 7.7/4.6 6.4 4.6 7.7 7.93 7.7 7.93 6.4',
    'シ': '2 1.2 4.35 2.35/1.4 4 3.7 5.1/1.7 9 5.85 7.4 8.7 3.15',
    'ョ': '2.3 3.2 8 3.2 8 9/2.75 5.9 8 5.9/2.3 8.6 8 8.6',
    'ッ': '1.7 4 2.65 6.2/4.4 3.5 5.3 5.65/8.6 3.4 7.8 6 6.3 7.9 3.4 9.5',
})


def build(group,models):
    s = bpy.context.scene
    view = bpy.context.view_layer
    view.active_layer_collection = view.layer_collection.children[group.name]
    s.render.engine = 'CYCLES'
    s.cycles.samples = 40
    s.cycles.max_bounces = 5
    s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = 2400,1350
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.render.film_transparent = False
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = -.19
    s.world = bpy.data.worlds.new('Evening over the shopping street')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (.016,.031,.092,1)
    # Retain the sharp line of each tube under a faint halo from the lens.
    graph=bpy.data.node_groups.new('Night exposure','CompositorNodeTree')
    s.compositing_node_group=graph
    graph.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    src=graph.nodes.new('CompositorNodeRLayers')
    src.location=(-315,60)
    glow=graph.nodes.new('CompositorNodeGlare')
    glow.inputs['Type'].default_value='Fog Glow'
    glow.inputs['Threshold'].default_value=1.24
    glow.inputs['Strength'].default_value=.32
    glow.inputs['Size'].default_value=.44
    dst=graph.nodes.new('NodeGroupOutput')
    dst.location=(283,60)
    graph.links.new(src.outputs['Image'],glow.inputs['Image'])
    graph.links.new(glow.outputs['Image'],dst.inputs['Image'])
    rng = Random(198607)
    h = Workshop('表通り')
    p,b,r,bar = h.paint,h.box,h.rod,h.bar

    def stone(name,color,rough,scale,relief,pool=None):
        m = p(name,color,rough,.045)
        tree = m.node_tree
        node,link = tree.nodes.new,tree.links.new
        bsdf = tree.nodes['Principled BSDF']
        coords = node('ShaderNodeTexCoord')
        coords.location = (-980,-220)
        def noise(frequency,offset):
            n = node('ShaderNodeTexNoise')
            n.location = (-745,offset)
            n.inputs['Scale'].default_value = frequency
            n.inputs['Detail'].default_value = 5.
            link(coords.outputs['Object'],n.inputs['Vector'])
            return n.outputs['Fac']
        bump = node('ShaderNodeBump')
        bump.location = (-327,-190)
        bump.inputs['Distance'].default_value = relief
        bump.inputs['Strength'].default_value = .43
        link(noise(scale,-240),bump.inputs['Height'])
        link(bump.outputs['Normal'],bsdf.inputs['Normal'])
        pigment = tree.nodes.new('ShaderNodeMixRGB')
        pigment.location=(-334,405)
        base = tuple(bsdf.inputs['Base Color'].default_value[:3])
        pigment.inputs[1].default_value=tuple(.46*v for v in base)+(1,)
        pigment.inputs[2].default_value=tuple(1.38*v for v in base)+(1,)
        link(noise(scale*.47,497),pigment.inputs[0])
        link(pigment.outputs[0],bsdf.inputs['Base Color'])
        if pool:
            wet = node('ShaderNodeMapRange')
            wet.location = (-346,153)
            for i,f in enumerate((.376,.592,rough,pool),1):
                wet.inputs[i].default_value = f
            link(noise(.73,160),wet.inputs[0])
            link(wet.outputs[0],bsdf.inputs['Roughness'])
        return m

    # One thin optical face per pane. Mix a transparent closure with a weak
    # specular reflection so transmitted and reflected light can share a pixel.
    glass = p('Polished display glass','a6c6d0',.084,.91)
    tree = glass.node_tree
    clear = tree.nodes.new('ShaderNodeBsdfTransparent')
    clear.location=(-34,-313)
    clear.inputs[0].default_value=(.977,.995,.997,1)
    mix = tree.nodes.new('ShaderNodeMixShader')
    mix.location=(425,100)
    mix.inputs[0].default_value=.153
    tree.links.new(clear.outputs[0],mix.inputs[1])
    tree.links.new(tree.nodes['Principled BSDF'].outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],tree.nodes['Material Output'].inputs['Surface'])

    # Solid view shows the merchandise. Rendered and material preview show
    # reflected windows and signs from the other side of the road.
    def pane(x,y,z,w,height):
        h.sheet(glass,[(x+u*w/2,y,z+v*height/2) for u,v in ((1,-1),(-1,-1),(-1,1),(1,1))],(0,1,0))

    asphalt=stone('Wet bitumen','202129',.055,18,.008,.293)
    curb=stone('Kerbstone','736f72',.415,17,.011)
    concrete=stone('Precast stone','7e766f',.65,16,.015)
    mortar=stone('Fine aggregate','36343d',.52,13,.008)
    cream=stone('Lime wash','d3bd93',.71,7,.01)
    clay=stone('Salt stained render','a27654',.82,7,.021)
    path=[stone('Baked pavers %d'%i,c,.19,15,.011,.364)
          for i,c in enumerate(['705450','625053','695455','7c5b4d','735d51'])]
    tire=p('Rubber','14131a',.683,.03)
    cable=p('PVC insulation','272432',.5,.23)
    dark=p('Cast iron','28282d',.41,.38)
    nickel=p('Satin steel','999ca2',.31,.65)
    chrome=p('Rain-polished metal','bbc0c6',.19,.76)
    rust=p('Iron oxide','784f3a',.74,.13)
    bronze=p('Anodised bronze','63574e',.38,.53)
    brass=p('Aged brass','b3834a',.34,.56)
    ebony=p('Stained chestnut','422924',.55,.05)
    cedar=p('Pine','91603b',.52,.08)
    trim=p('Clay tiles','393c4a',.262,.28)
    roof=p('Zinc roofs','333b44',.489,.29)
    therm=p('Road paint','bdbaab',.49,.02)
    enamel=p('Faded ivory','e6dec6',.32,.21)
    black=p('Lacquer','211b28',.27,.17)
    blue=p('Royal blue','133975',.32,.17,.37)
    coral=p('Vermilion','c72615',.34,.06,.49)
    viridian=p('Teal enamel','125b56',.32,.09,.32)
    paper=p('Shop paper','f6e8c9',.57,.01,.19)
    case=p('Opal sheet','fceed2',.31,.06,1.21)
    orange=p('Sign red','f0481e',.21,.06,1.48)
    warm=p('Lit letters','ffdf97',.26,.04,2.55)
    neon=p('Rose tube','ff3324',.22,.05,10.6)
    ice=p('Ice blue','84dcff',.26,.02,3.44)
    tubes=p('Fluorescent','fff4c9',.26,.01,4.98)
    turquoise=p('Phosphor','70edc7',.28,.02,2.63)
    window=p('Dark glass','233346',.17,.61,.12)
    linen=p('Amber curtains','e8a566',.61,.04,.41)

    # Street bed. Broken edge lines, a narrow stone channel, a second line
    # of pavers over the buried drain. The cover rings follow the road crown.
    b(mortar,0,5,-.555,52,30,.675)
    b(asphalt,0,5.85,-.219,50,8.4,.186)
    for side in (-1,1):
        y0 = 0 if side>0 else 11.7
        b(mortar,0,y0-1.17*side,-.161,49.3,5.697,.31)
        for i in range(-22,22):
            x = (i+.5)*1.108
            b(curb,x,y0+1.578*side,-.071,1.101,.17,.142,.014,2)
            b(concrete,x,y0+1.731*side,-.142,1.101,.125,.047)
            for j in range(6):
                for k in range(3):
                    b(rng.choice(path),x+(k-1)*.369,y0+(.124+.248*j)*side,-.022,.364,.241,.044,.004)
        for x in (-20.1,-13.88,-7.3,-.84,5.84,12.05,18.96):
            y = y0+side*1.947
            b(tire,x,y,-.128,.774,.29,.017)
            for i in range(16):
                b(dark,x+(i-7.5)*.046,y,-.115,.027,.276,.018)
            for v in [-1,1]:
                b(nickel,x,y+v*.135,-.112,.762,.012,.014)
        for i in range(8):
            b(therm,(i-3.5)*5.844,y0+side*2.224,-.124,5.803,.124,.003)
        for x in (-20.7,17.45):
            for i in range(6):
                b(therm,x,y0+(2.54+i*.597)*side,-.12,1.73,.322,.003)
    for x,y in ((-14,6.18),(-2.35,3.49),(8.707,4.23),(14.59,6.46)):
        for m,z,rad in ((tire,-.119,.368),(bronze,-.114,.344),(dark,-.11,.332)):
            r(m,(x,y,-.132),(x,y,z),rad,40)
        for j in range(18):
            t=tau*j/18
            for a in (.161,.246,.301):
                u,v=x+a*cos(t),y+a*sin(t)
                r(bronze,(u,v,-.112),(u,v,-.106),.019,5)
        r(bronze,(x,y,-.114),(x,y,-.105),.086,12)
    h.finish('01 • Wet asphalt, cast-iron covers and paving')

    # Lower shells and the tiled continuous access balcony. Its supports
    # coincide with the jambs. The upper tenancies have different divisions.
    for j,x in enumerate((-16.8,-11.2,-5.6,0,5.6,11.2)):
        m = [clay,cream,cedar,cream,concrete,cream][j]
        b(m,x,-3.776,1.672,5.599,2.548,3.344)
        for sign in (-1,1):
            u=x+2.749*sign
            b(m,u,-1.233,1.313,.098,2.657,2.626)
            b(ebony if j<3 else bronze,u,.093,1.305,.092,.054,2.61)
            b(nickel,u,.124,.184,.096,.049,.365)
        b(m,x,-1.36,2.978,5.592,2.934,.754)
        b(bronze,x,.166,2.604,5.55,.447,.074)
        for dx in (-2.688,-1.846,-.646,.646,1.846,2.688):
            b(bronze if j>=3 else ebony,x+dx,.437,2.669,.081,.867,.095)
        if j>1:
            b(concrete,x,.492,3.23,5.59,1.136,.195)
        else:
            b(ebony,x,.286,3.235,5.59,.685,.21)
        # Apron mosaic, set a little behind the drip cap.
        if j>=3:
            for k in range(27):
                for level in (0,1):
                    b(rng.choice([cream,cream,concrete]),x+(k-13)*.205,1.067,3.185+level*.091,
                      .202,.029,.088)
            b(nickel,x,1.096,3.319,5.606,.05,.031)
            b(dark,x,1.097,3.132,5.598,.047,.052)
        else:
            b(cedar,x,.629,3.274,5.598,.064,.115)
        h.finish('02 • Shop piers %02d'%(j+1))

    # Separate service entrance and a glazed stair tower on the left.
    b(clay,14.76,-2.616,1.29,1.503,3.74,2.58)
    b(clay,15.635,-1.661,1.309,.525,3.47,2.618)
    b(clay,14.963,-2.204,5.86,1.924,4.628,6.521)
    for i in range(7):
        b(dark,14.863,.141,3.243+.78*i,1.199,.13,.663)
        b(linen if i in (0,2,5) else window,14.864,.209,3.243+.78*i,1.13,.03,.603)
        b(bronze,14.866,.241,3.243+.78*i,.031,.069,.652)
    b(roof,14.971,-1.928,9.147,2.082,5.153,.165)

    # Gallery floor and glazed commercial facade.
    b(mortar,4.193,-3.479,5.218,19.741,1.941,3.762)
    for x in (-5.754,-.15,5.45,11.05):
        b(concrete,x,-1.237,5.13,.191,2.697,3.641)
        for j in range(17):
            b(cream,x,.124,3.452+j*.208,.181,.034,.201)
    b(cream,12.55,-1.228,5.134,2.888,2.561,3.599)
    b(roof,4.091,-1.776,7.042,19.933,5.461,.223)
    b(dark,4.096,.964,7.005,19.928,.089,.164)
    b(bronze,4.11,.735,6.834,19.921,.277,.184)
    b(concrete,12.621,.36,3.227,2.693,1.319,.172)
    for x in (-2.95,2.65,8.25,12.536):
        w=5.558 if x<11 else 2.93
        for z in (3.469,4.285,4.369):
            b(bronze,x,1.016,z,w,.058,.059,.009)
            if z>4.3:
                b(nickel,x,1.017,z+.042,w+.014,.076,.036,.012)
        n=int(w/.884)
        for k in range(n+1):
            u=x+w*(k/n-.5)
            b(bronze,u,1.016,3.833,.047,.073,.997)
            b(nickel,u,1.015,3.365,.087,.104,.038)
        for k in range(n):
            u=x+w*((k+.5)/n-.5)
            b(roof,u,1.022,3.593,w/n-.054,.022,.198)
            for d in (-1,1):
                b(bronze,u+d*w/(n*6),1.019,3.978,.017,.037,.573)
    h.finish('03 • Eaves and bronze gallery rail')

    # A residential end over the inn. Each screen has its own paper, muntins,
    # sill, corrugated sliding storm shutter and projecting rain cover.
    b(clay,-12.735,-2.346,4.726,13.73,4.651,2.826)
    for x in (-17.778,-15.406,-12.851,-10.334,-6.579):
        w = 1.635 if x!=-6.579 else 1.19
        b(ebony,x,.008,4.772,w+.23,.174,1.791)
        for sign in (-1,1):
            ox = x+w*.244*sign
            b(rng.choice([linen,window]),ox,.103,4.775,w*.479,.023,1.608)
            for i in range(1,5):
                b(ebony,ox+(i-2.5)*w*.103,.136,4.776,.017,.041,1.652)
            for z in (4.183,4.618,4.973,5.452):
                b(cedar,ox,.139,z,.496*w,.037,.022)
        b(ebony,x,.13,3.925,w+.255,.34,.079)
        b(roof,x,.257,5.685,w+.369,.585,.072)
        for i in range(5):
            b(cedar,x-w*.5-.064+i*.039,.175,4.77,.025,.07,1.668)
    b(ebony,-12.732,.182,6.02,13.721,.582,.173)
    b(roof,-12.733,-2.13,6.111,13.777,4.572,.105)
    shingle = next((c for c in s.collection.children if c.name.startswith('軒先')),None)
    if shingle:
        for dx in (-9.6,-7.2,-4.8,-2.4):
            for ob in shingle.objects:
                linked=ob.copy()
                linked.name='連続瓦 • '+ob.name
                group.objects.link(linked)
                linked.matrix_world=Matrix.Translation((dx,0,0)) @ ob.matrix_world
    # Narrow stair enclosure next to the rooftop entrance.
    b(roof,-6.378,.278,4.22,1.008,.877,.089)
    h.finish('04 • Traditional upper storeys and rain shutters')

    # Double-hung sashes, wall-mounted condensers, boxed rain leaders and meters.
    b(bronze,12.502,.099,5.525,2.309,.103,1.608)
    for i in range(3):
        x=12.505+(i-1)*.749
        b(linen if not i else window,x,.161,5.522,.711,.033,1.52)
        for k in range(8-(i%2)*4):
            b(nickel,x,.19,6.198-k*.078,.699,.048,.024)
    for x,z in ((11.832,4.269),(13.116,4.269),(-14.449,4.454),(-3.977,7.673)):
        b(enamel,x,.362,z,.946,.382,.634,.037,2)
        b(nickel,x,.339,z+.33,.977,.459,.035,.019)
        r(dark,(x-.136,.548,z),(x-.136,.566,z),.267,26)
        for rad in (.046,.109,.144,.19,.223,.263):
            h.tube(nickel,[(x-.136+rad*sin(i*tau/20),.576,z+rad*cos(i*tau/20)) for i in range(20)],.007,5,True)
        for k in range(4):
            u,v=sin(k*pi/4)*.268,cos(k*pi/4)*.268
            r(nickel,(x-.136+u,.585,z+v),(x-.136-u,.585,z-v),.006,5)
        for k in range(12):
            b(nickel,x+.304,.558,z-.217+k*.036,.239,.021,.016)
        b(blue,x+.307,.574,z+.228,.214,.018,.027)
        for sign in (-1,1):
            u=x+sign*.332
            b(bronze,u,.297,z-.344,.053,.632,.052)
            bar(bronze,(u,.543,z-.351),(u,.085,z-.697),.043)
    for j,x in enumerate((-19.475,-13.99,-8.392,-2.8,2.787,8.407,13.993,15.816)):
        high=5.943 if j<3 else 6.838
        h.tube(bronze,[(x,.184,.058),(x,.184,2.41),(x,.293,2.602),
                       (x,.293,3.388),(x,.201,3.557),(x,.201,high-.173),(x,.508,high-.082)],.039,8)
        for z in (.217,1.282,2.324,3.718,4.753,high-.341):
            b(nickel,x,.164,z,.101,.162,.037)
        if j in (0,2,3,7):
            b(nickel,x,.221,1.704,.309,.147,.474,.025)
            b(dark,x,.303,1.712,.222,.04,.263)
            r(enamel,(x,.32,1.702),(x,.36,1.702),.086,14)
            for dx in (-.079,.081):
                r(nickel,(x+dx,.209,.039),(x+dx,.209,1.563),.015)
    h.finish('05 • Condensers, meters and downpipes')

    # Upper apartments, aerials and pipework beyond the awning line.
    for x,z in ((-3.6,7.24),(6.21,7.22),(13.694,7.19),(-17.28,6.14)):
        r(nickel,(x,-1.3,z-.36),(x,-1.3,z+2.628),.022)
        for dx in (-1,1):
            r(cable,(x+dx*.92,-.166,z-.074),(x,-1.3,z+1.865),.006,4)
        bar(nickel,(x-.94,-1.3,z+2.353),(x+.83,-1.3,z+2.353),.032)
        for i in range(10):
            d=.684-i*.04
            r(nickel,(x-.838+i*.179,-1.3-d,z+2.386),(x-.838+i*.179,-1.3+d,z+2.386),.011,5)
    for x,w,z in ((12.545,5.91,11.73),(-2.279,6.084,10.384),(-13.227,6.117,11.718),(4.522,6.919,13.08)):
        b(rng.choice([clay,concrete,mortar]),x,-7.852,z*.5,w,6.04,z)
        b(roof,x,-7.846,z,w+.216,6.316,.251)
        for j in range(5):
            for level in (7.997,10.776):
                if level+.79<z:
                    b(rng.choice([linen,window,window]),x+(j-2)*w*.183,-4.817,level,w*.155,.063,1.413)
                    b(roof,x+(j-2)*w*.183,-4.749,level-.754,w*.178,.366,.066)
    h.finish('06 • Aerials and skyline')

    # Unbroken glazing at the display bays. Individual doors sit further back.
    for x in (-16.8,-11.2):
        for sign in (-1,1):
            pane(x+1.64*sign,-.072,1.275,1.798,1.707)
    for x,door,gap in ((0,1.756,.998),(5.6,-.928,1.112),(11.2,0,1.08)):
        for a,c in ((-2.602,door-gap*.5),(door+gap*.5,2.602)):
            pane(x+(a+c)*.5,-.071,1.173,c-a-.01,1.943)
        pane(x+door,-.117,1.178,gap-.065,1.794)
    for x in (-2.95,2.65,8.25):
        pane(x,-.026,4.976,5.232,2.903)
    h.finish('07 • Glass reflections')
    for ob in group.objects:
        if '07 • Glass reflections' in ob.name:
            ob.display_type='WIRE'

    # Street lettering. Square brush strokes in the face of the enamel and
    # individually bent argon and neon runs carried on a darker backing.
    def word(chars,mat,x,y,z,height,step,stroke=.104,side=0,bent=False):
        for i,char in enumerate(chars):
            amount=stroke*height*.5
            index=(i-(len(chars)-1)*.5)*step
            for seg in letters[char].split('/'):
                nums=list(map(float,seg.split()))
                points=[]
                for a,c in zip(nums[::2],nums[1::2]):
                    u,v=(a-5)*height*.1,(5-c)*height*.1
                    if side:
                        points.append((x,y+u*side,z-index+v))
                    else:
                        points.append((x-u-index,y,z+v))
                for start,end in zip(points,points[1:]):
                    delta=(Vector(end)-Vector(start)).normalized()*amount*.71
                    if bent:
                        r(mat,Vector(start)-delta*.38,Vector(end)+delta*.38,amount,8)
                    else:
                        bar(mat,Vector(start)-delta,Vector(end)+delta,amount*2)
                if bent:
                    for v in points[1:-1]:
                        r(mat,(v[0],v[1]-.007,v[2]),(v[0],v[1]+.007,v[2]),amount*1.03,8)
                    for v in [points[0],points[-1]]:
                        r(black,(v[0],v[1]-.059,v[2]),(v[0],v[1]-.008,v[2]),amount*.93,6)

    def english(label,mat,x,y,z,height,scale=1):
        # Blender's built-in typeface stays available in an unpacked file.
        curve=bpy.data.curves.new(label,'FONT')
        curve.body=label
        curve.size=height
        curve.align_x='CENTER'
        curve.align_y='CENTER'
        curve.extrude=.004
        curve.bevel_depth=.0007
        ob=bpy.data.objects.new('Letterpress • '+label,curve)
        ob.location=(x,y,z)
        ob.rotation_euler=(pi*.5,0,pi)
        ob.scale.x=scale
        group.objects.link(ob)
        curve.materials.append(mat)

    for j,(x,ground,ink,legend) in enumerate((
            (-16.8,ebony,warm,'玉川陶器'),(-11.2,case,ebony,'月乃呉服店'),
            (-5.6,cedar,paper,'山乃月'),(0,viridian,case,'中川理容'),
            (5.6,black,warm,'玉川レコード'),(11.2,blue,tubes,'月乃電器'))):
        y=.49 if j<3 else 1.041
        b(ebony if j<3 else bronze,x,y-.046,2.926,5.463,.279,.596,.021)
        b(ground,x,y+.107,2.925,5.372,.028,.519)
        edge=brass if j<3 else nickel
        for z in (2.667,3.183):
            b(edge,x,y+.133,z,5.414,.034,.027)
            b(black,x,y+.156,z,5.36,.014,.009)
        for sign in (-1,1):
            b(edge,x+2.681*sign,y+.127,2.93,.039,.044,.526)
            for z in (2.707,3.141):
                r(nickel,(x+2.678*sign,y+.138,z),(x+2.678*sign,y+.157,z),.011,8)
        if j==4:
            # Dark lacquered face. Rust red tube letters over cut sheet backing.
            word(legend,coral,x-.1,y+.148,2.92,.35,.557,.135)
            word(legend,neon,x-.1,y+.202,2.92,.35,.557,.058,bent=True)
            for sign in (-1,1):
                u=x+2.208*sign-.1
                for v,m,rad in ((.133,coral,.222),(.143,black,.197),(.149,case,.081),(.165,black,.019)):
                    r(m,(u,y+v-.014,2.925),(u,y+v,2.925),rad,28)
                h.tube(warm,[(u+.176*cos(i*tau/32),y+.191,2.925+.176*sin(i*tau/32)) for i in range(32)],.009,7,True)
                for k in (-1,0,1):
                    b(coral,u+sign*.295,y+.164,2.924+k*.054,.133,.008,.017)
        elif j==5:
            word(legend,ink,x,y+.146,2.926,.397,.623,.087)
            for sign in (-1,1):
                for i in range(4):
                    b([ice,case,orange,warm][i],x+sign*1.967,y+.128,2.794+i*.088,1.388,.013,.056)
            english('HI-FI',black,x+1.954,y+.153,2.938,.276)
            english('VIDEO',black,x-1.934,y+.153,2.938,.264)
        elif j==3:
            word(legend,ink,x,y+.149,2.926,.386,.606,.089)
            for sign in (-1,1):
                b(enamel,x+2.022*sign,y+.14,2.929,1.241,.027,.311)
                for k in range(7):
                    u=x+2.022*sign+(k-3)*.159
                    bar([coral,blue][k%2],(u-.056,y+.16,2.802),(u+.056,y+.16,3.054),.018,.096)
        else:
            word(legend,ink,x,y+.149,2.93,.37,.635,.084)
            for sign in (-1,1):
                b(edge,x+2.105*sign,y+.129,2.911,.754,.018,.022)
                for k in range(3):
                    b(edge,x+sign*(1.8+.307*k),y+.131,2.938,.031,.019,.156)
            for u in (-1.612,1.612):
                h.tube(black,[(x+u,y-.17,3.184),(x+u,y+.079,3.393),(x+u,y+.467,3.37),(x+u,y+.513,3.29)],.017,7)
                r(black,(x+u,y+.513,3.201),(x+u,y+.513,3.326),.089,10)
                r(warm,(x+u,y+.513,3.19),(x+u,y+.513,3.211),.076,10)
        for dx in (-1.31,1.31):
            b(enamel,x+dx,y-.154,2.611,1.943,.133,.042)
            r(tubes,(x+dx-.93,y-.154,2.572),(x+dx+.93,y-.154,2.572),.02,8)
            for sign in (-1,1):
                b(nickel,x+dx+sign*.951,y-.154,2.585,.064,.099,.078)
        h.finish('看板 • '+legend)

    # Luminous double-sided signs. The sleeve by the records has a stepped
    # lower edge and an eighth note cut in the top panel.
    def blade(x,chars,ground,ink,accent,base,step):
        tall=len(chars)*step+.722
        middle=base+tall*.5
        b(bronze,x,1.472,middle,.231,.735,tall,.028)
        b(nickel,x,1.462,base-.019,.272,.769,.071)
        for side in (-1,1):
            b(ground,x+side*.12,1.472,middle,.021,.658,tall-.101)
            word(chars,ink,x+side*.15,1.475,middle-.069,.408,step,.108,side)
            for z in (base+.154,base+tall-.291):
                b(accent,x+side*.14,1.469,z,.019,.597,.029)
                b(bronze,x,.621,z,.103,1.177,.073)
            for k in range(4):
                b(accent,x+side*.14,1.231+k*.154,base+tall-.161,.017,.09,.069)
        h.finish('袖看板 • '+chars)

    blade(13.921,'ステレオ',case,blue,orange,3.28,.565)
    blade(8.429,'レコード',coral,case,warm,3.44,.537)
    blade(2.76,'理容',case,viridian,blue,3.285,.604)
    blade(-8.782,'呉服',ebony,warm,brass,3.336,.615)
    blade(-19.476,'陶器',blue,case,warm,2.856,.578)
    # Recessed upper fascia letters along the balcony.
    for x,m,label in ((-2.95,warm,'MODE   •   MIKI'),(2.65,case,'TAMAGAWA   SERVICE'),(8.25,turquoise,'TAMAGAWA   BLDG.')):
        b(black,x,.879,6.58,5.426,.23,.431,.029)
        english(label,m,x,1.008,6.538,.253,1.116)
        for side in (-1,1):
            b(m,x+side*2.37,1.004,6.536,.358,.019,.022)
    h.finish('08 • Upstairs lettering')

    # Shadowed wings and a row of illuminated rooms opposite. The glass
    # catches these individual window rectangles and the street lanterns.
    for i in range(-4,5):
        x=i*5.293
        top=rng.uniform(7.3,12.84)
        b(rng.choice([clay,concrete,mortar]),x,14.27,top*.5,5.283,5.061,top)
        b(roof,x,14.105,top,5.302,5.932,.219)
        b(rng.choice([coral,blue,viridian,ebony]),x,11.563,2.931,5.093,.416,.513)
        for j in (-1,0,1):
            b(rng.choice([linen,window]),x+j*1.596,11.684,1.415,1.545,.103,2.142)
            b(rng.choice([window,window,linen]),x+j*1.596,11.604,4.724,1.336,.142,1.531)
            b(roof,x+j*1.596,11.483,3.869,1.493,.316,.089)
        b(case if i%2 else warm,x+1.99,11.02,4.6,.154,1.444,1.761)
    for x,w in ((-21.924,4.632),(18.191,4.561),(22.874,4.783)):
        b(clay,x,-2.353,3.41,w,4.668,6.82)
        b(roof,x,-2.24,6.837,w+.077,5.194,.196)
        for i in range(32):
            b(bronze,x+(i-15.5)*.135,.028,1.292,.069,.096,2.568)
        b(roof,x,.139,2.61,w,.522,.215)
        for i in (-1,0,1):
            b(rng.choice([window,linen]),x+1.356*i,.044,4.696,1.279,.148,1.786)
    b(mortar,-3.983,-.664,7.586,1.439,1.624,1.198)
    b(roof,-3.983,-.693,8.246,1.558,1.922,.141)
    h.finish('09 • Opposite pavement and street ends')

    # Woven utility lines fall between concrete poles. Service lines take
    # their own path from the lower hardware into the tile-faced piers.
    poles=(-18.911,-2.73,14.67)
    for x in poles:
        y = 1.378
        h.loft(concrete,[[(x+rad*cos(k*tau/14),y+rad*sin(k*tau/14),z)
                         for k in range(14)] for z,rad in ((-.12,.151),(8.45,.105))])
        for i in range(7):
            z=.265+i*.171
            r(dark,(x,y,z),(x,y,z+.172),.154,14)
            r(brass,(x,y,z),(x,y,z+.09),.156,14)
        b(nickel,x,y+.116,1.893,.298,.185,.561,.024)
        b(bronze,x,y+.206,1.899,.258,.029,.483)
        b(dark,x,y+.217,1.965,.189,.032,.14)
        for dz in (2.661,3.781,4.952,5.238,5.992,6.311,7.976):
            r(nickel,(x,y,dz),(x,y,dz+.064),.144,12)
        for z in (5.811,7.74):
            b(bronze,x,y+.342,z,.106,2.275,.091)
            for u in (-.602,.376,1.327):
                r(nickel,(x,y+u,z),(x,y+u,z+.269),.026)
                for k in range(3):
                    r(enamel,(x,y+u,z+.118+k*.043),(x,y+u,z+.14+k*.043),.064,8)
            bar(bronze,(x,y+.077,z-.562),(x,y+1.324,z),.063)
        for dx in (-1,1):
            r(cable,(x+dx*.073,y+.133,2.109),(x+dx*.073,y+.133,5.947),.019)
        for i in range(7):
            u=x+(-1)**i*.255
            r(nickel,(x,y,3.263+i*.36),(u,y,3.263+i*.36),.017)
        h.tube(nickel,[(x,y+.075,4.898),(x,y+.282,5.447),(x,y+.614,5.558),(x,y+1.61,5.557)],.036,8)
        b(bronze,x,y+1.736,5.533,.386,1.046,.151,.085,2)
        b(tubes,x,y+1.73,5.436,.331,.974,.065,.086,2)
        for z in (2.436,2.69):
            b(bronze,x,y+.11,z,.253,.097,.038)
        b(blue,x,y+.198,2.561,.231,.022,.337)
        b(case,x,y+.211,2.684,.214,.009,.019)
        english('3-6',case,x,y+.224,2.565,.099)
    for a,c in zip(poles,poles[1:]):
        for u,z,sag,rad in ((-.602,8.004,.394,.011),(.376,8.004,.45,.011),(1.327,8.004,.472,.011),
                            (.376,6.074,.66,.022),(.049,5.942,.716,.013),
                            (-.602,6.074,.714,.021),(1.327,6.074,.565,.017),(.376,6.017,.66,.011)):
            h.tube(cable,[(a+(c-a)*t,1.378+u,z-sag*4*t*(1-t)) for t in (k/28 for k in range(29))],rad,5)
    for x,u,z in ((14.67,11.032,6.845),(14.67,5.43,6.782),
                  (-2.73,-8.413,5.812),(-2.73,-.24,6.896),(-18.911,-14,5.888)):
        h.tube(cable,[(x+(u-x)*t,.214+1.559*(1-t),6.071+(z-6.071)*t-.75*4*t*(1-t))
                      for t in (i/20 for i in range(21))],.014,5)
    h.finish('10 • Distribution poles and service drops')

    # Parked step-through bicycle. A kickstand lifts the back tyre, and each
    # wheel has its own two-flange hub, spokes, rim, mudguard and stays.
    def cycle(x,y):
        def at(u,z,v=0):
            return (x+u,y+v,z)
        for j,(u,z) in enumerate(((-.557,.36),(.542,.347))):
            for rad,profile,m in ((.325,.022,tire),(.297,.012,chrome)):
                h.tube(m,[at(u+rad*sin(i*tau/32),z+rad*cos(i*tau/32)) for i in range(32)],profile,7,True)
            r(bronze,at(u,z,-.071),at(u,z,.071),.037,9)
            for i in range(24):
                t = i*tau/24
                r(nickel,at(u+.029*sin(t+.67),z+.029*cos(t+.67),(-1)**i*.046),
                  at(u+.297*sin(t),z+.297*cos(t)),.0029,4)
            for i in range(15):
                a=-1.871+j*.36+i*.186
                h.sheet(nickel,[at(u+.367*sin(t),z+.367*cos(t),v)
                                for t,v in ((a,-.032),(a,.032),(a+.186,.032),(a+.186,-.032))],
                        (sin(a),0,cos(a)))
            for side in (-1,1):
                dd=.062*side
                for du in (-.278,.264):
                    r(bronze,at(u,z,dd),at(u+du,z+.235,dd*.52),.006,5)
                if j:
                    h.tube(viridian,[at(u,z,dd),at(u-.087,.462,dd),at(.402,.724,.038*side)],.016,7)
                else:
                    r(viridian,at(u,z,dd),at(-.226,.763,dd*.38),.012,6)
                    r(viridian,at(u,z,dd),at(-.038,.335,dd*.57),.017,6)
                    r(bronze,at(u,z,dd),at(-.711,.028,.183*side),.012)
                    r(nickel,at(u,z,dd),at(-.723,.776,dd),.009)
                    r(nickel,at(-.779,.775,dd),at(-.247,.775,dd),.008)
        r(chrome,at(-.048,.337),at(-.257,.868),.019)
        r(viridian,at(-.048,.337),at(-.224,.776),.025)
        h.tube(viridian,[at(-.041,.338),at(.082,.382),at(.244,.521),at(.396,.762)],.026,7)
        h.tube(viridian,[at(-.139,.512),at(.094,.555),at(.245,.676),at(.37,.816)],.014,7)
        r(viridian,at(.398,.717),at(.349,.868),.033)
        b(tire,*at(-.234,.905),.255,.186,.072,.06,2)
        b(chrome,*at(-.225,.873),.214,.128,.024,.036)
        r(chrome,at(.358,.844),at(.315,1.014),.022)
        h.tube(chrome,[at(.144,1.054,-.277),at(.311,1.053,-.221),at(.323,1.004,-.095),
                       at(.323,1.004,.095),at(.311,1.053,.221),at(.144,1.054,.277)],.014,7)
        for dx in (-1,1):
            r(tire,at(.131,1.054,dx*.277),at(.236,1.054,dx*.247),.018)
            h.tube(cable,[at(.232,1.041,dx*.244),at(.336,.932,dx*.204),
                          at(.416,.83,dx*.131),at(.436,.629,dx*.06)],.004,4)
        # Wire basket with flared top.
        for z,width,depth in ((.78,.231,.292),(.86,.251,.31),(.98,.287,.35),(1.064,.311,.375)):
            h.tube(bronze,[at(.578+a,z,c) for a,c in h.rect(0,0,width,depth,.027)],.007,5,True)
        for side in (-1,1):
            for i in range(-4,5):
                r(nickel,at(.578+i*.023,.78,.146*side),at(.578+i*.031,1.066,.187*side),.003,4)
                r(nickel,at(.578+.116*side,.78,i*.026),at(.578+.157*side,1.066,i*.036),.003,4)
        for i in range(6):
            r(nickel,at(-.724+i*.077,.777,-.074),at(-.724+i*.077,.777,.074),.007,5)
        r(nickel,at(-.046,.337,.052),at(-.046,.337,.105),.101,14)
        bar(nickel,at(-.564,.357,.083),at(-.049,.392,.083),.067,.093)
        r(dark,at(-.046,.337,.116),at(.062,.217,.116),.013)
        b(tire,*at(.058,.213,.158),.066,.132,.031)
        b(orange,*at(-.903,.467,.009),.029,.069,.047)
        r(chrome,at(.555,.654,.083),at(.637,.652,.083),.043,10)
        r(warm,at(.636,.652,.083),at(.649,.652,.083),.037,10)
    cycle(1.238,.545)
    cycle(-14.971,.648)
    h.finish('11 • Two step-throughs with shopping baskets')

    # Place linked copies of the game models at other shop piers.
    for label,base,sites in (
        ('皐月 • Satsuki',(8.225,.406,0),[(-5.21,.421,.937),(13.771,.391,1.04)]),
        ('葉蘭 • Haran',(2.447,.439,0),[(8.685,.324,.71),(-13.681,.424,.78),(-2.317,.33,.965)]),
        ('黒松 • Kuromatsu',(-8.165,.429,0),[(2.987,.351,.856),(-17.347,.331,.913)]),
    ):
        for x,y,f in sites:
            for part in s.collection.children[label].objects:
                other=part.copy()
                other.location=Vector((x,y,0))+(part.location-Vector(base))*f
                other.scale*=f
                other.rotation_euler.z=x*.47
                group.objects.link(other)
    runpy.run_path(str(HERE/'patina.py'))['leaves'](h)

    # Folding vinyl advertising board, with a lit twin-sided directory outside
    # the stereo shop. The uprights and rubber castors meet the pavement.
    for x,y,wording,m in ((3.348,.756,'新譜',coral),(13.309,.731,'テレビ',blue)):
        b(dark,x,y,.134,.628,.51,.094,.015)
        for u in (-.235,.235):
            for v in (-.154,.154):
                r(tire,(x+u-.018,y+v,.054),(x+u+.018,y+v,.054),.053,8)
            b(bronze,x+u,y,.691,.036,.046,1.076)
        b(nickel,x,y,.771,.572,.196,.982,.017)
        b(case,x,y+.094,.767,.525,.032,.931)
        b(m,x,y+.119,1.153,.514,.014,.123)
        b(m,x,y+.119,.363,.514,.014,.074)
        for i,ch in enumerate(wording):
            word(ch,m,x,y+.137,.754+(.5*(len(wording)-1)-i)*.211,.182,.188,.093)
        english('45  /  33' if m==coral else 'HI - FI',case,x,y+.136,1.152,.096)
    h.finish('13 • Pavement lightboxes')

    # Windows across the road, picked up in the shop glass. A separate random
    # stream keeps the street furniture and apartment lights reproducible.
    other=Random(6104)
    for i in range(-6,7):
        x=i*5.49
        b(dark,x,13.399,3.482,5.48,1.23,7.2)
        for j in range(4):
            u=x+(j-1.5)*1.297
            b(other.choice((window,linen,window)),u,12.752,4.985,1.214,.084,1.38)
            b(bronze,u,12.699,4.981,.038,.043,1.401)
            b(window,u,12.718,1.161,1.249,.143,2.287)
            b(other.choice((tubes,case,linen)),u,12.644,2.193,1.186,.03,.041)
            for k in range(3):
                b(other.choice((linen,dark,paper,bronze)),u,12.615,.495+.433*k,
                  other.uniform(.41,1.061),.05,other.uniform(.093,.325))
        b(other.choice((blue,coral,viridian,ebony)),x,12.317,2.95,5.328,.89,.66)
        for j in range(7):
            b(other.choice((warm,orange,tubes,case)),x+.682*(j-3),11.86,2.955,
              other.uniform(.17,.53),.062,other.uniform(.29,.42))
    h.finish('14 • Opposite windows')

    def aim(obj,point):
        obj.rotation_euler = (Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()

    def area(label,eye,target,power,size,rgb,height=0):
        lamp=bpy.data.lights.new(label,'AREA')
        lamp.color=rgb
        lamp.energy=power
        lamp.size=size
        if height:
            lamp.shape='RECTANGLE'
            lamp.size_y=height
        ob=bpy.data.objects.new(label,lamp)
        group.objects.link(ob)
        ob.location=eye
        aim(ob,target)

    tungsten=(1,.605,.316)
    sodium=(1,.683,.353)
    phosphor=(.722,.834,1)
    opal=(1,.835,.654)
    for i,(x,c) in enumerate(((-16.8,opal),(-11.2,tungsten),(-5.6,tungsten),
                              (0,opal),(5.6,(1,.716,.471)),(11.2,phosphor))):
        area('店内 • Rear shelving',(x,-1.527,2.291),(x,-1.993,.916),58,2.65,c,.33)
        if i in (0,1):
            for sign in (-1,1):
                u=x+1.64*sign
                area('陳列 • Textile and glaze',(u,-.227,2.042),(u,-.669,1.074),43,1.397,c,.253)
        else:
            area('店内 • Counter light',(x,.089,2.222),(x,-.886,.891),118 if i!=2 else 65,3.751,c,.31)
        area('軒下 • Street spill',(x,.982 if i>=3 else .461,2.512),(x,1.595,-.17),
             80 if i>2 else 62,3.717,c,.27)
    for x in (-2.95,2.65,8.25):
        area('二階 • Gallery',(x,-.378,6.298),(x,-1.746,4.423),159,3.812,opal,.56)
        area('二階 • Rail',(x,.47,6.419),(x,1.036,3.387),43,3.024,phosphor,.28)
    area('Street sign • Electric blue',(11.2,1.247,3.407),(11.2,4.587,-.119),54,3.21,(.142,.525,1),.289)
    area('Street sign • Warm neon',(5.6,1.414,3.19),(5.6,3.21,-.119),78,3.391,(1,.089,.03),.209)
    area('Street sign • Entrance',(14.71,-.099,2.392),(14.71,-.364,.312),28,.77,tungsten,.243)
    area('Veranda',(-8.1,.621,5.755),(-8.1,.093,3.621),45,1.133,tungsten)
    for x in poles:
        area('街灯 • Street lamp',(x,3.093,5.338),(x,4.384,-.09),171,.87,sodium)
    area('Blue hour',(1,5.1,14),(0,3.1,0),754,15,(.445,.541,1))
    area('Across the road',(4.153,8.871,7.313),(3.127,0,2.36),252,12,(.489,.576,1))
    area('Cool skylight',(-12.4,8.441,7.21),(-11.91,0,2.79),454,9,(.478,.603,1))

    # A second shopping row, offset from the first so the four interiors
    # retain their own export origins. The clock projects over the walkway.
    side=Random(198605)
    b(mortar,0,31,-.331,31,19,.37)
    b(asphalt,0,35.1,-.193,31,6.65,.139)
    b(mortar,0,29.57,-.12,31,4.17,.23)
    for i in range(-27,27):
        x=(i+.5)*.51
        b(curb,x,31.704,-.072,.503,.158,.144,.009)
        for j in range(6):
            b(side.choice(path),x,30.14+j*.27,-.019,.505,.264,.038,.003)
        b(concrete,x,31.855,-.131,.505,.124,.038)
        if i%9:
            b(therm,x,32.16,-.122,.51,.096,.002)
    for i,x in enumerate((-8.4,-2.8,2.8,8.4)):
        tall=i<2
        top=3.6 if tall else 2.6
        panel=[viridian,ebony,black,cream][i]
        colour=[case,warm,ice,viridian][i]
        b(mortar,x,26.36,2,5.594,2.26,4)
        b(cream,x,28.645,(4.23+top)/2,5.59,2.69,4.23-top)
        for hand in (-1,1):
            u=x+hand*2.749
            b(bronze,u,28.8,top/2,.098,2.643,top)
            b(nickel,u,30.125,.19,.094,.032,.377)
            b(brass,u+.032*hand,30.133,top*.5,.009,.017,top)
            # Cantilevered stays, drainage channel and twin-tube strip lights.
            bar(bronze,(u,30.074,top-.46),(u,30.748,top-.03),.042)
        b(roof,x,30.39,top+.051,5.598,1.348,.148,.014)
        b(panel,x,30.831,top+.306,5.54,.31,.51,.021)
        for offset in (-.226,.226):
            b(nickel,x,30.994,top+.306+offset,5.541,.021,.014)
        if not tall:
            for j in range(10):
                b(roof,x,30.022,3.214+j*.094,5.588,.241,.039)
        for dx in (-1.348,1.348):
            b(dark,x+dx,30.667,top-.04,2.107,.193,.057)
            for y in (30.626,30.714):
                r(tubes,(x+dx-.984,y,top-.082),(x+dx+.984,y,top-.082),.018,10)
                for hand in (-1,1):
                    b(enamel,x+dx+hand*.985,y,top-.068,.034,.052,.078)
        english(('T O K O    B O O K S','Hotel  KAWASAKI','T O K E I     /     R E P A I R','P H A R M A C Y')[i],
                colour,x,31.012,top+.318,.346 if i!=1 else .414,1.03)
        # Individual sashes, blinds with uneven drops, rain lips, and a zinc coping.
        b(clay,x,27.565,5.497,5.598,4.74,2.57)
        b(roof,x,27.494,6.824,5.6,5.51,.165)
        for j in range(4):
            u=x+(j-1.5)*1.315
            b(bronze,u,29.98,5.477,1.258,.115,1.704)
            b(side.choice([linen,window,window]),u,30.044,5.48,1.143,.019,1.565)
            for k in range(side.randint(3,19)):
                b(nickel,u,30.063,6.234-k*.074,1.139,.025,.041)
            b(bronze,u,30.097,5.473,.045,.104,1.624)
            b(concrete,u,30.114,4.604,1.286,.43,.065)
        area('Counter spots',(x,-.59+30,top-.351),(x,28.25,1.286),137,3.9,
             [opal,tungsten,opal,phosphor][i],.29)
        area('Awning wash',(x,30.796,top-.16),(x,31.32,.35),105,4,opal,.21)
        area('Window display',(x,30.249,top-.33),(x,29.693,.887),72,2.1,
             tungsten if i in (1,2) else phosphor,.19)
    h.finish('15 • Booksellers, station hotel, clockmaker and pharmacy')
    # Double-sided projecting station clock with two bent gas rings, 60
    # separate applied indices, and hands reading 20:09 from either side.
    x=5.547
    for z in (3.34,3.86):
        b(dark,x,30.76,z,.082,1.45,.062)
    r(bronze,(x-.131,31.468,3.573),(x+.131,31.468,3.573),.594,64)
    for hand in (-1,1):
        def dial(a,d,offset):
            return x+hand*offset,31.468+hand*sin(a)*d,3.573+cos(a)*d
        r(case,dial(0,0,.128),dial(0,0,.141),.516,64)
        for mat,d in ((ice,.558),(neon,.535)):
            h.tube(mat,[dial(tau*j/60,d,.162) for j in range(61)],.009,8)
        for j in range(60):
            a=tau*j/60
            bar(dark,dial(a,.411 if j%5==0 else .468,.151),dial(a,.485,.151),.028 if j%5==0 else .008)
        for mat,t,l,thick,d in ((black,8.15/12,.285,.054,.165),(black,9/60,.432,.033,.181),(coral,.52,.393,.011,.207)):
            bar(mat,dial(t*tau,-.069,d),dial(t*tau,l,d),thick)
        r(brass,dial(0,0,.144),dial(0,0,.222),.043,12)
    # Bent outline of an open book and a green pharmacy cross. Short black
    # sleeves return each tube through the painted metal face.
    for x,paths,tube in (
        (-8.4, [[(-.17,.084),(-.091,.085),(0,.042),(.095,.085),(.17,.086),(.17,-.077),(.072,-.075),(0,-.11),
                 (-.09,-.075),(-.17,-.077),(-.17,.064)],[(0,.026),(0,-.084)]],warm),
        (8.4, [[(-.049,.154),(.05,.154),(.05,.05),(.154,.05),(.154,-.05),(.05,-.05),(.05,-.154),
                (-.05,-.154),(-.05,-.05),(-.154,-.05),(-.154,.05),(-.05,.05),(-.05,.131)]],turquoise),
    ):
        for dx in (-2.187,2.187):
            z=3.914 if x<0 else 2.914
            b(black,x+dx,31.005,z,.43,.036,.416,.016)
            for path2 in paths:
                pts=[(x+dx+u,31.061,z+v) for u,v in path2]
                h.tube(tube,pts,.009,8)
                for u,_,v in (pts[0],pts[-1]):
                    r(dark,(u,31.02,v),(u,31.06,v),.012,7)
    h.finish('16 • Illuminated clock and tubing')
    for x in (-8.4,-2.8):
        pane(x-.684,29.893,1.358,3.377,2.116)
        pane(x+1.721,29.901,1.427,1.272,2.486)
    for x,door,gap in ((2.8,-1.366,1.12),(8.4,1.432,1.076)):
        for a,c in ((-2.594,door-gap*.5),(door+gap*.5,2.594)):
            pane(x+(a+c)/2,29.935,1.09,c-a-.018,2.02)
        pane(x+door-gap*.5+.202,29.864,1.115,.246,1.83)
    h.finish('17 • Shopping arcade glass')
    for ob in group.objects:
        if '17 • Shopping arcade glass' in ob.name:
            ob.display_type='WIRE'
    area('Twilight canopy',(-2,34,12),(0,30,1.36),618,15,(.44,.56,1))
    area('Lobby wall',(-3.48,28.311,2.764),(-3.48,27.682,1.84),42,2.59,tungsten,.27)

    # Three tiny restaurants. Display origins match the local GLB frames.
    # The street reuses the lamp mesh and offsets its half-wrap for each
    # stencil, just as the game does with instanced attributes.
    lamp_collection=s.collection.children['提灯 • Washi lantern']
    skins={}
    def lantern(x,z,index,scale=1):
        for original in lamp_collection.objects:
            ob=original.copy()
            group.objects.link(ob)
            if original.data.uv_layers:
                if index not in skins:
                    data=original.data.copy()
                    for loop in data.uv_layers.active.data:
                        loop.uv.x+=.25*(index%4)
                        loop.uv.y-=.25*(index//4)
                    skins[index]=data
                ob.data=skins[index]
            ob.location=(x,60.406,z)
            ob.scale=(scale,)*3
        top=z+.405*scale
        b(dark,x,60.209,top,.036,.529,.034)
        b(dark,x,60.014,top-.05,.063,.093,.191)
        bar(dark,(x,60.064,top-.117),(x,60.32,top),.019)
    b(mortar,-4,61,-.31,36,19,.35)
    b(asphalt,-4,65.67,-.202,36,7.3,.154)
    b(mortar,-4,59.56,-.116,36,4.98,.213)
    for i in range(-49,33):
        x=(i+.5)*.407
        b(curb,x,62.01,-.081,.4,.175,.162,.01)
        for j in range(6):
            b(side.choice(path),x,60.16+j*.32,-.021,.403,.317,.042,.004)
        b(concrete,x,62.225,-.13,.403,.236,.037)
        if i%6==0:
            b(dark,x,62.228,-.106,.342,.176,.02)
            for col in range(12):
                b(nickel,x+(col-5.5)*.026,62.229,-.095,.009,.165,.005)
    for i,(x,legend,ground,dye) in enumerate(((-5.6,'そば',ebony,warm),(0,'やきとり',black,neon),(5.6,'江戸前寿司',viridian,case))):
        b(cream,x,58.59,4.867,5.594,2.792,4.533)
        b(mortar,x,56.77,1.305,5.592,1.453,2.61)
        for sign in (-1,1):
            u=x+sign*2.751
            b(ebony,u,58.818,1.337,.099,2.57,2.674)
            b(cedar,u,60.119,1.33,.097,.056,2.66)
            b(concrete,u,60.099,.137,.099,.175,.274)
            bar(bronze,(u,60.14,2.162),(u,60.79,2.645),.052)
            r(bronze,(u-.009,60.177,.23),(u-.009,60.177,6.756),.042,10)
            for j in range(6):
                b(dark,u,60.174,.375+j*1.165,.1,.112,.037)
        for u in [x-1.39,x+1.39]:
            b(ebony,u,60.04,4.884,2.657,.157,1.84)
            b(side.choice([linen,window]),u,60.137,4.874,2.48,.036,1.675)
            for j in range(9):
                b(ebony,u+(j-4)*.296,60.172,4.862,.038,.041,1.704)
            for j in range(4):
                b(cedar,u,60.181,4.146+j*.49,2.53,.034,.028)
            b(roof,u,60.102,5.956,2.759,.604,.092)
            for j in range(12):
                b(dark,u-1.265+j*.23,60.284,4.067,.036,.036,.73)
            for height in (3.718,4.426):
                b(ebony,u,60.286,height,2.743,.053,.047)
        b(ebony,x,60.41,2.682,5.6,1.157,.143)
        b(ground,x,60.762,3.075,5.462,.292,.669,.023)
        for t in (-1,1):
            b(brass,x,60.923,3.075+.307*t,5.426,.019,.018)
            b(roof,x,60.51+t*.226,3.441,5.595,.664,.092)
            r(tubes,(x-1.11+1.36*t,60.726,2.576),(x+1.11+1.36*t,60.726,2.576),.016,8)
        word(legend,dye,x,60.968,3.08,.43,.632,.061 if i==1 else .084,bent=i==1)
        if i==1:
            for sgn in (-1,1):
                for j in (-1,1):
                    r(neon,(x+1.454*sgn,60.961,3.07+j*.048),(x+2.495*sgn,60.961,3.07+j*.048),.012,8)
        if i!=1: lantern(x-2.21,2.125,[8,0,6][i])
        else:
            b(dark,-2.13,60.209,2.537,.036,.529,.03)
            b(dark,-2.13,60.014,2.49,.067,.081,.23)
        lantern(x+2.198,2.124,[8,1,6][i])
        area('暖簾 • Light on cloth',(x,60.838,2.498),(x,59.66,.941),58,4.11,tungsten,.16)
        area('仕込み • Back counter',(x,58.791,2.316),(x,58.132,.757),91,3.398,tungsten,.31)
        area('路地 • Wet paving',(x,60.88,2.421),(x,61.414,-.18),54,3.623,tungsten,.263)
        area('店内 • Display case',(x,59.81,2.25),(x,59.15,.903),54,4.182,opal,.32)
    # Continue the sight line past the noodle case with two quieter shops.
    # Shared meshes stay in Street, outside the collections used for baking.
    def repeat(name,x,y,z=0):
        label,origin=models[name]
        for src in s.collection.children[label].objects:
            ob=src.copy()
            ob.location+=Vector((x,y,z))-Vector(origin)
            group.objects.link(ob)
    for x,shop,sign in [(-11.2,'inn','玉乃月'),(-16.8,'kimono','呉服')]:
        repeat(shop,x,60)
        b(mortar,x,58.36,5.26,5.598,3.28,5.32)
        b(roof,x,60.24,2.72,5.6,1.078,.144)
        b(cedar,x,60.72,2.65,5.6,.136,.127)
        for j in range(23):
            b(ebony,x+(j-11)*.245,60.36,2.628,.072,.719,.068)
        for j in (-1,1):
            u=x+2.75*j
            b(ebony,u,59.73,1.308,.099,.852,2.616)
            b(cedar,u,60.11,4.891,.099,.236,4.315)
            u=x+1.306*j
            b(ebony,u,60.041,4.572,2.423,.183,1.928)
            b(linen if shop=='inn' and j==1 else window,u,60.147,4.572,2.24,.034,1.737)
            for k in range(16):
                b(cedar,u+(k-7.5)*.142,60.19,4.572,.036,.06,1.743)
            for k in range(4):
                b(ebony,u,60.218,3.797+k*.5,2.352,.037,.034)
            b(roof,u,60.163,5.643,2.658,.623,.075)
        b(ebony,x,60.176,3.117,3.416,.117,.525,.022)
        word(sign,brass,x,60.256,3.122,.345,.623,.097)
        area('宿 • After hours',(x,60.59,2.539),(x,59.32,.88),54,3.21,tungsten,.247)
    repeat('azalea',2.716,60.401)
    repeat('aspidistra',-2.728,60.382)
    repeat('bonsai',-3.217,60.378)
    repeat('jitensha',-7.303,60.672)
    repeat('aspidistra',-9.39,60.427)
    area('軒下 • Reflected light',(-8.746,61.84,3.461),(-8.318,60.12,.859),65,2.3,(.622,.796,1),.42)
    h.finish('18 • Lantern alley and the upper lattice')
    area('紫紺 • Dusk',(-3,65.4,8.8),(-.53,59.78,1.679),438,10,(.385,.478,1))
    area('ネオン • Grill',(0,61,3.07),(0,62,0),57,4,(1,.055,.01),.33)
    for a,c in ((-2.585,-1.205),(-1.166,.78),(1.98,2.59)):
        if c < -1:
            pane((a+c)*.5,59.935,.553,c-a,.926)
            pane((a+c)*.5,59.935,1.957,c-a,.303)
        else:
            pane((a+c)*.5,59.935,1.09,c-a,2.02)
    for u in (-1,1):
        pane(5.6+u*1.612,59.935,1.09,1.963,2.02)
        pane(-5.6+u*1.64,59.928,1.275,1.8,1.71)
    # Telephone on a precast pad just beyond the end restaurant.
    b(concrete,8.88,61.213,.059,.95,.944,.122,.009)
    for u in (-.2,.2):
        pane(8.88+u,61.634,1.1915,.334,1.931)
    pane(8.88,60.785,1.1915,.792,1.931)
    for u in (-.428,.428):
        h.sheet(glass,[(8.88+u,y,z) for y,z in ((60.817,.226),(61.609,.226),(61.609,2.157),(60.817,2.157))],(u,0,0))
    area('Telephone',(8.88,61.18,2.032),(8.88,60.887,.909),21,.449,phosphor,.126)
    h.finish('19 • Plate glass with a service hatch')
    for ob in group.objects:
        if '19 • Plate glass' in ob.name:
            ob.display_type='WIRE'

    for name,eye,target,lens in (
        ('35 • 公衆電話',(9.751,63.334,1.498),(8.874,61.082,1.276),31),
        ('29 • 路地の灯',(3.544,66.411,1.292),(-.76,59.631,1.683),26.7),
        ('30 • 焼鳥',(-1.326,64.76,1.473),(.025,59.565,1.599),31),
        ('31 • 寿司',(5.128,64.417,1.404),(5.581,59.517,1.491),29.4),
        ('32 • そば',(-6.522,64.45,1.48),(-5.607,59.675,1.563),29.8),
        ('33 • 赤提灯',(-1.327,61.605,1.741),(-2.019,60.138,1.915),39),
        ('34 • 暖簾',(2.293,68.533,1.562),(.2,59.953,1.982),18.2),
        ('21 • 新譜の夜',(4.05,5.84,1.29),(6.535,-.206,1.56),27.2),
        ('22 • 本屋',(-9.143,34.986,1.56),(-8.453,29.643,1.659),31),
        ('23 • 談話室',(-3.433,34.357,1.448),(-3.297,29.622,1.413),31),
        ('24 • 時計店',(3.887,34.626,1.404),(2.759,29.571,1.373),31),
        ('25 • 薬局',(7.024,34.965,1.46),(8.31,29.59,1.417),31),
        ('26 • 商店街',(6.411,37.822,1.61),(-1.71,30,2.27),23),
        ('27 • 画集',(-8.737,32.133,1.239),(-9.042,29.622,1.21),24),
        ('28 • 自転車',(9.034,2.9,.85),(9.918,.62,.57),38),
        ('01 • 表通り',(9.643,9.879,1.564),(6.534,.23,2.749),20.9),
        ('02 • 夜の商店街',(2.739,7.351,1.563),(8.28,-.184,2.269),23.5),
        ('03 • 昔ながらの町家',(-14.741,9.362,1.668),(-10.613,.12,2.39),20.9),
        ('04 • 陶器',(-15.613,4.457,1.48),(-16.813,-.621,1.333),31),
        ('05 • 呉服',(-12.004,4.782,1.388),(-11.16,-.282,1.363),30),
        ('06 • 格子戸',(-4.857,4.364,1.372),(-5.576,-.311,1.439),28),
        ('07 • 理髪店',(-1.222,4.453,1.368),(.02,-.417,1.268),31),
        ('08 • レコード',(6.522,4.166,1.454),(5.536,-.29,1.293),27),
        ('09 • 電器店',(10.113,4.436,1.407),(11.264,-.353,1.337),29),
        ('10 • 雑居ビル',(13.687,1.143,1.469),(14.694,-.231,1.383),12),
        ('11 • 玄関ホール',(6.26,3.122,5.184),(8.241,-.43,4.998),21),
        ('12 • 窓口',(4.55,3.176,5.666),(2.51,-.472,4.976),20),
        ('13 • 洋品店',(-3.67,4.874,5.247),(-2.984,-.333,5.087),27),
        ('14 • 玄関',(-7.482,2.947,4.908),(-8.139,.079,4.579),20),
        ('15 • 桟瓦',(-6.405,3.44,7.383),(-8.239,.241,5.952),47),
        ('16 • Under the neon',(2.333,4.471,1.205),(5.402,-.267,1.72),23),
        ('18 • 店頭広告',(9.907,4.853,1.37),(10.992,-.263,1.402),30.3),
        ('19 • 紙ジャケット',(6.968,3.646,1.276),(5.77,-.371,1.26),25.4),
        ('20 • 夜の通り',(4.319,9.462,1.53),(8.327,.292,2.319),24.3),
        ('17 • Shopping street',(6.752,10.741,2.153),(-1.312,0,3.287),13.5),
    ):
        data=bpy.data.cameras.new(name)
        data.lens=lens
        data.clip_start=.04
        data.clip_end=196
        ob=bpy.data.objects.new(name,data)
        group.objects.link(ob)
        ob.location=eye
        aim(ob,target)
        if name.startswith('29'):
            s.camera=ob
    view.update()
    runpy.run_path(str(HERE/'patina.py'))['finish'](s)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.shading.color_type='MATERIAL'
                space.shading.show_cavity=True
                space.region_3d.view_perspective='CAMERA'
                space.region_3d.view_camera_zoom=6
