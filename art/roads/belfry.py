"""A four-post shōrō. Run inside a Blender collection. Metres, Z up, stairs to +Y.

The chōzuya uses the same timber, tile and metalworking tools below.
Set TOOLS_ONLY when loading those without constructing the bell tower.
"""
from contextlib import contextmanager
from math import cos, sin, tau, pi, sqrt
from random import Random

import bpy
from mathutils import Vector


X, Y, Z = (Vector(v) for v in [(1, 0, 0), (0, 1, 0), (0, 0, 1)])
SIGNS = (-1, 1)


class Workshop:
    def __init__(self, name, seed):
        self.name = name
        self.rng = Random(seed)
        self.wood = self.finish('Heartwood', '96381e')
        self.deep = self.finish('Vermilion in shadow', '55241b')
        self.red = self.finish('Vermilion', 'c54a26')
        self.umber = self.finish('Underside of eaves', '402526')
        self.ivory = self.finish('Chalk lime', 'fff1c9', emit=.085)
        self.brass = self.finish('Gilded edging', 'e6aa49', rough=.38, metal=.56)
        self.edge = self.finish('Rubbed bronze', 'a68a50', rough=.35, metal=.48)
        self.dark = self.finish('Oxidised iron', '252c30', rough=.54, metal=.34)
        self.jade = self.finish('Verdigris', '568477', metal=.37)
        self.cap = self.finish('Roof slates', '465364', rough=.43)
        self.ridge = self.finish('Glazed ridge', '657487', rough=.29)
        self.lip = self.finish('Dark tile', '25303f')
        self.glaze = self.finish('Glazed highlight', '8a99ab', rough=.34)
        self.lamp = self.finish('Washi paper', 'ffb65c', emit=3.3)
        self.fire = self.finish('Reflected light', 'ff8d3d', emit=.69)
        self.shadow = self.finish('Wet stone', '4e504d')
        self.stone = [self.finish('Andesite '+str(i), value, rough=.85)
                      for i, value in enumerate(('84837b','959087','87877d','a49d8f','797672'))]

    def finish(self, label, code, rough=.57, metal=.025, emit=0):
        def channel(v):
            return v / 12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
        tint = tuple(channel(c/255) for c in bytes.fromhex(code)) + (1.,)
        mat = bpy.data.materials.new(self.name + ' / ' + label)
        mat.diffuse_color = tint
        mat.roughness = rough
        mat.metallic = metal
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes['Principled BSDF'].inputs
        bsdf['Base Color'].default_value = tint
        bsdf['Roughness'].default_value = rough
        bsdf['Metallic'].default_value = metal
        if emit:
            mat['emit'] = emit
            bsdf['Emission Color'].default_value = tint
            bsdf['Emission Strength'].default_value = emit
        return mat

    @contextmanager
    def part(self, label):
        self.points, self.faces, self.attr, self.slots = {}, [], [], {}
        yield
        mesh = bpy.data.meshes.new(self.name + ' / ' + label)
        mesh.from_pydata(list(self.points), [], self.faces)
        for mat in self.slots:
            mesh.materials.append(mat)
        for f, (slot, smooth) in zip(mesh.polygons, self.attr):
            f.material_index, f.use_smooth = slot, smooth
        mesh.update()
        ob = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.collection.objects.link(ob)

    def face(self, mat, pts, outside, smooth=False):
        a, b, c = map(Vector, pts[:3])
        normal = (b-a).cross(c-a)
        if normal.length_squared < 1e-16:
            raise ValueError(('degenerate', pts))
        indices = [self.points.setdefault(tuple(p), len(self.points)) for p in pts]
        self.faces.append(indices if normal.dot(Vector(outside)) >= 0 else indices[::-1])
        self.attr.append((self.slots.setdefault(mat, len(self.slots)), smooth))

    def join(self, mat, a, b, origin, smooth=False, inward=False):
        for i in range(len(a)):
            outward = (Vector(a[i-1])+Vector(a[i]))*.5 - Vector(origin)
            self.face(mat, [a[i-1],a[i],b[i],b[i-1]], -outward if inward else outward, smooth)

    def block(self, mat, x, y, z, w, d, h, chamfer=0):
        c, a, b = chamfer, w/2, d/2
        xy = [(a,b), (-a,b), (-a,-b), (a,-b)]
        if c:
            xy = [(a-c,b),(-a+c,b),(-a,b-c),(-a,-b+c),
                  (-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c)]
        low, high = [[(x+u, y+v, z+s*h/2) for u,v in xy] for s in SIGNS]
        self.join(mat, low, high, (x,y,z-h/2))
        self.face(mat, low, -Z)
        self.face(mat, high, Z)

    @staticmethod
    def basis(axis):
        n = Vector(axis).normalized()
        u = (Z if abs(n.z)<.95 else Y).cross(n).normalized()
        return u, n.cross(u)

    def beam(self, mat, start, end, width, height):
        a, b = Vector(start), Vector(end)
        axis = b-a
        u, v = self.basis(axis)
        corners = [u*(width*i/2) + v*(height*j/2) for i,j in [(1,1),(-1,1),(-1,-1),(1,-1)]]
        low, high = [[p+q for q in corners] for p in (a,b)]
        self.join(mat, low, high, a)
        self.face(mat, low, -axis)
        self.face(mat, high, axis)

    def rod(self, mat, start, end, r, n=8, tip=None, caps=True, smooth=False):
        a, b = Vector(start), Vector(end)
        axis = b-a
        u, v = self.basis(axis)
        ring = [u*cos(tau*i/n)+v*sin(tau*i/n) for i in range(n)]
        low, high = [[p+q*d for q in ring] for p,d in [(a,r),(b,r if tip is None else tip)]]
        self.join(mat, low, high, a, smooth)
        if caps:
            self.face(mat, low, -axis)
            self.face(mat, high, axis)

    def pipe(self, mat, path, r, n=5, smooth=False, caps=True):
        """Tube with mitres on the tangent bisectors and a parallel-transported frame."""
        path = list(map(Vector, path))
        directions = [(b-a).normalized() for a,b in zip(path,path[1:])]
        radii = r if isinstance(r, (tuple,list)) else [r]*len(path)
        u, v = self.basis(directions[0])
        for j, p in enumerate(path):
            tangent = (directions[max(0,j-1)] + directions[min(j,len(path)-2)]).normalized()
            v = tangent.cross(u).normalized()
            u = v.cross(tangent)
            ring = [p+(u*cos(tau*i/n)+v*sin(tau*i/n))*radii[j] for i in range(n)]
            if j:
                self.join(mat, last, ring, path[j-1], smooth)
            elif caps:
                self.face(mat, ring, -tangent)
            last = ring
        if caps:
            self.face(mat, last, directions[-1])

    def spindle(self, centre, profile, n=12, smooth=False, top=True, base=True):
        """Turn the lower ring then blend upward through (z, radius, surface) stations."""
        x, y = centre
        rays = [(cos(i*tau/n),sin(i*tau/n)) for i in range(n)]
        for j,(h,r,mat) in enumerate(profile):
            ring = [(x+r*u,y+r*v,h) for u,v in rays]
            if not j:
                if base:
                    self.face(mat, ring, -Z)
            elif h == prev_h:
                for i in range(n):
                    self.face(mat, [last[i-1],last[i],ring[i],ring[i-1]], Z if prev_r>r else -Z)
            else:
                self.join(mat, last, ring, (x,y,prev_h), smooth, h < prev_h)
            last, prev_h, prev_r = ring, h, r
        if top:
            self.face(mat, last, Z)

    def light(self, x, y, z, scale, mount):
        """Freestanding hexagonal paper panels under a vented rain hood."""
        def turn(profile):
            self.spindle((x,y), [(z+h*scale, r*scale, mat) for h,r,mat in profile], 6)
        turn([(-.47,.024,self.brass),(-.40,.069,self.brass),(-.32,.051,self.edge),
              (-.27,.249,self.dark),(-.228,.258,self.brass),(-.207,.196,self.dark),
              (.196,.196,self.lamp),(.20,.265,self.edge),(.232,.29,self.dark),
              (.30,.166,self.jade),(.385,.07,self.jade),(.404,.078,self.brass),
              (.447,.029,self.brass)])
        self.rod(self.edge,(x,y,z+.421*scale),(x,y,mount),.018*scale,6)
        for i in range(6):
            u = x+.196*scale*cos(tau*i/6)
            v = y+.196*scale*sin(tau*i/6)
            self.rod(self.dark,(u,v,z-.23*scale),(u,v,z+.22*scale),.017*scale,4,caps=False)
        for h in [-.129,.129]:
            self.rod(self.edge,(x,y,z+h*scale),(x,y,z+(h+.019)*scale),.202*scale,6,caps=False)

    def roof(self, a, b, c, base, rise, kick, tile, density=5):
        """Slightly lifting hip corners and curved rolls laid up to the ridge.

        a,b are the half spans at the eave. The hipped faces narrow to ±c.
        Each slope uses a separate grid of tile rolls clipped to its two hips.
        """
        def span(k):
            return c+(a-c)*(1-k), b*(1-k)

        def height(x, k):
            # The lifted eave softens near the ridge, where only a subtle bow remains.
            return base + rise*(.26*k+.74*k*k) + kick*(x/a)**4 + .04*rise*k*(x/c)**2

        def at(side, s, u, k, lift=0):
            dx, dy = span(k)
            x,y = (s*dx,u*dy) if side else (u*dx,s*dy)
            return Vector((x,y,height(x,k)+lift))

        def circle(x, y, height, radius, surface, facing):
            p = Vector((x,y,height))
            self.rod(surface,p,p+facing*.043,radius,8)
            self.rod(self.glaze,p+facing*.041,p+facing*.047,radius*.55,6)

        size = min(a/3,b/2.6)
        for side in [False,True]:
            half = b if side else a
            count = round(2*half/tile)
            normal = X if side else Y
            for s in SIGNS:
                outward = normal*s
                profile = [2*i/10-1 for i in range(11)]
                for u,v in zip(profile,profile[1:]):
                    start, end = at(side,s,u,0), at(side,s,v,0)
                    # Double fascia with a narrow metal flashing over painted cedar.
                    for lo,hi,mat in [(-.19,-.135,self.deep),(-.135,-.087,self.wood),
                                      (-.087,-.06,self.ivory),(-.06,.006,self.lip)]:
                        self.face(mat,[start+Z*lo*size,end+Z*lo*size,end+Z*hi*size,start+Z*hi*size],outward)
                    for j in range(density):
                        h = j/density
                        p,q = at(side,s,u,h),at(side,s,v,h)
                        r,t = at(side,s,u,h+1/density),at(side,s,v,h+1/density)
                        quad = [p,q,r] if side and j==density-1 else [p,q,t,r]
                        self.face(self.cap,quad,Z,True)
                        self.face(self.umber,[pt-Z*.19*size for pt in quad],-Z)
                        if j:
                            self.face(self.ridge,[p,q,q+Z*.018*size,p+Z*.018*size],outward)
                for j in range(count):
                    t = ((j+.5)*2/count-1)*half
                    limit = 1-abs(t)/b if side else min(1,(a-abs(t))/(a-c))
                    def trace(k):
                        x,y = (s*span(k)[0],t) if side else (t,s*span(k)[1])
                        return Vector((x,y,height(x,k)))
                    # Half-cylinder tile rolls are open on their hidden lower side.
                    offsets = [(Y if side else X)*(tile*.266*cos(pi*i/3)) + Z*(tile*.264*sin(pi*i/3)-.006)
                               for i in range(4)]
                    segments = max(1, round(limit*density))
                    for k in range(segments+1):
                        u = k*limit/segments
                        p = trace(u)
                        if not k:
                            p += outward*.039
                            circle(p.x,p.y,p.z,tile*.282,self.ridge,outward)
                        row = [p+v for v in offsets]
                        if k:
                            for i in range(3):
                                self.face(self.ridge,[last[i],last[i+1],row[i+1],row[i]], Z,True)
                        last = row
                    if j%2 == 0:
                        eave = trace(0)-Z*(.223*size)
                        # At a hip the upturned outer corner can sit above the
                        # roofing further in. Tuck the tail beneath that local slope.
                        tail = eave - outward*(.78*size)
                        k = min((a-abs(tail.x))/(a-c),1-abs(tail.y)/b)
                        tail.z = height(tail.x, k)-.255*size
                        self.beam(self.red, eave, tail,.109*size,.114*size)
                        self.beam(self.ivory,eave-outward*.04,eave+outward*.012,.112*size,.117*size)

        for sx in SIGNS:
            for sy in SIGNS:
                edge = [at(False,sy,sx,i/density,.033) for i in range(density+1)]
                corner = edge[0]
                edge.insert(0, corner+Vector((sx*.056,sy*.045,.125*size)))
                self.pipe(self.ridge,edge,.117*size,9)
                self.pipe(self.lip,[p-Z*.103*size for p in edge[1:]],.158*size,6)
                self.rod(self.edge,corner,corner+Vector((0,0,.206*size)),.092*size,7,.022*size)

        # Tiled ridge ends flare into small raised scrolls.
        points = [at(False,1,(i-4)*.25,1,.095) for i in range(9)]
        for i in range(3):
            self.pipe([self.lip,self.ridge,self.cap][i],[p+Z*(i*.084*size) for p in points],
                      (.16-.025*i)*size,8)
        for sx in SIGNS:
            corner = points[0] if sx<0 else points[-1]
            horn = [corner+Vector((sx*x,0,y))*size for x,y in [(-.19,.15),(.012,.19),(.135,.278),(.175,.448)]]
            self.pipe(self.ridge,horn,[.158*size,.164*size,.107*size,.05*size],8)
            for s in SIGNS:
                p = corner + Vector((.021*sx,s*.126,.183))*size
                self.rod(self.lip,p,p+Y*s*.057*size,.117*size,10)
                self.rod(self.edge,p+Y*s*.05*size,p+Y*s*.064*size,.068*size,8)


class Belfry(Workshop):
    def __init__(self):
        super().__init__('Shōrō', 114)
        self.bell = self.finish('Cast copper', '528576', .51, .46)
        self.bell_lip = self.finish('Bell ribs', '739880', .44, .38)
        self.bell_dark = self.finish('Patinated recess', '325954', .63, .35)
        self.rope = self.finish('Hemp', 'c8a875', .86)
        self.log = self.finish('Cypress', '8e5836')
        self.new_cut = self.finish('End grain', 'b6874b')
        self.night = self.finish('Lacquered rail', '342628')

    def foundation(self):
        with self.part('01 • Coursed stone plinth'):
            self.block(self.shadow,0,0,.325,4.27,3.56,.65,.118)
            for j in range(2):
                z = .18+j*.286
                for s in SIGNS:
                    for i in range(5):
                        self.block(self.rng.choice(self.stone),.864*(i-2),s*1.68,z,.857,.286,.275,.022)
                    for i in range(4):
                        self.block(self.rng.choice(self.stone),s*2.06,.758*(i-1.5),z,.25,.742,.275,.021)
            self.block(self.shadow,0,0,.622,4.46,3.76,.114,.09)
            for i in range(7):
                self.block(self.rng.choice(self.stone),.65*(i-3),0,.721,.645,3.86,.129,.025)
            for j in range(4):
                z = .176*j+.154
                self.block(self.stone[0],0,2.686-.252*j,z/2,2.33,.24,z)
                self.block(self.stone[3],0,2.686-.252*j,z+.014,2.36,.269,.044,.018)
                for s in SIGNS:
                    self.block(self.stone[1],s*1.276,2.69-.251*j,z*.5+.05,.214,.253,z+.086,.016)

    def joinery(self):
        with self.part('02 • Splayed pillars & shoe collars'):
            for sx in SIGNS:
                for sy in SIGNS:
                    x, y = 1.59*sx,1.36*sy
                    self.spindle((x,y),[(.76,.315,self.shadow),(.86,.316,self.stone[2]),
                                       (.93,.29,self.stone[3]),(1.015,.245,self.stone[2])],12)
                    start = Vector((x,y,.973))
                    top = Vector((1.44*sx,1.215*sy,4.13))
                    self.rod(self.red,start,top,.195,12,.165,smooth=True)
                    for h, rad, size, mat in [(1.002,.204,.19,self.dark),(1.182,.209,.039,self.brass),
                                             (1.25,.195,.03,self.deep),(3.32,.181,.039,self.edge),
                                             (3.763,.184,.148,self.deep)]:
                        p = start.lerp(top,(h-.973)/3.157)
                        self.rod(mat,p,p+(top-start).normalized()*size,rad,12)
        with self.part('03 • Transoms & carved beam ends'):
            for axis in (X,Y):
                cross = Y if axis==X else X
                half, reach = (1.46,1.22) if axis==X else (1.22,1.46)
                for s in SIGNS:
                    pos = cross*reach*s
                    for h, length, width, height, mat in [
                        (3.544,half+.36,.167,.226,self.wood),
                        (3.624,half+.4,.183,.036,self.brass),
                        (3.932,half+.46,.26,.248,self.red),
                        (4.063,half+.52,.282,.064,self.deep),
                        (4.38,half+.63,.304,.216,self.wood)]:
                        centre = pos+Z*h
                        self.beam(mat,centre-axis*length,centre+axis*length,width,height)
                    # Alternating white muntins behind the painted lintel.
                    for j in range(-7,8):
                        centre = pos+axis*(j*half*.122)+Z*3.747
                        self.beam(self.ivory,centre-axis*.026,centre+axis*.026,.115,.245)
                    for t in SIGNS:
                        p = pos + axis*t*(half+.47) + Z*3.93
                        self.rod(self.dark,p,p+axis*t*.027,.096,8)
                        self.rod(self.brass,p+axis*t*.024,p+axis*t*.032,.062,6)
                        start = pos + axis*t*half + Z*3.31
                        self.beam(self.deep,start,start-axis*t*.49+Z*.239,.15,.085)
        with self.part('04 • Bracket clouds & ceiling lattice'):
            for sx in SIGNS:
                for sy in SIGNS:
                    for k, h in enumerate([4.118,4.343,4.582]):
                        x, y = sx*(1.46+k*.224),sy*(1.22+k*.194)
                        self.block(self.wood,x,y,h,.45,.39,.16,.063)
                        self.block(self.ivory,x,y,h+.065,.416,.363,.034,.029)
                        for i in range(2):
                            self.block(self.red,x,y,h+.125,.86 if i else .23,.23 if i else .84,.087)
                            for s in SIGNS:
                                u, v = x+s*.318*i,y+s*.297*(1-i)
                                self.block(self.wood,u,v,h+.17,.214,.186,.112)
                                self.block(self.edge,u,v,h+.225,.219,.183,.025)
                    self.beam(self.dark,(sx*1.276,sy*1.054,4.476),(sx*2.79,sy*2.44,4.896),.215,.231)
            for x in range(-7,8):
                self.block(self.log,x*.31,0,4.814,.074,3.93,.142)
            for y in range(-6,7):
                self.block(self.deep,0,y*.314,4.825,4.56,.067,.137)
            for s in SIGNS:
                self.block(self.red,0,s*1.961,4.753,4.85,.183,.187)
                self.block(self.red,s*2.213,0,4.753,.183,4.17,.187)
            self.block(self.umber,0,0,4.899,4.53,3.961,.084)
            self.block(self.deep,0,0,4.447,.31,3.56,.342)
            for s in SIGNS:
                self.block(self.dark,0,s*.211,4.458,.376,.086,.384)
                self.block(self.brass,0,s*.21,4.452,.386,.032,.388)

    def casting(self):
        with self.part('05 • Bonshō, lip & hollow crown'):
            # The shell turns back on itself at the crown to leave a hollow skirt.
            b, e, d = self.bell,self.bell_lip,self.bell_dark
            path = [(1.56,.718,d),(1.56,.883,self.edge),(1.628,.901,e),(1.712,.878,d),
                    (1.763,.833,e),(1.795,.833,e),(1.834,.802,b),(2.202,.76,b),
                    (2.56,.741,b),(3.28,.725,b),(3.386,.69,e),(3.483,.612,b),
                    (3.572,.436,b),(3.612,.233,e),(3.66,.153,d)]
            self.spindle((0,0),path,32,smooth=True,base=False)
            self.spindle((0,0),[(3.36,.544,self.dark),(2.93,.631,self.dark),(1.72,.683,d),(1.56,.718,d)],
                         24,smooth=True,top=False)
            for z,r,h in [(1.865,.816,.037),(1.956,.8,.032),(2.294,.789,.048),
                          (2.663,.753,.043),(2.748,.762,.039),(3.203,.749,.044),(3.28,.741,.023)]:
                self.rod(e,(0,0,z),(0,0,z+h),r,24,caps=False,smooth=True)
            for j in range(8):
                normal = Vector((cos(tau*j/8),sin(tau*j/8),0))
                self.pipe(e,[normal*r+Z*z for z,r in [(1.956,.78),(2.34,.755),(2.7,.735),(3.29,.72)]],.025,5,caps=False)
            for j in range(24):
                a = tau*(j+.5)/24
                normal = Vector((cos(a),sin(a),0))
                for k in range(3):
                    p = normal*(.721-.002*k) + Z*(2.858+.135*k)
                    self.rod(e,p,p+normal*.086,.055,6,.023)
            for normal in [X,-X,Y,-Y]:
                p = normal*.749 + Z*2.17
                self.rod(d,p,p+normal*.042,.211,14)
                self.rod(self.edge,p+normal*.039,p+normal*.055,.153,14)
                self.rod(e,p+normal*.052,p+normal*.09,.094,12,.068)
                for i in range(9):
                    petal = (normal.cross(Z)*cos(tau*i/9)+Z*sin(tau*i/9))*.174
                    self.rod(e,p+normal*.033+petal,p+normal*.056+petal,.025,5,.016)

        with self.part('06 • Crown loops and shackle'):
            for sx in SIGNS:
                self.pipe(self.bell_lip,[(sx*u,0,z) for u,z in [(.032,3.58),(.1,3.86),(.189,3.936),
                                       (.29,3.901),(.333,3.8),(.321,3.68),(.252,3.587)]],.069,8,True)
                self.pipe(self.dark,[(sx*.184,v,z) for v,z in [(-.097,4.28),(-.094,3.898),
                                     (0,3.84),(.094,3.898),(.097,4.28)]],.037,7)
            self.rod(self.edge,(-.266,0,4.206),(.266,0,4.206),.054,8)

    def striker(self):
        with self.part('07 • Cypress striker & hemp lashings'):
            h = 2.183
            self.rod(self.log,(.865,0,h-.018),(2.966,0,h+.014),.158,14,.183)
            self.rod(self.new_cut,(2.952,0,h+.014),(2.972,0,h+.014),.159,14)
            for x in [1.149,2.493]:
                z = h+(x-2)*.015
                for j in range(5):
                    a = x+j*.037-.085
                    self.rod(self.rope,(a,0,z),(a+.031,0,z),.192,12)
                for s in SIGNS:
                    self.pipe(self.rope,[(x,0,z-.17),(x,s*.179,z-.078),(x,s*.181,z+.045),
                              (x-.04,s*.268,3.44),(x-.064,s*.301,4.56)],.025,5)
                self.block(self.deep,x-.11,0,4.647,.225,1.282,.193)
            self.pipe(self.rope,[(2.859,0,h-.097),(2.873,0,1.92),(2.88,0,1.35),
                      (2.893,.093,1.22),(2.887,.105,1.109),(2.86,0,1.047),(2.84,-.103,1.121),
                      (2.856,-.099,1.23),(2.88,0,1.35)],.027)
            for x in [1.412,2.747,2.872]:
                self.rod(self.dark,(x,0,h),(x+.046,0,h),.185,12)

    def rail(self):
        with self.part('08 • Balustrades with onion finials'):
            for s in SIGNS:
                for y in [-1.648,1.648]:
                    for i in range(3):
                        x = s*(1.222+.426*i)
                        self.block(self.wood,x,y,1.097,.126,.129,.692,.017)
                        self.spindle((x,y),[(1.401,.083,self.night),(1.484,.092,self.brass),
                                      (1.518,.067,self.edge),(1.573,.085,self.edge),(1.657,.014,self.brass)],7)
                    for z in (1.019,1.234,1.41):
                        self.block(self.red if z<1.4 else self.night,1.648*s,y,z,.87,.093,.095)
                for y in [-1.23,-.825,-.413,0,.413,.825,1.23]:
                    self.block(self.red,s*2.071,y,1.109,.071,.073,.646)
                for z in (1.019,1.234,1.41):
                    self.block(self.red if z<1.4 else self.night,s*2.071,0,z,.092,3.26,.094)

    def build(self):
        self.foundation()
        self.joinery()
        self.casting()
        self.striker()
        self.rail()
        with self.part('09 • Pendant lanterns'):
            for sx in SIGNS:
                for sy in SIGNS:
                    self.light(2.12*sx,1.86*sy,3.75,1.103,4.748)
        with self.part('10 • Swept hip roof and ridge scrolls'):
            self.roof(3.034,2.692,1.21,5.036,1.728,.34,.251,5)


if not globals().get('TOOLS_ONLY'):
    Belfry().build()
