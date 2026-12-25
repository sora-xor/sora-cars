"""Shiokaze 18-26 • a 1986 pier drayage lorry.

Run in Blender with runpy.run_path. Build directly into the current collection.
Metres, +X drives forward, +Z up. A KAI 20 ft dry box sits at (-1.21, 0, 1.36).
"""

from math import cos, pi, sin, tau

import bpy
from mathutils import Vector


def enamel(name, rgb, roughness=.41, metallic=.23, glow=0):
    def linear(b):
        v = b / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4

    colour = tuple(linear(b) for b in bytes.fromhex(rgb)) + (1.,)
    mat = bpy.data.materials.new('18-26 • ' + name)
    mat.diffuse_color = colour
    mat.metallic = metallic
    mat.roughness = roughness
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF').inputs
    shader['Base Color'].default_value = colour
    shader['Metallic'].default_value = metallic
    shader['Roughness'].default_value = roughness
    if glow:
        mat['emit'] = float(glow)
        shader['Emission Color'].default_value = colour
        shader['Emission Strength'].default_value = glow
    return mat


teal = enamel('Ocean enamel', '06848b')
jade = enamel('Highlight stripe', '52cebe')
deep = enamel('Petrol', '135057')
white = enamel('Old lace', 'ffefce')
gold = enamel('Saffron pinstripe', 'ffad29')
red = enamel('Chassis red', '8a372d', .57)
oxide = enamel('Primer', '652f28', .6)
ash = enamel('Bed planks', '846552', .68, .02)
black = enamel('Rubber', '16181e', .77, 0)
tyre = enamel('Sidewalls', '2c2b30', .8, .02)
iron = enamel('Cast iron', '373941', .57)
slate = enamel('Stamped steel', '505863', .44, .47)
silver = enamel('Brushed alloy', 'a7b3b9', .36, .51)
chrome = enamel('Polished trim', 'e4e1db', .207, .66)
navy = enamel('Velour', '394154', .9, 0)
leather = enamel('Saddle tan', 'b37750', .74, 0)
glass = enamel('Sun tint', '225060', .21, .39, .2)
sky = enamel('Reflections', '7ba6b7', .19, .48, .29)
green = enamel('Plate green', '155242', .54, .04)
headlamp = enamel('Tungsten', 'ffe6ac', .19, .12, 4.7)
fog = enamel('Yellow glass', 'ffd438', .21, .11, .59)
amber = enamel('Amber markers', 'ff740a', .23, .12, 2.46)
ruby = enamel('Tail lamps', 'ff2207', .24, .11, 2.74)
emerald = enamel('Speed indicators', '2ef49c', .21, .14, 2.32)
warm = enamel('Reading lamp', 'ffc87b', .44, .04, .67)


class Assembly:
    def __init__(self):
        self.verts, self.polys, self.slots, self.materials = [], [], [], []

    def ring(self, coords):
        first = len(self.verts)
        self.verts.extend(tuple(p) for p in coords)
        return list(range(first, len(self.verts)))

    def face(self, mat, ids):
        if mat not in self.materials:
            self.materials.append(mat)
        self.polys.append(ids)
        self.slots.append(self.materials.index(mat))

    def join(self, mat, a, b):
        for i in range(len(a)):
            self.face(mat, [a[i-1], a[i], b[i], b[i-1]])

    def finish(self, label):
        mesh = bpy.data.meshes.new('18-26 / ' + label)
        mesh.from_pydata(self.verts, [], self.polys)
        for mat in self.materials:
            mesh.materials.append(mat)
        mesh.polygons.foreach_set('material_index', self.slots)
        mesh.update()
        bpy.context.collection.objects.link(bpy.data.objects.new(mesh.name, mesh))
        self.__init__()


part = Assembly()


def plate(mat, points, normal):
    a, b, c = (Vector(p) for p in points[:3])
    ids = part.ring(points)
    part.face(mat, ids if (b-a).cross(c-a).dot(Vector(normal)) > 0 else ids[::-1])


def sweep(mat, a, b, profile):
    start = part.ring(Vector(a)+Vector(v) for v in profile)
    end = part.ring(Vector(b)+Vector(v) for v in profile)
    part.face(mat, start[::-1])
    part.face(mat, end)
    part.join(mat, start, end)


def bevel(u, v, r):
    if not r:
        return [(-u,-v), (u,-v), (u,v), (-u,v)]
    return [(-u+r,-v), (u-r,-v), (u,-v+r), (u,v-r),
            (u-r,v), (-u+r,v), (-u,v-r), (-u,-v+r)]


def box(mat, x, y, z, w, d, h, r=0):
    sweep(mat, (x,y,z-h/2), (x,y,z+h/2), [(u,v,0) for u,v in bevel(w/2,d/2,r)])


def basis(start, end):
    n = (Vector(end)-Vector(start)).normalized()
    u = n.cross(Vector((0,0,1) if abs(n.z)<.9999 else (0,1,0))).normalized()
    return u, n.cross(u)


def bar(mat, a, b, width, depth=None):
    u, v = basis(a,b)
    sweep(mat, a,b, [u*x + v*y for x,y in bevel(width/2,(depth or width)/2,0)])


def roundbar(mat, a, b, r, count=8):
    u,v = basis(a,b)
    sweep(mat,a,b, [r*(u*cos(i*tau/count)+v*sin(i*tau/count)) for i in range(count)])


def pipe(mat, pts, radius, count=6, closed=False):
    rings = []
    for i,p in enumerate(pts):
        a = pts[i-1] if i or closed else p
        b = pts[(i+1)%len(pts)] if i+1<len(pts) or closed else p
        tangent = (Vector(b)-Vector(a)).normalized()
        if not i:
            u, _ = basis(a,b)
        v = tangent.cross(u).normalized()
        u = v.cross(tangent)
        rings.append(part.ring(Vector(p) + radius*(u*cos(t*tau/count) + v*sin(t*tau/count))
                               for t in range(count)))
    for a,b in zip(rings, rings[1:]):
        part.join(mat,a,b)
    if closed:
        part.join(mat,rings[-1],rings[0])
    else:
        part.face(mat,rings[0][::-1])
        part.face(mat,rings[-1])


def relief(mat, x, y, z, w, h, thickness, corner):
    sweep(mat,(x-thickness/2,y,z),(x+thickness/2,y,z),
          [(0,u,v) for u,v in bevel(w/2,h/2,corner)])


def sideplate(mat, s, y, points):
    plate(mat,[(x,s*y,z) for x,z in points], (0,s,0))


def number_plate(s, x, z):
    # White characters on a period green commercial plate.
    relief(iron,x,0,z,.469,.249,.04,.022)
    relief(green,x+s*.021,0,z,.441,.216,.018,.013)
    for i in range(6):
        box(white,x+s*.032,(i-2.5)*.04,z+.071,.005,.029,.018+(i%2)*.007)
    for digit, y in zip(('bc','abcdefg','g','abdeg','acdefg'),(-.15,-.074,0,.074,.15)):
        for token in digit:
            u,v,w,h = {
                'a': (0,.059,.052,.012), 'b': (.026,.03,.012,.059),
                'c': (.026,-.03,.012,.059), 'd': (0,-.059,.052,.012),
                'e': (-.026,-.03,.012,.059), 'f': (-.026,.03,.012,.059),
                'g': (0,0,.052,.012)
            }[token]
            box(white,x+s*.032,s*(u+y),z+v-.023,.005,w,h)


front, bogies = 3.042, (-1.953,-3.284)
hubs = (front,) + bogies
steps = 16
centre = .508*cos(pi/steps)


def wheel(s, x):
    steering = x == front
    rings = []
    def lathe(mat, y, r):
        ring = part.ring((x+r*cos(t), s*y, centre-s*r*sin(t))
                         for t in [pi*(2*i+1)/steps for i in range(steps)])
        if rings:
            part.join(mat,rings[-1],ring)
        rings.append(ring)

    # Rounded tyre shoulders, pressed rim, recessed rear hubs. The tandem
    # axles each carry two tyres per side sharing the flanged steel disc.
    for y in ([1.03] if steering else [.755,1.061]):
        lathe(slate,y-.14,.284)
        lathe(tyre,y-.14,.445)
        lathe(black,y-.091,.508)
        lathe(black,y+.091,.508)
        lathe(tyre,y+.138,.455)
        lathe(tyre,y+.146,.374)
        lathe(black,y+.14,.305)
    lathe(chrome,y+.155,.299)
    lathe(silver,y+.155,.269)
    offset = y+(.163 if steering else .076)
    lathe(silver if steering else slate,offset,.232)
    lathe(silver,offset,.135)
    lathe(chrome,offset+.035,.115)
    lathe(deep,offset+.043,.089)
    part.face(iron,rings[0][::-1])
    part.face(teal,rings[-1])
    for i in range(8):
        a = pi*i/4
        # Vents between the eight studs.
        u = a+pi/8
        sideplate(iron,s,offset+.0015,
                  [(x+.196*cos(u)+.034*cos(t),centre+.196*sin(u)+.034*sin(t))
                   for t in [j*pi/3 for j in range(6)]])
        px,pz = x+.141*cos(a),centre+.141*sin(a)
        roundbar(chrome,(px,s*offset,pz),(px,s*(offset+.025),pz),.017,6)
    # The spring pack is below the frame and behind the wheel.
    for dx in [-.482,.482]:
        bar(iron,(x,s*.532,.634),(x+dx,s*.532,.746),.107,.07)
        box(oxide,x+dx,s*.534,.789,.123,.104,.21)
    box(slate,x,s*.53,.599,.172,.15,.177)


def chassis():
    for s in (-1,1):
        box(red,-.14,s*.478,.938,8.37,.139,.281)
        box(oxide,-.14,s*.478,.799,8.394,.161,.049)
        box(red,-.14,s*.478,1.074,8.394,.167,.065)
        for x in hubs:
            wheel(s,x)
    for x in hubs:
        roundbar(iron,(x,-.9,centre),(x,.9,centre),.086,8)
        roundbar(slate,(x-.137,0,centre),(x+.137,0,centre),.175,10)
    roundbar(slate,(-3.29,0,centre),(2.665,0,.791),.058)
    for x in (-4.23,-2.624,-1.14,.064,1.47,2.185,3.967):
        box(red,x,0,.956,.117,.904,.167)
    box(iron,3.348,0,.841,1.288,.911,.643,.135)
    box(black,2.267,0,.742,.939,.688,.505,.093)


def deck():
    box(iron,-1.21,0,1.246,6.39,2.4,.164,.033)
    for j in range(14):
        box(ash,-1.21,(j-6.5)*.158,1.324,6.32,.154,.072)
    for i in range(10):
        box(oxide,-4.322+.693*i,0,1.133,.113,2.375,.111)
    for s in (-1,1):
        y = s*1.199
        box(teal,-1.21,y,1.251,6.437,.103,.21,.013)
        box(silver,-1.21,s*1.234,1.348,6.4,.061,.024)
        box(deep,-1.21,s*1.238,1.169,6.368,.039,.057)
        for i in range(11):
            x = -4.272 + i*.611
            box(iron,x,s*1.254,1.24,.073,.034,.12)
            box(silver,x,s*1.278,1.243,.053,.018,.059)
            if i%2 == 0:
                box(amber,x+.134,s*1.26,1.251,.088,.023,.043)
            else:
                box(white,x+.193,s*1.258,1.252,.235,.019,.042)
        # Headboard with protective uprights, tie bar and grab handle.
        box(teal,1.926,s*1.13,2.197,.113,.133,1.685,.016)
        box(deep,1.911,s*1.13,1.503,.16,.176,.284)
        pipe(silver,[(1.932,s*1.185,2.2),(1.932,s*1.246,2.23),
                     (1.932,s*1.246,2.561),(1.932,s*1.185,2.597)],.016)
        # Pressed tandem mudguards with return lips.
        lip = [(-3.917,.52),(-3.855,.829),(-3.663,1.086),
               (-1.593,1.086),(-1.382,.834),(-1.331,.546)]
        for a,b in zip(lip,lip[1:]):
            bar(iron,(a[0],s*.944,a[1]),(b[0],s*.944,b[1]),.681,.042)
            bar(silver,(a[0],s*1.27,a[1]),(b[0],s*1.27,b[1]),.043,.078)
        box(black,-3.918,s*.945,.379,.041,.635,.415)
        box(white,-3.943,s*.945,.231,.012,.565,.033)
        # Step and side underrun rails below the tank and tool locker.
        for x in (-.876,.49,1.693):
            box(iron,x,s*1.11,.786,.079,.077,.71)
        for z in (.48,.702):
            box(silver,.399,s*1.162,z,3.011,.073,.087,.019)
            box(teal,.399,s*1.202,z,2.946,.012,.04)
    for z in (1.523,2.565,2.991):
        box(teal,1.927,0,z,.096,2.187,.093)
    for y in (-.628,0,.628):
        box(deep,1.927,y,2.24,.074,.088,1.473)


def equipment():
    # Roadside fuel tank has a brushed end cap, two steel straps and filler.
    roundbar(silver,(-1.134,.838,.81),(.337,.838,.81),.276,12)
    for x in (-1.08,-.866,.057,.284):
        roundbar(iron if -.99<x<.2 else chrome,(x-.03,.838,.81),(x+.03,.838,.81),.288,12)
    roundbar(iron,(-.236,1.002,1.0),(-.236,1.045,1.077),.073)
    box(iron,1.17,.866,.829,1.31,.474,.541,.042)
    for x in (.854,1.473):
        box(deep,x,1.118,.843,.592,.042,.451)
        box(teal,x,1.147,.843,.557,.025,.403)
        box(silver,x,1.163,.979,.156,.019,.047)
    # Exhaust and horizontal air receivers on the driver's side.
    for x in (-.868,-.37,.128):
        roundbar(slate,(x,-.999,.839),(x,-.58,.839),.207,10)
        roundbar(silver,(x,-1.021,.839),(x,-.998,.839),.171,10)
        box(chrome,x,-1.04,.839,.045,.044,.045)
    roundbar(iron,(.461,-.823,.804),(1.723,-.823,.804),.214,10)
    for x in (.525,1.574):
        roundbar(silver,(x,-.823,.804),(x+.061,-.823,.804),.224,10)
    pipe(slate,[(1.71,-.816,.804),(1.887,-.816,.804),(2.032,-.752,.985),(2.12,-.752,1.299),
                (2.12,-.752,2.949),(2.094,-.822,3.066)],.064,8)
    roundbar(iron,(2.12,-.752,1.482),(2.12,-.752,2.76),.089,10)
    pipe(iron,[(2.251,.813,1.135),(2.116,.816,1.344),(2.116,.816,2.729)],.094,8)
    box(slate,2.113,.831,2.792,.193,.374,.254,.036)
    for j in range(4):
        box(black,2.113,1.024,2.717+j*.05,.153,.016,.025)
    # Rear skirt and corner reflectors.
    box(iron,-4.314,0,.954,.17,2.42,.322,.03)
    box(teal,-4.396,0,1.24,.106,2.482,.219,.024)
    box(silver,-4.372,0,.53,.139,2.227,.165,.037)
    for s in (-1,1):
        box(red,-4.327,s*.773,.744,.122,.114,.451)
        relief(black,-4.413,s*.78,.955,.721,.201,.043,.039)
        for j in range(3):
            y = s*(.562+j*.215)
            relief(silver,-4.439,y,.962,.201,.157,.021,.026)
            relief((white,ruby,amber)[j],-4.454,y,.962,.178,.129,.017,.017)
        box(ruby,-4.45,s*1.112,1.241,.018,.167,.073)
        box(gold,-4.447,s*.78,.526,.019,.374,.067)
        for j in range(3):
            y = s*(.365+j*.211)
            plate(white,[(-4.452,y+s*u,1.238+z) for u,z in
                         [(-.061,-.072),(.041,-.072),(.139,.072),(.037,.072)]],(-1,0,0))
    number_plate(-1,-4.435,.933)


def shell():
    # The belt line folds into the stepwell, leaving a real aperture around
    # each front wheel. The lower and upper castings share the same reveal.
    box(deep,3.31,0,1.177,2.122,2.296,.139,.086)
    box(teal,3.31,0,1.562,2.158,2.396,.704,.117)
    box(white,3.31,0,1.916,2.16,2.399,.173,.117)
    box(black,3.303,0,2.004,2.148,2.397,.043,.106)
    box(teal,4.036,0,.944,.685,2.389,.574,.113)
    box(white,2.299,0,2.394,.127,2.346,.866,.045)
    box(iron,2.379,0,2.394,.053,2.24,.821)
    # Ribbed roof pan above a bead and a narrow polished rain channel.
    box(white,3.257,0,2.872,2.071,2.399,.183,.129)
    box(chrome,3.256,0,2.951,2.092,2.449,.041,.123)
    box(white,3.256,0,2.993,2.027,2.385,.075,.175)
    for i in range(-3,4):
        box(white,3.212,.267*i,3.039,1.467,.062,.024)
    for s in (-1,1):
        box(white,2.561,s*1.139,2.4,.57,.124,.819,.031)
        box(deep,2.552,s*1.209,2.356,.406,.023,.54)
        box(black,2.56,s*1.227,2.355,.353,.018,.48)
        for j in range(5):
            box(teal,2.564,s*1.239,2.174+j*.094,.33,.039,.034)
        # Rolled mudguard, flexible mud flap and ribbed anti-slip steps.
        profile = [(2.345,.572),(2.422,.863),(2.626,1.173),
                   (2.767,1.212),(3.348,1.212),(3.501,1.173),
                   (3.716,.859),(3.758,.548)]
        for (x,z),(u,v) in zip(profile,profile[1:]):
            bar(deep,(x,s*1.006,z),(u,s*1.006,v),.447,.115)
            bar(silver,(x,s*1.217,z),(u,s*1.217,v),.055,.095)
        box(black,2.316,s*.999,.437,.066,.447,.495)
        box(white,2.278,s*.995,.249,.018,.396,.042)
        box(teal,2.35,s*1.004,.958,.209,.406,.493)
        box(iron,4.008,s*1.197,.87,.524,.047,.59)
        for z in (.525,.826,1.116):
            box(silver,4.006,s*1.095,z,.545,.333,.077,.03)
            box(black,4.006,s*1.223,z+.043,.429,.057,.023)
        for u in (3.777,4.231):
            box(teal,u,s*1.108,.857,.072,.199,.684)
        # Angled A-pillars, opening quarter lights and rear window guides.
        bar(white,(4.265,s*1.137,2.011),(4.137,s*1.137,2.809),.137,.136)
        bar(black,(4.335,s*1.065,2.011),(4.207,s*1.065,2.81),.037,.069)
        bar(black,(4.085,s*1.19,1.995),(3.969,s*1.19,2.793),.03,.05)
        sideplate(glass,s,1.185,[(4.085,2.013),(4.272,2.013),(4.144,2.799),(3.969,2.799)])
        sideplate(sky,s,1.188,[(4.128,2.292),(4.183,2.362),(4.102,2.754),(4.09,2.724)])
        box(black,2.865,s*1.18,2.387,.053,.041,.781)
        box(black,3.423,s*1.18,2.773,1.147,.033,.041)
        box(silver,3.438,s*1.204,2.014,1.335,.038,.025)
        # Recessed door panel and stepped old-lace, jade and gold paint.
        sideplate(deep,s,1.201,[(2.745,1.284),(4.203,1.284),(4.203,1.973),(2.745,1.973)])
        sideplate(teal,s,1.206,[(2.763,1.302),(4.185,1.302),(4.185,1.963),(2.763,1.963)])
        for mat,z0,z1 in ((gold,1.351,1.384),(jade,1.407,1.466),(white,1.467,1.583)):
            sideplate(mat,s,1.211,[(2.255,z0+.269),(2.801,z0+.269),(3.605,z0),(4.258,z0),
                                  (4.258,z1),(3.605,z1),(2.801,z1+.269),(2.255,z1+.269)])
        # Enamel swallow insignia on the door over the pinstripes.
        sideplate(white,s,1.215,[(3.285,1.721),(3.625,1.696),(3.717,1.778),
                                 (4.041,1.816),(3.693,1.636),(3.528,1.647)])
        sideplate(gold,s,1.218,[(3.345,1.807),(3.701,1.829),(3.62,1.733)])
        box(deep,2.965,s*1.22,1.879,.247,.031,.093,.012)
        box(chrome,2.967,s*1.242,1.897,.19,.024,.032)
        pipe(chrome,[(2.583,s*1.19,1.365),(2.583,s*1.257,1.395),
                     (2.583,s*1.257,1.873),(2.583,s*1.19,1.909)],.019)
        box(black,4.184,s*1.216,1.743,.133,.048,.07)
        box(amber,4.184,s*1.247,1.744,.118,.021,.054)


def glazing():
    # Expose the interior through the split panes. Only the upper tint,
    # fine specular streaks and inset rubber are opaque in the game mesh.
    bar(black,(4.367,0,2.008),(4.239,0,2.793),.055,.048)
    bar(chrome,(4.392,0,2.008),(4.264,0,2.793),.021,.016)
    def screen(mat, s, yz):
        plate(mat,[(4.367-.16*(z-2),s*y,z) for y,z in yz],(1,0,.16))
    for s in (-1,1):
        screen(glass,s,[(.02,2.638),(1.063,2.638),(1.063,2.794),(.02,2.794)])
        screen(sky,s,[(.02,2.619),(1.063,2.619),(1.063,2.635),(.02,2.635)])
        screen(sky,s,[(.794,2.419),(.818,2.426),(.943,2.592),(.906,2.592)])
        screen(sky,s,[(.862,2.457),(.86,2.466),(.954,2.595),(.969,2.595)])
        # Raked window wipers on two arms and the cowl grab rail.
        roundbar(black,(4.36,s*.255,2.033),(4.424,s*.255,2.033),.041)
        bar(black,(4.42,s*.255,2.033),(4.395,s*.69,2.137),.026)
        bar(black,(4.393,s*.372,2.122),(4.388,s*.978,2.156),.028)
        pipe(chrome,[(4.375,s*.595,1.908),(4.445,s*.595,1.908),
                     (4.445,s*.929,1.908),(4.376,s*.929,1.908)],.017)
        # Mirror loops extend just past the doors. The offside mirror
        # gains an extra convex under-run mirror to see the near kerb.
        pipe(iron,[(4.195,s*1.139,2.746),(4.293,s*1.193,2.746),
                   (4.373,s*1.292,2.573),(4.373,s*1.292,2.061),
                   (4.289,s*1.158,1.961)],.021)
        relief(black,4.343,s*1.279,2.36,.183,.338,.078,.039)
        relief(sky,4.298,s*1.279,2.361,.15,.307,.017,.027)
        relief(slate,4.388,s*1.279,2.358,.134,.251,.029,.023)
    pipe(chrome,[(4.38,1.288,2.131),(4.472,1.246,2.129),(4.537,1.231,2.178)],.015)
    roundbar(black,(4.514,1.233,2.137),(4.569,1.233,2.195),.113,12)
    roundbar(sky,(4.502,1.233,2.124),(4.518,1.233,2.14),.097,12)
    # Sun shield, three roof speed indicators and running lights.
    bar(deep,(4.331,-1.172,2.805),(4.331,1.172,2.805),.244,.063)
    box(chrome,4.45,0,2.812,.028,2.332,.034)
    for y in (-.423,0,.423):
        relief(iron,4.14,y,3.069,.241,.109,.186,.028)
        relief(emerald if not y else glass,4.242,y,3.074,.192,.084,.043,.019)
    for s in (-1,1):
        relief(amber,4.272,s*.941,2.886,.187,.067,.069,.017)
    roundbar(iron,(2.841,-.972,3.014),(2.841,-.972,3.091),.052)
    roundbar(black,(2.841,-.972,3.078),(2.588,-.972,3.573),.008,5)


def facework():
    # Stacked vanes above four sealed beams in individual chrome buckets.
    relief(deep,4.389,0,1.442,2.133,.713,.05,.069)
    relief(black,4.424,0,1.462,1.932,.617,.043,.051)
    for i in range(8):
        relief(chrome if i%3 == 1 else slate,4.457,0,1.214+.063*i,1.846,.033,.045,.009)
    for y in (-.836,-.493,0,.493,.836):
        box(iron,4.45,y,1.44,.029,.039,.51)
    relief(teal,4.454,0,1.726,1.903,.128,.029,.022)
    relief(chrome,4.474,0,1.783,1.833,.015,.023,0)
    relief(deep,4.491,0,1.582,.607,.145,.026,.041)
    for s in (-1,1):
        plate(chrome,[(4.506,s*y,z) for y,z in
                      [(0,1.53),(.253,1.632),(.107,1.632),(0,1.595)]],(1,0,0))
        # Full-height amber corner lenses and two-piece headlamp console.
        relief(iron,4.372,s*1.119,1.512,.14,.401,.058,.016)
        relief(amber,4.412,s*1.119,1.587,.113,.197,.033,.024)
        relief(white,4.412,s*1.119,1.4,.111,.117,.033,.017)
        relief(chrome,4.404,s*.859,.949,.632,.312,.065,.035)
        relief(black,4.438,s*.859,.949,.596,.284,.033,.029)
        for j in (-1,1):
            y = s*(.86+j*.134)
            roundbar(silver,(4.445,y,.947),(4.477,y,.947),.122,12)
            roundbar(headlamp if j>0 else white,(4.474,y,.947),(4.49,y,.947),.103,12)
            if j < 0:
                box(silver,4.493,y,.947,.008,.171,.016)
        box(amber,4.444,s*1.109,.946,.042,.047,.187)
    relief(black,4.392,0,.954,.973,.261,.042,.041)
    for z in (.889,.949,1.009):
        box(slate,4.422,0,z,.034,.876,.031)
    box(black,4.376,0,.743,.234,2.428,.082,.069)
    box(silver,4.404,0,.59,.289,2.46,.247,.099)
    box(chrome,4.437,0,.679,.252,2.409,.039,.073)
    box(iron,4.421,0,.444,.178,2.287,.068,.035)
    for s in (-1,1):
        relief(black,4.553,s*.905,.573,.399,.151,.045,.033)
        relief(fog,4.58,s*.905,.575,.303,.104,.021,.016)
        relief(iron,4.558,s*.419,.584,.104,.226,.063,.024)
    number_plate(1,4.569,.542)


def interior():
    # Warm work light picks out the upper edges of the seats at night.
    box(navy,2.439,0,2.254,.066,2.014,.514)
    box(iron,2.761,0,2.667,.187,1.933,.163)
    box(white,2.96,0,2.766,.631,.435,.082,.038)
    box(warm,2.964,0,2.713,.441,.246,.028,.013)
    for s in (-1,1):
        y = s*.664
        box(navy,3.183,y,2.006,.611,.62,.117,.054)
        bar(navy,(2.972,y,2.023),(2.828,y,2.528),.627,.16)
        bar(leather,(3.064,y,2.048),(2.919,y,2.49),.486,.062)
        box(leather,2.821,y,2.593,.248,.477,.158,.047)
        box(iron,3.929,y,2.729,.163,.774,.061)
        box(leather,2.578,s*.991,2.402,.313,.118,.678)
        for x in (2.49,2.57,2.65):
            box(navy,x,s*.909,2.394,.033,.034,.656)
    box(iron,4.136,0,2.021,.364,2.172,.152,.055)
    box(black,4.036,-.664,2.114,.268,.724,.153,.039)
    for y in (-.761,-.531):
        roundbar(emerald,(3.898,y,2.132),(3.915,y,2.132),.041)
    box(black,4.033,.465,2.096,.284,.614,.078)
    roundbar(iron,(3.792,-.66,1.953),(3.653,-.66,2.219),.048)
    pipe(black,[(3.653+.201*cos(t),-.66+.235*sin(t),2.219+.106*cos(t))
                for t in (i*pi/8 for i in range(16))],.021,6,True)
    box(iron,3.653,-.66,2.22,.12,.427,.043)
    box(black,3.653,-.66,2.24,.117,.145,.031)
    box(navy,3.052,0,2.047,.543,.419,.108,.035)
    bar(iron,(3.476,-.106,2.007),(3.411,-.115,2.266),.031)
    box(black,3.412,-.115,2.291,.079,.077,.072,.017)


for assemble, name in (
    (chassis, 'Twin-drive running gear'),
    (deck, 'Twenty-foot deck & headboard'),
    (equipment, 'Services, exhaust & rear lighting'),
    (shell, 'Pressed cab & painted swallow'),
    (glazing, 'Glazing, mirrors & visor'),
    (facework, 'Grille, lighting & bumper'),
    (interior, 'Right-hand-drive cab fittings'),
):
    assemble()
    part.finish(name)
