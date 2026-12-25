"""Rear bumper fittings for the stock Tenku. All dimensions here are millimetres.
+X left, +Y aft, +Z up. The outlet seats on the original pipe and the bumper
returns follow the narrowing lower edge of the shell around the rear quarters.
"""
from math import cos, sin, pi, tau
from pathlib import Path
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']
w = Workshop('天駆 • Rear bumper')

rubber = w.paint('EPDM', '1e1d24', .72, .03)
satin = w.paint('Textured urethane', '32323b', .48, .07)
lip = w.paint('Burnished shoulder', '555159', .35, .14)
groove = w.paint('Recess', '0c0c15', .81, .02)
steel = w.paint('Parkerized steel', '535157', .42, .54)
zinc = w.paint('Yellow zinc', '938875', .37, .49)
alloy = w.paint('Anodized return', 'a19daa', .28, .63)
bright = w.paint('Brushed steel', 'd5cbc1', .24, .73)
carbon = w.paint('Carbon deposit', '111118', .84, .04)
wine = w.paint('Reflector edge', '620f19', .28, .12)
red = w.paint('Ruby acrylic', 'bd1612', .23, .08, .13)
prism = w.paint('Prism return', 'e54320', .17, .06, .21)


def finish(label):
    w.verts = [tuple(v * .001 for v in point) for point in w.verts]
    w.finish(label)


# Each station records lateral position and rear projection at the upper
# crease and the lower return. The ends sweep further in as the skirt tapers.
stations = [
    (0, 2090, 2084, 2073), (150, 2089, 2083, 2073), (300, 2087, 2081, 2071),
    (435, 2084, 2078, 2067), (540, 2080, 2074, 2063), (600, 2077, 2071, 2060),
    (650, 2075, 2067, 2055), (674, 2072, 2061, 2047), (696, 2068, 2048, 2029),
    (715, 2059, 2024, 1982), (724, 2052, 2000, 1936), (736, 2042, 1940, 1863),
    (748, 2023, 1864, 1780),
]


def skin(x, z, proud):
    u = abs(x)
    i = next(i for i, row in enumerate(stations[1:]) if u <= row[0])
    a, b = stations[i:i+2]
    t = (u-a[0])/(b[0]-a[0])
    upper, middle, lower = [(1-t)*p+t*q for p, q in zip(a[1:], b[1:])]
    if z <= 410:
        y = middle+(lower-middle)*(410-z)/25
    else:
        # The rounded corner turns away from the vertical at the swage.
        k = 1 + 1.65 * max(0, min(1, (u-650)/65))
        y = upper+(middle-upper)*max(0, (475-z)/65)**k
    drift = min(1, max(0, (u-675)/65))
    return x + (1 if x > 0 else -1)*drift*proud*.68, y+proud, z


# The ridges are asymmetric. A slim, upward-facing metal edge above the
# dark reveal catches the sky. The outer ends tuck into the rubber.
def moulding(span, profile):
    path = [row[0] for row in stations if row[0] < span] + [span]
    path = [-v for v in path[:0:-1]] + path
    prev = None
    for z, relief, mat in profile:
        now = w.ring([skin(x, z, relief if abs(x) < span else -4) for x in path])
        if prev:
            for a, b in zip(prev[:-1], now):
                w.face(mat, [a, a+1, b+1, b])
        prev = now


moulding(748, [
    (486, -9, None), (483, 5, rubber), (478, 11, lip), (473, 13, satin),
    (455, 15, satin), (425, 13, rubber), (421, 8, groove), (416, 8, groove),
    (413, 13, alloy), (408, 13, steel), (402, 11, rubber), (398, 3, groove),
    (393, 4, satin), (387, 8, lip), (381, 7, rubber), (377, -6, groove),
])
finish('01 • Wraparound moulding and stainless reveal')


def reflector(sign):
    # Raised gasket carried along the curve, with a folded end on each facet.
    for i, (inset, relief, mat) in enumerate([
        (0, 9, None), (0, 17, groove), (3, 21, satin), (6, 21, lip),
        (8, 19, groove), (11, 22, wine),
    ]):
        section = w.rect(611*sign, 451, 132-2*inset, 56-2*inset, 15-inset, 2)
        # Front normal is +Y, so lay out the perimeter clockwise in XZ.
        now = w.ring([skin(x, z, relief) for x, z in reversed(section)])
        if i:
            w.bridge(mat, prev, now)
        prev = now
    # A centre fan keeps the rolled corners from turning into slivers
    # when the coordinates are quantized by the glTF compressor.
    centre, = w.ring([skin(611*sign, 451, 22)])
    for j, a in enumerate(prev):
        w.face(wine, [centre, prev[j-1], a])
    # A sawtooth cut in the acrylic breaks the highlight into short flashes.
    for i in range(11):
        x = 611*sign - 55 + 10*i
        r = 12 if i in (0,10) else 16
        for j in range(2):
            lo, hi = x+5*j, x+5*(j+1)
            p, q = (23, 26) if not j else (26, 23)
            w.sheet(prism if j == 1 and i % 3 != 1 else red,
                    [skin(lo, 451-r, p), skin(lo, 451+r, p),
                     skin(hi, 451+r, q), skin(hi, 451-r, q)], (0, 1, 0))


for s in (-1, 1):
    reflector(s)
finish('02 • Ruby corner reflectors')


# A folded lower apron with a pressed clearance arch over the exhaust.
rim = [(-655, 314), (-610, 302), (-465, 289), (-300, 286), (0, 286),
       (315, 286), (374, 287), (394, 291), (418, 313), (434, 320),
       (465, 325), (495, 320), (513, 312), (536, 291), (554, 287),
       (610, 302), (655, 314)]
def apron_depth(x, h):
    # The lower flange turns sharply under the body at the return.
    return 1963 + (h-300)*.58 + max(0, h-306)*.73 - (10+.2*max(0,h-308))*(x/655)**4


for i, (z, relief, mat) in enumerate([
    (55, -6, None), (42, 8, rubber), (36, 10, satin), (15, 9, rubber),
    (11, 14, steel), (6, 14, satin), (0, -8, groove),
]):
    # Returns under the existing bumper. The final fold rolls underneath.
    now = w.ring([(x, apron_depth(x, h+z)+relief, h+z) for x,h in rim])
    if i:
        for a, b in zip(prev[:-1], now):
            w.face(mat, [a, a+1, b+1, b])
    prev = now
finish('03 • Rolled apron with exhaust relief')


def turned(profile):
    for i, (radius, depth, mat) in enumerate(profile):
        now = w.ring([(465+radius*cos(j*tau/24), depth, 241-radius*sin(j*tau/24)) for j in range(24)])
        if i:
            w.bridge(mat, prev, now)
        prev = now


# Rolled end on the existing silencer and the clamp at the sleeve joint.
# Keep the wheel wells clear. The coupe already carries its own splash guards.
turned([
    (82, 1798, None), (85, 1802, steel), (85, 1812, alloy), (81, 1816, bright),
    (76, 1816, steel), (72, 1812, steel), (52, 1812, steel), (47, 1819, zinc),
    (44, 1826, steel), (41, 1826, steel),
])
turned([
    (40, 1944, None), (46, 1944, zinc), (47, 1947, bright), (47, 1961, alloy),
    (45, 1964, bright), (40, 1964, steel),
])
for h in (234, 248):
    w.box(zinc, 411, 1954, h, 24, 17, 5, 2)
w.rod(steel, (408, 1954, 222), (408, 1954, 254), 4, 8)
w.rod(alloy, (408, 1954, 225), (408, 1954, 232), 7, 6)
finish('04 • Silencer flange and split clamp')

# Offset towing eye welded to a dropped saddle below the apron.
w.box(steel, -339, 1910, 282, 94, 155, 40, 6)
w.box(rubber, -339, 1986, 282, 102, 12, 48, 4)
for u in (-373,-305):
    w.rod(zinc, (u, 1989, 282), (u, 2000, 282), 9, 6)
eye = [(-371, 1925, 277), (-371, 1965, 251)]
eye.extend([(-339-32*cos(i*pi/8), 1978+11*sin(i*pi/8), 233-34*sin(i*pi/8)) for i in range(9)])
eye.extend([(-307, 1965, 251), (-307, 1925, 277)])
w.tube(zinc, eye, 8.5, 8)
finish('05 • Rear tie-down loop')

# The rolled sleeve shares the existing bore, and its opening remains at
# TAILPIPE in car-brightwork.ts. The inside is both hollow and blackened.
turned([
    (42, 1988, None), (49, 1998, steel), (52, 2024, zinc), (52, 2069, alloy),
    (51, 2076, bright), (47, 2080, bright), (38, 2080, bright),
    (35, 2077, steel), (35, 2071, carbon), (35, 1988, carbon), (42, 1988, carbon),
])
finish('06 • Rolled outlet and sooted bore')
