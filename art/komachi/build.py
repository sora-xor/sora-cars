"""Komachi • coupe wheels. Run in an empty Blender scene. Dimensions in mm."""
from math import cos, sin, pi, tau
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/komachi'
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']


def finish(name, colour, metal, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = tuple((c/255)**2.2 for c in bytes.fromhex(colour)) + (1,)
    mat.metallic, mat.roughness = metal, roughness
    return mat


def part(group, name, points, facets, materials, ids, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata([(x/1000, y/1000, z/1000) for x, y, z in points], [], facets)
    data.update()
    for m in materials:
        data.materials.append(m)
    data.polygons.foreach_set('material_index', ids)
    if smooth:
        data.polygons.foreach_set('use_smooth', [True]*len(facets))
    group.objects.link(bpy.data.objects.new(name, data))


def turn(group, name, profile, segments=80, origin=(0, 0), smooth=True):
    """Sweep (axial position, radius, finish of next band) about the axle."""
    verts, faces, ids, materials = [], [], [], []
    for i, (x, r, m) in enumerate(profile):
        if m not in materials:
            materials.append(m)
        for j in range(segments):
            a = j*tau/segments
            verts.append((x, origin[0]+r*cos(a), origin[1]+r*sin(a)))
            if i+1 < len(profile):
                k, l = i*segments+j, i*segments+(j+1)%segments
                faces.append((k, l, l+segments, k+segments))
                ids.append(materials.index(m))
    part(group, name, verts, faces, materials, ids, smooth)


def lettering(group, text, angle, size, mat, depth=97.2, radius=249, span=None):
    """Wrap the outlines of the built-in Blender type around the tyre mould."""
    curve = bpy.data.curves.new(text, 'FONT')
    curve.body, curve.size, curve.space_character = text, size/1000, 1.14
    curve.align_x, curve.align_y = 'CENTER', 'CENTER'
    curve.extrude, curve.offset, curve.resolution_u = .0015, .00085 if span else .00031, 3
    obj = bpy.data.objects.new(text, curve)
    group.objects.link(obj)
    bpy.context.view_layer.update()
    data = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.curves.remove(curve)
    # The racing wordmark is wider and leans into the direction of the
    # baseline. Fit its cap height inside the two existing mould ribs.
    if span:
        u0, u1 = min(p.co.x for p in data.vertices), max(p.co.x for p in data.vertices)
        v0, v1 = min(p.co.y for p in data.vertices), max(p.co.y for p in data.vertices)
    for vert in data.vertices:
        u, v, w = vert.co
        if span:
            v = ((v-v0)/(v1-v0)-.5) * span[1]/1000
            u = ((u-u0)/(u1-u0)-.5) * span[0]/1000 + .17*v
        a, r = angle - u*1000/radius, radius/1000 + v
        vert.co = (depth/1000+w, r*cos(a), r*sin(a))
    data.update()
    data.materials.append(mat)
    group.objects.link(bpy.data.objects.new(text, data))


def emblem_outline(sides):
    # EMBLEM_MARK in sora-emblem.ts, in the artwork square (v down). Viewed
    # from +X, Blender +Y points right and +Z points up. The opposite
    # wheel is fitted by a rotation about vertical, preserving this winding.
    left, right, neck = .194, .8055, .04125
    top, bottom = (.25, .332), (.417, .4995)
    slope, spread, fork = .67, .0415, .5836
    outside = spread + slope*(1-bottom[1])
    inside = slope*(1-fork)
    mark = [
        (left, top[0]), (left, top[1]), (.5-neck, top[1]), (.5-neck, bottom[0]),
        (left, bottom[0]), (left, bottom[1]), (.5-spread, bottom[1]),
        (.5-outside, 1), (.5-inside, 1), (.5, fork), (.5+inside, 1), (.5+outside, 1),
        (.5+spread, bottom[1]), (right, bottom[1]), (right, bottom[0]),
        (.5+neck, bottom[0]), (.5+neck, top[1]), (right, top[1]), (right, top[0]),
    ]
    # Both legs run to the edge of the red disc. Clip to each actual
    # facet of the bezel so the inlay nests against it without overhang.
    for i in range(sides):
        a = (i+.5)*tau/sides
        def distance(p):
            return .5*cos(pi/sides) - (p[0]-.5)*cos(a) - (p[1]-.5)*sin(a)
        clipped = []
        for j, point in enumerate(mark):
            prev = mark[j-1]
            d0, d1 = distance(prev), distance(point)
            if (d0 >= 0) != (d1 >= 0):
                t = d0/(d0-d1)
                clipped.append(tuple(x+t*(y-x) for x, y in zip(prev, point)))
            if d1 >= 0:
                clipped.append(point)
        mark = clipped
    return mark


def relief(group, name, points, material):
    """Join the front edge of a raised mark to its footprint."""
    n = len(points)//2
    faces = [tuple(range(n))]
    for i in range(n):
        j = (i+1) % n
        faces.append((i, n+i, n+j, j))
    part(group, name, points, faces, [material], [0]*len(faces), False)


def sidewall_brand(group, rubber):
    """Raised charcoal rubber with a fine burnished edge around the roundel."""
    stamp = finish('SORA • moulded lettering', '555659', .01, .57)
    bed = finish('Recessed rubber', '1a1a1d', .01, .84)
    lettering(group, 'SORA', pi/2-21/249, 36, stamp, span=(124, 25.8))

    # Rotate the roundel into the local tangent of the tyre, keeping the
    # original circular proportions. Both legends follow the 249 mm baseline.
    sides = 48
    a = pi/2 + 2*tau/sides
    y, z = 249*cos(a), 249*sin(a)
    turn(group, 'SORA • moulded roundel', [
        (96, 16.2, rubber), (97.7, 16.1, stamp), (98.45, 15.7, stamp),
        (98.45, 14.7, rubber), (97.8, 14.2, bed), (97.8, .01, bed),
    ], sides, (y, z))
    points = []
    for x in (98.7, 97.8):
        for u, v in emblem_outline(sides):
            along, up = 28.4*(u-.5), 28.4*(.5-v)
            points.append((x, y + along*sin(a) + up*cos(a), z - along*cos(a) + up*sin(a)))
    relief(group, 'SORA • raised symbol', points, stamp)


def radial(group):
    rubber = finish('Carbon black', '29292c', .01, .76)
    shoulder = finish('Shoulder', '242428', .01, .71)
    tread = finish('Contact surface', '333335', 0, .91)
    land = finish('Embossed rubber', '38393b', .01, .62)
    groove = finish('Groove', '131317', 0, .92)
    # Inboard to outboard bead. The central ribs stand proud of three
    # continuous rain channels. The flanks carry the chevrons separately.
    turn(group, '195/60 R15 • carcass and centre ribs', [
        (-77, 181, groove), (-84, 201, shoulder), (-96, 232, rubber),
        (-97, 258, rubber), (-93, 276, shoulder), (-85, 291, shoulder),
        (-75, 299, groove), (-41, 300, groove), (-36, 299, shoulder),
        (-34, 305, tread), (-33, 306, tread), (-7, 307.5, shoulder),
        (-5, 306, groove), (-4, 300, groove), (4, 300, groove),
        (5, 306, shoulder), (7, 307.5, tread), (33, 306, tread),
        (34, 305, shoulder), (36, 299, groove), (41, 300, groove),
        (75, 299, groove), (85, 291, shoulder), (93, 276, shoulder),
        (96, 268, shoulder), (97.5, 259, rubber), (97.5, 239, rubber),
        (96, 226, rubber), (92, 214, shoulder), (86, 203, groove), (77, 181, groove),
    ], 96)
    for x, r in [(96, 228), (96, 267), (93, 274), (91, 215)]:
        turn(group, 'Mould rib', [(x-.5, r+2, shoulder), (x+1.6, r+.6, land),
                                  (x+1.6, r-.5, rubber), (x-.5, r-1.5, rubber)])
    # Face the wheel from +X. Both sides read correctly after a half-turn
    # about vertical, with no mirror transform or reversed winding.
    sidewall_brand(group, rubber)
    lettering(group, 'ROAD  SPECIAL', 3*pi/2, 26, land)
    lettering(group, '195/60 R15  88H', .01, 16, land)
    lettering(group, 'STEEL  RADIAL', pi, 15, land)
    # Four tapered groups of raised diagonal bars between the legends.
    for i in range(4):
        points, faces = [], []
        for j in range(9):
            a = (i+.5)*pi/2 + (j-4)*.034
            h = 14-abs(j-4)*2.2
            n = len(points)
            for x, width in [(97, .012), (98.6, .008)]:
                for u, v in [(-width, -h), (-width, h), (width, h), (width, -h)]:
                    b = a+u+v*.0016
                    points.append((x, (249+v)*cos(b), (249+v)*sin(b)))
            faces.append((n+4, n+5, n+6, n+7))
            for k in range(4):
                p, q = n+k, n+(k+1)%4
                faces.append((p, q, q+4, p+4))
        part(group, 'Mould bars', points, faces, [land, rubber], [0, 1, 1, 1, 1]*9, False)
    for side in (-1, 1):
        points, faces, ids = [], [], []
        # Alternating half-pitch shoulder blocks. Each row follows the
        # round-over and tucks into the groove floor at its ends.
        for j in range(64):
            a = (j + .25*side)*tau/64
            previous = None
            for x, r, skew in [(40, 299, 0), (41, 305, 0), (57, 304, .026),
                               (75, 301, .037), (85, 294, .04), (91, 282, .04)]:
                row = len(points)
                for offset, height in [(-.043,-6), (-.039,0), (.039,0), (.043,-6)]:
                    b = a + skew + offset
                    points.append((side*x, (r+height)*cos(b), (r+height)*sin(b)))
                if previous is not None:
                    for k in range(3):
                        f = (previous+k, previous+k+1, row+k+1, row+k)
                        faces.append(f if side > 0 else f[::-1])
                        ids.append((0 if x < 85 else 1) if k == 1 else 2)
                previous = row
        part(group, 'Staggered shoulder blocks', points, faces, [tread, shoulder, groove], ids, False)


def centre_cap(group, black, satin, bright):
    """A 63 mm enamel medallion inset in a rolled silver bezel."""
    sides, radius = 64, 31.5
    red = finish('SORA red enamel', 'e3222c', .08, .19)
    white = finish('White enamel inlay', 'ffffff', .08, .19)
    turn(group, 'Centre cap • turned surround', [
        (34, 34, black), (49, 34, satin), (54, 33.7, bright),
        (56.6, 33.2, bright), (57.4, 32.6, bright),
        (57.4, radius, satin), (56.8, radius, satin),
    ], sides)
    face = [(56.8, radius*cos(i*tau/sides), radius*sin(i*tau/sides)) for i in range(sides)]
    part(group, 'SORA • enamel disc', face, [tuple(range(sides))], [red], [0], False)

    # The enamel stands 0.35 mm proud of the red face, below the lip.
    points = [(x, (u-.5)*2*radius, (.5-v)*2*radius) for x in (57.15, 56.8) for u, v in emblem_outline(sides)]
    relief(group, 'SORA • white inlay', points, white)



def alloy(group):
    graphite = finish('Graphite cast alloy', '737376', .49, .36)
    inner = finish('Barrel shadow', '343338', .38, .55)
    bright = finish('Diamond turned lip', 'dad5cc', .81, .19)
    satin = finish('Brushed alloy', 'a3a3a0', .65, .31)
    steel = finish('Zinc plated steel', 'c5c5c7', .71, .26)
    black = finish('Black enamel', '191a1e', .12, .26)
    # 381 mm bead seat, rolled edge and a dark drop centre behind the spokes.
    # The original front caliper reaches r=174.6 mm at the inboard end.
    turn(group, '15 × 6J • stepped barrel', [
        (-83, 180, inner), (-85, 197, inner), (-79, 198, satin),
        (-75, 190.5, inner), (75, 190.5, inner), (79, 198, satin),
        (84, 198, bright), (86, 196, bright), (86, 190, satin),
        (85, 188, inner), (83, 187, bright), (82, 185, bright),
        (62, 184, satin), (57, 182, bright), (55, 177, satin),
        (54, 174, graphite), (47, 168, graphite), (37, 166, inner),
        (30, 167, inner), (24, 180, inner), (-83, 180, inner),
    ])
    turn(group, 'Recessed four stud boss', [
        (-33, .2, inner), (-33, 48, inner), (5, 60, inner),
        (24, 72, graphite), (35, 72, graphite), (40, 68, graphite),
        (40, 38, inner), (37, 35, inner), (37, .2, inner)
    ], 48)
    # Domed, tapered sections flare into the barrel and blend down into
    # the hub casting. All eight spokes are separately editable.
    for i in range(8):
        a = (i+.5)*pi/4
        verts, faces, ids = [], [], []
        for r, centre, depth, width in [(42, 29, 10, 11), (53, 29, 15, 12),
                (69, 30, 19, 18), (83, 33, 20, 20), (112, 37, 18, 19),
                (144, 39, 16, 18), (159, 38, 15, 21), (171, 37, 14, 29)]:
            start = len(verts)
            for j in range(12):
                t = j*tau/12
                u = width*sin(t)
                verts.append((centre+depth*cos(t), r*cos(a)-u*sin(a), r*sin(a)+u*cos(a)))
                if start:
                    k, l = start+j, start+(j+1)%12
                    faces.append((k-12, k, l, l-12))
                    ids.append(1 if 4 <= j <= 7 else 0)
        part(group, 'Spoke %02d' % (i+1), verts, faces, [graphite, inner], ids)

    for i in range(4):
        a = i*pi/2
        centre = (57.15*cos(a), 57.15*sin(a))
        turn(group, 'Countersink', [(39, 16, graphite), (42, 15, inner),
            (42, 13, black), (41, 10, black)], 16, centre)
        turn(group, 'Acorn nut', [(40, 11, steel), (53, 11, bright),
            (55, 9, steel), (56, .1, steel)], 6, centre, False)
    centre_cap(group, black, satin, bright)
    turn(group, 'Tyre valve', [(47, 6, black), (59, 5, black), (65, 3, steel),
        (69, 4, black), (78, 4, black), (78, .1, black)], 10, (0, 174))
    # Close the view through the gaps behind the 311 mm brake disc. This
    # rotationally symmetric backing sits just behind the fixed caliper.
    backing = finish('Dull black backing', '17171b', .1, .78)
    turn(group, 'Inboard backing', [(-112, 181, backing), (-114, 162, backing),
        (-114, 140, backing)], 48)


def build():
    scene = bpy.context.scene
    if scene.objects:
        raise ValueError('Use a new empty scene for the wheel bake')
    scene.name = 'Komachi • 15 inch'
    scene.unit_settings.system = 'METRIC'
    DEST.mkdir(parents=True, exist_ok=True)
    for name, create in [('radial', radial), ('alloy', alloy)]:
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
        create(group)
        bpy.context.view_layer.update()
        bake(name, group, (0, 0, 0), DEST)
    dest = HERE / 'Komachi.blend'
    if len(bpy.data.scenes) > 1:
        bpy.data.libraries.write(str(dest), {scene}, compress=True)
        return
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.color_type = 'MATERIAL'
            space.shading.show_cavity = True
            space.region_3d.view_location = (0, 0, 0)
            space.region_3d.view_rotation = Vector((-1, .55, -.32)).to_track_quat('-Z', 'Y')
            space.region_3d.view_distance = 1.12
    copy = HERE / '.Komachi-new.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(copy), compress=True, copy=True)
    copy.replace(dest)


if __name__ == '__main__':
    build()
