"""Shinkō D58 – an original centre-cab, four-axle industrial shunter.

Run this file in an active Blender collection. Dimensions are metres.
The railheads are at Z = 0, spaced 1067 mm. The long hood points +X.
"""
from math import cos, pi, sin, tau

import bpy
from mathutils import Vector


def finish(name, rgb, rough=.46, metal=.16, glow=0):
    def linear(intensity):
        v = intensity / 255
        return v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4

    colour = tuple(linear(v) for v in bytes.fromhex(rgb)) + (1,)
    mat = bpy.data.materials.new('D58 / ' + name)
    mat.diffuse_color = colour
    mat.metallic, mat.roughness = metal, rough
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = colour
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    if glow:
        mat['emit'] = glow
        shader.inputs['Emission Color'].default_value = colour
        shader.inputs['Emission Strength'].default_value = glow
    return mat


RED = finish('Vermilion enamel', 'e34929', .32, .22)
SUN = finish('Faded upper cowls', 'f26336', .35)
OXIDE = finish('Recessed door panels', 'aa3020')
CREAM = finish('Old ivory', 'fff0c7', .32, .2)
WARM = finish('Sandstone', 'cfbda0', .44, .27)
BLUE = finish('Builder plates', '183949')
INK = finish('Rubber and grille backing', '171d24', .69, 0)
COAL = finish('Satin chassis', '32363a', .46, .36)
IRON = finish('Cast frames', '55585a', .54, .35)
SPRING = finish('Oiled steel', '292e34', .32, .51)
NICKEL = finish('Bare steel', 'a2abac', .28, .68)
WORN = finish('Brake dust', '705449', .63, .31)
GOLD = finish('Safety yellow', 'ffb931', .38)
COPPER = finish('Brass valves', 'ca9048', .33, .45)
SHADE = finish('Reflective glazing', '25405a', .19, .42)
PANE = finish('Cab interior', 'ffc787', .23, 0, .75)
PEARL = finish('Fluorescent strips', 'fff2c7', .24, 0, 1.8)
HEAD = finish('Main headlamps', 'ffedc0', .14, 0, 5.8)
STOP = finish('Red markers', 'ff431a', .2, 0, 3.6)
AMBER = finish('Rotary beacon', 'ff9a21', .21, 0, 3.8)
SIDES = (-1, 1)


class Part:
    """Connected sections are lofted in a common frame so caps stay planar."""
    def __init__(self, name):
        self.name = name
        self.vertices = []
        self.faces = []
        self.slots = []
        self.attributes = []

    def _face(self, mat, indices, smooth=False):
        if mat not in self.slots:
            self.slots.append(mat)
        self.faces.append(indices)
        self.attributes.append((self.slots.index(mat), smooth))

    def loft(self, mat, rings, smooth=False, ends=True):
        n, base = len(rings[0]), len(self.vertices)
        for ring in rings:
            self.vertices.extend(ring)
        if ends:
            self._face(mat, list(reversed(range(base, base + n))))
        for _ in rings[1:]:
            for i in range(n):
                a, b = base + i, base + (i + 1) % n
                self._face(mat, [a, b, b+n, a+n], smooth)
            base += n
        if ends:
            self._face(mat, list(range(base, base + n)))

    def box(self, mat, centre, size, radius=0, axis=0, bevel=0, segments=1):
        """Round the four profile corners. The two rims can have a bevel."""
        c, s = centre, size
        u, v = (axis+1) % 3, (axis+2) % 3
        h, a, b = s[axis]/2, s[u]/2, s[v]/2

        def section(offset, inset=0):
            points = []
            for k, (su, sv) in enumerate(((1,1), (-1,1), (-1,-1), (1,-1))):
                for i in range(segments + 1 if radius else 1):
                    angle = (k + i / segments) * pi / 2
                    p = list(c)
                    p[axis] += offset
                    if radius:
                        p[u] += su*(a-radius) + (radius-inset)*cos(angle)
                        p[v] += sv*(b-radius) + (radius-inset)*sin(angle)
                    else:
                        p[u] += su*(a-inset)
                        p[v] += sv*(b-inset)
                    points.append(p)
            return points

        rings = [section(-h+bevel), section(h-bevel)]
        if bevel:
            rings = [section(-h, bevel)] + rings + [section(h, bevel)]
        self.loft(mat, rings)

    def bar(self, mat, start, end, r, n=6, taper=None, ends=True):
        p, q = Vector(start), Vector(end)
        normal = (q-p).normalized()
        u = normal.cross(Vector((0,0,1) if abs(normal.z) < .94 else (1,0,0))).normalized()
        v = normal.cross(u)
        circle = [u*cos(tau*i/n) + v*sin(tau*i/n) for i in range(n)]
        self.loft(mat, [[p + d*r for d in circle], [q + d*(r if taper is None else taper) for d in circle]],
                  smooth=n >= 6, ends=ends)

    def rail(self, mat, points, r=.022, n=6):
        # Angle-bisector rings at elbows join all segments without internal caps.
        pts = list(map(Vector, points))
        dirs = [(b-a).normalized() for a, b in zip(pts, pts[1:])]
        normal = dirs[0]
        u = normal.cross(Vector((0,0,1) if abs(normal.z) < .94 else (1,0,0))).normalized()
        rings = []
        for i, p in enumerate(pts):
            normal = (dirs[max(0, i-1)] + dirs[min(i, len(dirs)-1)]).normalized()
            v = normal.cross(u).normalized()
            u = v.cross(normal)
            rings.append([p + (u*cos(tau*j/n) + v*sin(tau*j/n))*r for j in range(n)])
        self.loft(mat, rings, smooth=True)

    def build(self):
        mesh = bpy.data.meshes.new('D58 / ' + self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        for mat in self.slots:
            mesh.materials.append(mat)
        for poly, (index, smooth) in zip(mesh.polygons, self.attributes):
            poly.material_index, poly.use_smooth = index, smooth
        mesh.update()
        ob = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.collection.objects.link(ob)


def wheel_set(x):
    wheels = Part(f'Axle {x:+.2f}')
    wheels.bar(COAL, (x,-.94,.425), (x,.94,.425), .09, 8)
    for side in SIDES:
        def disc(mat, a, b, r, n=16):
            wheels.bar(mat, (x,a*side,.425), (x,b*side,.425), r, n)

        # The inner flange drops below rail height, clear of the rail head.
        disc(IRON, .442, .468, .449)
        disc(NICKEL, .468, .603, .425)
        disc(SPRING, .603, .625, .376)
        disc(IRON, .625, .655, .31, 12)
        disc(COAL, .655, .73, .17, 10)
        for sign in SIDES:
            wheels.box(WORN, (x+sign*.454,side*.535,.423), (.08,.12,.29))
    wheels.build()


def truck(x):
    f = Part('Bogie ' + ('A' if x > 0 else 'B'))
    for d in SIDES:
        wheel_set(x + d*.891)
    f.box(COAL, (x,0,.717), (2.5,1.59,.34))
    f.bar(IRON, (x,0,.75), (x,0,1.05), .37, 12)
    for side in SIDES:
        f.box(IRON, (x,side*.825,.588), (2.67,.197,.28), .105, axis=1)
        f.box(COAL, (x,side*.9,.674), (2.02,.099,.125))
        # Coil stacks, spring seats and the axle boxes are outside the wheel web.
        for dx in SIDES:
            ax = x + dx*.891
            f.box(COAL, (ax,side*.83,.475), (.466,.274,.4), .05, axis=1)
            f.box(IRON, (ax,side*.963,.443), (.326,.082,.334), .056, axis=1)
            f.bar(SPRING, (ax,side*1.003,.425), (ax,side*1.037,.425), .114, 10)
            f.bar(WORN, (ax,side*1.037,.425), (ax,side*1.062,.425), .079, 8)
            f.bar(NICKEL, (ax,side*1.062,.425), (ax,side*1.083,.425), .035, 6)
            spring = x + dx*.417
            for z in [.36, .7]:
                f.box(IRON, (spring,side*.942,z), (.343,.256,.067))
            f.bar(SPRING, (spring,side*.956,.39), (spring,side*.956,.673), .118, 8)
            for i in range(4):
                f.box(IRON, (spring,side*1.065,.422+i*.07), (.223,.039,.033))
            f.bar(SPRING, (x+dx*.196,side*1.03,.405), (ax,side*1.03,.67), .045)
            f.box(IRON, (ax,side*.805,.768), (.356,.227,.269))
        f.box(COAL, (x,side*.936,.56), (.366,.246,.416), .056, axis=1)
        f.bar(IRON, (x,side*1.052,.5), (x,side*1.108,.5), .12, 10)
    f.build()


def main_frame():
    p = Part('Underframe and fuel bunker')
    p.box(COAL, (0,0,.955), (9.42,1.77,.226))
    p.box(IRON, (0,0,1.16), (10.22,2.615,.264), .121, axis=2, bevel=.026)
    p.box(COAL, (0,0,1.291), (10.187,2.592,.066), .097, axis=2)
    p.box(SPRING, (0,0,.625), (2.49,1.68,.777), .09, axis=2, bevel=.044)
    for s in SIDES:
        p.box(INK, (0,s*1.31,1.14), (9.209,.049,.211))
        p.box(CREAM, (0,s*1.329,1.259), (9.208,.039,.051))
        p.box(IRON, (0,s*.86,.593), (2.305,.09,.639), .064, axis=1)
        for dx in (-.86,0,.86):
            p.box(COAL, (dx,s*.911,.605), (.082,.058,.625))
        p.bar(COAL, (-1.16,s*1.053,.778), (1.16,s*1.053,.778), .125, 10)
        for dx in (-.718,.752):
            p.bar(IRON, (dx,s*1.053,.778), (dx+.077,s*1.053,.778), .143, 10)
        p.rail(COPPER, [(-.88,1.173*s,.814), (-.61,1.173*s,.814), (-.541,1.173*s,.884),
                        (-.541,1.173*s,1.088)], .024, 5)
        for k in range(9):
            x = (k-4)*1.02
            p.bar(IRON, (x,1.315*s,1.123), (x,1.352*s,1.123), .036, 6)
    p.build()
    truck(-2.879)
    truck(2.879)


def plate(part, x, y, z, sign, side=False):
    """Raised characters on the sides of the cab and the end boards."""
    scale = 1 if side else .725
    if side:
        part.box(CREAM, (x,y,z), (.903,.025,.322), .026, axis=1)
        part.box(BLUE, (x,y+sign*.013,z), (.854,.029,.278))
        # Chamfered shoulder of the D and a single uninterrupted vertical stem.
        mid = x + .264*sign
        part.box(CREAM, (mid+.066*sign,y+sign*.032,z), (.032,.013,.22))
        part.box(CREAM, (mid-.066*sign,y+sign*.032,z), (.032,.013,.124))
        for k in SIDES:
            part.box(CREAM, (mid+.016*sign,y+sign*.032,z+k*.094), (.071,.013,.032))
            poly = [(-.02,.11),(-.082,.062),(-.05,.062),(-.02,.078)]
            if k*sign > 0:
                poly.reverse()
            part.loft(CREAM, [[(mid+u*sign,y+sign*.032+d,z+k*v) for u,v in poly] for d in (-.0065,.0065)])
    for i, digit in enumerate(('5','8')):
        for segment in {'5':'afgcd', '8':'abcdefg'}[digit]:
            if segment in 'adg':
                dx, dz = 0, {'a':.095,'g':0,'d':-.095}[segment]
                w, h = .156, .033
            else:
                dx = .063 * (-1 if segment in 'ef' else 1)
                dz = .048 if segment in 'bf' else -.048
                w, h = .031, .063
            if side:
                part.box(CREAM, (x+sign*(.007-i*.257-dx), y+sign*.032, z+dz), (w,.013,h))
            else:
                part.box(CREAM, (x, y+sign*((i-.5)*.159+dx*scale), z+dz*scale), (.011,w*scale,h*scale))


CAB = -.41
HALF = 1.08
HOOD = 4.157


def cab():
    p = Part('Cab body, roof ventilator and beacon')
    p.box(RED, (CAB,0,1.801), (2*HALF,2.448,.971), .066, axis=2, bevel=.022)
    p.box(CREAM, (CAB,0,2.926), (2*HALF,2.453,1.336), .077, axis=2, bevel=.026)
    p.box(OXIDE, (CAB,0,2.245), (2.17,2.455,.027), .077, axis=2)
    # Cambered pressed roof with a bright rolled edge and shallow overhang.
    def roof(x, z):
        return [(x,y,z+h) for y,h in ((-1.324,0),(1.324,0),(1.324,.086),
                (1.217,.138),(.7,.179),(-.7,.179),(-1.217,.138),(-1.324,.086))]
    p.loft(IRON, [roof(CAB-1.214,3.573), roof(CAB+1.214,3.573)])
    for side in SIDES:
        p.box(NICKEL, (CAB,1.325*side,3.606), (2.451,.047,.078))
    p.box(COAL, (CAB-.334,0,3.79), (.791,.845,.128), .071, axis=2)
    p.box(IRON, (CAB-.334,0,3.86), (.815,.865,.043))
    for j in range(5):
        p.box(SPRING, (CAB-.639+.15*j,0,3.884), (.068,.74,.018))
    x = CAB + .532
    p.bar(INK, (x,0,3.735), (x,0,3.821), .16, 12)
    p.bar(AMBER, (x,0,3.821), (x,0,3.972), .107, 12, .085)
    p.bar(AMBER, (x,0,3.972), (x,0,4.006), .085, 12, .053)
    p.bar(COAL, (x,0,4.006), (x,0,4.029), .04)
    for side in SIDES:
        y = side*.738
        p.box(COAL, (CAB+.33,y,3.796), (.392,.146,.122))
        p.bar(WARM, (CAB+.205,y,3.899), (CAB+.829,y,3.899), .045, 8, .058)
        p.bar(WARM, (CAB+.828,y,3.899), (CAB+1.014,y,3.899), .059, 10, .115)
        p.bar(INK, (CAB+1.014,y,3.899), (CAB+1.028,y,3.899), .092, 10)
    p.build()
    for side in SIDES:
        cab_side(side)
        windscreen(side)


def cab_side(s):
    p = Part('Driver door ' + ('port' if s > 0 else 'starboard'))
    x = CAB - .535*s
    p.box(OXIDE, (x,s*1.223,1.851), (.83,.032,.856))
    p.box(RED, (x,s*1.249,1.851), (.741,.025,.791))
    p.box(CREAM, (CAB,s*1.272,2.093), (2.049,.034,.129))
    plate(p,CAB + s*.411,s*1.247,1.755,s,True)
    # One pane rolls back in its channel. The forward window has a sun visor.
    for pos, w in [(x,.673), (CAB+s*.411,.91)]:
        p.box(INK, (pos,1.226*s,2.929), (w+.098,.056,1.006), .068, axis=1)
        p.box(NICKEL, (pos,1.261*s,2.929), (w+.036,.026,.938), .055, axis=1)
        p.box(PANE, (pos,1.279*s,2.929), (w,.019,.896), .052, axis=1)
        p.box(PEARL, (pos,1.293*s,3.318), (w-.065,.012,.046))
        p.box(SHADE, (pos,1.292*s,2.569), (w-.024,.014,.134))
        p.box(COAL, (pos,1.314*s,2.459), (w+.042,.048,.044))
        if pos != x:
            p.box(INK, (pos-.081*s,1.296*s,2.929), (.055,.021,.917))
            p.box(IRON, (pos,1.305*s,3.473), (w+.13,.183,.052))
            p.box(COAL, (pos+.27*s,1.293*s,3.181), (.353,.011,.164))
    for dx in SIDES:
        p.box(WARM, (x+dx*.409,1.284*s,2.953), (.036,.043,1.119))
        p.box(IRON, (x+dx*.409,1.29*s,2.0), (.038,.054,.135))
    p.rail(NICKEL, [(x- .202*s,s*1.265,1.916), (x-.202*s,1.344*s,1.916),
                   (x+.083*s,1.344*s,1.916), (x+.083*s,1.265*s,1.916)], .021)
    p.box(SPRING, (x,1.283*s,1.498), (.74,.102,.045))
    for offset in [.075,.329,.625]:
        p.box(WARM, (x+s*offset- .337*s,1.293*s,1.684), (.067,.024,.084))
    p.build()


def windscreen(s):
    p = Part('Windscreen ' + ('A' if s > 0 else 'B'))
    x = CAB + s*HALF
    for k in SIDES:
        y = k*.573
        p.box(INK, (x+.012*s,y,3.084), (.071,1.023,.737), .081)
        p.box(SHADE, (x+.055*s,y,3.084), (.034,.947,.658), .077)
        p.box(PANE, (x+.074*s,y,3.138), (.019,.907,.509), .047)
        p.box(PEARL, (x+.087*s,y,3.32), (.011,.852,.046))
        p.box(COAL, (x+.085*s,y+k*.193,3.03), (.014,.208,.327), .06)
        p.bar(INK, (x+.106*s,y+.16*k,3.412), (x+.106*s,y-.17*k,2.972), .016, 5)
        p.bar(INK, (x+.109*s,y-.302*k,2.857), (x+.109*s,y+.032*k,3.155), .026, 5)
        p.box(RED, (x+.078*s,y,3.514), (.203,1.106,.061))
        p.box(INK, (x+.161*s,y,3.478), (.04,1.057,.032))
    p.build()


def bonnet(s):
    p = Part('Long hood' if s > 0 else 'Short hood')
    inner = CAB + HALF*s
    outer = HOOD*s
    length = abs(outer - inner)
    mid = (outer + inner)/2
    p.box(RED, (mid,0,1.979), (length,1.753,1.322), .114, bevel=.052, segments=2)
    p.box(SUN, (mid,0,2.638), (length-.133,1.563,.061), .095, axis=2)
    p.box(OXIDE, (mid,0,1.379), (length-.025,1.829,.107), .043, axis=2)
    # Fan cover and transverse maintenance panels behind the radiator.
    fan = outer - .717*s
    p.bar(IRON, (fan,0,2.665), (fan,0,2.721), .558, 16)
    p.bar(INK, (fan,0,2.718), (fan,0,2.739), .506, 16)
    for i in range(-4,5):
        p.box(COAL, (fan+.103*i,0,2.743), (.043,2*(.253-(i*.103)**2)**.5,.023))
    stack = inner + s*.697
    p.box(OXIDE, (stack,0,2.693), (.692,.697,.093), .062, axis=2)
    p.bar(SPRING, (stack,0,2.729), (stack,0,3.064), .169, 10, .127)
    p.bar(IRON, (stack,0,3.064), (stack,0,3.137), .153, 10)
    p.bar(INK, (stack,0,3.137), (stack,0,3.149), .126, 10)
    for side in SIDES:
        p.box(RED, (stack,side*.544,2.684), (.705,.285,.059))
        # Louvered access doors with actual recessed reveals and proud catches.
        n = 4 if s > 0 else 3
        pitch = (length-1.232)/n
        for i in range(n):
            x = inner + s*(.066+(i+.5)*pitch)
            p.box(OXIDE, (x,side*.882,1.966), (pitch-.02,.037,1.008))
            p.box(RED, (x,side*.902,1.966), (pitch-.062,.023,.957))
            p.box(SPRING, (x,side*.917,1.766), (pitch-.154,.032,.391))
            for j in range(4):
                p.box(RED, (x,side*.931,1.605+j*.094), (pitch-.133,.042,.052))
            p.box(NICKEL, (x+.054,side*.945,2.298), (.154,.042,.039))
            p.box(RED, (x+pitch*.5-.034,side*.919,2.283), (.049,.046,.123))
        p.box(CREAM, (mid,.921*side,2.093), (length-.12,.035,.129))
        x = outer - s*.627
        for z in (1.762,2.334):
            p.box(COAL, (x,.891*side,z), (1.004,.048,.444))
            p.box(INK, (x,.924*side,z), (.936,.026,.37))
            for j in range(4):
                p.box(IRON, (x,.951*side,z-.147+j*.099), (.91,.046,.037))
            p.box(RED, (x,.969*side,z), (.052,.032,.431))
        p.box(CREAM, (outer-.032*s,side*.852,2.093), (.118,.121,.129), .044, axis=2)
    p.build()
    nose(s,outer)


def nose(s, outer):
    p = Part('Radiator and headlights ' + ('A' if s > 0 else 'B'))
    p.box(COAL, (outer+.012*s,0,1.928), (.043,1.44,.907), .055)
    p.box(INK, (outer+.039*s,0,1.928), (.044,1.35,.828), .048)
    for j in range(-5,6):
        p.box(IRON, (outer+.077*s,0,1.929+j*.075), (.051,1.311,.034))
    for j in (-1,0,1):
        p.box(RED, (outer+.098*s,.351*j,1.93), (.056,.043,.861))
    for k in SIDES:
        p.box(CREAM, (outer+.049*s,k*.763,2.093), (.098,.273,.129))
    # The pressed double-lamp housing projects over the radiator.
    p.box(OXIDE, (outer-.099*s,0,2.571), (.346,.899,.351), .14, bevel=.022)
    p.box(CREAM, (outer+.073*s,0,2.571), (.079,.812,.301), .134, segments=3)
    for k in SIDES:
        y = k*.223
        for a,b,r,mat in [(.092,.149,.139,INK),(.149,.19,.117,NICKEL),(.19,.217,.092,HEAD if s>0 else SHADE)]:
            p.bar(mat, (outer+a*s,y,2.571), (outer+b*s,y,2.571), r, 10)
        p.rail(CREAM, [(outer+s*.032,k*.763,1.612), (outer+s*.161,k*.763,1.612),
                       (outer+s*.161,k*.763,1.959), (outer+s*.032,k*.763,1.959)], .02, 5)
    p.build()


def pilot(s):
    p = Part('Pilot, pipework and knuckle ' + ('A' if s > 0 else 'B'))
    p.box(COAL, (4.876*s,0,.878), (.478,1.88,.542), .048, bevel=.013)
    p.box(GOLD, (5.118*s,0,.882), (.027,1.838,.475))
    # The two fans of hazard stripes follow opposing diagonals, with
    # enough thickness for the bands to catch the low light across the dock.
    for k in SIDES:
        for j in range(3):
            offset = .259*j
            profile = [(k*(offset+.139),.647), (k*(offset+.317),.647),
                       (k*(offset+.57),1.117), (k*(offset+.392),1.117)]
            if j == 2:
                profile = [profile[0], profile[1], (k*.914,.791), (k*.914,1.117), profile[3]]
            if k < 0:
                profile.reverse()
            a = 5.136*s
            p.loft(INK, [[(x,y,z) for y,z in profile] for x in (a-.007,a+.007)])
        # Steps on the four corners are staggered clear of the brake pipes.
        for ax in (4.32, 4.998):
            p.box(COAL, (ax*s,1.135*k,.764), (.064,.286,.707))
        for z in (.424,.671,.918):
            p.box(IRON, (4.653*s,1.166*k,z), (.691,.315,.061))
            p.box(GOLD, (4.653*s,1.322*k,z+.012), (.703,.027,.042))
        y = k*.789
        p.box(COAL, (s*5.107,y,1.312), (.142,.266,.27), .066)
        p.bar(INK, (5.173*s,y,1.336), (5.24*s,y,1.336), .117, 10)
        p.bar(NICKEL, (5.24*s,y,1.336), (5.265*s,y,1.336), .096, 10)
        p.bar(AMBER if s>0 else STOP, (5.261*s,y,1.336), (5.286*s,y,1.336), .078, 10)
        p.bar(COPPER, (s*5.101,k*.464,.989), (s*5.217,k*.464,.989), .062, 8)
        p.rail(INK, [(s*5.197,k*.464,.989), (s*5.24,k*.464,.872), (s*5.226,k*.496,.601),
                     (s*5.17,k*.611,.476), (s*5.11,k*.716,.496), (s*5.072,k*.766,.668)], .037)
        p.bar(COPPER, (s*5.203,k*.521,.554), (s*5.183,k*.56,.509), .047)
        p.box(SPRING, (s*4.71,k*.623,.494), (.354,.346,.291))
        p.box(IRON, (s*4.854,k*.623,.294), (.113,.32,.174))
    p.box(COAL, (5.156*s,0,.882), (.089,.601,.447), .061)
    p.box(INK, (5.2*s,0,.882), (.078,.473,.329))
    p.box(IRON, (5.314*s,0,.882), (.352,.182,.187), .049, bevel=.012)
    p.box(WORN, (5.46*s,.035,.876), (.267,.303,.301), .062, axis=2, bevel=.026)
    p.box(COAL, (5.583*s,-.092,.911), (.194,.131,.246), .05, axis=2)
    p.bar(SPRING, (5.459*s,.039,.71), (5.459*s,.039,1.053), .061, 8)
    p.bar(IRON, (5.459*s,.039,1.053), (5.459*s,.039,1.087), .086, 8)
    p.build()


def catwalks(s):
    p = Part('Catwalks and grab irons ' + ('A' if s > 0 else 'B'))
    for k in SIDES:
        # Two horizontal rails extend along each hood, with the white end
        # returns dropping to a yellow nosing on either side of the steps.
        inner = CAB+(HALF+.139)*s
        y, x = 1.219*k, 4.231*s
        p.rail(CREAM, [(inner,y,1.29),(inner,y,2.257),(inner+.064*s,y,2.32),
                       (x-.065*s,y,2.32),(x,y,2.257),(x,y,1.29)], .027)
        p.bar(CREAM, (inner,y,1.799), (x,y,1.799), .021)
        for j in (1,2):
            u = inner+(x-inner)*j/3
            p.bar(CREAM, (u,y,1.297), (u,y,2.32), .022)
            p.box(RED, (u,y,1.371), (.094,.078,.116))
        p.box(RED, ((inner+x)/2,y,1.36), (abs(inner-x),.046,.088))
        p.box(GOLD, (4.654*s,1.289*k,1.31), (.727,.042,.052))
        p.rail(CREAM, [(4.237*s,1.368*k,.567), (4.237*s,1.368*k,1.809),
                       (4.207*s,1.342*k,1.857), (4.151*s,1.219*k,1.857)], .025)
        p.rail(CREAM, [(5.012*s,1.353*k,.567), (5.012*s,1.353*k,1.867),
                       (5.012*s,1.171*k,2.181), (5.012*s,1.078*k,2.237),
                       (5.012*s,.404*k,2.237), (5.012*s,.343*k,2.176),
                       (5.012*s,.343*k,1.316)], .027)
        p.bar(CREAM, (5.012*s,1.092*k,1.304), (5.012*s,1.092*k,2.237), .024)
        p.bar(CREAM, (5.012*s,1.102*k,1.816), (5.012*s,.337*k,1.816), .025)
        for z in (.558,1.126):
            p.bar(IRON, (4.237*s,1.368*k,z), (4.348*s,1.231*k,z), .029)
            p.bar(IRON, (5.012*s,1.353*k,z), (4.998*s,1.231*k,z), .029)
    p.box(COAL, (5.039*s,0,1.593), (.087,.47,.329), .05)
    p.box(GOLD, (5.088*s,0,1.59), (.018,.411,.278))
    p.box(INK, (5.105*s,0,1.59), (.023,.349,.22))
    plate(p,5.119*s,0,1.59,s)
    p.rail(WORN, [(5.012*s,-.346,1.924),(5.015*s,0,1.822),(5.012*s,.346,1.924)], .013, 5)
    p.build()


main_frame()
cab()
for end in SIDES:
    bonnet(end)
    pilot(end)
    catwalks(end)
