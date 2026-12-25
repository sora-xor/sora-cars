"""Low moulded deck spoiler and plated TENKU garnishes, Japan 1986.

Car-local metres, looking at the rear from +Y. The hatch stamping rolls
down under the trailing edge, and the original wiper parks 1.85 m aft
of the wheelbase origin. Keep its sweep, the rear glass and lamp lenses clear.
"""
from math import cos, sin, tau
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']
w = Workshop('Tenku 86')
black = w.paint('Compression gasket', '18161a', .74)
deep = w.paint('Mould parting line', '0e0d10', .56)
skin = w.paint('Graphite polyurethane', '38363c', .32)
satin = w.paint('Burnished return', '49474b', .29)
inset = w.paint('Shadowed undercut', '272228', .48)
alloy = w.paint('Diamond cut bevel', 'c6bfb5', .25, .74)
brushed = w.paint('Brushed aluminium', 'aaa8a0', .36, .53)
smoke = w.paint('Smoked acrylic', '272428', .27)
red = w.paint('Vermilion enamel', 'dd3127', .23, .17)


# A section normal to the hatch. Each row defines the finish of the
# strip running up to that point. End returns wrap onto the sloping corners.
sections = [
    (.000,  .002, black), (.028, -.004, black), (.064, -.010, deep),
    (.072, -.007, black), (.077,  .000, inset), (.106,  .013, inset),
    (.118,  .015, inset), (.123,  .019, skin),  (.125, .022, satin),
    (.125,  .027, skin),  (.122,  .030, deep),  (.125, .034, deep),
    (.125,  .041, skin),  (.124, .046, skin),
    (.121,  .049, satin), (.116,  .050, satin), (.105, .049, skin),
    (.090,  .046, skin),  (.064,  .037, skin),  (.034, .022, skin),
    (.013,  .015, skin),  (.004,  .012, skin),  (.000, .008, skin),
]
# Stations in X, with increasing plan taper and reducing return height.
stations = [(0., 1., 1.), (.16, 1., 1.), (.31, 1., 1.),
            (.45, 1., 1.), (.54, .98, .97), (.59, .96, .93),
            (.624, .89, .86), (.646, .79, .75), (.664, .64, .58),
            (.675, .52, .55), (.681, .46, .46)]
prev = None
for x, length, rise in [(-x, l, r) for x, l, r in stations[:0:-1]] + stations:
    f = abs(x) / .684
    y = 1.866 - .029*f**4 - .047*f**12
    z = .919 + .004*f**6
    points = [(x, y + chord * length, z + height * rise) for chord, height, _ in sections]
    ring = w.ring(points)
    if prev is None:
        tip = w.ring([(-.685, 1.812, .929)])[0]
        for k in range(len(ring)):
            w.face(skin, [ring[k], ring[k-1], tip])
    else:
        for k, (_, _, finish) in enumerate(sections):
            w.face(finish, [prev[k-1], prev[k], ring[k], ring[k-1]])
    prev = ring
tip = w.ring([(.685, 1.812, .929)])[0]
for k in range(len(prev)):
    w.face(skin, [prev[k-1], prev[k], tip])
w.finish('01 • Moulded spoiler and return')
blade = bpy.context.collection.objects[-1].data
blade.polygons.foreach_set('use_smooth', [True] * len(blade.polygons))
blade.set_sharp_from_angle(angle=.65)


# Badge coordinates: +u to the camera's right, v up the rear panel.
# The centreline sits 14 mm proud of the stamping at the outer corners.
def panel(u, v, depth):
    return (-u, 1.967 - .442*(v-.83) - .014*(u/.614)**4 + depth, v)


def plaque(centre, span, height):
    rings = []
    for inset_mm, projection in [(0, -.004), (0, .003), (.003, .006)]:
        outline = w.rect(centre, .82, span-2*inset_mm, height-2*inset_mm, .007-inset_mm, 2)
        now = w.ring([panel(u,v,projection) for u,v in outline])
        if rings:
            w.bridge(black if projection < .005 else satin, rings[-1], now)
        else:
            w.face(black, now[::-1])
        rings.append(now)
    w.face(smoke, rings[-1])


def stroke(centre, x0, path, face):
    def loop(d):
        return w.ring([panel(centre + x0 + x*.0045 + .0011*(y-2.5),
                             .82 + .005*(y-2.5), d) for x,y in path])
    rear = loop(.005)
    front = loop(.010)
    w.bridge(satin, rear, front)
    w.face(face, front)


# One low relief italic Tenku 86 nameplate, with red enamel keylines.
# The top and bottom edges follow the pressed sheet under the badge.
centre = -.454
plaque(centre, .278, .044)
alphabet = {
    'T': [(2.3,0),(3.7,0),(3.7,4),(6,4),(6,5),(0,5),(0,4),(2.3,4)],
    'E': [(0,0),(6,0),(6,1),(1.4,1),(1.4,2),(5.35,2),(5.35,3),(1.4,3),
          (1.4,4),(6,4),(6,5),(0,5)],
    'N': [(0,0),(1.3,0),(1.3,3.6),(4.48,0),(6,0),(6,5),(4.7,5),(4.7,1.4),
          (1.52,5),(0,5)],
    'K': [(0,0),(1.3,0),(1.3,2),(2.2,2),(4.25,0),(6.1,0),(3.4,2.5),
          (6.1,5),(4.25,5),(2.2,3),(1.3,3),(1.3,5),(0,5)],
    'U': [(0,.65),(.65,0),(5.35,0),(6,.65),(6,5),(4.65,5),(4.65,1.2),
          (4.45,1),(1.55,1),(1.35,1.2),(1.35,5),(0,5)],
}
for n, glyph in enumerate('TENKU'):
    stroke(centre, -.126 + n*.033, alphabet[glyph], brushed)
w.finish('02 • Brushed nameplate')

for i in range(2):
    stroke(centre, .041+i*.011, [(0,0),(1.55,0),(1.55,5),(0,5)], red)
for i in range(2):
    for x,y,l,h in [(0,0,1.25,5),(4.75,0,1.25,5-2*i),(1.25,0,3.5,1),
                    (1.25,2,3.5,1),(1.25,4,3.5+1.25*i,1)]:
        stroke(centre, .065+i*.033, [(x,y),(x+l,y),(x+l,y+h),(x,y+h)], alloy)
w.finish('03 • Enamel and chrome series badge')

# Concentric turned parts around the original latch. The slot follows
# the barrel normal, which is inclined to the plumb line with the hatch.
axis = Vector((0,1,.49)).normalized()
origin = Vector((0,1.952,.862))
up = axis.cross(Vector((1,0,0)))
def barrel(radius, depth):
    return w.ring([origin + axis*depth + radius*(Vector((1,0,0))*cos(t) + up*sin(t))
                   for t in [k*tau/16 for k in range(16)]])
prev = barrel(.017, -.005)
w.face(black, prev[::-1])
for r, d, finish in [(.017,.003, black), (.014,.005, black), (.012,.009, alloy),
                     (.009,.007, deep)]:
    now = barrel(r, d)
    w.bridge(finish, prev, now)
    prev = now
w.face(brushed, prev)
w.bar(deep, origin + axis*.009 - up*.006, origin + axis*.009 + up*.006, .004, .003)
w.finish('04 • Plated hatch lock')
