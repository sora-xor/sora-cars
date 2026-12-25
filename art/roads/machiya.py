"""Tsukikage. Two storeys at the street edge, Gion, 1986.

Run in an active Blender collection. The timber frame is centred on X,
the street is +Y and the stone threshold is at Z = 0 metres.
"""
from math import sin, cos, pi, tau, sqrt
from random import Random

import bpy
from mathutils import Vector


def finish(name, rgb, rough=.56, metal=0, emit=0):
    def linear(b):
        c = b / 255
        return c / 12.92 if c <= .04045 else ((c+.055)/1.055)**2.4

    mat = bpy.data.materials.new(PREFIX + name)
    mat.diffuse_color = tuple(linear(b) for b in bytes.fromhex(rgb)) + (1,)
    mat.roughness, mat.metallic = rough, metal
    mat.use_nodes = True
    inputs = mat.node_tree.nodes['Principled BSDF'].inputs
    inputs['Base Color'].default_value = mat.diffuse_color
    inputs['Roughness'].default_value = rough
    inputs['Metallic'].default_value = metal
    if emit:
        mat['emit'] = emit
        inputs['Emission Color'].default_value = mat.diffuse_color
        inputs['Emission Strength'].default_value = emit
    return mat


class Assembly:
    """Editable group of solids, turned profiles, painted surfaces and fabric."""
    def __init__(self, name):
        self.name = PREFIX + name
        self.points, self.surfaces, self.slots, self.indices = [], [], [], []

    def face(self, m, ids, smooth=False):
        if m not in self.slots:
            self.slots.append(m)
        self.indices.append((self.slots.index(m), smooth))
        self.surfaces.append(ids)

    def sheet(self, m, points, normal):
        a, b, c = map(Vector, points[:3])
        ids = list(range(len(self.points), len(self.points) + len(points)))
        if (b-a).cross(c-a).dot(Vector(normal)) < 0:
            ids.reverse()
        self.points.extend(points)
        self.face(m, ids)

    def loft(self, m, rings, caps=True, smooth=False):
        n = len(rings[0])
        index = len(self.points)
        if caps:
            self.face(m, list(reversed(range(index, index+n))))
        for i, ring in enumerate(rings):
            self.points.extend(ring)
            if i:
                for j in range(n):
                    a, b = index+j, index+(j+1) % n
                    self.face(m, [a, b, b+n, a+n], smooth)
                index += n
        if caps:
            self.face(m, list(range(index, index+n)))

    def box(self, m, x, y, z, w, d, h):
        outline = [(x+a*w*.5,y+b*d*.5) for a,b in ((1,1),(-1,1),(-1,-1),(1,-1))]
        self.loft(m, [[(u,v,z+s*h*.5) for u,v in outline] for s in (-1,1)])

    def beam(self, m, start, end, w, d, up=(0,0,1)):
        a,b = Vector(start),Vector(end)
        axis = (b-a).normalized()
        u = Vector(up).cross(axis).normalized()
        v = axis.cross(u)
        self.loft(m, [[p+i*w*.5*u+j*d*.5*v for i,j in ((1,1),(-1,1),(-1,-1),(1,-1))] for p in (a,b)])

    def tube(self, m, start, end, r, n=8, capped=True):
        a,b = Vector(start),Vector(end)
        axis = (b-a).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        self.loft(m, [[p + (cos(tau*i/n)*u + sin(tau*i/n)*v)*r for i in range(n)]
                      for p in (a,b)], capped, n >= 8)

    def lathe(self, m, x, y, z, profile, n=12, caps=True):
        rings = [[(x+r*sin(tau*i/n),y+r*cos(tau*i/n),z+h) for i in reversed(range(n))]
                 for h,r in profile]
        self.loft(m, rings, caps, True)

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.surfaces)
        for slot in self.slots:
            mesh.materials.append(slot)
        for f, (m,smooth) in zip(mesh.polygons, self.indices):
            f.material_index, f.use_smooth = m, smooth
        mesh.update()
        ob = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(ob)


# Lines are laid out in reading order as seen from the pavement.
def brush(part, m, line, width, project):
    points = [Vector(p) for p in line]
    edges = []
    for i, p in enumerate(points):
        tangent = (points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
        side = Vector((-tangent.y,tangent.x))*width*.5
        if i in (0,len(points)-1):
            side *= .69
        edges.append([project(*(p-s)) for s in (side,-side)])
    for a,b in zip(edges,edges[1:]):
        part.sheet(m, [a[0],a[1],b[1],b[0]], (0,1,0))


def lantern(part, x, y, z, r, ceiling, paper, band, stamp, ink, gold):
    # The lacquer rims overhang the folded washi. The centre is straight
    # to receive the strokes of the dye stamp around the cylindrical wall.
    ring = lambda h, radius: (h*r, radius*r)
    part.lathe(paper,x,y,z,[ring(h,v) for h,v in (
        (-1.62,.47),(-1.51,.76),(-1.28,.96),(-1.04,1),(1.04,1),
        (1.28,.96),(1.51,.76),(1.62,.47))],16)
    for s in (-1,1):
        h = 1.68*r*s
        part.lathe(ink,x,y,z+h,[ring(-.121,.59),ring(.121,.59)])
        part.lathe(gold,x,y,z+h,[ring(-.025,.61),ring(.025,.61)],caps=False)
        for j in range(3):
            v=(.912+(.154*j))*s
            w=[1.014,1.009,.993][j]
            part.lathe(band,x,y,z,[ring(v-.025,w),ring(v+.025,w)],16,False)
    part.tube(ink,(x,y,z+1.75*r),(x,y,ceiling),.015,6)

    def wrap(u,v):
        return x-r*u, y+r*sqrt(1-u*u)+.008, z+r*v
    for path, width in stamp:
        brush(part, ink, path, width, wrap)


TEA = [
    ([(-.77,.60),(-.36,.62),(.02,.63),(.42,.64),(.74,.65)],.105),
    ([(-.44,.86),(-.34,.38)],.144),
    ([(.43,.86),(.30,.36)],.143),
    ([(.08,.42),(-.15,.14),(-.47,-.06),(-.78,-.19)],.126),
    ([(.0,.32),(.24,.09),(.54,-.05),(.79,-.08)],.14),
    ([(-.55,-.25),(0,-.22),(.55,-.205)],.114),
    ([(.0,.05),(.02,-.78),(-.13,-.75)],.137),
    ([(-.25,-.4),(-.64,-.68)],.127),
    ([(.22,-.38),(.55,-.59),(.61,-.68)],.142)
]


def fabric(part, x, y, z, w, height, cloth, trim, phase):
    # Subtle alternating waves in the hem avoid a row of flat sign boards.
    def point(u,v,edge=.0):
        dz = .016*sin(phase+6*u)
        dy = .033*sin(phase+9*u)*(.6+.4*v)+.024*v
        return (x+w*(.5-u),y+dy+edge,z-height*v+dz*v)
    for i in range(8):
        a,b = i/8,(i+1)/8
        for v0,v1 in [(0,.45),(.45,1)]:
            face = [point(a,v0),point(b,v0),point(b,v1),point(a,v1)]
            part.sheet(cloth,face,(0,1,0))
            part.sheet(cloth,face,(0,-1,0))
        part.sheet(trim,[point(a,.921,.003),point(a,.948,.003),
                         point(b,.948,.003),point(b,.921,.003)],(0,1,0))
    return point


def shop():
    # A narrow recessed shop, an entrance one step above the lane and a
    # second-storey engawa behind the projecting cypress rail.
    shell = Assembly('01 · Earthen end walls and raised sill')
    b = shell.box
    b(granite,0,-4.47,.145,7.72,8.85,.29)
    b(store,0,-5.39,1.69,7.6,6.89,2.80)
    b(store,0,-4.67,4.88,7.62,8.28,3.60)
    for s in (-1,1):
        x = 3.785*s
        b(plaster,x,-4.55,4.50,.18,8.72,4.04)
        b(cedar,x,-4.55,1.49,.20,8.71,2.54)
        for j in range(26):
            b(rng.choice(woods),3.879*s,-.36-j*.33,1.54,.03,.29,2.34)
        for y in (-.21,-2.63,-4.73,-6.88,-8.84):
            b(dark,3.888*s,y,3.40,.087,.15,6.24)
        for z,h in [(2.71,.13),(3.22,.17),(6.11,.19)]:
            b(dark,3.888*s,-4.54,z,.107,8.76,h)
        shell.sheet(plaster,[(3.82*s,y,z) for y,z in ((-8.85,6.48),(-.175,6.48),(-4.23,8.14))],(s,0,0))
        b(dark,3.841*s,-4.23,7.14,.114,.21,1.87)
        b(cedar,3.841*s,-4.45,6.76,.114,7.56,.16)
        for k in (-1,1):
            for i in range(9):
                y = -4.23 + k*(.33+.158*i)
                b(dark,3.85*s,y,7.088,.08,.068,.428)
    b(plaster,0,-8.842,4.52,7.44,.103,3.96)
    for x in (-3.45,-1.72,0,1.72,3.45):
        b(dark,x,-8.91,4.56,.13,.091,4.22)
    b(dark,0,-8.92,3.21,7.62,.098,.24)
    for z in (.34,2.54,2.83,3.2,5.91,6.26):
        b(dark,0,-.176,z,7.78,.24,.178)
    for x in (-3.71,-1.27,1.22,3.71):
        b(wood,x,-.132,3.435,.189,.236,6.18)
        b(granite,x,-.092,.31,.257,.295,.33)
        b(gold,x,.001,.503,.175,.047,.043)
    for i in range(14):
        b(rng.choice(stone),3.587-i*.552,.207,.091,.542,.52,.182)
    b(stone[0],2.457,.371,.084,2.235,.57,.168)
    b(stone[1],3.592,.762,.084,.504,.537,.168)
    b(granite,-1.526,.489,.081,4.406,.294,.162)
    b(wood,2.457,.108,.252,2.23,.39,.143)
    shell.build()

    frame = Assembly('02 · Shoji panels and fine Kyoto lattice')
    b = frame.box

    def opening(x,z,w,h,colour,y):
        b(dark,x,y-.018,z,w,.153,h)
        b(colour,x,y+.069,z,w-.126,.039,h-.126)
        for s in (-1,1):
            b(cedar,x+s*(w*.5-.049),y+.09,z,.085,.092,h)
            b(wood,x,y+.09,z+s*(h*.5-.038),w,.081,.072)
        for i in range(1,6):
            b(wood,x+w*(i/6-.5),y+.106,z,.031,.059,h)
        for i in range(1,int(h/.29)):
            b(wood,x,y+.106,z+h*(i/int(h/.29)-.5),w,.052,.031)

    for x in (-3.077,-1.898,-.602,.571,1.891,3.067):
        opening(x,4.653,1.175,2.18,rng.choice(papers),-.289)
    for x in (-3.077,-1.898,-.602,.571):
        opening(x,1.492,1.175,1.994,rng.choice(papers),-.219)
    # Heavy lattice to sill level with every third mullion left full length.
    for x in (-2.486,-.017):
        for i in range(-10,11):
            cut = .292 if i%3 else 0
            b(rng.choice(woods),x+.108*i,.029,1.456-cut/2,.046,.071,1.943-cut)
        for z in (.514,1.111,1.863,2.432):
            b(cedar,x,.055,z,2.305,.077,.066)
    # Blinds descend to different levels over the upper lights.
    for x,h in [(-2.47,.69),(-.015,.293),(2.46,.97)]:
        for j in range(int(h/.057)):
            b(rng.choice(woods),x,-.071,5.723-.057*j,2.236,.047,.047)
        for s in (-1,1):
            b(ink,x+.72*s,-.038,5.734-h*.5,.028,.019,h)
    frame.build()

    rail = Assembly('03 · Engawa rail and copper sleeves')
    b = rail.box
    b(dark,0,.215,3.431,7.72,.754,.11)
    for z,h in [(3.602,.109),(4.241,.128)]:
        b(cedar,0,.557,z,7.788,.134,h)
        b(wood,0,.557,z+.064,7.812,.16,.035)
    for i in range(51):
        t = i%5==0
        x = (i-25)*.152
        b(rng.choice(woods),x,.55,3.91,.086 if t else .047,.092,.724)
        if t:
            b(dark,x,.552,4.275,.146,.176,.204)
            b(copper,x,.552,4.381,.163,.181,.055)
    for s in (-1,1):
        for i in range(4):
            b(wood,3.783*s,.37-.143*i,3.893,.086,.061,.61)
        b(cedar,3.785*s,.21,4.236,.116,.706,.126)
        b(cedar,3.785*s,.21,3.589,.116,.706,.123)
    rail.build()

    door = Assembly('04 · Recessed vestibule and lit tea shelves')
    b = door.box
    for i in range(11):
        b(rng.choice(woods),2.46,-.017-.179*i,.317,2.315,.173,.062)
    b(wood,2.46,-1.002,2.529,2.44,1.905,.127)
    for j in range(2):
        x = 1.793+j*1.257
        b(cedar,x,-1.882,1.439,1.221,.137,2.194)
        b(papers[2 if j else 0],x,-1.791,1.656,1.021,.052,1.39)
        for z in (.87,1.37,1.771,2.157):
            b(dark,x,-1.743,z,1.12,.049,.05)
        for i in range(4):
            b(dark,x-.441+.29*i,-1.73,1.635,.042,.045,1.44)
    b(cedar,1.608,-.641,.686,.506,.981,.673)
    b(wood,1.608,-.641,1.041,.608,1.132,.092)
    for j in range(3):
        door.lathe(ceramic,1.608,-.245-.35*j,1.088,[(0,.096),(.2,.145),(.31,.11),(.36,.081)])
        door.lathe(gold,1.608,-.245-.35*j,1.448,[(0,.087),(.028,.087)])
    b(dark,1.578,-.582,1.814,.474,.96,.082)
    door.lathe(cream,1.58,-.45,1.855,[(0,.088),(.095,.156),(.114,.16)])
    b(silk,2.894,-.786,2.39,.49,.51,.117)
    for i in range(3):
        b(wood,1.58,-.082,1.273,.308,.02,.027)
    door.build()


def roof(label, top, start, end, base, rise, bays, rows):
    # Sunk ceramic courses between raised round seams. The cylinder at
    # each street end has a contrasting rim and a projecting central boss.
    part = Assembly(label)
    run = end - start
    pitch = 7.92/bays

    def point(x,t,h=0):
        z = base + rise*(t*.662+.338*t*t)
        z += .094*(abs(x)/4)**4 * (1-t)
        return (x,start+run*t,z+h)

    up = (0,0,1)
    for i in range(bays):
        x = -3.96+i*pitch
        for j in range(rows):
            a,b = j/rows,(j+1)/rows
            part.sheet(rng.choice(tiles),[point(x,a,.019),point(x+pitch,a,.019),
                       point(x+pitch,b),point(x,b)],up)
            if j:
                part.sheet(tile_edge,[point(x,a,.019),point(x+pitch,a,.019),point(x+pitch,a),point(x,a)],(0,-run,0))
        # The round tiles follow the concave pitch of the sheathing.
        for j in range(3):
            u,v = j/3,(j+1)/3
            part.tube(tile_rib,point(x+.029,u,.023),point(x+.029,v,.023),.044,7,False)
        if run < 0:
            x += .031
            a,b,c = [point(x,t,.023) for t in (.007,-.009,-.018)]
            part.tube(tile_rib,a,b,.065,9)
            part.tube(tile_edge,b,c,.034,8)
    for i in range(3):
        x0 = -3.96+i*2.64
        for j in range(3):
            a,b = j/3,(j+1)/3
            part.sheet(wood,[point(x0,a,-.062),point(x0+2.64,a,-.062),
                       point(x0+2.64,b,-.062),point(x0,b,-.062)],(0,0,-1))
        part.beam(dark,point(x0,0,-.073),point(x0+2.64,0,-.073),.112,.178)
    for side in (-1,1):
        for i in range(3):
            x = 3.893*side
            part.beam(cedar,point(x,i/3,-.182),point(x,(i+1)/3,-.182),.148,.276)
    if run < 0:
        for i in range(28):
            x = -3.785+7.57*i/27
            part.beam(rng.choice(woods),point(x,.011,-.139),point(x,.306,-.168),.111,.131)
            part.beam(wood,point(x,.005,-.135),point(x,.022,-.145),.119,.136)
        for x in (-3.69,-2.485,-1.25,0,1.25,2.485,3.69):
            a = 5.97 if top else 2.438
            part.beam(dark,(x,-.119,a),point(x,.131,-.215),.143,.112)
    part.build()


def street():
    part = Assembly('08 · Indigo curtains and rising moon crest')
    part.tube(wood,(1.104,.257,2.504),(3.851,.257,2.504),.031)
    for i in range(4):
        x = 3.339 - i*.584
        for s in (-1,1):
            part.box(indigo,x+.181*s,.255,2.454,.063,.076,.158)
        point = fabric(part,x,.285,2.472,.565,.708,indigo,cream,i*.394)
        # Dyed roundels with a crescent above two bands of water.
        for t in range(16):
            def disk(k, r):
                a = k*tau/16
                return point(.5+r*cos(a),.39+.8*r*sin(a),.016)
            part.sheet(cream,[disk(t,.302),disk(t,.27),disk(t+1,.27),disk(t+1,.302)],(0,1,0))
        for k in range(10):
            a,b = pi*k/10,pi*(k+1)/10
            edge = lambda v,d: point(.5-.201*cos(v),.386-d*sin(v),.017)
            contour = [edge(a,.163),edge(b,.163)]
            if k != 9:
                contour.append(edge(b,.083))
            if k != 0:
                contour.append(edge(a,.083))
            part.sheet(cream,contour,(0,1,0))
        for v in (.43,.48):
            brush(part,cream,[(.301,v),(.412,v-.012),(.53,v+.012),(.69,v)],.033,
                  lambda u,q: point(u,q,.012))
    part.build()

    part = Assembly('09 · Chōchin and bronze hanging rails')
    for x in (-3.536,1.136):
        part.box(copper,x,.387,2.625,.058,.861,.063)
        lantern(part,x,.671,1.985,.272,2.65,vermilion,band,TEA,ink,gold)
    for x in (-3.458,3.458):
        part.box(wood,x,.148,5.994,.092,.81,.085)
        lantern(part,x,.451,5.388,.193,5.996,silk,band,TEA,ink,gold)
    part.build()

    part = Assembly('10 · Bamboo street guard and potted shrubs')
    for z in (.193,.564):
        part.tube(bamboo,(-3.822,.725,z),(.831,.725,z),.027)
    for i in range(16):
        x = -3.732 + .296*i
        part.tube(bamboo,(x,.837,.0084),(x,.65,.648),.031,6)
        part.tube(ink,(x,.687,.524),(x,.67,.583),.042,6)
    for x,y,r in [(-2.831,.453,.194),(-1.311,.376,.216),(.492,.381,.225),(3.579,.786,.203)]:
        part.lathe(ceramic,x,y,.168,[(0,r*.617),(.28,r),(.31,r*1.06),(.34,r*1.07)])
        part.lathe(soil,x,y,.505,[(0,r),(.012,r)])
        for j in range(5):
            a = tau*j/5
            h = rng.uniform(.316,.773)
            ex,ey = x+r*cos(a),y+r*sin(a)
            part.tube(leaf,(x,y,.493),(ex,ey,.493+h),.012,4)
            for n in range(4):
                u,v = a+n*1.94,rng.uniform(.121,.181)
                t = .5+.166*n
                p = Vector((x+t*r*cos(a),y+t*r*sin(a),.493+h*t))
                d = Vector((cos(u)*v,sin(u)*v,.063))
                w = Vector((-sin(u)*.039,cos(u)*.039,0))
                for s in (1,-1):
                    part.sheet(rng.choice(greens),[p,p+d*.5+w,p+d,p+d*.5-w],(0,0,s))
    part.build()


def teahouse():
    global rng, woods, wood, dark, cedar, plaster, stone, granite, store, papers
    global gold, copper, ink, ceramic, tiles, tile_rib, tile_edge, silk, cream
    global indigo, bamboo, soil, leaf, greens, vermilion, band
    rng = Random(1986)
    dark = finish('Deep umber','381f20')
    cedar = finish('Cedar','6f3730')
    wood = finish('Cypress','a05736')
    woods = (cedar,wood,finish('Lacquered beams','7e442d'),finish('Aged boards','653127'))
    store = finish('Timber backing','482722')
    stone = [finish('Stone '+str(i),v) for i,v in enumerate(['a69983','7d776e','89837a'])]
    granite = finish('Granite','67636a')
    plaster = finish('Ochre lime','d4b798')
    gold = finish('Brass wire','edb358',.31,.53)
    copper = finish('Patinated caps','588287',.34,.42)
    ceramic = finish('Celadon glaze','508c83',.24,.1)
    ink = finish('Sumi ink','211c21')
    papers = [finish('Translucent screen '+str(i),c,.71,0,e) for i,(c,e) in enumerate(
        [('ffad5e',.59),('ffd085',.97),('f59446',.86),('ffbc65',1.04)])]
    silk = finish('Oiled paper','ffd588',.52,0,2.87)
    cream = finish('Natural cotton','f7e5bb')
    indigo = finish('Aizome','243f68')
    indigo['dye'] = 1
    tiles = [finish('Roof '+str(i),v,.417,.12) for i,v in enumerate(['3f4a5b','475467','526276','465969'])]
    tile_rib = finish('Raised seam','667387',.382,.22)
    tile_edge = finish('Firing marks','364454')
    bamboo = finish('Split bamboo','bd8d49')
    soil = finish('Soil','231c20')
    leaf = finish('Twig','414631')
    greens = [finish('Laurel '+str(i),v,.66) for i,v in enumerate(['517638','769547','344f35','537533'])]
    vermilion = finish('Vermilion washi','ff451c',.57,0,2.54)
    band = finish('Lacquer rib','a3351e',.38)

    shop()
    roof('05 · Front tiled roof', True, .889, -4.23, 6.51, 1.684, 29, 10)
    roof('06 · Rear tiled roof', True, -8.926, -4.23, 6.51, 1.684, 22, 7)
    roof('07 · Projecting canopy', False, 1.063, -.471, 2.892, .496, 29, 4)
    ridge = Assembly('Ridge capping')
    for z,w,h in [(8.191,.237,.13),(8.293,.332,.13),(8.395,.244,.111)]:
        ridge.box(tile_edge,0,-4.23,z,7.904,w,h)
    ridge.tube(tile_rib,(-3.972,-4.23,8.463),(3.972,-4.23,8.463),.101,10)
    ridge.build()
    street()


if not globals().get('CART_KIT'):
    PREFIX = 'Tsukikage / '
    teahouse()
