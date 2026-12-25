"""Facial sections and blend shapes, in millimetres relative to the street."""
from bisect import bisect_right
from functools import lru_cache
from math import cos, exp, pi, sin

# Mouth corners, scalp and ears fit the same landmarks as the distant mesh.
# Each station is a half breadth and a succession of profile depths.
STATIONS = [
    # The lowest rings turn in behind the chin pad. Keep breadth
    # beneath the two sides of the chin before rounding back to the
    # throat, where the jaw is supported by the digastric muscles.
    (1458, 23,  80,  80,  79,  76, 69, 62, 52),
    (1462, 34,  97,  97,  96,  94, 88, 77, 52),
    (1471, 48, 107, 107, 105, 100, 88, 70, 42),
    (1483, 57, 110, 110, 107, 102, 89, 64, 30),
    (1495, 62, 110, 110, 108, 103, 88, 63, 26),
    (1504, 65, 115.4, 114.9, 111.8, 103, 88, 60, 23),
    (1510, 67, 115, 114, 111, 103, 88, 60, 21),
    (1515, 69, 118.3, 116.9, 112.4, 104, 89, 61, 20),
    (1521, 71, 116, 116, 112, 105, 90.3, 62.3, 20),
    (1530, 74, 115, 114, 111, 105.2, 91.6, 64.4, 19),
    (1535, 75.5, 117.6, 117.1, 112.5, 107.3, 94, 65.5, 18.6),
    (1540, 76.8, 128.9, 122.5, 112.4, 108.2, 95.4, 66.5, 18.3),
    (1546, 78.1, 133.7, 125.3, 112.7, 107.2, 95, 67.6, 18.1),
    (1556, 79.6, 128.8, 119.8, 110.5, 107.9, 96, 68, 18),
    (1570, 80, 120, 113, 106, 106, 96, 67, 18),
    (1578, 80, 118, 110, 104, 104, 93, 65, 18),
    (1587, 80, 117, 112, 107, 106, 95, 66, 17),
    (1597, 80, 116.5, 115.4, 113.2, 110, 97, 68, 17),
    (1626, 79, 112, 111, 110, 108, 94, 65, 16),
    (1646, 74, 103, 102, 100,  97, 84, 57, 14),
    (1660, 63,  91,  90,  88,  83, 73, 50, 12),
]
# Concentrate the mesh at small changes in curvature. Columns at the
# canthi are 1.5 mm apart. At the nostril a millimetre can separate
# the rolled edge, the floor and the transition to the septum.
PROFILES = {
    'chin': ([1458,1459.4,1462,1466,1471,1476,1480,1483,1486.5,1490,1495],
             (0,5,9,13,18,25,32,42,52,56,61,66,69,74,77,79,80)),
    'mouth': ([1499,1502,1504,1505,1506,1508,1509,1510,1511,1512.5,1513.25,1514,1515.5,1517,1519,1522,1526],
              (0,2,4,6,7.5,9,11,13,15,18,21,24,27,30,32,36,41,47,52,57,61,65,69,74,78,80)),
    'nose': ([1529,1532,1534,1535,1536,1537,1538,1539,1540,1541,1542,1543,1544,1545,1546,1547,1548,1551,1555,1559],
             (0,2,4,5.5,6.75,8,9,10,11.25,12.5,14,15.25,16.5,18,20,23,26,29,32,37,42,46,52,61,69,74,78,80)),
    'eye': ([1563,1567,1570,1571.4,1572.4,1573.25,1574,1576,1578,1580,1582,1584,1584.8,1585.8,1586.7,1587.8,1589,1592,1596],
            (0,4,8,12,15,16.5,18,19.5,21,22.5,24,25.5,27,28.5,30,32,34,36,38,40,42,44,46,47.5,49,51,54,58,63,69,74,78,80)),
    'brow': ([1600,1606,1612,1620,1628,1646,1660],
             (0,6,12,18,24,32,40,46,52,61,69,74,77,79,80))
}
HEIGHTS = [h for levels,_ in PROFILES.values() for h in levels]
COLUMNS = {h:row for levels,row in PROFILES.values() for h in levels}
# More closely spaced cross-sections through both lips and the
# turn under the tip of the nose. Use fewer stations on the broad
# planes of the cheek, keeping the lip vault and all lid rows intact.
for h in PROFILES['mouth'][0]:
    if h!=1510:
        COLUMNS[h]=tuple(x for x in COLUMNS[h] if x not in (30,36,57,65))
for h in PROFILES['nose'][0]:
    COLUMNS[h]=tuple(x for x in COLUMNS[h] if x not in (29,37,46,61))
# Keep the mastoid turn behind the ear round even where the cropped
# nape leaves it visible. Reclaim these samples from the covered scalp.
# A mastoid station is needed over the full height of the ear.
# Changing topology here used to leave a horizontal step under the
# sideburn. Only taper the arc inside the throat and above the brow.
BACK = {h: (pi/8,pi/4,pi/2) if 1471 <= h <= 1592 else (pi/4,pi/2) for h in HEIGHTS}


def meridians(h):
    # Monotonic coordinates around the whole head. The 80 mm lateral
    # landmark is where each profile meets the hidden cranial arc.
    front = COLUMNS[h]
    half = front + tuple(80 + 48*a/pi for a in BACK[h])
    return (*half,*(208-u for u in reversed(half[1:-1])))


def join(lower, upper, row_a, row_b):
    """Zip the two resolutions once at each transition. Match nearest
    meridians to avoid long diagonals across the cheek or the temple."""
    def middle(row,i):
        if i==len(row):
            return float('inf')
        return row[i] + (row[i+1] if i+1<len(row) else 208)
    i = j = 0
    while i<len(lower) or j<len(upper):
        a = lower[i%len(lower)]
        b = upper[j%len(upper)]
        an = lower[(i+1)%len(lower)]
        bn = upper[(j+1)%len(upper)]
        ta,tb = middle(row_a,i),middle(row_b,j)
        if ta==tb:
            yield (a,an,bn,b)
        elif ta<tb:
            yield (a,an,b)
        else:
            yield (a,bn,b)
        i += ta<=tb
        j += tb<=ta


def limit(t):
    return min(1, max(0, t))


def smooth(a,b,x):
    t = limit((x-a)/(b-a))
    return t*t*(3-2*t)


def bell(t,spread):
    return exp(-.5*(t/spread)**2)


def spline(x, knots, values):
    i = max(0, min(len(knots)-2, bisect_right(knots, x)-1))
    a,b = max(0,i-1), min(len(knots)-1,i+2)
    length = knots[i+1] - knots[i]
    t = (x - knots[i]) / length
    d0 = length*(values[i+1] - values[a])/(knots[i+1]-knots[a])
    d1 = length*(values[b] - values[i])/(knots[b]-knots[i])
    return values[i]+(values[i+1]-values[i])*t*t*(3-2*t)+t*(1-t)*(d0*(1-t)-d1*t)


def rim(u):
    # Exactly follow the separate mouth vault, even between its control points.
    stops = (0,9,18,32)
    i = min(2,bisect_right(stops,u)-1)
    def value(j):
        arc = 1-(stops[j]/32)**2
        return ((115,114,111,103)[j], .25*arc, (3.9 if j==1 else 2.5)*arc,
                -13.9*arc**.73)
    t = (u-stops[i])/(stops[i+1]-stops[i])
    return [a+(b-a)*t for a,b in zip(value(i),value(i+1))]


def orbital(x):
    """The exposed eye narrows to two canthi on a slightly rising axis."""
    e = (x-32)/16.5
    span = max(0,1-e*e)
    axis = 1578 + 1.2*e
    top = axis + 5.22*span**.73*(1-.11*e)
    bottom = axis - 4.08*span**.8*(1+.10*e)
    return e,span,top,bottom


def lid_row(x,h):
    # Wrap whole rows around the palpebral fissure. Preserve a small
    # separation at each corner and release the mesh towards the temple.
    e,span,top,bottom = orbital(x)
    weight = 1-smooth(.9,1.33,abs(e))
    if h <= 1574:
        change = (bottom-1574)*smooth(1560,1574,h)
    elif h >= 1584:
        change = (top-1584)*smooth(1597,1584,h)
    else:
        t = (h-1574)/10
        change = (bottom-1574)*(1-t)+(top-1584)*t
    return h + change*weight


def nose(x,h):
    # Curl each wing around a recessed, oblique nostril. The deep part
    # of the opening sits under the alar dome and meets the septum on a
    # steeper slope than the trailing edge.
    dx = x-9.37
    floor = h-1537.11-.262*dx+.074*dx*dx
    # The nostril is narrower at the septum, wider under the
    # cartilage of the ala. Ease the lower lip into the cheek.
    inlet = bell(dx,2.11+.41*smooth(-2,2,dx))*bell(floor,1.07+.19*smooth(-2,2,dx))
    wing = 6.41*bell(x-14.53,3.58)*bell(h-1541.17+.21*dx,4.6)
    rim = 1.52*bell(dx,3.21)*bell(floor-1.62,1.19)
    # The wing overlaps the lateral end of the nostril. A short
    # return towards the septum catches light above its lower sill.
    rim += .91*bell(dx-3.12,1.52)*bell(floor-.5,1.72)
    rim += .86*bell(dx+3.32,1.14)*bell(floor+.79,1.08)
    groove = 1.83*bell(x-18.92+.341*(h-1541),1.81)*bell(h-1541.7,5.42)
    sill = 1.07*bell(dx,3.42)*bell(floor+1.87,.93)
    base = 3.82*bell(x,3.23)*bell(h-1536.14,3.19)
    # Bring the two cartilage domes together in a rounded cap, with
    # a subtle break where the tip turns under into the columella.
    tip = 1.24*bell(x-3.73,3.51)*bell(h-1543.17,3.23)
    tip += .79*bell(x,4.39)*bell(h-1544.48,3.11)
    tip -= .43*bell(x-4.15,2.33)*bell(h-1543.7,3.01)
    # The outer wall drops behind the cartilage of the tip before
    # turning out into the ala. Preserve a bridge above the opening.
    base -= 1.92*bell(dx-.67,2.78)*bell(floor-4.62,2.97)
    bridge = 1.13*bell(x-11.92,4.1)*bell(h-1559,8.31)
    # The domes turn in below a slight break in the bridge. Round
    # each side of the tip, leaving a fine groove at the wing.
    dome = 1.39*bell(x-6.78,2.82)*bell(h-1544-.12*x,3.22)
    dome -= 1.19*bell(x-4.83,4.85)*bell(h-1553.7-.26*x,4.13)
    dome -= .79*bell(x-10.4,1.63)*bell(h-1543.9,2.06)
    # Broader cartilage above the tip turns gently into a narrower
    # bridge. The nostril openings and alar sill stay in place.
    dome += .89*bell(x-4.65,5.29)*bell(h-1550.29,3.7)
    dome -= 1.32*bell(x,5.55)*bell(h-1545.87,3.19)
    # Taper the bridge high up and flare above the paired domes.
    # The outer cartilage curves back into the wing without a step.
    dome -= .93*bell(x,7.46)*bell(h-1561.45,6.1)
    dome += .52*bell(x-8.13,4.67)*bell(h-1551.52,4.59)
    dome += .66*bell(x-3.4,3.89)*bell(h-1542.24,2.31)
    # Separate the lower end of the columella from the philtrum
    # without interrupting the soft round contour in profile.
    base += 1.08*bell(x,2.74)*bell(h-1534.8,1.78)
    base -= 1.02*bell(x-4.14,1.6)*bell(h-1535.14,2.1)
    base -= 1.11*bell(x-1.26,2.88)*bell(h-1531.04,1.54)
    return wing + rim + sill - 6.29*inlet - groove + base + tip - bridge + dome


def lips(x,h):
    # Twin summits of the Cupid's bow, a slightly fuller centre to the
    # upper lip, and a lip roll that narrows towards the commissure.
    u = x/26.8
    span = max(0,1-u*u)
    vermilion = h-1510
    summit = 5.53+1.5*bell(x-6.24,3.36)
    roll = vermilion-summit*span
    bow = (.81*bell(x-6.1,3.78)+.21*bell(x,11))*bell(roll,1.72)
    ridge = (.83*bell(x-5.52+.108*(h-1521),2.58)-.59*bell(x,3.8))*bell(h-1523,5.54)
    upper = (1.35*bell(x,4.88)+.71*bell(x-13.65,5.44))*bell(vermilion-3.45*span,2.32)
    lower = (1.29*bell(x-6.48,7.42)+.68*bell(x,12))*bell(vermilion+4.12*span,2.86)
    rim = .72*bell(vermilion+7.8*span,1.37)*span
    sulcus = .87*bell(x,13.1)*bell(h-1496.25-.006*x*x,3.86)
    corner = 1.92*bell(x-25.75,3.3)*bell(h-1509.72,3.41)
    # Carve a little under both rolled edges, particularly where the
    # seam disappears into the outer corners of the mouth.
    cleft = .86*bell(vermilion,.84)*bell(x-13,10)
    # The tubercle of the upper lip sits below the peaks of the
    # philtrum. Bring it gently forward and flatten the two peaks,
    # then turn the lower lip into the chin along a wider curve.
    bead = .82*bell(x,3.43)*bell(vermilion-2.47,1.57)
    flatten = 1.06*bell(x-6.47,4.21)*bell(vermilion-6.23,2.02)
    ledge = .79*bell(x-10.6,8.4)*bell(vermilion+7.29-.011*x*x,2.06)
    ledge += .47*bell(x,9.63)*bell(vermilion+11.19,3.71)
    # Turn the centre of the upper lip down over the contact line.
    # Its tubercle projects beyond two smaller recesses, while the
    # lower pad rises softly to either side of the centre groove.
    curl = 1.34*bell(x,3.87)*bell(vermilion-2.81,1.92)
    curl -= 1.03*bell(x-6.22,2.89)*bell(vermilion-3.66,1.84)
    curl += 1.02*bell(x-11.56,4.4)*bell(vermilion-3.65,2.21)
    curl += .93*bell(x-6.72,5.09)*bell(vermilion+3.69,2.08)
    curl -= .79*bell(x-2.71,5.19)*bell(vermilion+7.28,2.01)
    # Blend the two pads across the midline. Let the upper edge
    # roll towards the philtrum rather than coming out to a point.
    curl -= 1.23*bell(x,6.64)*bell(vermilion-3.63,1.83)
    curl -= .73*bell(x-6.17,3.3)*bell(vermilion-5.21,1.79)
    curl += .75*bell(x,5.23)*bell(vermilion-6.12,1.86)
    curl += .43*bell(x,3.75)*bell(vermilion+4,2.73)
    curl -= .93*bell(x-7.33,4.11)*bell(vermilion+4.4,2.21)
    # Let the corners of the lower lip turn towards the seam. Its
    # wet edge faces upwards, while the upper one shades the cleft.
    curl -= .86*bell(x-8.7,4.24)*bell(vermilion+4.1,2.69)
    curl += .7*bell(x-4,6.38)*bell(vermilion+1.93,1.09)
    curl += .55*bell(x-4,5.8)*bell(vermilion-1.81,1.03)
    # Roll the inner edges forward before they turn towards the
    # contact line. The lower roll is broad under the outer peaks
    # of the bow and recedes into a small dip at the centre.
    curl += (1.03*bell(x-13.38,4.11)+.86*bell(x-5.74,3.6))*bell(vermilion+4.23*span,1.47)
    curl -= .53*bell(x,2.58)*bell(vermilion+4.72,1.98)
    curl += .85*bell(x-15.81,5.18)*bell(vermilion-3.41*span,1.53)
    curl -= .76*bell(x-10.1,3.32)*bell(vermilion-5.54*span,1.53)
    curl += .59*bell(x-4.24,4.02)*bell(vermilion-6.86,1.77)
    return bow + ridge + upper + lower - rim - sulcus - corner - cleft + bead - flatten + ledge + curl


def socket(x,h):
    # A convex globe visible between two rolled margins. The upper lid
    # falls further over the eye at the inner corner, where the fold at
    # the bridge covers the start of the lash line.
    e,span,top,bottom = orbital(x)
    t = h-1578-1.2*e
    d = x-32
    globe = 4.28*bell(d,9.1)*bell(t,6.3)
    lens = 1.12*bell(d,4.53)*bell(t,3.95)
    fold = 2.27*bell(x-16.13-.29*t,1.51)*bell(t-1.71,4.35)
    corner = 1.82*bell(x-19.05,1.92)*bell(t,1.75)
    # The skin above the eye folds back before rising to the brow. Vary
    # the width of the crease as the lid grows thinner at either corner.
    a = h-top
    b = bottom-h
    # Overhang the corneal dome at the lash roots. The outer third
    # folds down before rolling back over the upper tarsal plate.
    bank = smooth(-.51,.79,e)
    lip = (2.3+.54*bank)*bell(a-.66,.78) - .48*bell(a+.76,.62)
    plate = 1.51*bell(a-1.86,1.36)
    # A shallow fold at the bridge shelters the inner corner. The
    # crease deepens over the outer third where the lid doubles back.
    crease = (1.51+1.06*smooth(-.69,.28,e))*bell(a-3.45-.82*e,1.05)
    plate += 1.23*bell(a-4.84-1.17*e,1.36)*bell(d-3.42,9.3)
    lower = (1.83+.36*bank)*bell(b-.57,.74)-.25*bell(b+.59,.66)
    # Vary the line of the lower fold from the inner canthus to
    # the outer corner. The second roll runs below the tear line.
    edge = b-2.13-.96*e+.54*e*e
    lower += (1.04*bell(edge,.94)-.89*bell(edge-1.59,.81))*bell(d,12.14)
    shelf = .71*bell(b-2.43,1.42)-1.17*bell(b-4.85,.98)
    # Fade out before the temple so there is no contour that carries
    # horizontally across the whole cheek when the head turns.
    z = globe + lens + fold - corner + span**.76*(lip + plate - crease + lower + shelf)
    z -= 1.03*bell(x-47,2.63)*bell(t,1.71)
    z += 1.73*bell(x-38,13)*bell(h-1596.7+.006*(x-36)**2,5.19)
    z -= 1.38*bell(x-22,7.35)*bell(h-1567+.39*(x-22),3.05)
    # A second, softer return over the outer lid. Turn the nasal
    # end under the inner fold. Both sweeps stop short of the eye
    # opening and the calibrated seats of the moving lashes.
    hood = a-5.18-.114*(x-32)+.012*(x-32)**2
    z += (.96*bell(hood,1.67)-.53*bell(hood+2.07,1.23))*bell(x-36.3,8.48)*smooth(1.4,3.4,a)
    epicanthus = x-17.51-.23*t-.016*t*t
    z += (.83*bell(epicanthus,1.67)-.38*bell(epicanthus-2.41,1.45))*bell(t-2.84,4.38)*smooth(1.6,4.9,a)
    # Continue into the temple with a sweeping hood. The underside
    # turns down towards the canthus, clear of the moving wet edge.
    outer = bell(x-43.7,7.43)*smooth(1.82,4.53,a)
    ledge = h-1589.6-.24*(x-38)+.021*(x-38)**2
    z += outer*(1.62*bell(ledge,2.16)-.83*bell(ledge+3.87,1.56))
    # A short concavity around the corner makes room for the tear
    # duct. The skin beside it then curves back into the bridge.
    duct = x-17.61-.25*t
    z += (.87*bell(duct+1.6,1.47)-1.28*bell(duct-1.19,1.38))*bell(t+.19,2.29)
    z += 1.76*bell(x-49.44,4.14)*bell(t-2.28+.18*(x-48),2.11)
    return z


def planes(x,h,side):
    """Secondary contours below the orbital rim, in head space.
    Keep the calibrated upper lid, brows and lash seats intact."""
    if h>=1574:
        return 0
    _,span,_,bottom = orbital(x)
    # The lower lid has a second, shallow roll over the inferior orbital
    # rim. The palpebromalar groove turns down towards the nose, then
    # sweeps outwards across the cheek. Feather the ends under the skin.
    lower = bottom-h
    lid = .82*bell(lower-2.18-.12*side,1.14)*span
    lid -= .55*bell(lower-4.72,1.05)*span
    trough = h-1564.55 + .42*(x-27) - .014*(x-27)**2
    orbit = 1.05*bell(trough-2.63,2.27)-1.21*bell(trough,1.58)
    lid += .52*orbit*bell(x-32.74,10.88)
    # A short roll over the lower orbital rim merges with the
    # cheek pad. Taper its outer edge up towards the temple. Leave
    # a little irregularity where the groove meets the inner fold.
    bag = h-1569.23+.057*(x-32)-.014*(x-32)**2-.28*side
    lid += (1.27*bell(bag,1.96)-.78*bell(bag+3.11,1.61))*bell(x-34,9.6)
    lid -= .94*bell(x-17.5+.43*(h-1568),3.48)*bell(h-1567,4.65)
    # Hide the cartilage bridge in a soft cheek pad. The cheekbone
    # climbs towards the ear while the pad follows the crease below.
    z = .97*bell(x-32.43,12.81)*bell(h-1548.8-.43*(x-31),13.6)
    z -= .59*bell(x-49.81,12.7)*bell(h-1533.9-.45*(x-48),15.3)
    z += .57*bell(x-56.13,9.7)*bell(h-1548.21-.35*(x-54),7.2)
    fold = x-20.1+.46*(h-1533.4)+.008*(h-1525)**2-.56*side
    z += (1.03*bell(fold-4.23,3.46)-.73*bell(fold,1.72))*bell(h-1524.87,9.55)
    # Roll around the lateral nostril before blending into the upper
    # lip. A shallow break between the paired tip domes catches the sky.
    z -= .88*bell(x-14.78+.56*(h-1546),2.65)*bell(h-1546.21,3.14)
    z -= .47*bell(x,2.35)*bell(h-1544.4,2.74)
    z += .62*bell(x-6.75,2.08)*bell(h-1543.34-.23*side,2.47)
    z += .51*bell(x-10.2,3.46)*bell(h-1534.17-.32*(x-10),1.51)
    # Philtral columns flow into the peaks of the Cupid's bow. Roll
    # over the wet margin before the much broader, softer lower lip.
    crest = h-1516.2+.011*x*x-.93*bell(x-6.81,2.73)
    z += (.51*bell(crest,1.47)-.38*bell(crest-2.14,1.54))*bell(x-7,8.1)
    z += .56*bell(x-5.43+.086*(h-1520),1.31)*bell(h-1523,3.74)
    z += .54*bell(x-9.31,5.37)*bell(h-1505.9-.005*x*x,1.81)
    z -= .51*bell(x,2.22)*bell(h-1505.3,2.97)
    # Turn the orbicularis around the corner of the mouth. Either
    # side of the centre groove, the lower lip rolls into two pads.
    z += 1.11*bell(x-12.1,5.7)*bell(h-1504.4-.17*(x-12.1),2.71)
    z -= .78*bell(x-15.1,6.8)*bell(h-1500.54-.16*(x-15.1),2.52)
    z += (.98+.22*side)*bell(x-4.79,3.06)*bell(h-1514.4-.11*x,2.25)
    z += 1.14*bell(x-21.53,4.61)*bell(h-1515.14+.29*(x-21),4.1)
    z -= .99*bell(x-26.42-.26*(1510-h),2.79)*bell(h-1505.6-.65*side,5.11)
    z += 1.06*bell(x-20.4,4.36)*bell(h-1498.32,4.47)
    # The muscle around the mouth has a shallow pit just behind each
    # corner. Its outer bank continues into the cheek, well before the
    # edge of the jaw. Preserve the registered mouth seam in section().
    pit = x-25.16+.16*(h-1510)-.75*side
    z += (1.41*bell(pit-6.5,5.2)-.87*bell(pit,2.84))*bell(h-1511.27+.95*side,5.36)
    z += (.77+.27*side)*bell(x-14.58,3.62)*bell(h-1515.42+.083*x,2.84)
    z -= .63*bell(x-11.47,4.42)*bell(h-1520.15+.093*x,1.77)
    z += (.63-.16*side)*bell(x-6.8,3.87)*bell(h-1505-.074*x,1.58)
    # The corners hook inward below the outer lip. Soften the
    # shelf where the lower lip rolls into the pad of the chin.
    z += (.84+.18*side)*bell(x-29.66,4.52)*bell(h-1508.17,6.71)
    z += 1.07*bell(x-8.12,7.93)*bell(h-1498.01-.055*x,3.72)
    z += .73*bell(x-9.77,8.15)*bell(h-1483.1-.44*side,6.24)
    return ((lid+z)*smooth(0,1.78,lower)*smooth(1480,1490,h)
            + .62*bell(x-8.7,7.72)*bell(h-1476.35,6.11))


def orbit_and_cheek(x,h,side):
    """Broad transitions between the bony orbit, nose and cheek.
    The moving margins of the eyelids remain on the ocular surface."""
    if h > 1584:
        # The medial end of the brow turns down into the glabella.
        # The two tails clear the socket at slightly different heights.
        shelf = h-1597.2-.23*(x-29)+.009*(x-29)**2-.79*side
        ridge = 2.24*bell(x-25.4,15.1)*bell(shelf,5.12)
        ridge += 1.23*bell(x-48,10.7)*bell(shelf+1.62,3.61)
        ridge -= 1.19*bell(x-34.6,14.3)*bell(shelf+6.84,2.29)
        ridge += 1.17*bell(x-8.4,5.6)*bell(h-1594.35+.45*x,7.24)
        ridge -= .79*bell(x-12.6,2.91)*bell(h-1592.91-.16*x,5.45)
        # Extend the hood past the outer corner. A narrow turn
        # beneath it catches the side light above the moving lid.
        hood = h-1592.2+.17*(x-37)+.008*(x-37)**2+.45*side
        ridge += (1.84*bell(hood,2.78)-1.03*bell(hood+2.93,1.42))*bell(x-45,8.21)
        return ridge*smooth(1585,1591,h)
    if h > 1571:
        return 0
    # Under the eye the fatty cheek meets the flatter outside plane
    # along a diagonal. A little asymmetry survives a frontal view.
    pad = h-1545.4-.52*(x-29)-.92*side
    cheek = (1.53-.52*side)*bell(x-34.9,13.8)*bell(pad,13.18)
    cheek -= 1.31*bell(x-53.9,8.9)*bell(pad+1.7,6.24)
    cheek += 1.28*bell(x-46,11.4)*bell(pad+19.1,9.8)
    # The side wall of the bridge eases into a narrow groove at the
    # alar base. Raise the cheek just outside the curved fold.
    alar = x-17.8+.38*(h-1539)+.012*(h-1539)**2-.37*side
    cheek += (1.79*bell(alar-4.52,4.62)-1.28*bell(alar,1.84))*bell(h-1538,7.81)
    cheek -= 1.03*bell(x-13.61+.16*(h-1550),4.6)*bell(h-1553.2,9.7)
    cheek += 1.33*bell(x-21.1,5.43)*bell(h-1550.8,8.31)
    # The malar eminence sits just outside the iris and turns back
    # under the temple, separate from the softer pad around the mouth.
    cheek += 1.52*bell(x-46.23,11.83)*bell(h-1556.14-.28*(x-44),8.81)
    cheek -= .61*bell(x-58.1,7.36)*bell(h-1569.25,10.49)
    cheek += 1.33*bell(x-35.41,13.53)*bell(h-1533.13,10.18)
    # A narrow transition across the lateral nose. The wing overlaps
    # the upper cheek pad, and the softer volume bends around it.
    join = x-17.5+.32*(h-1540)+.16*side
    cheek += (1.07*bell(join+1.67,3.12)-.91*bell(join-2.69,2.17))*bell(h-1541,4.74)
    cheek += .74*bell(x-26.23,8.81)*bell(h-1557-.49*x+13,6.89)
    # A shallow tear trough separates the cushion under the eye
    # from the upper cheek and curves up beneath the orbital rim.
    trough = h-1559.2+.22*(x-29)-.015*(x-29)**2-.42*side
    cheek += (.83*bell(trough-4.1,4.91)-.97*bell(trough,2.44))*bell(x-28.16,13.88)
    cheek += 1.09*bell(x-48.51,10.7)*bell(h-1551.61,13.1)
    # Reserve the sharper turn for the nose and orbital rim. The
    # malar pad meets both on a flatter plane in three-quarter view.
    envelope = smooth(14.8,30,x)*smooth(68,44,x)
    return cheek*(1-.64*envelope)*smooth(1571,1566,h)*smooth(1514,1525,h)


def features(x,h,side):
    z = nose(x,h) + lips(x,h)
    # Give the zygoma its own plane, with a hollow below it, rounded
    # cheeks on either side of the nose and a soft fold by the mouth.
    z += 1.54*bell(x-46,14.67)*bell(h-1552-.13*(x-44),14.13)
    z -= .94*bell(x-48,13.1)*bell(h-1523-.35*(x-46),15.72)
    z += 1.88*bell(x-31,7.3)*bell(h-1530,12.76)
    z -= 1.34*bell(x-21+(h-1532)*.42,3.43)*bell(h-1525,11.61)
    z += 1.13*bell(x-5.6,9.06)*bell(h-1480.4,8.5)
    z += 1.48*bell(x-15.61,7.5)*bell(h-1488.1-.19*(x-15.6),6.35)
    z -= .83*bell(x-24.7,4.78)*bell(h-1497.42-.67*(x-24.7),7.39)
    z -= 1.85*bell(x-62,7.31)*bell(h-1596,13.26)
    z += socket(x,h) + planes(x,h,side) + orbit_and_cheek(x,h,side)
    # Let the supporting cheek turn gradually back into the temple.
    # The flesh either side of the upper lip follows the curve
    # around the mouth instead of flattening beside the nose.
    muscle = x-25.51+.29*(h-1527)-.47*side
    z += (.91*bell(muscle-4.21,4.12)-.77*bell(muscle,2.74))*bell(h-1523.4,9.7)
    z += (.83+.19*side)*bell(x-41.6,8.8)*bell(h-1534,13.8)
    z -= 1.37*bell(x-53.71,7.3)*bell(h-1510.44-.36*(x-51),15.6)
    # The wings and upper lip have a slight natural bias. Fade
    # into the matched seam, nose tip and orbital surface.
    z += side*(.73*bell(x-15.76,4.32)*bell(h-1541,4.31)
               +.48*bell(x-9.6,4.94)*bell(h-1515.2,2.7))
    _,span,top,bottom = orbital(x)
    # Bring the upper and lower margins together, easing into the surrounding skin.
    # Across the visible cornea a linear ramp keeps every pair of
    # neighbouring rows in order even when fully shut.
    # Meshopt rounds the exported heights to 0.061 mm increments. Leave
    # at least 0.1 mm for each of the five compressed strips, including
    # at the narrow corners where a fixed percentage can reverse a face.
    aperture = top-bottom
    squeeze = min(.94,1-.5/max(.5,aperture))
    shut = 1.46*span*smooth(1565,bottom,h) - squeeze*min(aperture,max(0,h-bottom))
    shut *= smooth(1596,top,h)
    return z, shut


def section(h):
    heights,*depths = zip(*STATIONS)
    width,*profile = [spline(h,heights,p) for p in depths]
    # The finer stations above and below the mouth and eyes describe
    # their local contours only. Keep the outer cheek and jaw on broad
    # sections to prevent horizontal ridges leading into the hairline.
    outer = [p for p in STATIONS if p[0] not in (1504,1510,1515,1535,1540,1570,1587)]
    coarse,*sections = zip(*outer)
    cheek = [spline(h,coarse,p) for p in sections[1:]]
    jaw_width = spline(h,coarse,sections[0])
    sweep = (jaw_width-width)*smooth(1492,1507,h)*smooth(1535,1518,h)
    widths = COLUMNS[h]
    ring = 2*(len(widths)+len(BACK[h])-1)
    for i in range(ring):
        j = min(i,ring-i)
        side = -1 if i>ring//2 else 1
        level = h
        jaw = lid = gap = lift = 0
        if j < len(widths):
            u = widths[j]
            # Keep the seam exactly registered to the moving mouth
            # vault, blending out to the broader jaw stations beyond it.
            x = u*(width+sweep*smooth(32,46,u))/80
            level = lid_row(x,h)
            depths_here = profile if level == h else [spline(level,heights,p) for p in depths[1:]]
            # Continue the section through the bridge with a mirror knot
            # so the two halves meet with a horizontal tangent.
            z = spline(u,(-9,0,9,18,32,52,69,80),(depths_here[1],*depths_here))
            # The outer stations measure the cheek. They should already
            # dominate where the lips disappear at the corner.
            fade = smooth(24,43,u)
            if fade:
                flat = spline(u,(0,9,18,32,52,69,80),cheek)
                z += fade*(flat-z)
            if u>69:
                z = cheek[-1]+(cheek[-2]-cheek[-1])*((80-u)/11)**.6
            # The masseter rounds out the lower hinge of the jaw. The
            # hollow below the cheekbone narrows where it meets the ear.
            jawline = bell(h-1507.2,17.38)*smooth(32,62,u)*smooth(1569,1561,h)
            x += (2.12+.41*side)*jawline*smooth(81,71,u)
            x -= 1.27*bell(h-1536.92,14.1)*smooth(35,67,u)*smooth(1569,1561,h)
            detail,lid = features(x,level,side)
            # Offset the bridge and fleshy tip together. Vanish at
            # the inner canthus and above the registered lip seam.
            drift = .83*bell(h-1546,12.83)-.39*bell(h-1561,8.9)
            x += side*drift*smooth(19,4,x)*smooth(1572,1564,h)*smooth(1538,1544,h)
            # Only the lip seam meets the animated mouth vault. Fading
            # the entire row introduces a horizontal ridge on the cheek.
            z += detail*max(smooth(0,2.7,abs(h-1510)),smooth(30,34,u))
            # The last few millimetres of the lip roll disappear into
            # the cheek. Ease into the fixed corner across several rows,
            # including the neighbouring cheek, to avoid a horizontal
            # ridge trailing out of the crease.
            z += .94*bell(u-32,3.17)*bell(h-1510,2.15)
            if u<=32:
                seam,gap,lift,drop = rim(u)
                if h==1510:
                    z,jaw = seam,drop
                elif h<1510:
                    jaw = drop*smooth(1500,1510,h)
                else:
                    jaw = lift*(1-smooth(1510,1533,h))
            if h<1510:
                arc = max(0,1-(x/26.8)**2)
                chin = limit((1510-h)/28)
                travel = -15*limit((z-21)/90)*(chin+(1-chin)*arc)
                jaw += travel*smooth(1510,1500,h)
        else:
            angle = BACK[h][j-len(widths)]
            # Tuck the low rear arc into the neck. The medial end is
            # almost inside the neck stock before the jaw pivots.
            turn=smooth(1460,1492,h)*smooth(1549,1499,h)
            breadth=(width+sweep)*(1-.183*turn*sin(angle))
            x,z=breadth*cos(angle),cheek[-1]-.91*breadth*sin(angle)
        # The body of the mandible runs almost horizontally from
        # the chin to the jaw angle. Only behind that angle does the
        # ramus turn up towards the ear. Bring the back of the skull
        # up inside the nape, leaving room for the neck to rotate.
        throat = smooth(92,18,z)
        hinge = smooth(26,-19,z)
        angle = smooth(25,64,x)
        y = level+7.8*smooth(1542,1450,h)*throat
        y += 4.52*smooth(1532,1452,h)*angle
        y += (15.72+.59*side)*smooth(1462,1488,h)*smooth(1549,1487,h)*hinge
        y += 1.37*smooth(1460,1472,h)*smooth(1511,1480,h)*angle
        # The small cushion beneath the chin turns inwards before
        # rolling back to the neck. Move the centre and both lobes
        # together, leaving the fitted lip and its blend shape free.
        pad = bell(x-12.2,12.8)*bell(h-1471.4,10.27)
        y -= (.87*bell(h-1459.55,2.37)+.75*pad)*smooth(54,89,z)
        y += 1.91*bell(h-1459.7,8.9)*smooth(66,92,z)
        z += (1.95*pad-.63*bell(x,5.8)*bell(h-1475,6.21))*smooth(74,99,z)
        # Flesh below the cheek bone softens the corner of the jaw,
        # fading into a slight hollow where the ear lobe attaches.
        body = bell(h-1508.6,18.8)*bell(z-49,19.1)
        x += (1.36*body-.85*bell(h-1516.4,9.8)*bell(z-18.5,10))*angle
        # Round out the mandibular angle below the ear. The great
        # sweep from the chin to the lobe has a shallow notch before
        # the muscle turns up into the cheek. Move the skin around the
        # corner as a whole, without stretching the lip or lid seats.
        corner = bell(z-24,22.9)*bell(h-1494.3,19.8)*smooth(32,59,x)
        notch = bell(z-57,14)*bell(h-1483,10.7)*smooth(25,53,x)
        x += (3.51+.66*side)*corner-.71*notch
        y += 1.67*notch-3.13*corner
        # Round the transition between the two mental pads and the
        # back of the ramus. The lower edge carries a slight cant
        # even in a neutral expression.
        jaw_pad = bell(h-1481.4,15.76)*bell(z-54,26.11)*smooth(21,46,x)
        x += (2.2-.52*side)*jaw_pad
        y -= (2.34+.51*side)*jaw_pad
        x += 1.16*bell(h-1526.8,13.4)*bell(z-59.51,17.82)*angle
        # A tapering cheek pad over the ascending ramus, with a narrow
        # depression in front of the ear where the temple turns back.
        arch = bell(z-51,22.1)*bell(h-1551-.17*(z-50),8.6)
        hollow = bell(z-39,13.2)*bell(h-1565+.15*(z-49),10.1)
        x += (1.59*arch-1.24*hollow)*smooth(54,73,x)
        # Turn the chin up towards the lower lip. The skin at its
        # sides curves back a little earlier than the central pad.
        # Keep the larynx and the attachment below the ear still.
        chin = smooth(58,92,z)*smooth(1500,1471,h)*smooth(1460,1471,h)
        y += chin*(3.75+1.3*smooth(11,36,x))
        # Keep the paired mental pads broad enough to meet
        # the rising jaw before the cheek starts to narrow.
        z += 3.85*bell(x-20,6.67)*bell(h-1471,7.1)*chin
        x *= 1-.035*chin*smooth(13,37,x)
        # Skin turns under the root of the auricle. The low ridge
        # carried by the jaw rises towards the tragus, then flattens
        # beneath the hollow just in front of it. Preserve jaw motion.
        join = smooth(51,72,x)
        parotid = bell(z-31.5-.23*(h-1526),15.9)*bell(h-1526,17.4)
        hollow = bell(z-22.3,10.5)*bell(h-1545,12.6)
        pad = bell(z-10.5,11.6)*bell(h-1514.8,12.23)
        x += join*((2.1+.32*side)*parotid-1.49*hollow+1.31*pad)
        # The cheekbone crosses from the ear towards the lower orbit.
        # Support its height in front and let the lower third recede.
        turn = smooth(37,61,x)*smooth(91,63,z)
        arch = bell(h-1552.6-.23*(z-50),10.3)*bell(z-54,22.2)
        valley = bell(h-1533-.24*(z-50),13.6)*bell(z-58,15.3)
        x += (1.34*arch-1.43*valley)*turn
        z += (.97*arch-1.2*valley)*turn
        # Continue the lower angle into the chin with a long smooth
        # contour that recedes below the corner of the lips.
        sweep = smooth(15,56,x)*smooth(1510,1483,h)*smooth(1459,1473,h)
        x -= (1.34+.48*side)*sweep
        y += (3.37+.42*side)*sweep
        # Ease the nape into the neck stock below the occiput.
        # Tuck the low rear rim inside the neck, behind the helix.
        nape = smooth(-5,-36,z)*smooth(1564,1522,y)
        z += nape*(11.5+3.4*smooth(1503,1534,y))
        x *= 1-.083*nape
        # The face ends in an open ring under the crown. Recede the
        # hidden temples before the widest part of the shorter cuts,
        # keeping the exposed forehead full up to the parting.
        hidden = smooth(1606,1660,h)*smooth(16,57,x)
        x *= 1-.218*hidden
        z -= .126*(z-14)*hidden + 10*smooth(1646,1660,h)*smooth(36,85,z)
        yield (side*x,y,z),jaw,lid,(gap,lift) if h==1510 else (0,0)


@lru_cache(maxsize=2)
def _margin(upper):
    h = 1584 if upper else 1574
    return tuple(section(h))[:len(COLUMNS[h])]


def eyelid(x,upper=True):
    """Interpolate actual skin edges for the lash roots in millimetres."""
    widths = COLUMNS[1584 if upper else 1574]
    u = abs(x)
    i = bisect_right(widths,u)-1
    t = (u-widths[i])/(widths[i+1]-widths[i])
    (_,y,z),jaw,lid,_ = _margin(upper)[i]
    (_,y1,z1),jaw1,lid1,_ = _margin(upper)[i+1]
    return (x,y+t*(y1-y),z+t*(z1-z)),jaw+t*(jaw1-jaw),lid+t*(lid1-lid)
