"""Honmoku Pier · K-26 straddle carrier, night shift.

Run in Blender with runpy.run_path. The model uses metres, Z up, +X forward.
The hoist suspends a 20-foot box clear of the two longitudinal chassis rails.
Keep the object groups editable without depending on modifiers or external files.
"""

from math import cos, pi, sin
from random import Random

import bpy
from mathutils import Vector

collection = bpy.context.collection
rng = Random(198626)


def paint(label, hex_rgb, rough=.49, metal=.19, emit=0):
    def linear(c):
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4

    mat = bpy.data.materials.new('K26 • ' + label)
    rgba = tuple(linear(c / 255) for c in bytes.fromhex(hex_rgb)) + (1,)
    mat.diffuse_color, mat.roughness, mat.metallic = rgba, rough, metal
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = rgba
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        mat['emit'] = float(emit)
        bsdf.inputs['Emission Color'].default_value = rgba
        bsdf.inputs['Emission Strength'].default_value = emit
    return mat


amber = paint('Ochre enamel', 'f8a020')
sun = paint('Faded ochre', 'ffc247')
oxide = paint('Red lead primer', 'ba501b')
rust = paint('Oxidised welds', '8e461f')
black = paint('Rubber', '191a21', .85, 0)
rubber = paint('Tyre walls', '282a33', .79, 0)
coal = paint('Graphite', '343843')
steel = paint('Blued steel', '4e515a', .46, .53)
wire = paint('Plaited steel', '8a8c88', .46, .44)
bright = paint('Piston rods', 'dad8c7', .23, .68)
ivory = paint('Ivory enamel', 'fff0ce')
ocean = paint('Pacific jade', '08858a')
depth = paint('Recessed panels', '10676f')
tide = paint('Salt faded blue', '23a6a6')
red = paint('Signal vermilion', 'ed462a')
red_light = paint('Stop lamps', 'ff2b0c', emit=3.1)
orange_light = paint('Warning beacon', 'ff820f', emit=4.2)
light = paint('Work lights', 'ffe4ae', emit=4.3)
strip = paint('Safety reflectors', 'ffd787', emit=.73)
glass = paint('Smoked windows', '234b5e', .19, .34, .29)
sky = paint('Glazing highlight', '467789', .22, .34, .36)
warm = paint('Cab interior', 'e09b57', .36, .1, .54)


# Keep contiguous rings welded. Separate hard-edged pieces share one mesh
# within each subassembly so that the cab, running gear and hoist can move.
class Part:
    def __init__(self, name):
        self.name = name
        self.vertices, self.faces, self.slots, self.materials = [], [], [], []

    def add(self, points):
        first = len(self.vertices)
        self.vertices.extend(tuple(p) for p in points)
        return list(range(first, len(self.vertices)))

    def face(self, mat, indices):
        if mat not in self.materials:
            self.materials.append(mat)
        self.faces.append(indices)
        self.slots.append(self.materials.index(mat))

    def join(self, mat, a, b):
        for i in range(len(a)):
            self.face(mat, [a[i - 1], a[i], b[i], b[i - 1]])

    def finish(self):
        mesh = bpy.data.meshes.new('K26 / ' + self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        for mat in self.materials:
            mesh.materials.append(mat)
        mesh.polygons.foreach_set('material_index', self.slots)
        mesh.update()
        obj = bpy.data.objects.new(mesh.name, mesh)
        collection.objects.link(obj)


def plane(mat, pts, outward):
    points = [Vector(v) for v in dict.fromkeys(pts)]
    normal = (points[1] - points[0]).cross(points[-1] - points[0])
    g.face(mat, g.add(points if normal.dot(Vector(outward)) > 0 else reversed(points)))


def prism(mat, base, start, end):
    """Sweep a CCW cross section along its normal."""
    a, b = [g.add(Vector(v) + Vector(offset) for v in base) for offset in (start, end)]
    g.face(mat, a[::-1])
    g.face(mat, b)
    g.join(mat, a, b)


def section(w, d, r):
    w, d = .5 * w, .5 * d
    if not r:
        return [(-w, -d), (w, -d), (w, d), (-w, d)]
    return [(-w+r, -d), (w-r, -d), (w, -d+r), (w, d-r),
            (w-r, d), (-w+r, d), (-w, d-r), (-w, -d+r)]


def box(mat, x, y, z, dx, dy, dz, bevel=0):
    prism(mat, [(u, v, 0) for u, v in section(dx, dy, bevel)],
          (x, y, z-dz/2), (x, y, z+dz/2))


def axes(a, b):
    n = (Vector(b)-Vector(a)).normalized()
    u = n.cross(Vector((0, 0, 1)) if abs(n.z) < .9 else Vector((0, 1, 0))).normalized()
    return u, n.cross(u)


def beam(mat, a, b, w, d=None):
    u, v = axes(a, b)
    prism(mat, [u * x + v * y for x, y in section(w, w if d is None else d, 0)], a, b)


def tube(mat, a, b, radius, segments=6):
    u, v = axes(a, b)
    angles = [2*pi*i/segments for i in range(segments)]
    prism(mat, [(u*cos(t) + v*sin(t))*radius for t in angles], a, b)


def pipe(mat, points, radius=.028, segments=6):
    rings = []
    for i, p in enumerate(points):
        a, b = points[max(0, i-1)], points[min(len(points)-1, i+1)]
        # Keep the same reference axis through each elbow.
        tangent = (Vector(b) - Vector(a)).normalized()
        if i == 0:
            u, _ = axes(a, b)
        v = tangent.cross(u).normalized()
        u = v.cross(tangent)
        rings.append(g.add(Vector(p) + (u*cos(t*2*pi/segments) + v*sin(t*2*pi/segments))*radius
                           for t in range(segments)))
    for left, right in zip(rings, rings[1:]):
        g.join(mat, left, right)
    g.face(mat, rings[0][::-1])
    g.face(mat, rings[-1])


def stripes(x, y, z, width, height, sign, count, front=False):
    """Black chevrons on a yellow panel, clipped at the two borders."""
    pitch = width / count
    shift = .8 * pitch
    for i in range(-1, count):
        lo, hi = i*pitch, (i+.5)*pitch
        uv = [(max(lo, 0), 0), (max(hi, 0), 0), (min(hi+shift, width), height), (min(lo+shift, width), height)]
        if i == -1:
            uv = [(0, .5/.8*height), (uv[2][0], height), (0, height)]
        elif i == count-1:
            uv.insert(2, (width, .5/.8*height))
        if front:
            plane(black, [(x, y+u-width/2, z+v-height/2) for u, v in uv], (sign, 0, 0))
        else:
            plane(black, [(x+u-width/2, y, z+v-height/2) for u, v in uv], (0, sign, 0))


def wheel(x, side):
    # Turn a radial tyre profile about the stub axle. Use a flat segment at
    # the contact patch, recessed bead, rolled rim and projecting hub.
    n = 16
    z = .77*cos(pi/n)
    rings = []
    for offset, radius, mat in [(-.28, .37, steel), (-.28, .63, rubber),
                                (-.22, .745, rubber), (-.16, .77, black),
                                (.16, .77, black), (.22, .745, black), (.28, .63, rubber),
                                (.285, .45, rubber), (.302, .42, ivory), (.305, .365, amber),
                                (.252, .32, oxide), (.252, .19, amber), (.352, .16, steel)]:
        ring = g.add((x+radius*cos(t), side*(1.992+offset), z-side*radius*sin(t))
                     for t in [pi*(2*i+1)/n for i in range(n)])
        if rings:
            g.join(mat, rings[-1], ring)
        rings.append(ring)
    g.face(steel, rings[0][::-1])
    g.face(amber, rings[-1])
    for i in range(6):
        a = pi*i/3
        box(bright, x+.25*cos(a), side*2.264, z+.25*sin(a), .057, .063, .057)
    # Pivot yokes at the inside of each wheel.
    box(coal, x, side*1.633, 1.06, .4, .18, .98, .04)
    tube(steel, (x, side*1.6, z), (x, side*1.77, z), .26, 8)
    box(steel, x, side*1.84, 1.575, .62, .54, .13)


def chassis(side):
    s = side
    for x in (-3.97, -1.49, 1.49, 3.97):
        wheel(x, s)
    box(oxide, 0, s*1.988, 1.645, 9.78, .796, .1, .049)
    box(amber, 0, s*1.988, 1.936, 9.74, .747, .5, .055)
    box(sun, 0, s*1.988, 2.202, 9.82, .8, .054, .06)
    for x in (-3.96, -1.48, 1.48, 3.96):
        box(steel, x, s*2.375, 1.932, .805, .048, .365)
        box(black, x, s*2.41, 1.952, .6, .06, .196)
        box(strip, x, s*2.446, 1.952, .42, .039, .08)
    stripes(.0, s*2.365, 1.943, 1.91, .463, s, 5)
    for i in (-1, 1):
        box(coal, i*4.868, s*1.988, 1.776, .16, .81, .27, .03)
        box(steel, i*4.88, s*1.988, 2.048, .133, .68, .24)
        for j in (-1, 1):
            y = s*1.988 + j*.153
            tube(light if i > 0 else red_light, (i*4.94, y, 2.048), (i*4.97, y, 2.048), .092, 10)
        # Splayed knees tie the rail and leg together in the travel direction.
        box(oxide, i*3.691, s*1.988, 2.278, 1.31, .73, .103)
        beam(amber, (i*2.03, s*1.988, 2.215), (i*3.675, s*1.988, 4.663), .329, .36)
        beam(sun, (i*2.12, s*2.17, 2.228), (i*3.8, s*2.17, 4.68), .057)
        # Fabricated box section with a stepped sliding guide.
        x = i*3.724
        box(amber, x, s*1.988, 5.919, .697, .587, 7.31, .052)
        box(sun, i*3.399, s*1.988, 5.923, .074, .607, 7.251)
        box(rust, i*4.046, s*1.988, 5.962, .068, .621, 7.357)
        for z in (3.18, 8.855):
            box(oxide, x, s*1.988, z, .77, .66, .124)
        box(sun, x, s*2.286, 5.043, .571, .034, 1.212)
        for j in range(3):
            z = 4.642+.4*j
            plane(black, [(x+u, s*2.308, z+v) for u, v in
                          [(-.28, -.191), (.28, -.002), (.28, .194), (-.28, .005)]], (0,s,0))
        # Reinforcing web flares into the header.
        prism(amber, [(i*u, 0, z) for u,z in
                      ([(3.57,7.397), (2.08,9.495), (3.57,9.495)] if i>0 else
                       [(3.57,9.495), (2.08,9.495), (3.57,7.397)])],
              (0,s*1.988-.088,0), (0,s*1.988+.088,0))
        beam(sun, (i*3.49,s*1.988,7.412), (i*2.011,s*1.988,9.53), .421, .127)
        # Top-down streaks where the paint has worn around welds.
        for k in range(10):
            u = x+rng.uniform(-.26,.26)
            z = rng.choice([8.79, 6.08, 2.93])+rng.uniform(-.19,0)
            width = rng.uniform(.008,.033)
            plane(oxide, [(u,s*2.286,z),(u+width,s*2.286,z+.022),
                          (u+width/2,s*2.286,z-rng.uniform(.09,.34))], (0,s,0))
        # Polished rods, fixed cylinders and an elbow pipe below each header.
        tube(coal, (i*4.18,s*1.988,2.32), (i*4.18,s*1.988,4.65), .11, 8)
        tube(bright, (i*4.18,s*1.988,4.65), (i*4.18,s*1.988,7.43), .065, 8)
        for z in (2.49, 4.57, 7.413):
            box(steel, i*4.195,s*1.988,z,.342,.32,.156)
        pipe(coal, [(x-i*.09,s*2.301,2.31), (x-i*.09,s*2.308,3.55), (x+i*.215,s*2.339,3.91),
                    (x+i*.215,s*2.339,8.94), (x-i*.345,s*2.302,9.45)], .041)


# On the door end hinge plates, handles and lock rods are actual hardware.
# The brand on the long wall is cut at the folds and follows the corrugation.
floor = 2.713
roof = floor + 2.591


def cargo():
    mid = (floor+roof)/2
    box(depth, 0, 0, mid, 5.97, 2.302, roof-floor-.045)
    for end in (-1, 1):
        for side in (-1, 1):
            x, y = end*2.948, side*1.133
            box(ocean, x, y, mid, .147, .164, 2.58)
            for z in (floor+.074, roof-.074):
                box(tide, x, y, z, .162, .172, .148, .012)
                box(black, x, side*1.222, z, .061, .015, .055)
        for z in (floor+.074, roof-.074):
            box(ocean, end*2.962, 0, z, .119, 2.16, .148)
        for side in (-1, 1):
            y = side*.526
            box(ocean, end*2.992, y, mid, .049, 1.04, 2.268)
            for i in range(5):
                z = mid + (i-2)*.428
                box(depth, end*3.023, y, z, .023, .86,.206)
            for offset in (-.291,.291):
                u = y+offset
                tube(bright,(end*3.081,u,floor+.097),(end*3.081,u,roof-.097),.026)
                for z in (floor+.231,floor+.778,roof-.232):
                    box(wire, end*3.053,u,z,.113,.078,.082)
                box(ivory, end*3.112,u-side*.113,floor+.839,.04,.28,.05)
            for dz in (-.94,-.34,.34,.94):
                box(wire, end*3.056,side*.986,mid+dz,.086,.24,.094)
            box(ivory, end*3.038,y,mid+(.828 if side>0 else .386),.021,.28,.194)

    # Build the ribbons of a corrugated panel and draw the chequered livery
    # one clipped trapezoid at a time, without a texture or fonts.
    folds = []
    pitch = 5.752/20
    for i in range(20):
        for f, y in ((0,1.167),(.39,1.167),(.5,1.211),(.89,1.211)):
            folds.append((-2.876+(i+f)*pitch, y))
    folds.append((2.876,1.167))
    for side in (-1,1):
        def ribbon(mat, x0, x1, a, b, c, d, height=.005):
            for (u,l),(v,r) in zip(folds, folds[1:]):
                start, stop = max(x0,u), min(x1,v)
                if stop-start < .0001:
                    continue
                def spot(x,z0,z1):
                    return (side*x, side*(l+height+(r-l)*(x-u)/(v-u)), mid+z0+(z1-z0)*(x-x0)/(x1-x0))
                plane(mat,[spot(start,a,b), spot(stop,a,b), spot(stop,c,d), spot(start,c,d)], (0,side,0))

        for z in (floor+.061,roof-.061):
            box(ocean, 0, side*1.172,z,5.76,.096,.122)
        for (u,l),(v,r) in zip(folds, folds[1:]):
            mat = ocean if l==r==1.211 else depth if l==r else tide if l<r else ocean
            plane(mat,[(side*u,side*l,mid-1.188),(side*v,side*r,mid-1.188),
                       (side*v,side*r,mid+1.188),(side*u,side*l,mid+1.188)],(0,side,0))
        ribbon(amber, -2.876,2.876,.897,.897,1.097,1.097)
        ribbon(ivory, -2.876,2.876,.761,.761,.816,.816)
        # Viewed from +Y the line runs from +X to -X.
        for i in range(-4,4):
            a, b = pi*i/8, pi*(i+1)/8
            ribbon(red,1.835+.526*sin(a),1.835+.526*sin(b),-.054,-.054,.015+.55*cos(b),.015+.55*cos(a))
        for i in range(3):
            h = -.588+i*.172
            for j in range(3):
                u = 1.045+.515*j
                rise = .138*(-1 if j==1 else 1)
                v = h+(.138 if j==1 else 0)
                ribbon(ivory,u,u+.515,v,v+rise,v+rise+.098,v+.098,.009)
        # Stencil the four letters with thick strokes.
        def stroke(u,v,a=-.51,b=-.51,c=.535,d=.535):
            ribbon(ivory, .867-v, .867-u, b,a,d,c)
        for u in (0,.662,1.977,2.884,3.254):
            stroke(u,u+.208)
        stroke(.199,.671,.243,-.51,.535,-.219)
        # Split the A around the counter and overlap its crossbar only at its ends.
        stroke(.97,1.212,-.51,-.51,-.51,.14)
        stroke(1.212,1.36,-.51,-.09,.14,.535)
        stroke(1.36,1.441,-.09,.169,.535,.535)
        stroke(1.441,1.523,.169,-.09,.535,.535)
        stroke(1.523,1.671,-.09,-.51,.535,.14)
        stroke(1.671,1.913,-.51,-.51,.14,-.51)
        stroke(1.301,1.58,-.274,-.274,-.09,-.09)
        stroke(2.185,2.53,.13,-.319,.535,.045)
        stroke(2.53,2.884,-.319,.13,.045,.535)
        for i in range(9):
            x = -2.67+i*.077
            ribbon(ivory,x,x+.051,-.99,-.99,-.92,-.92)
        for i in range(14):
            x = rng.uniform(-2.8,2.8)
            ribbon(rust,x,x+.027,.581,.705,.729,.729)


def hoist():
    for s in (-1,1):
        box(amber,0,s*1.118,roof+.204,6.183,.23,.276)
        stripes(0,s*1.24,roof+.204,5.95,.252,s,16)
        box(oxide,0,s*1.118,roof+.07,6.222,.291,.055)
        for k in (-1,1):
            x,y = s*2.876,k*1.08
            box(steel,s*2.93,k*1.129,roof+.157,.314,.291,.313)
            box(red,s*2.919,k*1.291,roof+.157,.201,.06,.166)
            # Side-view sheaves and twin falls over each end of the spreader.
            for z in (roof+.507,9.184):
                tube(coal,(x,y-.12,z),(x,y+.12,z),.216,12)
                tube(amber,(x,y-.152,z),(x,y+.152,z),.147,10)
                tube(wire,(x,y-.169,z),(x,y+.169,z),.056)
            for u in (-.202,.202):
                tube(wire,(x+u,y,roof+.507),(x+u,y,9.184),.037)
            tube(steel,(s*2.468,y,roof+.313),(s*1.368,y,9.46),.03)
            beam(amber, (s*2.947,y,roof+.227),(s*1.973,-y,roof+.227),.12)
        box(amber,s*2.874,0,roof+.307,.34,2.17,.326)
        box(coal,s*2.885,0,9.394,.367,3.788,.269)
        beam(steel,(s*2.873,0,roof+.483),(0,0,roof+.483),.251)
    box(oxide,0,0,roof+.4,1.868,.86,.47,.043)
    for i in range(9):
        box(black,0,(i-4)*.081,roof+.642,1.42,.041,.023)
    pipe(coal,[(.2,0,roof+.661),(.315,.521,7.1),(.08,.605,7.845),(-.366,.458,8.55),(-.4,0,9.7)],.074)


def frame():
    for s in (-1,1):
        x,y=s*3.735, s*1.97
        box(amber,x,0,9.8,.73,4.467,.806,.06)
        box(sun,x,0,10.213,.772,4.507,.074)
        box(oxide,x,0,9.38,.79,4.507,.085)
        stripes(s*4.107,0,9.82,3.203,.731,s,6,True)
        for k in (-1,1):
            beam(amber,(x,k*1.88,8.04),(x,k*.62,9.54),.271,.264)
            box(coal,s*4.1,k*1.881,9.79,.23,.417,.377)
            tube(light,(s*4.209,k*1.881,9.79),(s*4.236,k*1.881,9.79),.152,12)
        box(amber,0,y,9.785,7.012,.631,.726)
        box(oxide,0,y,9.422,6.858,.732,.095)
        box(sun,0,y,10.173,6.845,.739,.079)
        for x in (-2.03,2.03):
            box(steel,x,y,9.302,.525,.32,.214)
            box(light,x,y,9.18,.438,.248,.05)
        # Fleet number with black seven-segment markings.
        for x, mask in ((.229,91),(-.229,125)):
            for i, (dx,dz) in enumerate(((0,1),(-1,.5),(-1,-.5),(0,-1),(1,-.5),(1,.5),(0,0))):
                if mask & (1 << i):
                    box(black,s*(x+dx*.139),s*2.291,9.79+.241*dz,.06 if dx else .25,.014,.222 if dx else .059)
        for k in (-1,1):
            box(coal,k*2.204,s*2.318,9.873,.522,.113,.249)
            box(strip,k*2.204,s*2.388,9.873,.383,.05,.126)
    box(coal,0,0,10.189,8.766,4.732,.144)
    for s in (-1,1):
        box(amber,0,s*2.384,10.194,8.86,.061,.173)
        box(steel,s*2.471,0,9.823,1.303,3.504,.636)


def access():
    # Walkway around the power pack and caged ascent on the quay side.
    for s in (-1,1):
        def rail(x):
            return (x,s*2.321,11.231)
        for x in (-4.286,-3.511,-2.488,-.945,.598,2.14,3.215):
            tube(sun,(x,s*2.321,10.237),rail(x),.034)
        runs = [(-4.286,-3.511),(-2.488,3.215)] if s>0 else [(-4.286,3.215)]
        for x0,x1 in runs:
            for z in (10.724,11.231):
                tube(amber,(x0,s*2.321,z),(x1,s*2.321,z),.031)
    for y in (-2.302,0,2.302):
        tube(amber,(-4.27,y,10.24),(-4.27,y,11.23),.037)
    for z in (10.724,11.231):
        tube(sun,(-4.27,-2.32,z),(-4.27,2.32,z),.034)
    x = -2.98
    # The upper stringers kick out over the edge of the header beam,
    # ending at the opening in the catwalk rail. Treads go around the knee.
    def offset(z):
        return 2.302 + min(1,max(0,(z-7.38)/.91))*.174
    for u in (-.272,.272):
        path = [(x+u,offset(z),z) for z in (3.324,7.38,8.29,11.19)]
        pipe(ivory, path, .038)
        for z in (3.475,9.79):
            box(wire,x+u,offset(z)-.128,z,.058,.299,.069)
    for i in range(24):
        z = 3.37+.298*i
        box(wire,x,offset(z),z,.529,.064,.047)
    for i in range(4):
        box(steel,-2.622,2.331,2.427+i*.256,.684,.37,.067)
    for u in (-2.947,-2.297):
        box(coal,u,2.252,2.68,.064,.125,1.064)
        box(coal,u,2.347,1.033,.061,.064,1.21)
    for i in range(4):
        box(wire,-2.622,2.347,.461+i*.31,.72,.205,.069)
    box(steel,x,2.32,3.331,.85,.433,.07)
    for i in range(5):
        z = 4.37 + i*.728
        pts = [(x+.402*cos(t*pi/8),2.239+.286*sin(t*pi/8),z) for t in range(9)]
        pipe(amber,pts,.027,5)
        for u in (-.4,.4):
            box(amber,x+u,2.296,z,.038,.153,.046)
    for j in range(1,6):
        u,v = x+.402*cos(j*pi/6),2.239+.286*sin(j*pi/6)
        box(amber,u,v,5.827,.038,.038,2.96)


def power_pack():
    box(oxide,-1.498,0,10.351,4.764,3.374,.176,.11)
    box(amber,-1.542,0,10.846,4.586,3.176,.903,.096)
    box(sun,-1.542,0,11.334,4.677,3.269,.083,.054)
    for side in (-1,1):
        for x in (-2.929,-1.59,-.251):
            box(coal,x,side*1.601,10.867,1.18,.051,.621)
            for i in range(5):
                box(steel,x,side*1.634,10.62+i*.12,1.09,.044,.037)
        for x in (-2.554,-.66):
            tube(steel,(x,side*.716,11.35),(x,side*.716,11.475),.582,16)
            tube(coal,(x,side*.716,11.473),(x,side*.716,11.505),.521,16)
            for j in range(-2,3):
                box(wire,x,side*.716+j*.165,11.516,.96-.019*j*j,.036,.028)
    pipe(coal,[(-3.711,-.768,11.181),(-3.711,-.768,11.814),(-3.93,-.768,11.987)],.122,10)
    tube(steel,(-3.711,-.768,11.417),(-3.711,-.768,11.73),.166,10)
    tube(black,(-4.021,.612,10.244),(-4.021,.612,11.466),.079,8)
    tube(red_light,(-4.021,.612,11.466),(-4.021,.612,11.623),.094,8)


def cab():
    # A cantilevered cab sits over a wall of the machine to keep the entire
    # twistlock line visible. Wraparound windscreens slope away at the foot.
    box(steel,3.754,1.32,10.238,2.418,2.211,.174,.125)
    for y in (.401,2.224):
        beam(amber,(4.109,y,9.47),(4.861,y,10.209),.154,.16)
    box(amber,3.854,1.351,10.503,2.047,1.937,.445,.117)
    box(coal,3.855,1.351,10.654,2.078,1.955,.104,.077)
    box(glass,3.876,1.351,11.181,1.989,1.888,1.089,.113)
    for s in (-1,1):
        for k in (-1,1):
            box(amber,3.875+s*.953,1.35+k*.906,11.174,.179,.177,1.07,.038)
        y = 1.35+s*.966
        x = 3.876+s*1.019
        box(steel,3.708,y,11.174,.065,.085,1.059)
        box(sky,4.243,y,11.513,.963,.031,.257)
        box(warm,3.37,y,11.23,.492,.03,.858)
        box(coal,3.36,y+s*.029,11.198,.521,.037,.056)
        box(ivory,3.596,y,10.415,.296,.047,.05)
        box(steel,x,1.35,11.174,.044,.061,1.046)
        box(sky,x,1.35,11.557,.035,1.66,.15)
        box(coal,x,1.35,10.412,.061,1.511,.142)
        for k in (-1,1):
            box(light,x+s*.059,1.35+k*.566,10.413,.086,.301,.107)
    beam(black,(4.928,.569,10.699),(4.928,1.17,11.283),.031)
    beam(black,(4.928,.997,11.401),(4.928,1.308,11.13),.029)
    box(oxide,3.879,1.352,11.735,2.223,2.091,.103,.084)
    box(ivory,3.869,1.352,11.81,2.255,2.123,.104,.108)
    box(coal,4.207,1.37,11.881,.286,.286,.07)
    tube(orange_light,(4.207,1.37,11.9),(4.207,1.37,12.127),.116,10)
    box(steel,4.598,2.411,11.527,.049,.276,.041)
    box(black,4.598,2.533,11.435,.137,.067,.299,.015)


for side, name in ((1,'Quayside'),(-1,'Inboard')):
    g = Part(name + ' undercarriage')
    chassis(side)
    g.finish()
for build, label in [(cargo,'Nami 20ft box'),(hoist,'Twistlock spreader and falls'),
                     (frame,'Header girders'),(access,'Access and catwalks'),
                     (power_pack,'Power pack'),(cab,'Operator cab')]:
    g = Part(label)
    build()
    g.finish()
