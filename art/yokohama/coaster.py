"""Shiokaze Maru, an original coastal freighter for the Honmoku waterfront.

Run in Blender with runpy.run_path in the destination collection. Metres.
Bow +X, shore +Y, water Z=0. Each assembly is its own editable mesh.
"""

from contextlib import contextmanager
from math import cos, pi, sin, tau

import bpy
from mathutils import Vector


def paint(label, hex_code, roughness=.49, metal=.12, emission=0):
    def linear(v):
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4

    material = bpy.data.materials.new("Shiokaze • " + label)
    colour = tuple(linear(v / 255) for v in bytes.fromhex(hex_code)) + (1.,)
    material.diffuse_color = colour
    material.metallic = metal
    material.roughness = roughness
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = colour
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    if emission:
        material["emit"] = emission
        shader.inputs["Emission Color"].default_value = colour
        shader.inputs["Emission Strength"].default_value = emission
    return material


blue = paint("Indigo topsides", "155681", .42)
sea = paint("Marine enamel", "196DA3", .39)
shadow = paint("Boot top", "162E42")
bottom = paint("Antifouling paint", "AE3721", .68)
red = paint("Signal vermilion", "DF4A28")
orange = paint("Safety orange", "FF6822")
cream = paint("Ivory", "FFE6BB", .38)
white = paint("Warm white", "FFF7E4", .39)
grey = paint("Salt stained steel", "A7A59A")
iron = paint("Iron", "5D5A58", .5, .56)
black = paint("Tar", "171C27", .58)
green = paint("Deck", "436862", .73)
chine = paint("Weathered coaming", "635346")
brass = paint("Brass", "B88743", .34, .51)
buff = paint("Buff", "FABB52", .42)
gold = paint("Yellow ochre", "C27629", .52)
port = paint("Freight red", "AB412E", .72)
teal = paint("Freight teal", "327F83", .6)
glass = paint("Unlit glass", "182D3F", .18, .52)
lit = paint("Cabin filament", "FFAF62", emission=2.25)
low = paint("Drawing blinds", "F08848", emission=.68)
strip = paint("Fluorescent white", "C9EFFF", emission=1.65)
flood = paint("Deck floods", "FFD89A", emission=4.6)
signal = paint("Mast beacon", "FF361A", emission=4.8)
jade = paint("Starboard light", "54FFD3", emission=3.6)
Z = Vector((0, 0, 1))
Y = Vector((0, 1, 0))
X = Vector((1, 0, 0))


@contextmanager
def assembly(label):
    global vertices, faces, attributes
    vertices, faces, attributes = {}, [], []
    yield
    part = bpy.data.meshes.new("Shiokaze • " + label)
    part.from_pydata(list(vertices), [], faces)
    slots = {}
    for polygon, (material, smooth) in zip(part.polygons, attributes):
        if material not in slots:
            slots[material] = len(slots)
            part.materials.append(material)
        polygon.material_index = slots[material]
        polygon.use_smooth = smooth
    part.update()
    bpy.context.collection.objects.link(bpy.data.objects.new(part.name, part))


def panel(colour, points, outward, smooth=False):
    a, b, c = map(Vector, points[:3])
    normal = (b - a).cross(c - a)
    assert normal.length_squared > 1e-15, points
    indices = [vertices.setdefault(tuple(p), len(vertices)) for p in points]
    faces.append(indices if normal.dot(Vector(outward)) >= 0 else indices[::-1])
    attributes.append((colour, smooth))


def ring(center, axis, radius, n):
    normal = Vector(axis).normalized()
    u = (Z if abs(normal.z) < .92 else Y).cross(normal).normalized() * radius
    v = normal.cross(u)
    return [Vector(center) + u * cos(tau * i / n) + v * sin(tau * i / n) for i in range(n)]


def rod(colour, start, end, r, n=5, tip=None, closed=True):
    axis = Vector(end) - Vector(start)
    a, b = ring(start, axis, r, n), ring(end, axis, r if tip is None else tip, n)
    for i in range(n):
        panel(colour, (a[i-1], a[i], b[i], b[i-1]), a[i] - Vector(start), n > 5)
    if closed:
        panel(colour, a, -axis)
        panel(colour, b, axis)


def pipe(colour, points, r=.036, n=4):
    for start, end in zip(points, points[1:]):
        rod(colour, start, end, r, n, closed=False)


def box(colour, cx, cy, cz, length, width, height, cut=0, lean=0):
    """Deck-aligned casing. Truncate corners and allow a raked upper sill."""
    a, b = length/2, width/2
    offsets = [(a, b), (-a, b), (-a, -b), (a, -b)]
    if cut:
        offsets = [(a-cut, b), (-a+cut, b), (-a, b-cut), (-a, -b+cut),
                   (-a+cut, -b), (a-cut, -b), (a, -b+cut), (a, b-cut)]
    lo = [(cx+x, cy+y, cz-height/2) for x, y in offsets]
    hi = [(cx+x+lean, cy+y, cz+height/2) for x, y in offsets]
    for i, (x, y) in enumerate(offsets):
        panel(colour, (lo[i-1], lo[i], hi[i], hi[i-1]), (x, y, 0))
    panel(colour, lo, -Z)
    panel(colour, hi, Z)


def disc(colour, pos, axis, radius, n=10):
    panel(colour, ring(pos, axis, radius, n), axis)


def rail(points, height=.98, stanchion=cream, handrail=cream):
    for p in points:
        rod(stanchion, p, Vector(p) + Z * height, .044, 4, closed=False)
    for h in [.47, 1]:
        pipe(handrail, [Vector(p) + Z * (h * height) for p in points], .045 if h == 1 else .03)


# Frame stations along the length. The long overhung counter and strongly
# flared forepeak taper to a much finer waterline than the weather deck.
# Deck X, deck half-beam, deck height, waterline half-beam, rake at waterline.
frames = [
    (-41.92, 1.25, 5.34, .85, 2.75), (-41.6, 2.8, 5.29, 1.58, 2.65),
    (-40.72, 4.45, 5.19, 2.82, 2.39), (-39.28, 5.61, 5.07, 4.08, 1.86),
    (-37, 6.36, 4.88, 5.35, 1.02), (-34, 6.8, 4.71, 6.19, .57),
    (-30, 6.96, 4.65, 6.73, .27), (-25, 7, 4.65, 7, 0),
    (-18, 7, 4.65, 7, 0), (-10, 7, 4.65, 7, 0), (0, 7, 4.65, 7, 0),
    (10, 7, 4.65, 7, 0), (18, 7, 4.65, 6.96, -.06), (22, 6.93, 4.71, 6.76, -.25),
    (26, 6.77, 4.93, 6.28, -.62), (29, 6.49, 5.31, 5.53, -.93),
    (32, 6.04, 5.85, 4.41, -1.24), (35, 5.23, 6.42, 3.12, -1.66),
    (37.5, 4.11, 6.94, 1.96, -1.95), (39, 3.13, 7.24, 1.24, -2.21),
    (40.5, 1.84, 7.51, .53, -2.43), (41.64, .48, 7.69, .105, -2.63),
    (41.95, .051, 7.75, .042, -2.71),
]


def station(x):
    for a, b in zip(frames, frames[1:]):
        if a[0] <= x <= b[0]:
            t = (x-a[0]) / (b[0]-a[0])
            return tuple(u + (v-u) * t for u, v in zip(a, b))
    raise ValueError(x)


def skin(x, s, z, off=0):
    _, beam, deck, water, rake = station(x)
    t = max(0, min(z / deck, 1))
    return x + rake * (1-t), s * (water + (beam-water) * t + off), z


def mid(x, s, dz=0):
    return skin(x, s, station(x)[2]+dz)


def plating(x, s):
    deck = station(x)[2]
    return [skin(x, s, h) for h in (-2.7, .54, .86, 1.11, deck-1.06, deck-.49, deck-.28, deck-.09, deck)]


with assembly("01 • Flared sheer and red oxide boot stripe"):
    shell = [bottom, red, shadow, blue, sea, white, blue, iron]
    for f, g in zip(frames, frames[1:]):
        x, xx = f[0], g[0]
        for s in [-1, 1]:
            a, b = plating(x, s), plating(xx, s)
            for i, paint_code in enumerate(shell):
                # Triangulate the twist between frames explicitly.
                panel(paint_code, (a[i], b[i], b[i+1]), (0, s, 0), True)
                panel(paint_code, (a[i], b[i+1], a[i+1]), (0, s, 0), True)
        panel(green, [mid(x, 1), mid(xx, 1), mid(xx, -1), mid(x, -1)], Z)
        panel(bottom, [skin(x, 1, -2.7), skin(xx, 1, -2.7), skin(xx, -1, -2.7), skin(x, -1, -2.7)], -Z)
    for x, side in [(frames[0][0], -1), (frames[-1][0], 1)]:
        a, b = plating(x, -1), plating(x, 1)
        for i, paint_code in enumerate(shell):
            panel(paint_code, (a[i], b[i], b[i+1], a[i+1]), (side, 0, 0))


with assembly("02 • Cap rails and catwalk stanchions"):
    for s in [-1, 1]:
        points = []
        for a, b in zip(frames, frames[1:]):
            n = int((b[0] - a[0]) / 2.45) + 1
            for j in range(n):
                x = a[0] + (b[0] - a[0]) * j / n
                points.append(Vector(mid(x, s)) - Y * (.102*s))
        rail(points, 1.06)
        pipe(iron, [mid(f[0], s) for f in frames], .09, 5)
    rail([mid(-41.92, -1), mid(-41.92, 1)], 1.06)


# Hand-lettered hiragana follows the changing curvature below the bow rail.
letters = [
    [[(.22,.96),(.18,.25),(.25,.09),(.44,.04),(.69,.12),(.91,.36)]],
    [[(.04,.66),(.24,.66),(.57,.72)],[(.36,1),(.34,.14),(.30,.06),(.05,.22),(.18,.34),(.47,.45),(.74,.45),(.87,.37),(.86,.21),(.76,.11),(.54,.11)],
     [(.68,.88),(.93,.70)]],
    [[(.02,.60),(.42,.67),(.58,.64),(.61,.43),(.54,.14),(.48,.08),(.31,.12)],
     [(.36,.98),(.19,.25),(.08,.04)],[(.73,.78),(.95,.41)]],
    [[(.01,.59),(.94,.73)],[(.68,.92),(.70,.48),(.65,.40),(.50,.44)],[(.23,.87),(.26,.24),(.32,.12),(.78,.12)]],
    [[(.04,.69),(.73,.69),(.68,.19),(.71,.07),(.91,.07),(.98,.28)],[(.40,1),(.30,.44),(.17,.18),(.03,.04)],[(.12,.56),(.53,.25)]],
]


def bow_ink(x, z):
    return skin(x, 1, z + station(x)[2] - 2.93, .069)


with assembly("03 • Bow name しおかぜ丸"):
    for glyph, strokes in enumerate(letters):
        origin = 34.97 - glyph * 1.63
        for path in strokes:
            line = [(origin-u*1.39, v*1.48) for u, v in path]
            for (x, z), (xx, zz) in zip(line, line[1:]):
                dx, dz = xx-x, zz-z
                t = .069 / (dx**2 + dz**2)**.5
                a, b = dz*t, -dx*t
                panel(white, [bow_ink(x+a+b, z+b-a), bow_ink(xx+a-b, zz+b+a),
                              bow_ink(xx-a-b, zz-b+a), bow_ink(x-a+b, z-b-a)], Y)
    for x, h in [(29.9, 1.65), (29.58, 1.69)]:
        panel(white, [bow_ink(x, h), bow_ink(x+.17, h+.22), bow_ink(x+.07, h+.29), bow_ink(x-.1, h+.08)], Y)


def ring_band(position, out, radius, life=False):
    outer = ring(position, out, radius, 16)
    inner = ring(position, out, radius * (.59 if life else .52), 16)
    for i in range(16):
        colour = cream if i % 4 in [0, 1] else orange
        panel(colour if life else black, (outer[i-1], outer[i], inner[i], inner[i-1]), out)


def deck_light(position, yaw, colour=flood):
    """A deep housing keeps the bright lens out of the sky."""
    axis = Vector((cos(yaw), sin(yaw), -.47)).normalized()
    back = Vector(position)
    face = back + axis * .38
    rod(iron, back, face, .19, 8, .31)
    disc(colour, face + axis*.024, axis, .26, 8)


with assembly("04 • Forecastle winches and guard posts"):
    for s in [-1, 1]:
        # Chain pipes, two flukes against the hull and a rounded stock.
        axis = Vector((.53, s, -.24)).normalized()
        lip = Vector(skin(37.94, s, 4.45, .14))
        rod(iron, lip - .48*axis, lip, .69, 12)
        disc(black, lip + .023*axis, axis, .54, 12)
        fulcrum = lip + Vector((.05, -.16*s, -1.33))
        rod(black, lip + .12*axis, fulcrum, .23, 6)
        lateral = Vector((.85, -.53*s, .0))
        rod(iron, fulcrum-lateral, fulcrum+lateral, .15, 6)
        for direction in [-1, 1]:
            foot = fulcrum + .8*direction*lateral
            rod(black, foot, foot + Z*.57 + .2*direction*lateral, .31, 6, .07)
        rod(iron, (30.6, s*.72, 5.7), (30.6, s*2.7, 5.7), .47, 10)
        for offset in (1.15, 2.21):
            rod(black, (30.6,s*offset,5.7), (30.6,s*(offset+.18),5.7), .73, 10)
        pipe(black, [(30.6, s*1.5, 6.09), (32.5, s*1.85, 5.97), (36.85, s*2.2, 6.94)], .087)
        for x in (-38.1, -19, -1.2, 17.6, 27.2, 35.6):
            _, w, z, *_ = station(x)
            y = (w-1.13) * s
            box(iron, x, y, z+.1, 1.45, .53, .21)
            for at in [x-.39, x+.39]:
                rod(black, (at, y, z+.08), (at, y, z+.65), .166, 7)
                rod(grey, (at, y, z+.59), (at, y, z+.72), .22, 7)
    # Fairlead slots and draught ladder beneath the visible hawse.
    for x in [36.2, -38.2]:
        for j in range(9):
            z = .43 + j * .26
            panel(white, [skin(x+u,1,z+h,.102) for u,h in [(0,0),(.33 if j%2==0 else .17,0),
                           (.33 if j%2==0 else .17,.081),(0,.081)]], Y)
    for x in [-39,-37,-33,-30,-27,-24,-21,-18,-10,-2,6,14,22,26,35,38,39.45]:
        for s in [-1, 1]:
            panel(black, [skin(x+u,s,station(x+u)[2]-h,.039)
                          for u,h in [(-.45,.59),(.45,.59),(.45,.85),(-.45,.85)]], (0,s,0))


with assembly("05 • Port side fenders and suspension ropes"):
    for i, x in enumerate([-29., -20., -10., .8, 13.51, 24.41]):
        top = station(x)[2]
        pos = Vector(skin(x, 1, 2.14+.21*(i%2), .255))
        for side in [-1,1]:
            pipe(iron, [mid(x+side*.55,1), pos + X*(side*.37) + Z*.59], .043)
        front = pos+Y*.128
        ring_band(front, Y, .83)
        near, far = ring(front,Y,.83,16), ring(pos-Y*.12,Y,.82,16)
        for j in range(16):
            panel(black, [near[j-1], near[j], far[j], far[j-1]], near[j]-front, True)


def hatch(cx, width):
    box(chine, cx, 0, 5.34, width, 9.91, 1.43, .31)
    box(green, cx, 0, 6.15, width+.18, 10.17, .27, .39)
    for i in range(8):
        x = cx + width * ((i+.5)/8 - .5)
        box(iron, x, 0, 6.32, .088, 10.12, .08)
        for s in [-1, 1]:
            box(grey, x, s*5, 5.42, .131, .16, 1.44)
    for x in [cx-width/2-.15, cx+width/2+.15]:
        for s in [-1,1]:
            y = 4*s
            rod(brass, (x,y,5.98), (x,y,6.52), .113, 7)


def container(x, y, z, paint_code):
    box(paint_code, x, y, z+1.28, 6.055, 2.44, 2.56, .08)
    for h in [.08, 2.49]:
        box(chine, x, y, z+h, 6.17, 2.51, .15)
    # Vertical folds on the quay side plus two opening doors to the fore.
    for i in range(17):
        dx = x - 2.73 + .34*i
        panel(paint_code, [(dx-.06, y+1.217, z+.14), (dx, y+1.276, z+.14),
                           (dx,y+1.276,z+2.43), (dx-.06,y+1.217,z+2.43)], Y)
        panel(paint_code, [(dx, y+1.276,z+.14), (dx+.06,y+1.217,z+.14),
                           (dx+.06,y+1.217,z+2.43),(dx,y+1.276,z+2.43)],Y)
    for dy in [-.91,-.25,.25,.91]:
        box(grey, x+3.063, y+dy, z+1.279, .082, .066, 2.24)
    box(cream, x+2.12, y+1.29, z+2.02, 1.12, .028, .44)
    for h in [2.12, 1.96]:
        panel(iron, [(x+1.7, y+1.31, z+h), (x+2.56,y+1.31,z+h),
                     (x+2.56,y+1.31,z+h+.063),(x+1.7,y+1.31,z+h+.063)], Y)


with assembly("06 • Two folding hatches and deck freight"):
    hatch(-6.92, 16.4)
    hatch(13.16, 17.3)
    for x,y,m in [(-10.08,1.73,teal),(-10.08,-.85,port),(-3.81,-.85,blue),
                  (13.6,2.86,port),(13.6,.22,red),(13.6,-2.46,teal),
                  (7.36,-2.46,grey)]:
        container(x,y,6.36,m)
    for x in [-13.2, -6.96, 10.5, 16.69]:
        for s in [-1,1]:
            pipe(iron, [(x,s*4.87,6.25), (x,s*2.35,8.92)], .047)


def derrick(x, y, direction):
    foot = Vector((x,y,4.64))
    head = foot + Vector((-.85*direction, 0, 16.5))
    eye = foot + Vector((1.02*direction,0,4.67))
    tip = foot + Vector((14.18*direction, -y*.64, 11.81))
    # Slewing pedestal, winch platform and raked kingpost.
    rod(cream, foot, foot + Z*3.25, 1, 12, .88)
    rod(iron, foot + Z*3.22, foot + Z*3.73, 1.21, 12)
    box(gold,x,y,8.54,4.08,3.73,.39,.39)
    box(buff,x-1.39*direction,y,9.37,1.34,3.48,1.34,.17)
    rod(buff, foot + Z*3.81, head, .53, 12, .204)
    rod(gold, head - Z*1.15, head + Z*.11, .298, 9)
    rod(iron, head + Vector((0,-.72,0)), head + Vector((0,.72,0)), .34, 8)
    rod(signal, head+Z*.32,head+Z*.6,.163,8)
    box(buff,x+.64*direction,y,9.12,1.54,1.91,.93)
    # Glazed cab tucked against the near cheek of the tower.
    cab = x+.63*direction
    box(buff,cab,y+1.22,9.82,1.85,1.26,2.25,.17)
    box(iron,cab,y+1.22,10.96,2.07,1.42,.134,.18)
    for i in [-1,1]:
        box(low if i == -1 else lit,cab+i*.36,y+1.859,10.2,.606,.024,.936)
    box(low,cab+.927*direction,y+1.25,10.24,.023,.94,.93)
    # The tapered boom carries a ladder truss above its main spar.
    up = (tip-eye).cross(Y).normalized()*direction
    rod(gold, eye, tip, .34, 10, .18)
    changes = [eye.lerp(tip,t) + up*h for t,h in [(0,0),(.16,.85),(.8,.69),(1,0)]]
    for s in [-1,1]:
        pipe(buff, [p + Y*(s*.18) for p in changes],.093,6)
        offset = Y * (.52*s)
        pipe(iron, [tip + offset, head + offset, foot+Z*4.91 + offset - X*(direction*1.44)],.055,5)
        rod(gold, foot + Z*4.13 - X*(1.8*direction) + Y*s, head - Z*1.18, .099, 6, .084)
    for j in range(12):
        anchor = eye.lerp(tip, .16 + .64*j/12)
        to = changes[1].lerp(changes[2],(j+1)/12)
        rod(buff, anchor, to, .075, 5, closed=False)
    rod(iron, tip - Y*.66, tip + Y*.66, .28, 8)
    hook = tip - Z*5.21
    for s in [-1,1]:
        offset = Y * (.19*s)
        rod(iron, tip + offset, hook + offset, .042, 4, closed=False)
    rod(gold, hook+Z*.32, hook-Z*.29,.25,8)
    pipe(black,[hook,hook-Z*.65,hook-Z*.8+X*.19,hook-Z*.63+X*.31],.064,5)
    # Fold-down ladder along the pedestal and an inspection platform below the sheaves.
    for step in range(10):
        h = 4.91 + .34*step
        rod(grey,(x-.36,y+1.063,h),(x+.36,y+1.063,h),.047,4,closed=False)
    for sign in [-1,1]:
        pipe(grey,[(x+sign*.35,y+1.05,4.72),(x+sign*.35,y+1.05,8.47)],.046)
    box(gold,head.x,y,19.51,1.74,1.96,.18,.18)
    rail([(head.x-.73,y+.9,19.56),(head.x+.73,y+.9,19.56)],.86)
    for sign in [-1,1]:
        deck_light((head.x+sign*.49,y+.78,19.27),pi/2 + sign*.57)


with assembly("07 • Aft derrick and cargo runners"):
    derrick(-17.7, 1.4, 1)
with assembly("08 • Fore derrick and cargo runners"):
    derrick(24.18, -1.4, -1)


def lamp_box(x,y,z):
    box(iron, x,y,z+.07,.83,.27,.19)
    box(flood,x,y,z-.045,.67,.24,.097)


def door(x, y, z, s):
    box(iron,x,y,z+1.15,.98,.115,2.16)
    box(cream,x,y+.081*s,z+1.15,.85,.09,2)
    axis = Vector((0,s,0))
    for offset, r, material in [(.136,.236,iron),(.144,.186,low)]:
        disc(material,(x,y+offset*s,z+1.65),axis,r,10)
    box(iron,x-.26,y+.178*s,z+1.1,.28,.066,.072)
    for k in [.27, 1.08, 1.88]:
        box(grey,x+.46,y+.125*s,z+k,.11,.098,.15)
    lamp_box(x,y+.27*s,z+2.42)


def steps(a, b):
    vec = Vector(b) - Vector(a)
    for i in range(10):
        x,y,z = Vector(a) + vec * ((i+.5)/10)
        box(grey,x,y,z,.395,.94,.088)
    for s in [-1,1]:
        offset = Y * (s*.47)
        foot, top = Vector(a)+offset, Vector(b)+offset
        rod(iron,foot,top,.103,4,closed=False)
        for p in [foot, (foot+top)/2, top]:
            rod(cream,p,p+Z,.05,4,closed=False)
        rod(cream,foot+Z,top+Z,.046,4,closed=False)


with assembly("09 • Deckhouse, wheelhouse and bridge wings"):
    levels = [
        (-35.6, -20.91, 5.32, 4.45, 7.67),
        (-34.17, -21.77, 4.86, 7.72, 10.57),
        (-30.34, -21.9, 4.46, 10.62, 13.49),
    ]
    for k, (rear, front, half, base, top) in enumerate(levels):
        mid_x = (rear+front)*.5
        box(cream,mid_x,0,(base+top)/2,front-rear,2*half,top-base,.32)
        deck_end = -20.34 if k == 2 else front+.59
        deck_rear = -36.08 if k < 2 else rear-.72
        extent = deck_end-deck_rear
        reach = 6.81 if k == 2 else 6.43
        box(white,(deck_end+deck_rear)/2,0,top,extent,2*reach,.23,.45)
        box(green,(deck_end+deck_rear)/2,0,top+.132,extent-.16,2*reach-.16,.046,.45)
        for s in [-1,1]:
            wall = half*s
            door(front-1.54,wall,base+.127,s)
            for j in range(6-k):
                x = front - 3.29 - j*1.56
                y, z = wall, top-1.23
                m = [lit, glass, low, lit, strip, glass][(k*3+j+s)%6]
                if k==0:
                    for d, r, code in [(.066,.39,iron),(.11,.31,m)]:
                        disc(code,(x,y+s*d,z),(0,s,0),r,12)
                else:
                    box(iron,x,y,z,1.05,.14,1.18,.032)
                    box(m,x,y+s*.084,z,.897,.04,1.02)
                    box(grey,x,y+s*.124,z+.25,.92,.038,.066)
                    box(white,x,y+s*.12,z+.635,1.19,.39,.055)
            # Steel uprights shelter a narrow outside passage.
            if k != 2:
                for x in [rear+.59,mid_x,front-.59]:
                    box(grey,x,s*6.19,(base+top)/2,.114,.156,top-base)
            if k < 2:
                y = s*(6.34 if k==0 else 6.29)
                rail([(deck_rear+.52+u*(extent-1.04)/7,y,top+.12) for u in range(8)],1.0)
            # Scuppers and drainpipes down the two corners of the house.
            x = front-.49
            pipe(grey, [(x,wall+s*.19,base+.09),(x,wall+s*.19,top-.31),
                        (x,wall+s*.4,top-.06)],.068,6)
            for z in [base+.53,top-.61]:
                box(iron,x,wall+s*.175,z,.19,.19,.068)
        for i in range(6):
            y = (i-2.5)*1.36
            box(iron,front+.027,y,top-1.21,.088,1.,1.16)
            box([lit,low,glass,strip][(i+k)%4],front+.094,y,top-1.23,.051,.88,.99)
            box(white,front+.147,y,top-.59,.31,1.16,.093)
        if k < 2:
            rail([(deck_end-.12, i*1.94,top+.12) for i in range(-3,4)],1.0)
    # Outward-raked pilot house and raised window brows.
    box(white,-25.855,0,14.31,8.19,9.27,1.45,.55)
    box(cream,-25.855,0,15.67,8.19,9.27,1.39,.55,.399)
    box(blue,-25.63,0,16.45,9.35,10.58,.21,.62)
    box(white,-25.63,0,16.615,9.5,10.67,.16,.67)
    for i in range(-4,5):
        y = i*.86
        for delta, width, mat in [(.018,.84,black), (.055,.739,[glass, strip,low,glass][i%4])]:
            def glass_point(offset, z):
                return (-21.76+delta+(z-14.975)*.399/1.39, y+offset, z)
            h = .546 if mat != black else .608
            panel(mat, [glass_point(dx,15.64+dz) for dx,dz in
                  [(-width*.5,-h),(width*.5,-h),(width*.5,h),(-width*.5,h)]],X)
    for s in [-1,1]:
        for i in range(6):
            x = -22.66 - i*1.13
            box(iron,x,4.639*s,15.635,1.12,.112,1.21,0,.26)
            box([lit,glass,strip,glass][i%4],x,4.707*s,15.635,.98,.066,1.075,0,.26)
        box(white,-23.5,6.63*s,14.16,5.82,.245,1.14)
        box(blue,-23.5,6.63*s,14.75,5.9,.29,.15)
        box(white,-20.72,5.12*s,14.16,.248,2.78,1.14)
        box(blue,-20.72,5.12*s,14.75,.291,2.89,.15)
        box(black,-20.67,6.46*s,14.78,.58,.52,.53)
        light = signal if s==1 else jade
        box(light,-20.562,6.58*s,14.79,.47,.39,.29)
        rail([(-26.43,6.62*s,13.61),(-28.51,6.62*s,13.61),(-30.51,6.62*s,13.61)])
        deck_light((-21.52,4.63*s,16.218),s*.59)
        deck_light((-28.5,5.16*s,16.31),s*1.71)
    rail([(-20.5, y, 13.62) for y in [-3.78,-1.9,0,1.9,3.78]])
    for sign in [-1,1]:
        ring_band((-22.91,6.817*sign,14.12), (0,sign,0),.506,True)
        plate = (-22.97,sign*6.16,10.59)
        steps(plate,(-26.47,6.16*sign,13.63))


def lifeboat(cx, cy, z):
    # Planked hull with pointed stem and a segmented canvas cover.
    locations = [(-3.1,.081,.4),(-2.52,.66,.23),(-1.46,1.04,.09),(0,1.16,0),
                 (1.52,1.03,.085),(2.63,.54,.28),(3.24,.046,.49)]
    last = None
    for dx, r, rise in locations:
        def section(s):
            return [(cx+dx*.91,cy,z-1.07+rise),
                    (cx+dx*.97,cy+s*r*.74,z-.725+rise),
                    (cx+dx,cy+s*r,z-.13+rise), (cx+dx,cy+s*r,z+rise),
                    (cx+dx,cy,z+rise+.315)]
        current = [section(-1), section(1)]
        if last:
            for index,side in enumerate([-1,1]):
                p, q = current[index],last[index]
                for j, code in enumerate([red,orange,white,grey]):
                    panel(code,(p[j],q[j],q[j+1],p[j+1]),(0,side,.83 if j==3 else -.21))
        if dx in [-3.1,3.24]:
            panel(orange,current[0][:4]+current[0][4:]+current[1][3:0:-1], (dx,0,0))
        last = current


with assembly("10 • Rescue launches and davits"):
    for s in [-1, 1]:
        lifeboat(-32,5.49*s,11.88)
        for x in [-34.27,-29.79]:
            pipe(cream,[(x,4.68*s,10.65),(x,4.68*s,13.71),(x,5.43*s,14.39),
                        (x,6.51*s,14.39)],.118,7)
            pipe(iron,[(x,5.23*s,11.98),(x,5.42*s,14.38),(x,6.24*s,11.89)],.046)
            rod(black,(x-.124,s*5.44,14.39),(x+.124,s*5.44,14.39),.254,8)
        lamp_box(-30.63,s*5.14,13.36)


with assembly("11 • Funnel, ventilator cowls and exhausts"):
    # The elliptical funnel slopes slightly aft. Bands follow the rake.
    def uptake(z, a):
        return Vector((-33.26-(z-10.55)*.163+2.04*cos(a), 1.324*sin(a),z))
    bands = [(10.58,14.04,buff),(14.04,14.52,white),(14.52,15.48,red),
             (15.48,15.96,white),(15.96,17.41,buff),(17.41,18.62,black)]
    for j in range(20):
        a,c = tau*j/20,tau*(j+1)/20
        for h0,h1,m in bands:
            panel(m,(uptake(h0,a),uptake(h0,c),uptake(h1,c),uptake(h1,a)),(cos(a),sin(a),0),True)
    panel(black,[uptake(18.62,tau*i/20) for i in range(20)],Z)
    for x in [-35.68,-34.16]:
        rod(iron,(x,0,18.41),(x,0,19.19),.51,12)
        disc(black,(x,0,19.2),Z,.408,12)
    for s in [-1,1]:
        for x in [-32.41,-34.4]:
            y = s*2.82
            rod(cream,(x,y,10.58),(x,y,12.69),.37,10)
            rod(white,(x,y,12.64),(x+.64,y,12.64),.43,10,.59)
            disc(red,(x+.655,y,12.64),X,.498,10)


with assembly("12 • Radar, radio mast and running lights"):
    box(cream,-26.43,0,17.26,2.4,2.21,1.28,.29)
    rod(white,(-26.42,0,17.87),(-27.13,0,24.3),.31,10,.102)
    rod(black,(-27.13,0,24.22),(-27.13,0,25.04),.08,6)
    rod(signal,(-27.13,0,25.01),(-27.13,0,25.33),.158,8)
    for z,w in [(20.52,3.32),(22.06,2.48),(23.28,1.93)]:
        x = -26.42-.11*(z-17.87)
        box(cream,x,0,z,.177,2*w,.18)
        for s in [-1,1]:
            pipe(white,[(x+.06,0,z-.98),(x,s*(w-.23),z)],.064,5)
            rod(iron,(x,s*w,z),(x,s*w,z+.64),.046,5)
    for x in [-29.18,-24.17]:
        for s in [-1,1]:
            pipe(iron,[(x,s*3.62,16.65),(-26.94,0,22.17)],.038)
    rod(iron,(-23.81,0,16.67),(-23.81,0,18.74),.192,8)
    box(white,-23.81,0,18.83,.426,4.08,.274,.16)
    box(cream,-23.81,0,19.047,.66,.89,.23)
    for s in [-1,1]:
        rod(grey,(-28.7,s*3.06,16.66),(-28.7,s*3.06,20.43),.092,6,.037)
        rod(brass,(-24.2,s*3.5,17.24),(-22.85,s*3.5,17.24),.111,8,.33)
        rod(iron,(-23.9,s*3.5,16.63),(-23.9,s*3.5,17.23),.103,6)
        disc(black,(-22.84,s*3.5,17.24),X,.264,8)
    rail([(x,4.91,16.687) for x in [-29.68,-27.5,-25.4,-23.26,-21.51]],.89)
    rail([(-21.25,y,16.687) for y in [-4.2,-2.1,0,2.1,4.2]],.89)


with assembly("13 • Bow mast and stays"):
    rod(buff,(34.88,0,6.08),(34.88,0,16.37),.29,10,.133)
    rod(cream,(34.88,0,16.31),(34.88,0,17.21),.139,7)
    rod(flood,(34.88,0,17.21),(34.88,0,17.51),.173,8)
    box(buff,34.88,0,14.68,.21,4.47,.18)
    pipe(iron,[(41.22,0,7.57),(34.88,0,16.31)],.043,5)
    for s in [-1,1]:
        pipe(iron,[(31,4.43*s,5.72),(34.88,0,15.47)],.044,5)
        pipe(buff,[(34.88,0,13.38),(34.88,1.9*s,14.68)],.075,6)
        deck_light((34.88,1.91*s,14.61),s*.99)
        rod(cream,(34.88,s*1.91,14.59),(34.88,s*1.91,15.02),.097,6)
        rod(signal,(34.88,s*1.91,15.02),(34.88,s*1.91,15.28),.127,7)
    rod(iron,(34.88,0,12.02),(34.88,0,12.23),1.043,12)
    for i in range(17):
        z = 6.68+.31*i
        rod(grey,(34.56,-.29,z),(34.56,.29,z),.036,4,closed=False)
    for s in [-1,1]:
        pipe(cream,[(34.56,.26*s,6.33),(34.56,.26*s,12.14)],.044)
    for s in [-1,1]:
        for x in [-39.44, 28.11]:
            y, h = s*(station(x)[1]-1.2), station(x)[2]
            rod(cream,(x,y,h-.11),(x,y,h+2.06),.088,6)
            deck_light((x,y,h+2),s*1.48)
