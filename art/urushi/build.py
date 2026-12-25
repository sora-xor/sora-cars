"""Urushi • two original 1986 rear trim sets for Blender MCP.

Use an empty scene. Dimensions in the workshop are millimetres.
+X is the driver's left, +Y aft, +Z up. Exported units are metres.
"""
from pathlib import Path
import json
import runpy
import subprocess

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DEST = ROOT / 'public/assets/models/urushi'
Workshop = runpy.run_path(str(HERE.parent/'roads/coachworks.py'))['Workshop']
bake = runpy.run_path(str(HERE.parent/'bake.py'))['bake']


class Press(Workshop):
    def __init__(self, label):
        super().__init__(label)
        if hasattr(self, 'rubber'):
            return
        self.rubber = self.paint('Extruded rubber', '1b1a20', .78, .02)
        self.shade = self.paint('Inner return', '0d0d13', .64, .03)
        self.black = self.paint('Black anodised alloy', '363439', .37, .51)
        self.satin = self.paint('Graphite enamel', '555359', .31, .43)
        self.zinc = self.paint('Passivated steel', 'aaa699', .32, .67)
        self.edge = self.paint('Buffed edge', 'c4c2bb', .23, .8)

    def finish(self, label):
        # Keep the workshop in millimetres, convert precisely once at assembly.
        self.verts = [tuple(k * .001 for k in v) for v in self.verts]
        super().finish(label)

    def rail(self, path, section):
        # Open sweep with a new surface finish at each bend in the pressing.
        for i, (offset, h, material) in enumerate(section):
            b = self.ring([station(offset, h) for station in path])
            if i:
                for j in range(1, len(b)):
                    self.face(material, [a[j-1], a[j], b[j], b[j-1]])
            a = b

    def stud(self, x, depth, z):
        self.rod(self.shade, (x, depth-2, z), (x, depth+1, z), 5.2, 10)
        self.rod(self.zinc, (x, depth+1, z), (x, depth+2, z), 4.1, 10)
        self.rod(self.satin, (x, depth+2, z), (x, depth+2.4, z), 3.3, 8)
        for dx, dz in [(2, 1), (-1, 2)]:
            self.bar(self.shade, (x-dx, depth+2.5, z-dz), (x+dx, depth+2.5, z+dz), .65, .8)


def glazing(w):
    # Measurements of the outer lip at the paint/glass boundary. At the tail
    # the rails curl back across the glass before joining the lower moulding.
    profile = [(477, 1025, 1193), (488, 1031, 1190), (496, 1042, 1185),
               (498, 1060, 1179), (504, 1100, 1163), (516, 1180, 1134),
               (529, 1260, 1104), (542, 1340, 1074), (555, 1420, 1043),
               (567, 1500, 1012), (580, 1580, 980), (592, 1660, 949),
               (598, 1703, 932), (598, 1720, 928), (594, 1734, 924),
               (581, 1743, 924), (562, 1748, 923)]
    section = [(-13, -12, None), (-13, -1, w.rubber), (-10, 1, w.rubber),
               (-8, 1, w.shade), (-6, 3, w.satin), (-4, 4, w.zinc),
               (4, 4, w.black), (6, 3, w.satin), (8, 1, w.black),
               (10, -1, w.rubber), (11, -9, w.shade)]
    # The sweep direction sets the outer face of the curved channel.
    for side in (-1, 1):
        path = []
        for i, (x, y, z) in enumerate(profile):
            before, after = profile[max(0, i-1)], profile[min(i+1, len(profile)-1)]
            dx, dy = Vector((after[1]-before[1], before[0]-after[0])).normalized()
            path.append(lambda u,h,x=x,y=y,z=z,dx=dx,dy=dy:
                        (side*(x+u*dx), y+u*dy, z+h-.38*u*dy))
        w.rail(path[::-side], section)
        # Stainless splice pieces over the ends of the two channels.
        for i in (2, 13):
            x, y, z = profile[i]
            join = [lambda u,h,t=t: (side*(x+.135*t+u), y+t, z+h-.375*t) for t in (-8,8)]
            w.rail(join[::-side], [(-11,-2,None), (-10,4,w.black), (-7,5,w.edge),
                                   (7,5,w.satin), (10,4,w.zinc), (11,-3,w.black)])
        w.finish(('Right' if side < 0 else 'Left') + ' • side channel and splice clips')
    w.rail([lambda u,h,t=t: (478*t, 1025-u+4*(1-t*t), 1193+9*(1-t*t)+h+.38*u)
            for t in [i/8 for i in range(8, -9, -1)]], section)
    # Lower seal clears the original parked rear wiper saddle at x = -0.19 m.
    for first, last in [(-565, -239), (-154, 565)]:
        w.rail([lambda u,h,x=x: (x, 1752+u-4*(x/565)**2, 922+h-.17*u)
                for x in [first+(last-first)*i/8 for i in range(9)]], section)
    w.finish('Upper and lower reveal • polished bead')
    # Rear washer jet and its sloped base, immediately forward of the seal.
    w.box(w.rubber, 0, 982, 1218, 57, 29, 14, 9, 3)
    w.loft(w.black, [[(x,y,z-.32*(y-982)) for x,y in w.rect(0,982,width,depth,6,2)]
                     for width, depth, z in [(51,26,1218), (47,24,1231), (39,18,1234)]])
    for x in (-11,11):
        w.rod(w.zinc, (x,991,1226), (x,995,1225), 3.4, 10)
        w.rod(w.shade, (x,995,1225), (x,996,1224.75), 1.8, 8)
    w.finish('Twin washer jets')


def cluster(w):
    # Individual windows match period-cars/shell.ts. The surfaces stay
    # open so the animated bulbs, brake filaments and indicators show through.
    claret = w.paint('Claret acrylic', '801723', .24, .13, .04)
    red = w.paint('Ruby prisms', 'be3025', .2, .18, .14)
    amber = w.paint('Amber facets', 'eb8031', .26, .15, .12)
    white = w.paint('Silvered facets', 'bbb9af', .26, .3, .04)
    for side in (-1, 1):
        name = 'Right' if side < 0 else 'Left'
        for x, width, tint, label in [(234,50,white,'reverse'), (310,88,amber,'turn'),
                                       (453.75,178.5,red,'stop'), (637.25,178.5,red,'position')]:
            depths = [(-7,1946,None), (-7,1955,w.shade), (-5,1958,tint),
                      (-3,1958.5,claret if tint == red else w.satin),
                      (-1,1959.5,w.zinc), (1.5,1958,w.black), (2,1940,w.rubber)]
            for i, (grow, depth, mat) in enumerate(depths):
                loop = w.ring([(u,depth,v) for u,v in w.rect(x*side,750,width+2*grow,
                                                                 140+2*grow,14+grow,3)])
                if i:
                    w.bridge(mat, prev, loop)
                prev = loop
            # A bank of alternating bright and dark flutes at the lens heel.
            # Keep the filament area particularly wide in the reversing light.
            n = round((width-22)/9)
            left = side*x - width/2 + 11
            step = (width-22)/n
            for k in range(n):
                u = left+k*step
                w.sheet(tint, [(u,1957,686), (u+step*.48,1959,686),
                               (u+step*.48,1958,694), (u,1956,694)], (0,1,0))
                w.sheet(claret if tint == red else w.satin,
                        [(u+step*.48,1959,686), (u+step,1957,686),
                         (u+step,1956,694), (u+step*.48,1958,694)], (0,1,0))
            w.finish(name + ' • ' + label + ' prisms and frame')

        for sign in (-1,1):
            stations = [(193,1931), (197,1942), (208,1953), (365,1954), (540,1954),
                        (712,1954), (731,1951), (740,1940), (747,1924)]
            line = [lambda u,h,x=x,y=y: (side*x, y+h, 750+sign*(75+u)) for x,y in stations]
            w.rail(line[::-side*sign], [(-3,-5,None), (-3,2,w.black), (-1,4,w.satin),
                                       (2,4,w.zinc), (5,3,w.black), (9,0,w.rubber), (10,-26,w.shade)])
        for x in (367, 540, 720):
            for z in (674,826):
                w.stud(side*x, 1958, z)
        w.finish(name + ' • carriers, polished edges and crossheads')

    # The fixed apron ends above the bumper and its breakaway number plate.
    # Roll the side joins into the corners of the moulded lens carrier.
    for side in (-1,1):
        line = [lambda u,h,x=x,z=z: (side*(x+u), 1930+h, z)
                for x,z in [(619,502), (619,594), (618,637), (615,657), (610,668)]]
        w.rail(line[::side], [(-4,-4,None),(-2,2,w.satin),(2,2,w.shade),(3,-4,w.black)])
    w.box(w.rubber, 0,1931,508,1420,6,8,2)
    w.box(w.zinc, 0,1935,509,1394,2,1.8)
    w.finish('Apron • lower joint and quarter panel returns')
    for depth, radius, mat in [(1932,20,w.rubber), (1934,17,w.zinc), (1936,15,w.black),
                               (1938,12,w.edge), (1939,9,w.satin)]:
        w.rod(mat, (0,depth-3,589), (0,depth,589), radius, 16)
    w.box(w.shade, 0,1939,589,3,2,14)
    w.finish('Boot lock • dust shutter, ferrule and seating')
    courtesy = w.paint('Tungsten glass', 'd9ac70', .28, .04, 1.15)
    for x in (-103, 103):
        # A warm sliver visible under the hood, behind the bumper face.
        w.box(w.rubber, x,1931,537,86,11,33,5,2)
        w.loft(w.black, [[(x+u,y,z) for u,z in [(-39,522),(-33,544),(33,544),(39,522)]]
                         for y in (1934,1968)])
        w.box(w.satin, x,1967,538,67,4,5)
        w.box(courtesy,x,1958,521,64,21,5,3,2)
        for j in (-2,-1,0,1,2):
            w.box(w.zinc, x+j*11,1958,518,1.8,19,1.7)
    w.finish('Plate illuminators • rolled hoods and ribbed glass')


def engine(w):
    # Two separate lids over the engine and rear storage bin. Wrap the narrow
    # scribed returns around the original banks of vents and quarter-turn lock.
    profile = [(-4,-4,None),(-3,1.2,w.black),(-2,2.7,w.satin),
               (2,2.7,w.shade),(3,1.9,w.black),(4,-3,w.rubber)]
    for side in (-1,1):
        path = [lambda u,h,y=y: (side*(583+.035*(y-884)+u), y, h)
                for y in (884,915,943,995,1050,1170,1290,1410,1508,1540,1590,1620,1650,1720,1770,1830,1870,1885)]
        w.rail(path[::-side], profile)
        w.finish('Deck return • ' + ('right' if side < 0 else 'left'))
    for y in (884,1527,1885):
        half = 583+.035*(y-884)
        path = [lambda u,h,x=x: (x,y+u,h) for x in [half*i/12 for i in range(-12,13)]]
        w.rail(path, profile)
    w.finish('Lid reveals • engine and luggage box')
    for s in (-1,1):
        x=s*496
        w.box(w.rubber,x,909,2,66,38,7,8,2)
        w.box(w.black,x,909,6,60,32,6,5,2)
        w.rod(w.satin, (x-30,906,10), (x+30,906,10), 6, 10)
        for dx in (-19,19):
            w.rod(w.zinc, (x+dx,917,8), (x+dx,917,11), 4.5, 8)
            w.box(w.shade,x+dx,917,11,6,1,1)
    w.finish('Engine cover • two piano hinge leaves')


def build():
    scene, view = bpy.context.scene, bpy.context.view_layer
    if scene.objects:
        raise RuntimeError('Use an empty Blender scene')
    scene.name = 'Urushi • Rear coachwork'
    scene.unit_settings.system = 'METRIC'
    DEST.mkdir(parents=True, exist_ok=True)
    for label, key, offset, builder in [
        ('Hachiroku • rear glass', 'reveal', 1.4, glazing),
        ('Kakeru • lamps', 'carriers', 1.95, cluster),
        ('Kakeru • deck', 'returns', 1.4, engine)]:
        group = bpy.data.collections.new(label)
        scene.collection.children.link(group)
        view.active_layer_collection = view.layer_collection.children[label]
        builder(Press(label))
        if builder is engine:
            verts = [v for ob in group.objects for v in ob.data.vertices]
            heights = json.loads(subprocess.check_output(
                ['node','--import','tsx', str(HERE.parent/'akatsuki/lid.mjs')], cwd=ROOT,
                input=json.dumps([tuple(v.co) for v in verts]), text=True))
            for v, h in zip(verts, heights, strict=True):
                v.co.z = h
            for ob in group.objects:
                ob.data.update()
        view.update()
        # Preserve the washer bores and fine crosshead slots through compression.
        from io_scene_gltf2.io.exp import meshopt
        bits = meshopt.EXP_FILTER_BITS
        try:
            meshopt.EXP_FILTER_BITS = max(bits, 17)
            bake(key, group, (0,offset,0), DEST)
        finally:
            meshopt.EXP_FILTER_BITS = bits
        if builder is glazing:
            for ob in group.objects:
                ob.location.x = -1.77
    view.active_layer_collection = view.layer_collection
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                v = area.spaces.active
                v.overlay.show_overlays = False
                v.shading.color_type = 'MATERIAL'
                v.shading.show_cavity = True
                v.region_3d.view_location = (-.88,1.46,.95)
                v.region_3d.view_rotation = Vector((.12,-1,-.7)).to_track_quat('-Z','Y')
                v.region_3d.view_distance = 2.85
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Urushi.blend'), compress=True)


if __name__ == '__main__':
    build()
