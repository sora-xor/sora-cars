"""道草 · Evergreen roadside azalea, silver grass and foxtail verges, in metres.

No silhouettes cut from textures. Stems, leaves, glumes and florets fold out
from a connected series of growth points, and keep their profile edge-on.
The game shades the meshes on both sides. 'leaf' separates live leaves (1),
blossoms or ears (2), and bark, dry stems or litter (3) for weather tinting.
"""
from math import sin, cos, pi, tau, sqrt
from random import Random

import bpy
from mathutils import Vector

UP = Vector((0, 0, 1))
X = Vector((1, 0, 0))
PHI = pi * (3 - sqrt(5))


def polar(a):
    return Vector((cos(a), sin(a), 0))


def basis(n):
    u = (UP if abs(n.z) < .94 else X).cross(n).normalized()
    return u, n.cross(u)


def srgb(hexcode):
    def linear(v):
        return v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
    return tuple(linear(v/255) for v in bytes.fromhex(hexcode)) + (1,)


def venation(mat, code, kind):
    """Fine midrib and fibre relief in the editable Cycles material."""
    tree = mat.node_tree
    link = tree.links.new
    def node(typ, x, y):
        n = tree.nodes.new('ShaderNode'+typ)
        n.location = x,y
        return n
    uv = node('TexCoord', -1110, 120).outputs['UV']
    aspect = node('VectorMath', -910, 170)
    aspect.operation = 'MULTIPLY'
    aspect.inputs[1].default_value = (32, 6 if kind != 2 else 20, 1)
    link(uv, aspect.inputs[0])
    noise = node('TexNoise', -690, 165)
    link(aspect.outputs[0], noise.inputs[0])
    noise.inputs['Scale'].default_value = 1
    noise.inputs['Detail'].default_value = 4
    ramp = node('ValToRGB', -475, 170)
    link(noise.outputs['Fac'], ramp.inputs[0])
    for stop, scale, pos in zip(ramp.color_ramp.elements, (.66,1.34), (.29,.72)):
        stop.position = pos
        stop.color = tuple(v*scale for v in code[:3]) + (1,)
    shader = tree.nodes['Principled BSDF']
    link(ramp.outputs['Color'], shader.inputs['Base Color'])
    bump = node('Bump', -244, -185)
    bump.inputs['Distance'].default_value = .00013 if kind == 1 else .00028
    bump.inputs['Strength'].default_value = .42
    link(noise.outputs['Fac'], bump.inputs['Height'])
    link(bump.outputs['Normal'], shader.inputs['Normal'])
    if kind != 3:
        # Light scattered through a backlit blade or the silk of a panicle.
        out = tree.nodes['Material Output']
        out.location = 670,240
        tr = node('BsdfTranslucent', 74, -425)
        link(ramp.outputs['Color'], tr.inputs['Color'])
        mix = node('MixShader', 447, 53)
        mix.inputs[0].default_value = .2 if kind == 1 else .27
        link(shader.outputs[0], mix.inputs[1])
        link(tr.outputs[0], mix.inputs[2])
        link(mix.outputs[0], out.inputs[0])


class Plant:
    def __init__(self, group, name, seed):
        self.name, self.group, self.r = name, group, Random(seed)
        self.v, self.uv, self.f, self.mi, self.mats = [], [], [], [], []

    def tones(self, name, shades, rough=.65, tag=1):
        values = []
        for i, code in enumerate(shades.split()):
            mat = bpy.data.materials.new(f'{self.name} · {name} {i+1}')
            mat.diffuse_color = srgb(code)
            mat.roughness, mat.metallic = rough, 0
            mat['leaf'] = tag
            mat.use_nodes = True
            shader = mat.node_tree.nodes['Principled BSDF']
            shader.inputs['Base Color'].default_value = mat.diffuse_color
            shader.inputs['Roughness'].default_value = rough
            shader.inputs['Specular IOR Level'].default_value = .31
            venation(mat, mat.diffuse_color, tag)
            values.append(mat)
        return values

    def point(self, p, u=.5, v=0):
        self.v.append(tuple(p))
        self.uv.append((u, v))
        return len(self.v) - 1

    def face(self, mat, *ids):
        self.f.append(ids)
        if mat not in self.mats:
            self.mats.append(mat)
        self.mi.append(self.mats.index(mat))

    def commit(self, title):
        label = self.name+' / '+title
        geo = bpy.data.meshes.new(label)
        geo.from_pydata(self.v, [], self.f)
        for mat in self.mats:
            geo.materials.append(mat)
        geo.polygons.foreach_set('material_index', self.mi)
        geo.polygons.foreach_set('use_smooth', [True]*len(self.f))
        geo.update()
        coords = geo.uv_layers.new(name='Growth')
        coords.data.foreach_set('uv', [x for loop in geo.loops for x in self.uv[loop.vertex_index]])
        self.group.objects.link(bpy.data.objects.new(label, geo))
        self.v, self.uv, self.f, self.mi, self.mats = [], [], [], [], []

    def stem(self, mat, knots, sides=3):
        # Parallel-transport the first cross-section through a bent stem.
        u = None
        for j,(p,radius) in enumerate(knots):
            n = (knots[min(len(knots)-1, j+1)][0] - knots[max(j-1, 0)][0]).normalized()
            u = basis(n)[0] if u is None else (u - n*u.dot(n)).normalized()
            v = n.cross(u)
            ring = [self.point(p + (u*cos(tau*i/sides)+v*sin(tau*i/sides))*radius,
                               i/sides, j/(len(knots)-1)) for i in range(sides)]
            if j:
                for k in range(sides):
                    self.face(mat, prev[k-1], prev[k], ring[k], ring[k-1])
            prev = ring

    def blade(self, mat, root, angle, rise, spread, width, droop, steps, fold=False, oval=False):
        """Swept lamina, with the frame perpendicular to the actual curling axis."""
        r = self.r.uniform
        curl, turn, tilt = r(-.61,.61), r(-1.2,1.2), r(-.49,.49)
        if oval:
            # A narrow stalk opens into the pleated, broad end of a plantain.
            # The two ridges beside the centre rib curl back to the apex.
            turn *= .49
            tilt *= .46
            across = (-1, -.51, 0, .51, 1)
            widths = (.082,.126,.42,.797,1.,.957,.731,.43)
            spans = (0,.17,.31,.455,.605,.751,.866,.949,1.)
        else:
            across = (-1, 0, 1) if fold else (-1,1)
            # Extra sections near the crown of the arch, where gravity
            # bends the older blades sharply back towards the pavement.
            bend = min(.055, .073*droop/rise)
            spans = [j/steps + bend*sin(tau*j/steps) for j in range(steps+1)]
        for j,t in enumerate(spans):
            out = polar(angle+curl*t)
            spread_t = spread*(.29*t+.71*t*t)
            centre = root + out*spread_t + UP*(rise*t-droop*t**2.41)
            if j == len(spans)-1:
                end = self.point(centre,.5,1)
                for i in range(1,len(prev)):
                    self.face(mat,prev[i],prev[i-1],end)
                break
            tangent = (out*(spread*(.29+1.42*t)) + UP.cross(out)*(curl*spread_t)
                       + UP*(rise-2.41*droop*t**1.41)).normalized()
            side = UP.cross(tangent).normalized()
            twist = tilt + turn*t + .14*sin(pi*t)*sin(7*t+angle)
            cross = side*cos(twist)+tangent.cross(side)*sin(twist)
            normal = tangent.cross(cross)
            if oval:
                w = .5*width*widths[j]
            else:
                w = width*.5*(.51+.52*sin((.04+t*.96)*pi)**.78)*(1-.68*t*t*t)
            row = []
            for a in across:
                q = abs(a)
                if oval:
                    wave = sin(18*t+angle+1.39*a)*q*q
                    fold_h = (-.058,.176,.07)[round(q*2)] + .117*wave
                    edge = 1+.051*wave
                else:
                    fold_h = (.31+.085*sin(5*t+angle))*q
                    edge = 1
                p = centre + cross*(a*w*edge) + normal*(fold_h*w)
                row.append(self.point(p,.5+.5*a,t))
            if j:
                for i in range(1,len(row)):
                    self.face(mat,prev[i],prev[i-1],row[i-1],row[i])
            prev = row

    def leaf(self, mat, foot, out, up, length, width, rank):
        """Azalea leaf with a curled tip, convex midrib and rolled rim."""
        side = up.cross(out).normalized()
        dorsal = out.cross(side)
        depth = self.r.uniform(.047,.114)
        bend = self.r.uniform(-.128,.068)
        # Rims twist in opposite directions on the two sides of a shoot.
        roll = .31*sin(41*foot.y + 19*foot.z + 5*out.z)
        def blade(t, half, flank):
            mid = foot + length*(out*t + dorsal*(.052*sin(pi*t) + bend*t*t))
            raise_edge = depth*(sin(pi*t)**.8)*(.96+.22*t)
            off = side*(.5*width*half)+dorsal*(roll*length*.24*t*half)
            return self.point(mid + off*flank + dorsal*(length*raise_edge),
                              (.5+.5*flank),t)

        # Older shaded leaves have broader blades. Reserve the folded
        # midline and the most detailed pointed tips for the outer flush.
        shape = ((.214,.55),(.57,.984),(.842,.69)) if rank == 0 else (
            (.17,.43),(.423,.893),(.688,.965),(.887,.559))
        if rank >= 3:
            shape = ((.153,.39),(.35,.81),(.585,1),(.784,.861),(.916,.457))
        base = self.point(foot)
        tip = self.point(foot+length*(out+bend*dorsal),.5,1)
        l = [blade(t,w,-1) for t,w in shape]
        h = [blade(t-.012,w*.97,1) for t,w in shape]
        if rank < 3:
            self.face(mat,base,l[0],h[0])
            for k in range(1,len(l)):
                self.face(mat,h[k-1],l[k-1],l[k],h[k])
            self.face(mat,h[-1],l[-1],tip)
            return
        middle = []
        for t in (.326,.725):
            p = foot + length*(out*t+dorsal*(.051*sin(pi*t)+bend*t*t))
            middle.append(self.point(p,.5,t))
        a,b = middle
        for u,v in ((base,l[0]),(l[0],l[1]),(l[1],l[2]),(l[2],b),
                    (b,h[2]),(h[2],h[1]),(h[1],h[0]),(h[0],base)):
            self.face(mat,a,u,v)
        for u,v in ((l[2],l[3]),(l[3],l[4]),(l[4],tip),(tip,h[4]),
                    (h[4],h[3]),(h[3],h[2])):
            self.face(mat,b,u,v)


def blossom(m, root, axis, size, petals, buds, pollen):
    """Five flared lobes joined at the throat, each with its own rolled lip."""
    u,v = basis(axis)
    r = m.r.uniform
    spin = r(0,tau)
    def dirn(a):
        return cos(a)*u+sin(a)*v

    for j,(height,radius) in enumerate(((0,.079),(.354,.191),(.53,.468))):
        rim = []
        for k in range(10):
            reach = radius*(.791 if k%2 and j>0 else 1.)
            p = root+axis*(height*size)+dirn(spin+tau*k/10)*(reach*size)
            rim.append(m.point(p,k/10,height))
        if j:
            for k in range(10):
                m.face(petals[0],prev[k],prev[k-1],rim[k-1],rim[k])
        prev = rim
    for k in range(5):
        ray = dirn(spin+k*tau/5)
        side = axis.cross(ray)
        color = petals[1] if k == 1 else m.r.choice(petals[2:])
        wave = r(.052,.129)
        length = r(.937,1.104)
        reach = r(.68,.84)
        def lobe(x,y,z):
            point = root+size*(ray*(x*length)+side*y+axis*z)
            return m.point(point,.5+y, .54+.46*(x-.4)/.66)
        h = k*2
        centre = lobe(.673,0,.628)
        edge = [rim[h-1]]
        for x,y in ((.573,-.378),(.734,-.444),(.923,-.36),(1.034,-.198),
                    (1.,0),(1.013,.21),(.934,.357),(.769,.431),(.576,.353)):
            flare = .57+(reach-.57)*(x-.51)*2
            edge.append(lobe(x,y,flare+wave*sin(11*y+k)+.116*abs(y)))
        edge.extend([rim[(h+1)%10],rim[h]])
        for j in range(len(edge)):
            m.face(color,centre,edge[j-1],edge[j])

    for i in range(6):
        # Anthers sit at the end of curved, flattened filaments. The
        # central style is slightly longer than the surrounding stamens.
        ray = dirn(spin+i*PHI)
        side = axis.cross(ray)
        length = r(.95,1.17) if i else 1.31
        lean = .28 if i else .094
        for j,t in enumerate((0,.64,1.)):
            p = root+size*(axis*(.24+(length-.24)*t) + ray*(lean*t**1.68))
            w = side*(.021*size)
            pair = [m.point(p-w,0,t),m.point(p+w,1,t)]
            if j:
                m.face(pollen[0],*last,pair[1],pair[0])
            last = pair
        d = (ray*.036+axis*.065)*size
        wide = side*(.063*size)
        m.face(pollen[1],m.point(p),m.point(p+d+wide,1,.5),
               m.point(p+d*2,.5,1),m.point(p+d-wide,0,.5))
    if m.r.random()<.56:
        ax = (axis+dirn(spin)*1.16).normalized()
        m.stem(buds,[(root,.0024),(root+ax*size*.63,.008),(root+ax*size,.001)],4)


def azalea(group):
    m = Plant(group, '躑躅 · Clipped azalea', 128616)
    r = m.r.uniform
    bark = m.tones('Bark','46382b 67553c 66523b 75583c',.91,3)
    twig = m.tones('New wood','767334 89763e 755b37',.81,3)
    deep = m.tones('Old leaves','233e25 324f24 29462d 455829 3d632e',.51)
    mature = m.tones('Glossy leaves','496828 537a32 4b722c 40672e 527234 386433 3d602b',.415)
    young = m.tones('Fresh growth','82a53a 92aa40 718e2a 819137 789833',.48)
    coral = m.tones('Deep rose','ac2544 e64e61 ed4761 f04373 fe798f',.61,2)
    cream = m.tones('Shell pink','bb4456 e67784 f197a9 fbadb4 f7c2bb',.61,2)
    pollen = m.tones('Anthers','ffe6b3 e2b453',.69,2)
    hubs=[]
    # Basal stems diverge from a short lignified crown. Each of the
    # ascending forks feeds the shoots closest to it in the clipped shell.
    root = -UP*.033
    for i in range(9):
        out = polar(i*PHI)
        base = root + out*r(.006,.038)
        crotch = UP*r(.055,.092) + out*r(.046,.079)
        end = UP*r(.157,.208) + out*r(.087,.151)
        m.stem(m.r.choice(bark),[(base,r(.014,.024)),(crotch,.012),(end,.009)],5)
        for k in range(3):
            side = polar(i*PHI+r(-.53,.53))
            reach = (.258,.236,.173)[k]
            goal = side*(reach+r(-.037,.026)) + UP*((.159,.261,.378)[k]+r(-.03,.021))
            elbow = end.lerp(goal,.48)+UP*r(-.026,.022)+polar(i)*.018
            m.stem(m.r.choice(bark),[(end,.0082),(elbow,.0062),(goal,.0042)])
            hubs.append(goal)
    m.commit('01 · Old wood and branch forks')

    shoots = []
    # Radii describe the sheared crown, lower edge, straight sides and
    # rounded shoulder. A superellipse fills the corners of a planting bed.
    for layer,(count,radius,height) in enumerate((
            (22,.307,.154),(25,.341,.233),(26,.346,.307),(25,.334,.386),
            (22,.294,.446),(15,.203,.472),(8,.112,.481),(2,.032,.479))):
        for j in range(count):
            a = tau*(j+.462*(layer%2)+r(-.21,.21))/count
            ray = polar(a)
            span = (abs(ray.x)**3.7+abs(ray.y)**3.7)**(-1/3.7)
            node = ray*(span*(radius+r(-.015,.015))) + UP*(height+r(-.016,.016))
            node.y *= .947
            start = min(hubs,key=lambda p:(p-node).length_squared)
            m.stem(m.r.choice(twig),[(start,.0035),(node,.0017)])
            growth = (ray*(1-.14*layer) + UP*(.24+.12*layer)+polar(r(0,tau))*.19).normalized()
            shoots.append((node,growth,layer,start))
    m.commit('02 · Summer shoots')
    flowers = []
    for j,(node,axis,layer,fork) in enumerate(shoots):
        u,v = basis(axis)
        light = layer >= 3 and m.r.random() < .23
        start = r(0,tau)
        for k in range(5):
            a = start+PHI*k
            tangent = u*cos(a)+v*sin(a)
            direction = (tangent*r(.64,1.15)+axis*(.09+.17*k)+UP*r(-.21,.17)).normalized()
            normal = (axis*.65+UP+polar(a)*.34).normalized()
            palette = deep if k == 0 or layer == 0 else young if light and k>2 else mature
            length = r(.074,.109) if k < 3 else r(.068,.096)
            # Each lamina starts on the twig itself, even where a
            # branch leans at a different angle to the new growth.
            anchor = node.lerp(fork,min(.56,.008*(4-k)/max(.001,(fork-node).length)))
            m.leaf(m.r.choice(palette),anchor,direction,normal,length,
                   length*r(.479,.65),k)
        if layer in (2,3,4,5) and j % 14 == 4:
            flowers.append((node,axis,m.r.choice((coral,coral,cream))))
    # Shaded leaves hold lower on the branches behind the latest flush.
    # Their lamina lies across the gaps between current-year shoots.
    for node,axis,layer,fork in shoots:
        foot = node.lerp(fork, .56)
        u,v = basis(axis)
        a = r(0,tau)
        out = u*cos(a)+v*sin(a)
        side = axis.cross(out)
        tip = foot + out*r(.091,.118)
        mid = foot.lerp(tip,.53)+axis*r(-.004,.019)
        shade = m.r.choice(deep)
        if layer >= 6:
            continue
        l = m.point(mid-side*.035,0,.48)
        h = m.point(mid+side*.032,1,.51)
        m.face(shade, m.point(foot), l, m.point(tip,.5,1), h)
    m.commit('03 · Glossy leaf rosettes')
    for root,axis,palette in flowers:
        side = basis(axis)[0]
        for sign in (-1,1):
            direction = (axis + sign*.83*side + UP*.17).normalized()
            m.stem(m.r.choice(twig),[(root,.0029),(root+.035*direction,.0023)])
            blossom(m, root+.035*direction, direction,r(.032,.045),palette,palette[1],pollen)
    m.commit('04 · Paired flowers and buds')


def silvergrass(group):
    m = Plant(group, '薄 · Silver grass', 250763)
    r = m.r.uniform
    basal = m.tones('Old leaf sheath', '615636 897043 9a7e48 7c6e43', .83, 3)
    old = m.tones('Turning blades', '73732e 73773c 8e8c4a 717f37 68672e', .58)
    live = m.tones('Blades', '3d571d 5b702e 4d5f24 4b6a26 697b31 546533', .52)
    stalk = m.tones('Culm', '927d48 989054 7e7644', .79, 3)
    husk = m.tones('Panicle', 'b18a56 c59e63 c7a974 ab844f c4a067', .76, 2)
    silk = m.tones('Silk', 'f1dfba ebd2ab f1deb1 e7cfa5', .7, 2)

    # A loose spiral of canes. The last internode bends and continues
    # through the centre of a fan of drooping, long-awned spikelets.
    ears, joints = [], []
    for i in range(5):
        a = i*PHI + .46
        out = polar(a)
        reach = r(.17,.235) if i != 0 else .046
        base = out*.04 - UP*.02
        height = (1.43,1.26,1.335,1.095,1.22)[i] + r(-.025,.025)
        knots = []
        for j in range(7):
            t = j/6
            p = base + UP*(height*t) + out*(reach*t**1.75) + X*(.105*t**2.16)
            knots.append((p,.0058-.0037*t))
            if j in (2,3,4):
                joints.append((p,a+pi*(j%2)+r(-.48,.48),j))
        m.stem(m.r.choice(stalk), knots)
        ears.append((p,(p-knots[-2][0]).normalized()))
    m.commit('01 · Bent culms')

    for i in range(60):
        a = i*PHI+r(-.23,.23)
        base = polar(a)*r(.018,.101) - UP*.022
        if i < 11:
            m.blade(m.r.choice(basal),base,a,r(.23,.36),r(.23,.44),
                    r(.012,.021),r(.17,.3),8)
        elif i < 31:
            m.blade(m.r.choice(old),base,a,r(.65,.86),r(.426,.59),
                    r(.021,.03),r(.42,.6),11,i%3 == 0)
        else:
            m.blade(m.r.choice(live),base,a,r(.75,1.17),r(.132,.47),
                    r(.018,.03),r(.12,.43),12,i%3 == 0)
    for base,a,j in joints:
        m.blade(m.r.choice(live if j > 2 else old),base,a,
                r(.22,.39),r(.18,.35),r(.013,.022),r(.125,.33),8,j == 2)
    for j in range(16):
        a = j*PHI+r(-.47,.47)
        base = polar(a)*r(.03,.108)-UP*.019
        m.blade(m.r.choice(live+old),base,a,r(.75,1.08),r(.43,.562),
                r(.018,.032),r(.31,.61),10,j%3 == 0)
    m.commit('02 · Blades and sheath litter')

    for foot,axis in ears:
        u,v = basis(axis)
        start = r(0,tau)
        length = r(.241,.30)
        drift = X*r(.052,.083)-UP*r(.012,.035)
        # The panicle opens from successive joints, lower and wider at
        # the base. Only the centre floret reaches the end of the rachis.
        def spine(t):
            return foot + axis*(length*t)+drift*t*t
        heights = (0.,.126,.248,.407,.548)
        m.stem(m.r.choice(husk),[(spine(t),.0021-.0019*t) for t in heights])
        count = 0
        for level,n in enumerate((4,3,3,2,1)):
            base = heights[level]
            for j in range(n):
                theta = start+PHI*count+r(-.16,.16)
                count += 1
                ray = u*cos(theta)+v*sin(theta)
                side = axis.cross(ray)
                height = (.679+.071*level+r(-.065,.05))-base
                spread = (.077-.0165*level)*r(.87,1.21)
                sag = (.077-.017*level)*r(.76,1.14)
                twist = r(-.013,.013)
                def branch(t):
                    p = spine(base+height*t)
                    return (p + ray*(spread*(.54*t+.46*t*t)) + side*(twist*sin(pi*t))
                            - UP*(sag*t**2.27))
                shade = m.r.choice(husk)
                hair = m.r.choice(silk)
                # A helically twisting core catches light at grazing
                # angles even between the finer, irregular tufts of silk.
                for k in range(6):
                    t = k/6
                    centre = branch(t)
                    spin = theta+.97*t
                    edge = (side*cos(spin)+ray*sin(spin))*(.0015+.0036*sin(pi*t))
                    strip = [m.point(centre-edge,0,t),m.point(centre+edge,1,t)]
                    if k:
                        m.face(shade if k<4 else hair,*prev,strip[1],strip[0])
                    prev = strip
                m.face(hair,*prev,m.point(branch(1),.5,1))

                for k in range(8):
                    # Eight spikelets stagger around each branch. The
                    # two halves of the glume cup a finer, longer awn.
                    t = .106+.104*k+r(-.026,.026)
                    a = k*PHI + theta
                    splay = ray*cos(a)+side*sin(a)
                    cross = axis.cross(splay)
                    wide = cross*r(.0018,.00365)
                    lean = splay*r(.008,.018)+X*.005
                    footlet = m.point(branch(t))
                    b = branch(t+.074)+lean*.45
                    end = branch(t+.141)+lean
                    left = m.point(b-wide,0,.42)
                    right = m.point(b+wide,1,.42)
                    tip = m.point(end,.5,.81)
                    m.face(shade if k<2 else hair,footlet,left,right)
                    m.face(hair,left,tip,right)
                    awn = branch(t+r(.192,.282))+lean*r(1.28,1.91)
                    m.face(m.r.choice(silk),tip,left,m.point(awn,.5,1))
    m.commit('03 · Seed fans and awns')


def verge(group):
    m = Plant(group, '道草 · Wayside grasses', 21767)
    r = m.r.uniform
    moss = m.tones('Plantain', '4c6728 5d7627 68842e 54762d 628237', .48)
    live = m.tones('Foxtail', '47652a 698632 587434 527025 708233 55782c', .5)
    old = m.tones('Old growth', '827439 907b42 9b8a4e 766433', .8, 3)
    straw = m.tones('Straw', 'd6b47b cab174 b29355', .84, 3)
    seeds = m.tones('Seeds', 'ad9843 8e843c b09b42 b7a451 989045', .72, 2)
    husk = m.tones('Awns', 'dcc272 caad56 c4b04e', .75, 2)

    # Low broad plantain rosette beside several tillers of foxtail.
    foot = Vector((-.093,-.09,-.009))
    for i in range(9):
        a = i*PHI+r(-.18,.18)
        age = i/9
        m.blade(m.r.choice(moss),foot,a,r(.19,.246),.096+.097*age,r(.055,.074),
                .038+age*.172,8,True,True)
    m.commit('01 · Plantain rosette')
    for i in range(32):
        a = i*PHI
        base = polar(a)*r(.009,.097)-UP*.012
        if i<10:
            m.blade(m.r.choice(old if i>3 else straw),base,a,
                    r(.106,.23),r(.13,.257),r(.006,.013),r(.088,.143),6)
        else:
            m.blade(m.r.choice(live),base,a,r(.255,.417),r(.072,.24),
                    r(.009,.019),r(.082,.197),8,i%5 == 0)
    m.blade(straw[1],-UP*.012,3.78,.186,.313,.012,.148,9)
    m.commit('02 · Green and dry blades')
    for i in range(2):
        a = .25+i*PHI
        out = polar(a)
        height = (.487,.416)[i]
        knots = []
        for j in range(5):
            t = j/4
            p = out*(.048+t*t*.111) + UP*(t*height-.013) + X*(t*t*.056)
            knots.append((p,.0031-.0017*t))
            if j in (1,2):
                m.blade(m.r.choice(live),p,a+pi*(j%2),.12,.15,.014,.11,7)
        m.stem(m.r.choice(live),knots)
        axis = (p-knots[-2][0]).normalized()
        u,v = basis(axis)
        def ear(t):
            return p + axis*(.108*t) + out*(.046*t*t)-UP*(.016*t*t)
        # A compact, nodding green foxtail. Fallen seeds expose a few
        # patches of the kinking central axis near the tapered end.
        core = ((0,.003),(.135,.007),(.41,.009),(.664,.008),(.86,.005),(1,.0014))
        m.stem(m.r.choice(seeds),[(ear(t),w) for t,w in core],5)
        for j in range(38):
            t = j/38
            ray = u*cos(PHI*j)+v*sin(PHI*j)
            tangent = (ear(t+.07)-ear(t)).normalized()
            side = ray.cross(tangent).normalized()
            radial = tangent.cross(side)
            width = (.007+.006*sin(pi*t)**.64)*r(.86,1.03)
            base = m.point(ear(t)+radial*(.32*width))
            left = m.point(ear(t+.041)+radial*width-side*.0037,0,.45)
            right = m.point(ear(t+.035)+radial*width+side*.0037,1,.45)
            peak = m.point(ear(t+.106)+radial*width*.94,.5,.86)
            c = m.r.choice(seeds)
            m.face(c,base,left,right)
            m.face(c,left,peak,right)
            bristle = ear(t+r(.144,.193))+radial*(width*r(1.42,1.79))
            m.face(m.r.choice(husk),peak,left,m.point(bristle,.45,1))
            m.face(m.r.choice(husk),right,peak,m.point(bristle+side*.009,.56,1))
    m.commit('03 · Foxtail ears')


def build(group, key):
    {'tsutsuji':azalea, 'susuki':silvergrass, 'michikusa':verge}[key](group)
