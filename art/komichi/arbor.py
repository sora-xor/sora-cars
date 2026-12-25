"""添え木と根張り | Street-tree carpentry and woodland root collars.

Metres, +Z up. The support is registered at the trunk's centre at the tie,
the root collar at the trunk's centre at the soil. Both run into the existing
trunk to accommodate a lean and a less than circular section.
"""
from math import acos, asin, atan2, cos, exp, hypot, pi, sin, tau
from random import Random

import bpy, runpy
from pathlib import Path
from mathutils import Vector

Z = Vector((0, 0, 1))
X = Vector((1, 0, 0))


def radial(t):
    return Vector((cos(t), sin(t), 0))


def finish(title, code, kind='cedar'):
    """Albedo for export, with oriented grain and shallow relief for Cycles."""
    def linear(x):
        return x / 3294.6 if x <= 10 else ((x/255 + .055)/1.055)**2.4

    colour = tuple(linear(x) for x in bytes.fromhex(code))
    scale, depth, rough = {
        'cedar': ((115, 9, 1), .0010, .79),
        'hemp': ((54, 95, 1), .0006, .94),
        'bark': ((81, 21, 1), .0037, .88),
    }[kind]
    mat = bpy.data.materials.new('並木 · ' + title)
    mat['leaf'] = 4 if kind == 'bark' else 0
    mat.diffuse_color = (*colour, 1)
    mat.roughness = rough
    mat.use_nodes = True
    tree = mat.node_tree

    def node(key, x, y):
        n = tree.nodes.new('ShaderNode'+key)
        n.location = (x, y)
        return n

    uv = node('TexCoord', -1100, 140)
    aspect = node('VectorMath', -910, 140)
    aspect.operation = 'MULTIPLY'
    aspect.inputs[1].default_value = scale
    tree.links.new(uv.outputs['UV'], aspect.inputs[0])
    grain = node('TexNoise', -720, 140)
    grain.inputs['Scale'].default_value = 1
    grain.inputs['Detail'].default_value = 4
    grain.inputs['Distortion'].default_value = .32
    tree.links.new(aspect.outputs[0], grain.inputs[0])
    tone = node('ValToRGB', -480, 140)
    for stop, level, value in zip(tone.color_ramp.elements, (.3, .68), (.55, 1.36)):
        stop.position = level
        stop.color = (*(v*value for v in colour), 1)
    tree.links.new(grain.outputs['Fac'], tone.inputs[0])
    bump = node('Bump', -218, -152)
    bump.inputs['Distance'].default_value = depth
    bump.inputs['Strength'].default_value = .47
    tree.links.new(grain.outputs['Fac'], bump.inputs['Height'])
    shader = tree.nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = rough
    tree.links.new(tone.outputs[0], shader.inputs['Base Color'])
    tree.links.new(bump.outputs[0], shader.inputs['Normal'])
    return mat


class Wood:
    """Connected sections, with a longitudinal UV seam on the loops only."""

    def __init__(self, group):
        self.group = group
        self.rng = Random(1968)
        self.points, self.faces, self.uv, self.materials, self.slots = [], [], [], [], []

    def paint(self, material):
        if material not in self.materials:
            self.materials.append(material)
        self.slots.append(self.materials.index(material))

    def ring(self, vertices, prev=None, tones=None, v=0, width=1):
        start = len(self.points)
        n = len(vertices)
        self.points.extend(vertices)
        if prev:
            origin, last_v = prev
            for i in range(n):
                j = (i+1) % n
                self.faces.append((origin+i, origin+j, start+j, start+i))
                self.paint(tones[i] if isinstance(tones, list) else tones)
                u0, u1 = width*i/n, width*(i+1)/n
                self.uv.extend((u0,last_v, u1,last_v, u1,v, u0,v))
        return start, v

    def endgrain(self, index, n, mat, reverse=False):
        order = range(n-1, -1, -1) if reverse else range(n)
        self.faces.append(tuple(index+i for i in order))
        self.paint(mat)
        for i in order:
            self.uv.extend((.2*cos(tau*i/n), .2*sin(tau*i/n)))

    def sweep(self, path, radius, tone, n=5, flatten=1, cap=False):
        """Follow a binding or root using a transported frame."""
        axis = prev = None
        v = 0
        for i, p in enumerate(path):
            tangent = (path[min(i+1, len(path)-1)] - path[max(i-1, 0)]).normalized()
            if axis is None:
                axis = Z if abs(tangent.z) < .95 else X
            else:
                v += (p-path[i-1]).length
            axis = (axis - tangent*axis.dot(tangent)).normalized()
            across = tangent.cross(axis)
            r = radius[i] if isinstance(radius, list) else radius
            vertices = [p + (axis*flatten*cos(tau*k/n) + across*sin(tau*k/n))*r for k in range(n)]
            prev = self.ring(vertices, prev, tone, v)
            if cap and (not i or i == len(path)-1):
                self.endgrain(prev[0], n, tone[0] if isinstance(tone, list) else tone, not i)

    def commit(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        for mat in self.materials:
            mesh.materials.append(mat)
        mesh.polygons.foreach_set('material_index', self.slots)
        mesh.polygons.foreach_set('use_smooth', [True]*len(self.slots))
        mesh.uv_layers.new(name='Fibre').data.foreach_set('uv', self.uv)
        mesh.update()
        self.group.objects.link(bpy.data.objects.new(name, mesh))
        self.points, self.faces, self.uv, self.materials, self.slots = [], [], [], [], []


def cedar(m, a, b, radius, wood, foot, end, crack, upright=True):
    """Peeled log. Bevel the cut, break the grain, darken the wet foot."""
    delta = b-a
    n = 14
    normal = delta.normalized()
    u = normal.cross(X if upright else Z).normalized()
    v = normal.cross(u)
    grain = [m.rng.choice(wood) for _ in range(n)]
    shape = [m.rng.uniform(.966, 1.03) for _ in range(n)]
    cuts = [(0, .91), (.005, 1)]
    if upright:
        cuts.extend([(.21, 1.01), (.29, 1), (.39, .99)])
    cuts.extend([(.65, .987), (.995, .968), (1, .87), (1.0004, .48)])
    prev = None
    for j,(t,r) in enumerate(cuts):
        ring, tones = [], []
        for k in range(n):
            angle = tau*k/n + .041*sin(t*9)
            offset = m.rng.uniform(-.048,.048) if upright and .1 < t < .44 else 0
            ring.append(a + delta*(t+offset) + radius*r*shape[k]*(u*cos(angle)+v*sin(angle)))
            if t >= 1:
                tones.append(end[1] if t > 1 else end[0])
            elif upright and j <= 2:
                tones.append(foot[0])
            elif upright and j <= 4 and m.rng.random() < (1 if j == 3 else .36):
                tones.append(m.rng.choice(foot))
            else:
                tones.append(grain[k])
        prev = m.ring(ring, prev, tones, t*delta.length, width=.48)
        if not j:
            m.endgrain(prev[0],n,end[0],True)
    m.endgrain(prev[0],n,end[0])

    # Checks run out of the cut ends. Dark flecks vary along the wet timber.
    for j in range(7):
        k = (j*7 + j//2 + 3) % n
        angle = tau*k/n
        face = u*cos(angle)+v*sin(angle)
        side = v*cos(angle)-u*sin(angle)
        near = 1 if j < 3 else m.rng.uniform(.41,.92)
        length = m.rng.uniform(.054,.211)
        line = []
        for i in range(4):
            t = near-length*(i/3)
            line.append(a + delta*t + face*(radius*shape[k]*(1 - .03*t)) +
                        side*m.rng.uniform(-.0014, .0014))
        m.sweep(line,[.0014,.0019,.0009,.0002],crack if j<4 else end[0],3)


def shichu(m):
    wood = [finish('杉 · 幹 '+str(i), c) for i,c in enumerate(('8c755c','806c55','786752','86735c'))]
    foot = [finish('緑青 '+str(i), c) for i,c in enumerate(('4b4936','626340','666044'))]
    end = [finish('木口 '+str(i), c) for i,c in enumerate(('b09877','a79070'))]
    crack = finish('干割れ', '463a2c')
    jute = [finish('幹巻 '+str(i), c,'hemp') for i,c in enumerate(('b69b68','c0a676','ad925f','9a7e50'))]
    rope = [finish('棕櫚縄 '+str(i), c,'hemp') for i,c in enumerate(('695039','7d6442','907550'))]
    for side in (-1,1):
        cedar(m,Vector((side*.53,-.104,-.14)),Vector((side*.51,-.109,1.242+side*.007)),
              .051,wood,foot,end,crack)
    cedar(m,Vector((-.64,-.198,1.098)), Vector((.635,-.198,1.102)), .044,
          wood,foot,end,crack,False)
    m.commit('支柱 01 · Split cedar posts and cross rail')

    # A doubled straw mat protects the cambium. Curl both hems back into
    # the stem, with a small bulge above and below the constricting cords.
    n = 36
    hem = [m.rng.uniform(-.006,.006) for _ in range(n)]
    folds = [m.rng.uniform(-.002,.002) + .0016*(-1)**k for k in range(n)]
    colours = [m.rng.choice(jute) for _ in range(n)]
    prev = None
    for h,r in [(-.11,.116),(-.108,.155),(-.094,.161),(-.04,.157),(.04,.155),
                (.092,.161),(.109,.155),(.11,.116)]:
        ring = [radial(tau*k/n+.06*h)*(r+folds[k])+Z*(1.1+h+hem[k]) for k in range(n)]
        prev = m.ring(ring, prev, colours, h)
    for edge in (-1,1):
        cord = [radial(tau*k/24)*.159+Z*(1.1+.081*edge+.002*sin(k*pi/6)) for k in range(25)]
        m.sweep(cord,.0038,jute[3],4)
    m.commit('支柱 02 · Folded straw trunk guard')

    def knot(where, sign, size):
        # The running end crosses the bight, passes underneath and hangs
        # free. The last few fibres separate where the rope is cut.
        bight = [(-4,0,0),(-2,-.8,1),(-.5,-1.7,2.4),(1,-1.6,2.2),(1.8,-.7,.9),
                 (.8,-.7,-1),(-1.2,-1.2,-1.2),(-1.9,-1.6,.4),(-1,-2.6,1),
                 (.8,-2.5,.2),(2,-1.9,-1),(2.4,-2,-3.2),(2,-1.7,-6)]
        tail = [(3.1,0,.3),(1,-1.9,1),(-1,-2.6,-.5),(-2.7,-2.1,-1.5),(-3,-1.8,-4)]
        for path in (bight,tail):
            run = [where+Vector((sign*x,y,z))*size for x,y,z in path]
            m.sweep(run, .74*size, rope[1], 5, cap=True)
            for i in range(3):
                delta = radial(tau*i/3)*size
                m.sweep([run[-1]+.28*delta,run[-1]+.55*delta-Z*size*.64,
                         run[-1]+.78*delta-Z*size*m.rng.uniform(1.2,2.2)],
                        [size*.29,size*.21,size*.06],rope[i],3)

    # In an oblique section through two crossed timbers, a taut lashing
    # follows the outer arc of each log, joined on their common tangents.
    for side in (-1,1):
        x = .512*side
        z = 1.1+.002*side
        for direction in (-1,1):
            for h in (-.0053,.0053):
                rs = .0575 if direction > 0 else .063
                rb = rs-.006
                slope = atan2(2*h, .089)
                alpha = asin((rb-rs)/hypot(2*h, .089))
                a,b = slope+alpha, slope+pi-alpha
                path = []
                for t0,t1,u,y,r in ((a,b,-h,-.109,rs),(b,a+tau,h,-.198,rb)):
                    for i in range(10):
                        t = t0+(t1-t0)*i/9
                        along = u+r*cos(t)
                        path.append(Vector((x+along+h,y+r*sin(t),z+direction*(along-h))))
                path.append(path[0])
                m.sweep(path,.007,rope[1 if h > 0 else 0],6)
        knot(Vector((x,-.254,z)),side,.009)
    m.commit('支柱 03 · Cross lashings and hemp knots')

    # Each turn comes around the trunk, ducks under the rail and climbs
    # back over its crown. Offset both tangencies to keep the lays parallel.
    for j in (-1,0,1):
        def contact(x):
            return atan2(.198,x)-acos(.164/hypot(x,.198))

        path = []
        a0, a1 = -contact(.118+j*.028), pi+contact(.118-j*.028)
        for k in range(21):
            t = k/20
            point = radial(a0+(a1-a0)*t)*.164
            point.z = 1.1+.052*cos(pi*t)-j*.018*sin(pi*t)
            path.append(point)
        for i in range(-6,7):
            u = i/6
            x = .118*u+j*.028
            path.append(Vector((x,-.198-.052*cos(pi*.5*u),1.1+.052*sin(pi*.5*u))))
        path.append(path[0])
        m.sweep(path,.0088,rope[j+1],6)
    knot(Vector((.016,-.256,1.1)),-1,.012)
    m.commit('支柱 04 · Trunk binding and frayed ends')


def nebari(m):
    """Fluted lower trunk, structural roots, small forks and fissured bark."""
    bark = [finish('樹皮 '+str(i), c, 'bark') for i,c in enumerate(
        ('42382d','574d41','675a4b','776a5a','857665','746454'))]
    moss = [finish('地衣 '+str(i), c, 'bark') for i,c in enumerate(('464930','5d603f','757952','969273'))]
    # Azimuth, shoulder width, twist, breadth and visible length of the
    # buttresses. The strongest ones carry through into the surface roots.
    ribs = ((.18,.19, .18,1.02,.54), (.99,.17,-.32,.68,.36), (1.61,.20,.33,.92,.46),
            (2.54,.26,-.24,1.08,.54), (3.74,.20,.25,.83,.42), (4.5,.17,-.23,.95,.55),
            (5.23,.25,.47,1.10,.59))
    layers = [(-.074,.235),(-.023,.228),(.011,.221),(.048,.209),(.084,.202),(.13,.193),
              (.177,.188),(.221,.181),(.265,.176),(.312,.164),(.36,.155),(.412,.139),(.48,.098)]

    def contour(a,h,r):
        # Separate ridges roll up the trunk and flatten into a single limb.
        ridge = 0
        for az,width,twist,strength,_ in ribs:
            offset = a-az-twist*h - .033*sin(15*h+4*az)
            ridge += exp((cos(offset)-1)/(width*width))*strength
        radius = (r + ridge*(.086*exp(-h*5.7)+.015)
                  + .0065*sin(5*a+3*h) + .004*cos(11*a-4*h)
                  + .004*sin(19*a+9*h) + .0023*cos(33*a+11*h))
        return radial(a)*radius + Z*h, ridge

    n = 70
    prev = None
    folds = [m.rng.uniform(-.012,.012) for _ in range(n)]
    for level, (h,r) in enumerate(layers):
        ring, tones = [], []
        for i in range(n):
            a = tau*i/n + .017*sin(15*h+pi*i/n)
            point, ridge = contour(a,h+folds[i]*sin(33*h+2*a),r)
            ring.append(point)
            shade = int(1.55+min(2.5,2.7*ridge)+.6*sin(8*a+2*h)+.54*cos(23*a+h*7))
            if level <= 3:
                shade -= 1
            green = (1.1-ridge)*(.5+.5*sin(5*a-.38+4*h))*(1.35-h*3)
            if green > .53 + m.rng.random()*.48:
                tones.append(moss[1 if green > 1 else 0])
            else:
                tones.append(bark[max(0,min(len(bark)-1,shade))])
        prev = m.ring(ring, prev, tones, h, width=2)
    m.commit('根張 01 · Twisted root flare')

    # Follow the fibres just over the surface of each rib. Set the underside
    # into the trunk and taper the ends to let the bark close back over them.
    for i in range(34):
        start = m.rng.randint(1,6)
        stop = min(12,start+m.rng.randint(4,8))
        x = tau*i/34+m.rng.uniform(-.036,.036)
        line, widths = [], []
        span = m.rng.uniform(.006,.013)
        for k in range(start,stop+1):
            h,r = layers[k]
            t = (k-start)/(stop-start)
            a = x + .04*sin(19*h+2*x) + .025*t
            point, _ = contour(a,h,r)
            line.append(point-radial(a)*(.006+.002*cos(6*t)))
            widths.append(span*(.16+.9*sin(pi*t)**.47))
        m.sweep(line,widths,[bark[j] for j in (3,2,1,1,2)],5)
    m.commit('根張 02 · Fissured bark')

    def root(path, radii, n, flatten):
        # A darker underside, sun-bleached crown and a hint of moss at the
        # line where each climbing root goes back into the soil.
        tones = []
        for k in range(n):
            index = round(2.1+1.62*cos(tau*(k+.5)/n))
            if index == 2 and m.rng.random() < .5:
                tones.append(m.rng.choice(moss[:2]))
            else:
                tones.append(bark[index])
        m.sweep(path,radii,tones,n,flatten,cap=True)

    for i,(az,width,twist,strength,length) in enumerate(ribs):
        # A thick, compressed upper face. Roots slowly turn, disappear
        # into the earth and rise again a little downstream of a fork.
        path, radii = [], []
        offsets = [.118,.178,.223,.268,.318,.387,.451,.525,.56,.602,.63]
        heights = [.157,.117,.077,.041,.018,.003,-.002,.008,.003,-.019,-.041]
        taper = [.022,.048,.065,.059,.051,.045,.038,.027,.021,.012,.006]
        bend = m.rng.choice((-1,1))
        for j,(d,h,r) in enumerate(zip(offsets,heights,taper)):
            t = j/(len(offsets)-1)
            radius = .118 + (d-.118)*(length-.118)/.484
            angle = az+twist*.22*t + .074*bend*sin(t*7.4)
            path.append(radial(angle)*radius+Z*(h*strength + .009*sin(t*11+az*5)))
            radii.append(r*strength*(1+.12*sin(az+t*12)))
        root(path,radii,9,1.13)
        for side in (-1,1):
            a = az + side*m.rng.uniform(.49,1.14)
            start = path[m.rng.choice((3,4,5))]
            leaf = []
            for j in range(7):
                t = j/6
                ray = radial(a+.12*sin(7*t+az))
                p = start + ray*(t*m.rng.uniform(.148,.173))
                p.z = (start.z*(1-t) + .009*sin(t*10+i) - .028*t)
                leaf.append(p)
            root(leaf,[s*strength for s in (.027,.031,.025,.023,.017,.009,.004)],6,1)
            for k in (1,3):
                ray = radial(a+side*.84)
                start = leaf[k]
                tendril = [start,start+ray*.036-Z*.009,start+ray*.069+radial(a)*.02-Z*.022,
                           start+ray*.091+radial(a)*.021-Z*.062]
                root(tendril,[.013,.009,.006,.003],4,1)
    m.commit('根張 03 · Surface roots and forks')
    runpy.run_path(str(Path(__file__).with_name('litter.py')))['build'](m.group)


def build(group, key):
    {'shichu': shichu, 'nebari': nebari}[key](Wood(group))
