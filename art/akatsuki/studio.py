"""Cycles study at Honchō. Only the four fittings in crossing.py go into the game.
The game builds the steel span and stairs to follow the road at each crossing.
"""
from math import ceil, cos, sin, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
HALF_ROAD, DECK = 7.5, 5.1
SPAN, FLOOR = HALF_ROAD + 3.2, DECK + .55


def sign_faces(group, kit):
    # Both rows come from signPrint('guide', guideIndex('山下公園')), using
    # akatsuki.ts's printSlice limits (.503–.936 and .066–.497) and 3.5% inset.
    # Viewed from +Y, positive X is on the driver's left.
    for row, side, title in [('yamashita', 1, '山下公園'), ('yokohama', -1, '横浜駅')]:
        name = title + ' • Guide enamel'
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(HERE / (row + '.png')), check_existing=False)
        tex.image.pack()
        tex.image.filepath = '//' + row + '.png'
        tex.extension = 'EXTEND'
        ports = nodes['Principled BSDF'].inputs
        for channel in ('Base Color', 'Emission Color'):
            mat.node_tree.links.new(tex.outputs['Color'], ports[channel])
        ports['Emission Strength'].default_value = .47
        ports['Roughness'].default_value = .41
        x = side * kit['CENTRE']
        mesh = bpy.data.meshes.new(name)
        uv = [(0,0),(1,0),(1,1),(0,1)]
        mesh.from_pydata([(x + (1 - 2*u)*2.088, 1.646, 5.219 + v*1.176) for u,v in uv], [], [[0,1,2,3]])
        mesh.materials.append(mat)
        channel = mesh.uv_layers.new()
        for loop, coord in zip(channel.data, uv):
            loop.uv = coord
        mesh.update()
        group.objects.link(bpy.data.objects.new(name, mesh))


def grain(material, scale, depth, strength, wet=False):
    """Use local metres so the steel and tarmac keep their grain at any span."""
    tree = material.node_tree
    node, link = tree.nodes.new, tree.links.new
    coord = node('ShaderNodeTexCoord').outputs['Object']
    bsdf = tree.nodes['Principled BSDF'].inputs
    noise = node('ShaderNodeTexNoise')
    link(coord, noise.inputs['Vector'])
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 3
    bump = node('ShaderNodeBump')
    bump.inputs['Distance'].default_value = depth
    bump.inputs['Strength'].default_value = strength
    link(noise.outputs['Fac'], bump.inputs['Height'])
    link(bump.outputs['Normal'], bsdf['Normal'])
    if wet:
        basin = node('ShaderNodeTexNoise')
        link(coord, basin.inputs['Vector'])
        basin.inputs['Scale'].default_value = .62
        basin.inputs['Detail'].default_value = 6
        curve = node('ShaderNodeValToRGB')
        for stop, at, rough in zip(curve.color_ramp.elements, (.38, .61), (.056, .37)):
            stop.position, stop.color = at, (rough, rough, rough, 1.)
        link(basin.outputs['Fac'], curve.inputs['Fac'])
        link(curve.outputs['Color'], bsdf['Roughness'])
        link(curve.outputs['Color'], bump.inputs['Strength'])


def steelwork(w):
    p, box, bar, rod = w.paint, w.box, w.bar, w.rod
    web = p('Marine enamel', '56818a', .36, .36)
    edge = p('Cap and stiffeners', '91babd', .37, .29)
    rail = p('Rail', 'c5d3cb', .32, .41)
    deck = p('Floor', '8d9899', .64, .12)
    inner = p('Undercoat', '375664', .56, .31)
    stone = p('Cast plinths', '787974', .82, .04)
    bolt = p('Zinc fasteners', '959d9a', .35, .64)
    grain(web, 11, .0027, .36)
    grain(stone, 15, .009, .73)
    box(deck, 0,0,FLOOR-.0575, 2*SPAN,2.6,.115)
    bays = ceil(2*SPAN/2.45)
    for y in (-1.17, 1.17):
        box(web, 0,y,5.3475, 2*SPAN,.11,.375)
        box(edge, 0,y,5.13, 2*SPAN,.26,.06)
    for i in range(bays+1):
        x = (SPAN-.05)*(2*i/bays-1)
        box(inner, x,0,5.369, .1,2.23,.335)
        for y in (-1.17,1.17):
            box(edge, x,y,5.3475, .08,.24,.375)
            for z in (5.221,5.482):
                rod(bolt, (x,1.285,z), (x,1.309,z), .017, 6)

    def balustrade(a, b, bays):
        def pos(t,h):
            return tuple(v+(u-v)*t for v,u in zip(a,b))[:2]+(a[2]+(b[2]-a[2])*t+h,)
        bar(edge, pos(0,.1), pos(1,.1), .07,.068)
        bar(rail, pos(0,1.04), pos(1,1.04), .087,.07)
        for i in range(6*bays+1):
            wide = i%6 == 0
            bar(edge if wide else rail, pos(i/(6*bays),0 if wide else .12),
                pos(i/(6*bays),1.02), .081 if wide else .03)

    end = SPAN - .08
    for y, half in [(1.24,end),(-1.24,end-1.44)]:
        balustrade((-half,y,FLOOR),(half,y,FLOOR),ceil(2*half/1.7))
    for side in (-1,1):
        x = side * (end-.72)
        balustrade((side*end,-1.24,FLOOR),(side*end,1.24,FLOOR),2)
        box(inner, x,0,4.99, .5,2.56,.22)
        for y in (-1,1):
            box(stone, x,y,.22, .55,.55,.44,.04,3)
            box(bolt, x,y,.46, .47,.47,.045,.02,2)
            for dx in (-.19,.19):
                for dy in (-.19,.19):
                    rod(bolt,(x+dx,y+dy,.476),(x+dx,y+dy,.521),.031,6)
            rod(web,(x,y,.47),(x,y,4.848),.166,24)
            for z in (.478,4.644):
                rod(edge,(x,y,z),(x,y,z+.12),.196,24)
            box(edge, x,y,4.815, .423,.423,.13)
        # Two sixteen-step flights and a 1.30 m landing on each pavement.
        heights = [(-1.3,FLOOR),(-5.65,2.905),(-6.95,2.905),(-11.3,.16)]
        for i, ((y,z),(v,h)) in enumerate(zip(heights,heights[1:])):
            bar(inner,(x,y,z-.216),(x,v,h-.216),1.43,.2)
            if i == 1:
                box(deck,x,(y+v)/2,z-.09,1.4,1.3,.18)
            else:
                for j in range(16):
                    yp, zp = y+(v-y)*j/16, z+(h-z)*(j+1)/16
                    box(deck,x,yp-.136,zp-.096,1.40,.272,.192)
                    box(rail,x,yp-.251,zp+.003,1.395,.039,.009)
            for dx in (-.72,.72):
                a = x+dx
                bar(web,(a,y,z-.134),(a,v,h-.134),.102,.386)
                balustrade((a,y,z),(a,v,h),1 if i==1 else 4)
        box(web,x,-6.30,1.298,.30,.30,2.596)
        box(inner,x,-6.30,2.51,1.46,.24,.19)
        box(stone,x,-11.54,.08,1.57,.49,.16)
    w.finish('Deck, piers and stairs')


def road(w):
    p, box, rod = w.paint, w.box, w.rod
    surface = p('Basalt and rain','292b31',.22,.18)
    concrete = p('Paving','605e5b',.38,.11)
    curb = p('Stone kerb','898989',.44,.1)
    stripe = p('Thermoplastic','cecaba',.32,.04)
    amber = p('Centre line','d19538',.33,.09)
    tile = p('Drain covers','343c40',.32,.58)
    pole = p('Chipped enamel','a59f90',.412,.23)
    grain(surface,72,.009,.22,True)
    grain(concrete,24,.005,.25,True)
    for m in (amber,stripe):
        grain(m,62,.004,.34)
    box(surface,0,-43,-.105,15.12,154,.21)
    for s in (-1,1):
        box(amber,s*.161,-43,.001, .111,154,.003)
        box(stripe,s*6.959,-43,.001, .136,154,.003)
        for i in range(-11,4):
            box(stripe,s*3.561,8*i+3,.001,.125,4,.003)
        box(concrete,s*12,-43,.061,8.99,154,.122)
        for i in range(-38,24):
            box(curb,s*7.598,i,.069,.206,.988,.138,.011,2)
            if i%7 == 0:
                box(tile,s*7.296,i,.003,.391,.61,.01)
                for j in range(-6,7):
                    box(pole,s*7.296,i+j*.043,.01,.36,.014,.009)
        for y in range(-30,22,2):
            rod(pole,(s*7.93,y,.117),(s*7.93,y,.967),.047,12)
            rod(tile,(s*7.93,y,.117),(s*7.93,y,.211),.061,12)
        for h in (.466,.903):
            rod(pole,(s*7.93,-30,h),(s*7.93,20,h),.029,10)
    w.finish('Wet asphalt, gutters and enamel rails')


def city(w):
    p, box, rod, tube = w.paint, w.box, w.rod, w.tube
    rand = Random(1986)
    zinc = p('Galvanised steel','667783',.36,.59)
    cable = p('Wire','171b22',.64,.24)
    ceramic = p('Porcelain','84857d',.25,.1)
    glow = p('Sodium glass','ffca87',.22,.05,9)
    for side in (-1,1):
        x = side*8.504
        for y in (-43,-23,-3,17):
            rod(zinc,(x,y,.12),(x,y,11.034),.106,16)
            rod(zinc,(x,y,.12),(x,y,.661),.144,16)
            tube(zinc,[(x,y,7.03),(x,y,7.64),(x-side*.08,y,7.77),
                       (x-side*.25,y,7.863),(x-side*1.74,y,7.863)],.05,10)
            box(zinc,x-side*1.71,y,7.801,.781,.385,.153,.135,5)
            box(glow,x-side*1.71,y,7.711,.658,.292,.067,.121,5)
            for z in (9.85,10.72):
                box(zinc,x,y,z,1.24,.077,.067)
                for dx in (-.52,.51):
                    rod(ceramic,(x+dx,y,z),(x+dx,y,z+.128),.054,10)
                    if y == 17:
                        continue
                    sag = rand.uniform(.33,.78)
                    tube(cable,[(x+dx, y+20*t,z+.106-4*sag*t*(1-t))
                                for t in [i/20 for i in range(21)]],.013,5)
    w.finish('Overhead lines, insulators and street lamps')

    # A few floors of offices supply shapes and colour to reflect in the road.
    facade = [p('Stone '+col,col,.79,.07) for col in ('544e4d','444047','746d62','75685b')]
    trim = p('Sash','252b32',.48,.42)
    glass = p('After hours','141c2b',.2,.42)
    lamps = [p('Office '+col,col,.32,.13,power) for col,power in [
        ('f8c38f',.86),('f0d4b3',1.43),('ffcf94',.51),('a8d4de',.61),('ced6cf',.78)]]
    def block(x,y,bays,floors,side):
        # side = 0 for a distant block across the road, +/- 1 for street walls.
        def part(mat,u,d,z,width,depth,h):
            if side:
                box(mat,x-side*d,y+u,z,depth,width,h)
            else:
                box(mat,x+u,y+d,z,width,depth,h)
        length, height = 2.28*bays, 3.63*floors
        shell = rand.choice(facade)
        part(shell,0,-5.7,height/2,length,11.4,height)
        part(zinc,0,-5.7,height+.093,length+.55,11.95,.19)
        part(shell,1.8,-5.4,height+1.08,5.4,4,2.1)
        part(trim,0,-5.4,height+2.16,6,4.43,.1)
        for f in range(floors):
            z = 2.05+3.63*f
            part(trim,0,.011,z,length-.23,.101,2.32)
            part(zinc,0,.132,z-1.19,length-.14,.32,.09)
            for b in range(bays):
                a = (b+.5-bays*.5)*2.28
                lit = rand.random() < (.66 if f==0 else .32)
                pane = rand.choice(lamps) if lit else glass
                part(pane,a,.069,z,2.102,.032,2.087)
                part(trim,a,.12,z,.063,.088,2.1)
                part(trim,a,.12,z+.524,2.121,.086,.067)
                if lit:
                    h = rand.uniform(.12,1.3)
                    part(shell,a,.1,z+1.067-.5*h,2.12,.038,h)
                    if rand.random() < .6:
                        part(trim,a+.27,.09,z-.79,.49,.03,.54)
        w.finish('Night windows')
    for s in (-1,1):
        for j in range(5):
            block(s*12.55,6.5-19*j,8,rand.randrange(4,9),s)
    for i in range(-2,3):
        block(i*21.8, -84-rand.random()*15,9,rand.randrange(5,14),0)


def glass_study(scene):
    """Pressed optical ribs for the close-up. This runs after the GLB export."""
    for obj in scene.collection.children['01 • Akatsuki'].objects:
        if not obj.name.startswith('Akatsuki / 02'):
            continue
        for mat in obj.data.materials:
            name = mat.name.split(' • ')[-1].split('.')[0]
            if name in ('Pale signal enamel','Spun aluminium'):
                grain(mat,56,.00065,.24)
            if not name.startswith(('Red ', 'Amber ', 'Green ')):
                continue
            nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
            ports = nodes['Principled BSDF'].inputs
            ports['Coat Weight'].default_value = .91
            ports['Coat Roughness'].default_value = .112
            coord = nodes.new('ShaderNodeTexCoord').outputs['Object']
            ribs = []
            for axis, freq in [('X',31.),('Z',17.)]:
                wave = nodes.new('ShaderNodeTexWave')
                wave.bands_direction = axis
                wave.inputs['Scale'].default_value = freq
                link(coord,wave.inputs['Vector'])
                ribs.append(wave.outputs['Fac'])
            facets = nodes.new('ShaderNodeMath')
            facets.operation = 'MULTIPLY'
            for i,rib in enumerate(ribs):
                link(rib,facets.inputs[i])
            bump = nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value = .73
            bump.inputs['Distance'].default_value = .0021
            link(facets.outputs[0],bump.inputs['Height'])
            link(bump.outputs['Normal'], ports['Normal'])
            if name.startswith('Green '):
                radiance = nodes.new('ShaderNodeMath')
                radiance.operation = 'MULTIPLY_ADD'
                radiance.inputs[1].default_value = 1.54*mat['emit']
                radiance.inputs[2].default_value = .62*mat['emit']
                link(facets.outputs[0],radiance.inputs[0])
                link(radiance.outputs[0],ports['Emission Strength'])


def stage(scene, group, kit):
    w = kit['Workshop']('Honchō')
    sign_faces(group,kit)
    steelwork(w)
    road(w)
    city(w)
    glass_study(scene)

    def aim(label, data, at, target):
        obj = bpy.data.objects.new(label,data)
        group.objects.link(obj)
        obj.location = at
        ray = Vector(target)-Vector(at)
        obj.rotation_euler = ray.to_track_quat('-Z','Y').to_euler()
        return obj

    def area(label, at, target, power, tint, length, width=None):
        light = bpy.data.lights.new(label,type='AREA')
        light.color, light.energy, light.size = tint,power,length
        if width:
            light.shape, light.size_y = 'RECTANGLE',width
        aim(label,light,at,target)

    moon, sodium, tube = (.43,.59,1.), (1.,.513,.21), (.68,.87,1.)
    area('Sky',(-7,6,22),(0,0,4),5060,moon,24)
    area('Edge',(-3,-11,16),(0,0,4),4460,moon,11)
    area('Warm windows',(13,6,10),(3,1,4),2350,(1.,.66,.39),9,6)
    area('Opposite windows',(-12,4,7),(-4,0,3),1620,(1.,.58,.27),9,5)
    area('Ambient wash',(1,10,5),(0,0,5.8),740,tube,10,3)
    for x in (-4.86,-1.62,1.62,4.86):
        area('Soffit lamp',(x,0,5.108),(x,0,0),57,tube,1.2,.29)
    for s in (-1,1):
        for dx in (-1.046,1.046):
            x = s*kit['CENTRE']+dx
            area('Guide batten',(x,1.94,6.535),(x,1.63,5.7),9,tube,1.71,.14)
        x = s*kit['LIGHT']
        area('Walkway lantern',(x,.455,8.667),(x,.455,5.62),128,(1.,.661,.353),.51)
        x = s*kit['SIGNAL']+.487
        area('Green return',(x,2.041,5.932),(x,2.22,6.14),.47,(.067,1.,.61),.155)
        for y in (-43,-23,-3,17):
            x = s*6.794
            area('Road lamp',(x,y,7.649),(x*.84,y,0),434,sodium,.73,.33)

    scene.world = bpy.data.worlds.new('Honchō • after the shower')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.019,.032,.078,1.)
    for label, eye, target, lens, aperture in [
            ('02 • Signal', (6.832,4.531,5.279),(5.498,1.926,5.878),48,3.2),
            ('01 • Akatsuki',(-4.91,24.32,1.869),(-.38,0,4.452),34,7.1)]:
        cam = bpy.data.cameras.new(label)
        scene.camera = aim(label,cam,eye,target)
        cam.lens = lens
        cam.dof.use_dof = True
        cam.dof.focus_distance = (Vector(target)-Vector(eye)).length
        cam.dof.aperture_fstop = aperture
        cam.dof.aperture_blades = 7
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_x, scene.render.resolution_y = 1920,1080
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
