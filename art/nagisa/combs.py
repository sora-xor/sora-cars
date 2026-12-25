"""The barber's study. All points are in millimetres, +Z towards the street."""
from math import cos, exp, pi, sin, sqrt
from random import Random

CUTS = ('Feathered crop', 'Side part', 'Pageboy', 'Gathered sweep', 'Silver temples')
# Front edge, over the temple, back over the ear, and down to the nape.
ANGLES = (0,.35,.65,.9,1.08,1.20,1.36,1.5,1.68,1.84,2.05,2.3,2.68,pi)
HEMS = [
    (1631,1623,1611,1599,1588,1571,1579,1585,1578,1551,1521,1508,1493,1490),
    (1644,1639,1631,1614,1595,1578,1582,1586,1578,1559,1539,1519,1509,1505),
    (1631,1623,1610,1582,1538,1478,1454,1442,1437,1432,1423,1408,1392,1386),
    (1642,1639,1628,1607,1588,1573,1579,1586,1579,1562,1541,1530,1532,1532),
    (1649,1644,1636,1611,1593,1580,1582,1587,1577,1556,1531,1523,1514,1513),
]
N = 64
LEVELS = (0,.026,.066,.122,.20,.30,.40,.51,.615,.719,.81,.888,.946,.98,.996)
PART = (.255,-.425,.168,.31,-.23)


def slope(row,i):
    """Ease the arc over the ear without overshooting the sideburn."""
    if i in (0,len(row)-1):
        return 0
    left = (row[i]-row[i-1])/(ANGLES[i]-ANGLES[i-1])
    right = (row[i+1]-row[i])/(ANGLES[i+1]-ANGLES[i])
    return 2*left*right/(left+right) if left*right>0 else 0


SLOPES = [[slope(row,i) for i in range(len(row))] for row in HEMS]


def limit(x):
    return min(1,max(0,x))


def ease(x):
    t = limit(x)
    return t*t*(3-2*t)


def edge(cut, a):
    q = abs((a+pi)%(2*pi)-pi)
    v = HEMS[cut]
    k = next(k for k in range(1,len(ANGLES)) if ANGLES[k]>=q)
    span = ANGLES[k]-ANGLES[k-1]
    t = (q-ANGLES[k-1])/span
    m = SLOPES[cut]
    h = v[k-1]+(v[k]-v[k-1])*ease(t)
    h += t*(1-t)*span*((1-t)*m[k-1]-t*m[k])
    parting = exp(-((a-PART[cut])/.19)**2)
    front = max(0,cos(a))
    tilt = (-5,7,3,-4,5)[cut]*sin(2*a)
    uneven = 2.3*sin(9*a+.93*cut)+1.43*sin(15*a-1.42)
    # Clear the brows below the swept fringe, expose the temples where
    # the mature cut turns back and stagger the two sides of the bob.
    h += ((12,13,7,8,6)[cut]*parting+tilt)*front+uneven
    # Follow the two banks of the part instead of cutting horizontally.
    # The crop falls over the right brow, the side part rises on that
    # side and the pageboy has a softer scalloped return to its edge.
    if cut in (0,1,2):
        h += (7.2,-6.5,5.8)[cut]*sin(3.8*a+(.65,-.16,.72)[cut])*front**2
        h += (4.2,2.7,2.1)[cut]*cos(7.6*a-.75)*front**2
    # Unequal scallops left by the comb. The longer bank covers the
    # root of the short one. Each break carries through the foundation,
    # the swept sections and the separate fibres over them.
    fore = ease((1.33-q)/.52)
    notch = 1.71*sin(13*a+1.16*cut)+.94*cos(20*a+.53*cut)
    if cut==0:
        notch -= 8.6*exp(-((a+.2)/.31)**2)
        notch += 5.7*exp(-((a-.57)/.29)**2)
    elif cut==1:
        notch -= 7.4*exp(-((a-.54)/.34)**2)
        notch += 5.3*exp(-((a+.62)/.26)**2)
    elif cut==2:
        notch -= 8.3*exp(-((a-.48)/.29)**2)
        notch += 6.1*exp(-((a+.61)/.26)**2)
    elif cut==3:
        notch += 5.7*exp(-((a+.63)/.36)**2)-4.3*exp(-(a/.16)**2)
    # A long, low bank falls off the part on the feathered cuts. Leave
    # an opening over one eye, with a shorter return on the opposite side.
    if cut<3:
        low = (-.21,.38,.55)[cut]
        notch -= (7.1,8.3,5.3)[cut]*exp(-((a-low)/.48)**2)
        notch -= 4.3*exp(-((a+.61)/.23)**2)
    h += fore*notch
    if cut!=2:
        # Grow a narrow point just ahead of the ear. Its position
        # follows the direction in which the short hairs were combed.
        point = (1.21,1.18,0,1.24,1.23)[cut]+.021*sin(a)
        # Split sideburns. A longer lock sits in front of the ear
        # and a second shorter one breaks backwards over its root.
        h -= (14,17,0,8,13)[cut]*exp(-((q-point)/.119)**2)
        h -= (4,9,0,3,6)[cut]*exp(-((q-1.36)/.059)**2)
        h -= (6,9,0,3,7)[cut]*exp(-((q-2.13)/.26)**2)
    if cut==4:
        h += 8.4*exp(-((q-.71)/.26)**2)
    if cut==2:
        h += (7*sin(3*a)+4*sin(6*a+.2))*ease((1540-h)/94)
    # Lower the near bank where it meets the temple. Offset the
    # little scallops at either end so the fringe has no flat rim.
    h -= (1.4,6.8,4.,10.3,10.5)[cut]*exp(-((q-.54)/.58)**2)
    # The mass under the bangs rises earlier than the wisps. Open
    # the parting so the fringe falls diagonally across the brow.
    if cut<3:
        lock = exp(-((a-(-.56,.56,-.46)[cut])/.34)**2)
        h += fore*((10.4,8.2,11.1)[cut]*parting-8.1*lock)
    h += (1.73*sin(24*a+cut)+1.91*sin(11*a-1.2*cut))*fore
    # Graduation follows the diagonal of the cut. Leave a window at
    # the high temple and more weight in the opposite bank. The low
    # point is on a different side on the pageboy and side part.
    bank = (-1,1,-1,-1,1)[cut]
    visible = (1-bank*sin(a))*.5
    opening = exp(-((a-PART[cut]-.12*bank)/.415)**2)
    h += fore*((6.,3.,5.,2.,.8)[cut]*opening + (11,10,8,6,4)[cut]*visible)
    if cut!=2:
        # Taper the mastoid above the leading end of the cropped nape.
        # Keep the longer growth at the centre of the neck.
        behind = exp(-((q-2.152)/.335)**2)
        h += behind*(11.2,8.4,0,5.8,6.3)[cut]
        h -= ease((q-2.43)/.56)*(2.6,4.7,0,2.1,4.8)[cut]
    return h


def seam(cut,a,t):
    """Narrow shadow in the part, curving back from the forehead."""
    return a-PART[cut]+(.10,.14,.05,-.05,.11)[cut]*sin(pi*t)


def trim(cut,a,t):
    """Growth from the lower edge to the crown. Sweep from a fork at
    the part, with independently lifted waves and a turned-under hem."""
    y0 = edge(cut,a)
    top = (1707,1704,1708,1706,1700)[cut]
    front = max(cos(a),0)
    step = max(0,1-t)
    beta = t*(1-t)*4
    h = y0 + (top-y0)*t
    angle = a - (.216,-.24,.122,.193,-.11)[cut]*sin(pi*t)
    angle += (.062*sin(4*a+cut)+.019*sin(8*a+1.1))*beta
    radius = sqrt(max(.0001,1-limit((h-1603)/(top-1603))**2))
    wave = sin(11*a+3.3*t+cut)+.42*cos(18*a+6*t+cut*.9)
    volume = (1.9,.92,1.61,1.02,.95)[cut]
    size = (86.1,85.1,92.8,88.4,84.9)[cut]
    # Paired rolls diverge at the roots. The long bank is higher than
    # the short bank, especially on the seven-three parting.
    d = seam(cut,a,t)
    loft = 1.42*wave*step
    high = exp(-((d+(.40,-.57,.43,.46,-.36)[cut])/.44)**2)
    ridge = exp(-((abs(d)-.21)/.18)**2)
    parting = exp(-(d/.071)**2)
    strength = (6.1,8.8,5.2,6.2,5.6)[cut]
    lift = front*beta*(2.3+strength*(1.17*high+.5*ridge-.88*parting))
    # Vary the amount of body across the parting. Two gentle,
    # intersecting waves open and compress as the locks approach
    # the crown. Retain a small asymmetry even behind the ear.
    body = 3.76*sin(3*a+4.14*t+cut)+1.82*cos(7*a-.91-2.86*t)
    # A rolled bank curves back over the part, crosses the temple
    # and breaks into two shallower waves above the ear. The pageboy
    # widens at cheek height while the pinned cut folds in.
    bank = (-1,1,-1,-1,1)[cut]
    curl = exp(-((d-bank*(.28+.64*(1-t)))/.46)**2)
    high_turn = exp(-((t-.57)/.32)**2)*beta
    extra = (10.1,12.6,8.1,6.3,6.9)[cut]*high_turn*curl
    outer = exp(-((abs(a)-1.29)/.47)**2)
    wing = outer*(.54+.46*bank*sin(a))*beta
    swell = wing*(4.43,2.71,7.82,1.42,1.08)[cut]*cos(6.31*t-2.2)
    angle += bank*high_turn*curl*.146+.041*sin(5*a+cut-4.3*t)*beta
    loft += lift+body*beta+extra+swell
    h += .79*extra+wing*(2.64*sin(4*a-3.6*t)-1.1)
    h += (3.1,-3.2,1.1,.9,-1.6)[cut]*sin(a+.66)*beta
    h += lift*(.17+.54*t)
    # The rolled rim comes off the forehead gradually. Leave room for
    # the outer sections to pass in front of the underlying scalp.
    hairline = .825+.175*ease(t/.064)
    hairline -= .044*front*ease(t/.052)*ease((.31-t)/.21)
    # The temple is cropped closer than the swept top. Let the first
    # two rows rise gradually off the skull under the finer sideburns.
    temple = exp(-((abs(a)-1.21)/.32)**2)
    if cut!=2:
        hairline -= .031*temple*ease(t/.048)*ease((.171-t)/.13)
    roll = ease((1640-h)/140)
    if cut==2:
        hairline += .105*(1-ease(t/.123))*ease((1540-h)/90)
        loft += (3.9*wave - 9)*ease((1570-h)/160)
        # An outward roll over the collar and the back of the jacket.
        loft += 14.7*exp(-((h-1420)/38)**2)*(1-front)
        # Roll the hem in against the shoulders, with a flick over
        # one side of the collar that follows the section in front.
        loft += (6.3*sin(3*a-.42)+2.9*sin(7*a+.72))*ease((1511-h)/99)
        angle -= .14*sin(a)*ease((1525-h)/127)
        # A diagonal return under the cheek and a lifted lower
        # section behind it give the side layers different lengths.
        return_wave = exp(-((abs(a)-1.698)/.431)**2)*ease((1556-h)/117)
        angle -= .115*sin(a)*return_wave
        h += (4+9*sin(6*a-.7))*return_wave
        loft += 6.13*sin(4.3*a+(h-1395)/21)*return_wave
        loft += 10*exp(-((h-1580)/54)**2)*exp(-((abs(a)-1.28)/.46)**2)
        # The shorter front layers turn away and then back under the
        # cheek. Keep the outer layer full behind that inward turn.
        cheek = exp(-((abs(a)-1.31)/.26)**2-((h-1535)/62)**2)
        angle -= sin(a)*(.125+.029*sin(a))*cheek
        loft += (3.2*cos(3*a+1)+3.9*sin((h-1522)/26))*cheek
        # Retain body under the outer waves where the hair passes
        # over the upper rim of the ear.
        loft += 4.2*exp(-((h-1551)/38)**2)*exp(-((abs(a)-1.61)/.37)**2)
    if cut==3:
        loft += 8*beta*max(0,-cos(a))
    if cut!=2:
        # Taper into the jaw and sweep back behind the ear instead of
        # ending the nape with the same section as the widest temple.
        loft -= (9,15,0,13,16)[cut]*roll*(1-front)
    # A flatter side on the short bank and an arched wave on the
    # broad bank break the symmetry around the top of the head.
    up = ease((h-1604)/56)*ease((top-h)/46)
    h += up*(3.7*sin(4*a+1.63*cut-2*t)+2.2*sin(7*a+3*t))
    loft += up*(3.71*cos(4*a+3*t)-2.92*sin(6*a+2*t+cut))
    # The feathered crown is higher over the long bank. A lower
    # shelf around the back breaks the rounded cap in side view. Roll
    # the long side of the bob under its separate cheek-length layers.
    high_bank = ease((bank*sin(a)+.36)/1.21)
    crown = ease((h-1619)/62)
    h -= crown*(6.4-4.9*high_bank)*ease((top-h)/34)
    loft -= (5.9-3.9*high_bank)*ease((h-1597)/41)*ease((top-h)/46)
    if cut!=2:
        back = max(0,-cos(a))
        loft -= (11.3,9.7,0,6.8,10.1)[cut]*back*exp(-((h-1604)/54)**2)
    else:
        jaw = exp(-((abs(a)-1.37)/.42)**2)*ease((1575-h)/72)
        # The ends curl in under the jaw. Leave a fuller wave just
        # above that turn so the outline rolls into the neck.
        tuck = ease((1503-h)/81)
        loft += jaw*(-4.7+4.9*sin(pi*tuck)-6.3*tuck)
        angle += jaw*(.036-.083*tuck)*sin(a)
    # Keep the shingled wave over the temple clear of the widest head,
    # especially over a receding forehead seen from the side.
    temple = 1-front**3
    support = temple*ease((h-1573)/36)*ease((1682-h)/36)
    loft += (2.7,3.9,1.6,3.7,4.3)[cut]*support
    # Carry the lifted section over the temple into the longer
    # swept bank. Lift towards the outside instead of puffing the
    # centre of the fringe away from the face.
    crest = exp(-((h-1651)/32)**2)*beta
    direction = exp(-((a-bank*.98)/.71)**2)
    loft += crest*(direction*(11,14,8,6,9)[cut]-5.2*front**4)
    h += crest*direction*(6,10,5,4,6)[cut]
    angle += beta*front*bank*(.09,.11,.14,.051,.042)[cut]
    # Set the crown back and cant the outer wave over one temple. The
    # second bank lies close to the forehead, with a small hollow
    # where the comb has turned the two groups away from one another.
    bank_angle = bank*a
    crown = ease((h-1619)/48)*ease((top-h)/29)
    arch = exp(-((bank_angle-.946)/.55)**2)
    roll = exp(-((bank_angle+.63)/.578)**2)
    height = (10.1,9.3,6.4,3.2,4.7)[cut]
    h += crown*height*(arch-.54*roll+.25*sin(5.1*bank_angle+.3*cut))
    loft += beta*height*(.54*arch-.42*roll)
    angle += front*bank*(.18,.123,.121,.056,.072)[cut]*beta
    if cut!=2:
        # Ease the lower back into the cheek and nape.
        # The shortest layers hug the skull behind the ear.
        shelf = ease((1.91+sin(a)**2*.19-abs(a))/.45)
        loft -= (6.1,5.4,0,4.4,5.9)[cut]*(1-shelf)*ease((1629-h)/72)
    else:
        # A pageboy has a fuller roll behind the ear, and long loose
        # sections across the cheek. One side is turned clear of it.
        curl = ease((1593-h)/61)*exp(-((abs(a)-1.53)/.62)**2)
        angle += .16*curl
        loft += curl*(6.9*cos((h-1512)/31)-1.8)*ease((h-1430)/58)
    rx = radius*(size+loft+volume*wave+7*support)*hairline
    rz = radius*(108+9*front+.76*loft+volume*wave+2*support)*hairline
    x = rx*sin(angle) + (6,-7,-4,4,-5)[cut]*t
    z = 10+rz*cos(angle)-7*t
    if cut!=2:
        # The nape follows the radius of the neck below the
        # occipital ridge. Pull the hem in before the free ends
        # separate so there is no shelf of hair behind the jaw.
        back = max(0,-cos(a))
        against = ease((1560-h)/68)*back
        # Continue the taper up behind the ear. A narrow, long turn
        # here avoids a shelf where the hair meets the base of the
        # skull, especially on the feathered crop seen in profile.
        taper = against*(.66+.34*ease((.31-t)/.28))
        z += (34,39,0,33,45)[cut]*taper*back
        x *= 1-.207*taper
        under = ease((1592-h)/85)*ease((h-1489)/33)*ease((back-.18)/.55)
        z += (14.3,11,0,6.3,12.2)[cut]*under*back
        x *= 1-.116*under
        # Short growth at the mastoid follows the neck, just ahead
        # of the longer back sections. Keep the ear opening exposed.
        mastoid = exp(-((abs(a)-2.043)/.244)**2)*ease((1572-h)/47)
        x *= 1-.159*mastoid
        z += 3.5*mastoid
        # Round the lower occiput onto the sloping nape. Follow
        # the measured 48–76 mm arc above the throat. Release the
        # upper layers to carry their full volume behind the head.
        depth = sqrt(x*x+(z-16)**2)
        angle_span = ease((abs(a)-1.74)/.47)
        contact = 49+.76*max(0,h-1502)+7.3*ease((2.77-abs(a))/.72)
        pull = max(0,depth-contact)*angle_span*ease((1582-h)/64)
        x *= 1-pull/depth
        z += (16-z)*pull/depth
    else:
        # Round under the front of the bob in three-quarter view.
        # Lead tips flick forward, lower layers curl back around
        # the neck, alternating in length all the way to the nape.
        side = sin(a)
        end = ease((1518-h)/91)*ease((abs(a)-.93)/.34)
        x -= side*end*(5.7+3.8*sin(9*a+1.06))
        z += end*(12.5*side**2+5.1*sin(6*a-1.41))
    return (x,h,z),angle,wave


def swatch(cut,amount):
    # The warmer brown of the exposed lengths reads separately from
    # the cool roots, even on an unlit side of the parting.
    rgb = ((.0223,.0152,.0131),(.0199,.0149,.0141),(.0221,.0148,.0137),
           (.0197,.0138,.0121),(.122,.112,.101))[cut]
    return tuple(v*amount for v in rgb)


class Panel:
    def __init__(self,name,style):
        self.name,self.style=name,style
        self.xyz,self.colour,self.pattern,self.faces=[],[],[],[]
    def point(self,xyz,colour,pattern):
        self.xyz.append(xyz)
        self.colour.append(colour)
        self.pattern.append(pattern)
        return len(self.xyz)-1


def comb_uv(a,t):
    # Leave a small offset at the nape where the two sides meet. The
    # angle stays monotone over each visible temple, so the strand
    # tangent keeps its direction as the head turns into profile.
    return .5+a*.144, 1-limit(t), 0


def between(previous,current):
    """Join unequal circular sections at their nearest angular midpoints."""
    n,m=len(previous),len(current)
    i=j=0
    while i<n or j<m:
        a,b=previous[i%n],current[j%m]
        c,d=previous[(i+1)%n],current[(j+1)%m]
        left,right=(2*i+1)*m,(2*j+1)*n
        if left==right:
            yield a,c,d,b
        elif left<right:
            yield a,c,b
        else:
            yield a,d,b
        i+=left<=right
        j+=right<=left


def hairline(mesh,cut):
    """Fine, exposed ends seated in the foundation. These also show
    beneath Kinu's replacement locks in the closest camera."""
    rng=Random(198609+cut*127)
    points=[]
    for side in (-1,1):
        # Step the sideburn against the cheek, with a longer wisp in
        # front of the pinna and shorter hairs curled behind it.
        for a in (.995,1.074,1.157,1.195,1.242,1.269,1.346,1.749):
            points.append((a*side,'temple'))
        for i in range(7):
            points.append((side*(1.87+.187*i),'nape'))
        for i in range(4):
            points.append((side*(.465+.113*i),'fringe'))
        for i in range(3):
            points.append((PART[cut]+side*(.031+.079*i),'part'))

    for a,region in points:
        a+=rng.uniform(-.024,.024)
        side=-1 if a<0 else 1
        short=region in ('temple','fringe','part')
        drop=rng.uniform(9,23) if short else rng.uniform(10,24)
        breadth=rng.uniform(.79,1.87) if short else rng.uniform(1.2,2.58)
        if region=='temple' and abs(abs(a)-1.2)<.11:
            drop+=rng.uniform(6,14)
        if cut==2:
            drop*=.73 if region=='temple' else 1.16
        if cut in (3,4):
            drop*=.77
        sway=side*rng.uniform(-.062,.108)
        if region=='fringe':
            sway-=(.093,-.142,.067,.024,-.043)[cut]
            drop*=.76
        if region=='temple':
            breadth*=.77
        hook=side*rng.uniform(1.3,5.61)
        if cut==2 and region=='temple':
            breadth*=.72
            hook*=.37
        if region=='part':
            sway=(1 if a<PART[cut] else -1)*.115
            hook*=1.31
        tint=rng.uniform(.61,1.34)
        if cut==4:
            tint*=1.28 if region=='temple' else .69
        start=len(mesh.xyz)
        for j,r in enumerate((0,.291,.634,1)):
            t=.047+.143*r
            guide=a+sway*r
            (x,h,z),angle,_=trim(cut,guide,t)
            # The arc lifts clear of the rim, then curves back into
            # the foundation before its root. Keep the eyes exposed.
            arch=sin(pi*r)
            height=3.8+4.9*arch-8.7*r*r
            if region=='temple' and cut!=2:
                height-=2.4*(1-r)
            if region=='nape':
                height-=6.7*(1-r)
            h-=drop*(1-r)**1.58
            if z>78 and abs(x)<62:
                h=max(h,1603+5*ease(r))
            c,s=cos(angle),sin(angle)
            for lane in ((-1,1) if j in (1,2) else (0,)):
                drift=lane*breadth*arch+hook*(1-r)*(1-2.35*r)
                pos=(x+drift*c+height*s,h,z-drift*s+height*c)
                uv=(.5+a*.144+.0015*drift,1-r*.21,0)
                colour=swatch(cut,tint*(.78+.24*lane)*(.57+.55*arch))
                mesh.point(pos,colour,uv)
        tip,b,c,d,e,root=range(start,start+6)
        mesh.faces.extend(((tip,c,b),(b,c,e,d),(d,e,root)))


def crown_arcs(mesh,cut):
    """Looser sections swept back over the combed surface. Both ends
    tuck under the wave, leaving a narrow arch against the sky. Portions
    on the far side of the part take a longer, shallower path."""
    rng=Random(19860117+cut*941)
    for side in (-1,1):
        for j,theta in enumerate((.34,.73,1.25,1.72,.63,1.09,1.55,2.39)):
            fine=j>=4
            n=6 if fine else 8
            source=PART[cut]
            theta+=rng.uniform(-.095,.14)
            a=source+side*theta if j in (0,1) else side*theta
            front=max(0,cos(a))
            turn=(.23,.56,.25,.43,.39)[cut]
            steer=side*(turn*front+.17)*rng.uniform(.61,1.21)
            bend=rng.uniform(.038,.16)*side
            phase=rng.random()*2*pi
            # These are half-widths in millimetres. Keep the raised
            # sections finer than the locks supporting them. Only the
            # lightest ends stray far from the comb in silhouette.
            width=rng.uniform(.18,.39) if fine else rng.uniform(.44,.91)
            height=rng.uniform(4.8,7.1) if fine else rng.uniform(3.9,5.7)
            start=rng.uniform(.1,.38) if fine else rng.uniform(.25,.53)
            root=rng.uniform(.73,.88) if fine else rng.uniform(.94,.992)
            if cut==2 and abs(a)>1.2:
                start+=.21
            if cut==3:
                height*=.78
                steer-=side*.12
            if cut==4:
                height*=.74
            hint=rng.uniform(.91,1.61) if cut!=4 else rng.uniform(.57,1.28)
            # Follow the curve at quarter steps. Place the original
            # six or eight spans by distance, so that a rapid turn at
            # the part receives the same detail as the flatter sides.
            path=[]
            distance=[0.]
            for i in range(4*n+1):
                t=i/(4*n)
                u=start+(root-start)*t
                arch=sin(pi*t)
                swing=bend*arch+.027*sin(phase+t*2*pi)*arch
                (x,y,z),_,_=trim(cut,a-steer*t+swing,u)
                normal=unit((x,max(0,y-1598)*1.18,z-10))
                rise=height*arch**.82-3.56*(1-arch)
                pos=tuple(v+rise*d for v,d in zip((x,y,z),normal))
                if path:
                    distance.append(distance[-1]+sqrt(sum((a-b)**2 for a,b in zip(pos,path[-1]))))
                path.append(pos)

            rows=[path[0]]
            k=1
            for i in range(1,n):
                target=distance[-1]*i/n
                while distance[k]<target:
                    k+=1
                f=(target-distance[k-1])/(distance[k]-distance[k-1])
                rows.append(tuple(x+(y-x)*f for x,y in zip(path[k-1],path[k])))
            rows.append(path[-1])
            # Keep the two buried anchors fixed through the relaxation.
            path=rows[:]
            for i in range(1,n):
                rows[i]=tuple(.22*(x+z)+.56*y for x,y,z in zip(*path[i-1:i+2]))
            # The edges twist as a lifted lock falls back to the crown.
            # Their own comb coordinates keep the highlight continuous.
            previous=None
            for i,centre in enumerate(rows):
                t=i/n
                x,y,z=centre
                normal=unit((x,max(0,y-1598)*1.18,z-10))
                prev,nxt=rows[max(0,i-1)],rows[min(n,i+1)]
                dx,dy,dz=(b-a for a,b in zip(prev,nxt))
                x,y,z=normal
                across=unit((dy*z-dz*y,dz*x-dx*z,dx*y-dy*x))
                roll=.31*sin(4*t+phase)
                w=width*sin(pi*t)**.91*(1+.11*sin(phase+5*t))
                end=i in (0,n)
                row=[]
                for lane in ((0,) if end else (-1,1)):
                    pos=tuple(v+w*lane*(d+roll*r) for v,d,r in zip(centre,across,normal))
                    u=.5+.138*a+.0035*w*lane
                    tone=hint*(.64+.47*sin(pi*t))*(1+.29*lane)
                    row.append(mesh.point(pos,swatch(cut,tone),(u,1-start-(root-start)*t,0)))
                if previous:
                    mesh.faces.append(tuple(previous+row[::-1]))
                previous=row


def base(cut,compact=False):
    mesh=Panel(CUTS[cut]+' · foundation',cut)
    # Keep full resolution down at the rim. Taper the angular sampling
    # where the rows converge under the locks at the top of the head.
    previous=None
    # Kinu's parting uses all N columns per row as original guide points.
    stations=(N,N,56,48,48,40,40,40,40,32,24,24,20,16,8) if compact else (N,)*len(LEVELS)
    for t,n in zip(LEVELS,stations):
        row=[]
        for i in range(n):
            a = (i-n//2)*2*pi/n
            pos,_,wave = trim(cut,a,t)
            if compact:
                # Break the straight hem into overlapping scallops,
                # especially where the pageboy turns behind the jaw.
                x,y,z=pos
                low=1-ease(t/.09)
                tip=sin(13*a+cut)+.57*sin(23*a-2*cut)+.45*cos(7*a)
                length=8.7 if cut==2 and cos(a)<.16 else 3.68
                if cut!=2:
                    # Tuck the hidden edge into the skull behind the
                    # auricle. Taper the scallops and keep a smooth
                    # turn from the cropped sides into the nape.
                    near=exp(-((abs(a)-2.07)/.36)**2)
                    length*=1-.81*near
                    x*=1+.082*near*low
                    y-=5.8*near*low
                    z-=4.3*near*low
                y+=low*(1.82+length*tip)
                pos=x,y,z
            shade = (.23+.52*ease(t/.12))*(1+.086*wave)
            shade *= 1-.53*exp(-(seam(cut,a,t)/.087)**2)*ease((1-t)/.2)
            if cut==4:
                shade *= .56+.61*exp(-((abs(a)-1.31)/.51)**2)*(1-t)
            # Sparse growth under the swept edge lets warm scalp show
            # through. Keep the dense upper banks their natural colour.
            side = exp(-((abs(a)-1.18)/.41)**2)
            skin = (.14+.64*side)*ease((.113-t)/.099)
            skin *= (.68+.26*sin(23*a+cut)+.12*cos(14*a))
            if cut!=2:
                # Close-cropped layer between the lobe and neckline.
                # Let the lower rows take up some reflected skin light.
                neck = exp(-((abs(a)-2.07)/.47)**2)*ease((.254-t)/.191)
                skin += (.78+.19*sin(23*a-cut)+.16*cos(15*a))*neck
            if cut==2:
                skin *= ease((pos[1]-1538)/57)
            tint = tuple(x+skin*y for x,y in zip(swatch(cut,shade),(.197,.084,.052)))
            row.append(mesh.point(pos,tint,comb_uv(a,t)))
        if previous:
            mesh.faces.extend(between(previous,row))
        previous=row
    crown=mesh.point(trim(cut,0,1)[0],swatch(cut,.77),(.5,0,0))
    for i,v in enumerate(previous):
        mesh.faces.append((previous[i-1],v,crown))
    if compact:
        hairline(mesh,cut)
        crown_arcs(mesh,cut)
    return mesh


def unit(v):
    scale = 1/sqrt(sum(c*c for c in v))
    return tuple(c*scale for c in v)


def graduate(cut,rows,fine,phase):
    """Shape the free portion of a lock before fitting the cross section.
    Rows start at the tip. Keep the bound end under the foundation.
    A fork carries the lighter side of a lock over its heavier neighbour.
    The pitch of the fork is shared by locks in the same part of the cut.
    """
    x,h,z=rows[0][0]
    coarse=1 if not fine else .52
    direction=(-1,1,-1,-1,1)[cut]
    variation=sin(phase*147.15+cut*2.71)
    gap=sin(phase*279.72+cut)
    front=ease((z-66)/28)*ease((1641-h)/23)
    if front:
        wave=sin(.106*x+1.34*cut)
        feather=(5.1+9.7*variation+5.3*wave)*(1.,.85,1.16,.63,.81)[cut]
        # Let one bank fall to the brow. Open a longer diagonal
        # over the other eye and break it just short of the temple.
        pitch=ease((36-direction*x)/74)
        feather+=(16.9,14.1,5.7,2.8,1.9)[cut]*(pitch-.54)
        # Sweep sideward from the part, then reverse the last curl.
        fall=direction*front*(.71+.29*coarse)
        bend=(15.,18.7,10.4,7.1,7.5)[cut]*fall
        for k,((u,y,v),normal) in enumerate(rows):
            t=k/(len(rows)-1)
            tail=ease((.63-t)/.63)
            bow=sin(pi*min(1,t/.79))
            u += bend*(.8*tail+bow*(.39+.37*gap))
            v += front*bow*(4.1+5.2*gap+3.9*wave)*coarse
            y += front*(feather*tail+4.9*bow*variation)
            # Retain a few millimetres of clearance for motion.
            eye=ease((65-abs(u))/11)*ease((v-55)/14)
            y += max(0,1602-y)*eye
            rows[k]=((u,y,v),normal)

    if cut!=2 and z<-9 and h<1560:
        # Short, graduated ends lie diagonally behind the ear. The
        # bottom few turn back under the jaw. Alternate the direction
        # of the tiny hooks to keep the whole edge from following a line.
        flare=ease((-z-9)/12)*ease((1560-h)/27)
        length=(18.9+10.2*variation-6.5*gap)*(1.,.89,0,.48,.65)[cut]
        for k,((u,y,v),normal) in enumerate(rows):
            t=k/(len(rows)-1)
            end=flare*ease((.475-t)/.475)
            lift=flare*sin(pi*min(t/.62,1.))
            # The grey cut is closely cropped at the sides. Turn the
            # short ends back a little farther to expose the helix.
            hook=4.31+1.6*variation if cut==4 else 1.41+4.72*variation
            v -= hook*end + lift*(2.64+3.43*gap)
            y -= length*end
            u += (5.91*gap+.064*u)*end+.041*u*lift
            rows[k]=((u,y,v),normal)


def ribbon(mesh,rows,width,tint,u0,fine):
    """Orient the lock across its guide, especially where it passes a steep
    hairline. Its UVs retain the exact tangent of the moving centreline."""
    graduate(mesh.style,rows,fine,u0)
    lanes = (-1,1) if fine else (-1,0,1)
    n = len(lanes)
    for j, (pos,normal) in enumerate(rows):
        r = j/(len(rows)-1)
        prev = rows[max(0,j-1)][0]
        nxt = rows[min(len(rows)-1,j+1)][0]
        dx,dy,dz = (b-a for a,b in zip(prev,nxt))
        x,y,z = normal
        across = unit((dy*z-dz*y,dz*x-dx*z,dx*y-dy*x))
        swell = sin(pi*r)
        extent = max(.145,width*(.048+.952*swell**.65))
        weight = (.52+.54*swell**.49)*(1-.32*ease((r-.74)/.24))
        for k,lane in enumerate(lanes):
            # Turn the low side under its neighbour and lift the spine.
            off = 0 if fine else -extent*(.32 if lane<0 else .235)*abs(lane)
            xyz = tuple(p+extent*lane*axis+off*up for p,axis,up in zip(pos,across,normal))
            level = tint*weight*((.80,1.17,1.02) if not fine else (1.,1.18))[k]
            u = u0+.0035*lane*extent
            idx = mesh.point(xyz,swatch(mesh.style,level),(u,1-r,1 if fine else .5))
            if k and j:
                mesh.faces.append((idx-n-1,idx-n,idx,idx-1))


def temple_rolls(mesh,cut):
    """Graduate the short layers between brow and ear. The pageboy
    continues past the cheek, rolls under and separates at the collar.
    Model each section on its own curve so one can cross another."""
    rng=Random(19860719+cut*73)
    count=(9,8,16,6,7)[cut]
    for side in (-1,1):
        for i in range(count):
            u=(i+rng.uniform(.17,.83))/count
            a=side*(.48+u*(1.42 if cut==2 else 1.04))
            bank=1 if a>PART[cut] else -1
            long=cut==2 and i>=5
            front=abs(a)<.93
            turn=bank*(.17+.23*front+rng.uniform(-.093,.052))
            bend=rng.uniform(-.097,.134)
            phase=rng.uniform(0,2*pi)
            breadth=rng.uniform(2.3,4.83)
            if cut in (3,4):
                breadth*=.78
            depth=rng.uniform(7.8,15.5)
            # A shallow roll starts below the surface of the comb and
            # lifts clear of the upper temple before turning forward.
            def control(theta,t,offset):
                (x,h,z),_,_=trim(cut,theta,t)
                nx,ny,nz=unit((x,1.21*max(0,h-1598),z-10))
                return x+nx*offset,h+ny*offset,z+nz*offset
            p0=control(a-turn,rng.uniform(.65,.9),-6.8)
            p1=control(a-.37*turn+bend,.45 if not long else .61,depth)
            if long:
                # Longer layers nearer the ear. The two sides of the
                # cut turn in at different heights below the cheekbone.
                f=(i-5)/10
                height=1476-49*ease((f+.27)/1.21)+rng.uniform(-14,14)-7.8*side
                roll=sin(phase)
                # The long front layers turn down *past* the lobe.
                # Lay neighbouring ends into the same curtain, then
                # part the finer tips at the last turn under the jaw.
                p2=(side*(106+8*roll),height+49+21*f,82-89*f+8*cos(phase))
                p3=(side*(64+6*roll+12*f),height,59-72*f+7*roll)
                breadth*=1.09
            else:
                p2=control(a+side*.11,.163,depth+rng.uniform(-4,5))
                x,h,z=control(a,.076,rng.uniform(1.4,5.6))
                end=sin(phase)
                h-=rng.uniform(11,32)*(1,.81,1.09,.77,.63)[cut]
                if front:
                    h=max(1603.8+2.1*end,h)
                # The outer cheek projects in front of the ear. Turn
                # the last part of the lock gently back towards it.
                if abs(a)>1.24:
                    h=max(1579+3.2*end,h)
                x-=side*(4.4+3.3*end)
                z+=6.7*abs(sin(a))+5.8*end
                if z>49 and abs(x)<63:
                    h=max(1604+3.2*end,h)
                p3=(x,h,z)
            rows=[]
            for j in range(9):
                t=j/8
                v=1-t
                x,h,z=(r*t**3+3*s*t*t*v+3*q*t*v*v+w*v**3 for r,s,q,w in zip(p0,p1,p2,p3))
                swing=sin(pi*t)*sin(5.91*t+phase)
                x+=side*(3.4 if long else 2.3)*swing
                z+=(2.67 if long else 4.81)*swing
                rows.append(((x,h,z),unit((x,1.18*max(0,h-1598),z-10))))
            ribbon(mesh,rows,breadth,rng.uniform(.79,1.56),.5+.131*a,False)


def outer_locks(cut):
    """Separate the layers visible in silhouette. Most end in a loose
    hook, but short arcs rising from the part tuck into the comb again.
    Kinu rounds each ridge and attaches individual hairs to its banks."""
    mesh = Panel(CUTS[cut]+' · outer sections',cut)
    rng = Random(861211+151*cut)
    for side in (-1,1):
        for i,a in enumerate((.056,.21,.37,.53,.76,.91,1.065,1.28,1.57,1.81,
                              1.997,2.151,2.334,2.61,2.89,3.09,.28,.83,1.42,2.37)):
            a = side*(a+rng.uniform(-.048,.048))
            front = i<6
            crown = i>=16
            page = cut==2 and 6<=i<16
            back = 10<=i<16
            pinned = cut==3 and back
            loop = crown or i in (8,9) or pinned or (i==6 and cut!=2)
            bank = -1 if a<PART[cut] else 1
            steer = bank*(.42,.51,.36,.24,.35)[cut] if front else side*.23
            steer += rng.uniform(-.08,.12) if page else rng.uniform(-.18,.22)
            tier = rng.uniform(.58,.89)
            if loop:
                tier = rng.uniform(.78,.97)
            if crown:
                tier = .89+.018*sin(6.3*a)
                steer = bank*.52
            breadth = rng.uniform(1.8,4.8) if front else rng.uniform(2.5,5.6)
            if back and not page:
                breadth *= .86
            # Bury the root. The early controls follow the scalp but
            # the lower bank rolls outward from the heavy lock behind it.
            height = rng.uniform(7.6,16.2)*(1.18 if page else .98)
            twist = rng.uniform(-.15,.16)
            turn = rng.uniform(.06,.21)
            bow = rng.uniform(2.1,8.4)
            level = rng.uniform(.24,.47) if loop else .079
            drop = rng.uniform(13,29) if front else rng.uniform(14,26)
            if front:
                # Sweep out from the part and back over the brow.
                # A few locks bend into the next one, the rest
                # follow a longer arc towards the temple.
                steer += .21*bank*exp(-((abs(a)-.45)/.39)**2)
                height *= .79
                drop *= (1.22,1.13,1.16,.91,.62)[cut]
                if i in (1,2) and cut==3:
                    drop += 11
            if back and not page:
                drop *= .57
            if crown:
                level = .45+.057*cos(4*a)
                height = (14.8,12.7,11.9,9.2,10.2)[cut]+4.8*sin(4*a+cut)
                breadth *= .63
            if page:
                drop += rng.uniform(9,22)*(1. - ease((i-7)/4))
            # A loose hook sweeps across the forehead or turns forward
            # out of a cropped nape. Adjacent lengths cross at the bend.
            flick = bank*rng.uniform(-11,5) if front else side*rng.uniform(-14,12)
            if page:
                flick = .52*flick-side*3.4
            if loop:
                flick = drop = 0
            phase = rng.uniform(0,2*pi)

            def point(u,tilt,offset):
                (x,h,z),_,_ = trim(cut,a+tilt,u)
                nx,ny,nz = unit((x,1.16*max(0,h-1598),z-10))
                return x+offset*nx,h+offset*ny,z+offset*nz

            root = point(tier,-steer,-5.6)
            arch = point(.76*tier+.24*level,-.62*steer+twist,height)
            knee = point(.31*tier+.69*level,turn*side+.36*twist,height+bow)
            x,h,z = point(level,0,-5.2 if loop else bow)
            h -= drop
            x += flick*cos(a)
            z -= flick*sin(a)
            if page and i in (6,7):
                # Follow the jawline without jutting forward in front
                # of the longer sections. Let one side turn in first.
                h-=21 if i==6 else 8
                z=min(z,57+4.71*sin(phase))
                x=side*(79+3.8*cos(phase))
                knee=(side*101,knee[1],64+4.7*sin(phase))
            if z>40 and abs(x)<63:
                h = max(h,1604.8+3.8*sin(phase)+4.2*sin(6*a))
            if back and not page and not loop:
                # Curl inward behind the ear. Keep a shallow break
                # between the tapered ends and the underlying neck.
                tuck = 1-.095*ease((1560-h)/41)
                x *= tuck
                z = 16+(z-16)*tuck
            tip = (x,h,z)
            rows = []
            for j in range(9):
                t = j/8
                u = 1-t
                x,h,z = (p*u**3+3*q*t*u*u+3*r*t*t*u+s*t**3 for p,q,r,s in zip(tip,knee,arch,root))
                # One shallow S-turn in each section, before it divides
                # into shafts. The root stays under the parting.
                curve = sin(pi*t)*sin(5.7*t+phase)*3.3
                x += curve*cos(a)
                z -= curve*sin(a)
                normal = unit((x,1.16*max(0,h-1598),z-10))
                rows.append(((x,h,z),normal))
            tint = rng.uniform(.67,1.28)*(.67 if cut==4 and back else 1)
            ribbon(mesh,rows,breadth,tint,.5+.129*a,False)
    temple_rolls(mesh,cut)
    return mesh


def sweep(cut,fine,compact=False):
    """A bank of staggered locks, a second tier of short forelocks and
    lighter ends. Guides run from the exposed tips towards the crown."""
    mesh=Panel(CUTS[cut]+(' · flyaways' if fine else ' · swept locks'),cut)
    rng=Random(10571+cut*19+int(fine))
    regular = 52 if fine else 48
    for i in range(regular+(12 if fine else 6)):
        crown = fine and i>=regular
        fringe = not fine and i>=regular
        if crown:
            # Hair escaping the polished surface forms fine loops above
            # the ear and around the crown. Embed both ends in the cut.
            end = (i-regular+.14+rng.uniform(-.27,.27))*pi/6-pi
        elif fine:
            if i<28:
                end = (i-13.5+rng.uniform(-.29,.29))*.080
            elif i<40:
                end = (-1 if i%2 else 1)*rng.uniform(1.09,1.47)
            else:
                end = (-1 if i%2 else 1)*rng.uniform(1.58,pi)
        elif fringe:
            end = (i-regular-2.5)*.303+rng.uniform(-.055,.055)
        else:
            end = (i-regular*.5+rng.uniform(-.23,.23))*2*pi/regular
        front = max(0,cos(end))
        side = -1 if end<PART[cut] else 1
        temple = exp(-((abs(end)-1.192)/.088)**2) if cut!=2 else 0
        sweep = (.64,.84,.59,.54,.59)[cut]
        width = rng.uniform(.27,.71) if fine else rng.uniform(6.1,10.1)
        depth = rng.uniform(2.2,5.9) if fine else rng.uniform(2.4,5.6)
        drop = rng.uniform(2,10 if fine else 5.5)
        reach = rng.uniform(.28,.69) if fine else rng.uniform(.79,.978)
        start = rng.uniform(.041,.061)
        turn = rng.uniform(-.096,.089)
        drift = rng.uniform(-.095,.127)
        phase = rng.uniform(0,2*pi)
        if cut==2 and front<.51:
            drop += rng.uniform(-3,12)
        # The front of the pageboy turns outwards over the temples
        # while the steep return of the swept-up style exposes the ear.
        if front>.52:
            # Let selected fine sections clear the lower edge of the
            # heavier fringe. The rest settle back into the main wave.
            drop += (3,1,6,0,0)[cut]
            if fine and not crown and i % 3:
                drop += (10, 8, 8, 4, 4)[cut]*(.65+.35*sin(phase))
                reach = min(reach, .54)
                drift *= .63
        drop += temple*rng.uniform(10,23)
        if fringe:
            width *= .67
            reach = rng.uniform(.54,.75)
            depth += 2.1
            drop += (7,1,6,2,1)[cut]
            sweep *= 1.34
        if crown:
            width *= .52
            start = rng.uniform(.18,.50)
            reach = rng.uniform(.78,.948)
            depth += 1.3
            drop = 0
        if cut==4:
            # Silvering is strongest just over each temple. Drop dark
            # and light strands through the grey to break up the tone.
            grey = exp(-((abs(end)-1.29)/.53)**2)
            tone = (.54+.65*grey)*rng.choice((.68,1.,1.39))
        else:
            tone = 1.
        tint = tone*rng.uniform(.79,1.29) * (1.15 if fine else 1.)
        # Never cross the part. The long bank runs in a shallow S over
        # the forehead. The second bank tucks behind the temple.
        direction = side*min(abs(end-PART[cut])*.85,sweep)*front
        # Feather the wings in front of the ear. The two banks carry
        # different amounts of pomade and turn past each other instead
        # of dropping a stack of straight locks onto the forehead.
        reverse = -1 if PART[cut]<0 else 1
        wing = exp(-((abs(end)-.88)/.39)**2)
        back = max(0,-cos(end))
        direction += wing*side*(.17,.24,.13,-.09,.12)[cut]
        if not crown:
            if cut!=2:
                drop *= 1-.48*back
            if side==reverse:
                drop *= 1-.35*front
            if not fine:
                width *= .79+.118*cos(phase)
            else:
                depth *= 1+.26*wing
        if cut==3:
            direction -= side*.17*(1-front)
        # A few adjacent locks share the same return, with one
        # crest carried high and its neighbour folded underneath.
        # Follow a common wave over the ear instead of repeating
        # a vertical strip at each angular station.
        fan = sin(7*end+1.57*cut)+.61*cos(11*end-.47*cut)
        opening = sin(2.19*i+.39*phase)
        tier = (.48+.35*fan+.26*opening)*(.47+.53*front)
        # Two neighbouring banks share a crest over the part. Vary
        # their height and direction together rather than giving
        # each isolated ribbon a different, unrelated curl.
        bank = sin(4.13*end+.94*cut)
        crest = .5+.5*cos(8.26*end+1.88*cut)
        depth += (6.6,4.1,3.8,2.4,2.8)[cut]*crest*(.47+.53*front)
        if not crown:
            drop += tier*front*(6.7,5.4,7.3,2.2,3.4)[cut]
            depth += tier*3.68
            direction += (.31,.33,.18,-.14,.17)[cut]*side*wing
            if not fine:
                width *= .88+.12*cos(6*end+phase*.23)
        u0 = .5+.128*end+rng.uniform(-.027,.027)
        steps = (6 if crown else 7) if fine else (9 if fringe else 10)
        rows = []
        for j in range(steps+1):
            r=j/steps
            t=start+(reach-start)*r
            bow = sin(r*pi)
            under = 1-ease(r/.355)
            bend = bow*(side*(.163 if cut!=3 else .08)*front+drift)
            bend += .054*bow*sin(2*pi*r+phase)
            bend += (.146,.11,.059,.065,.094)[cut]*bank*bow*sin(4.71*r)
            # Preserve the underturn instead of straightening the
            # last two centimetres into spike-like triangles.
            bend += (.116,.157,.083,.059,.075)[cut]*side*front*bow*cos(2*pi*r)
            bend += .056*wing*side*bow*sin(2.7*pi*r)
            if not crown:
                sweep_back = (.124,.213,.103,-.139,.115)[cut]*side
                bend += sweep_back*wing*bow*sin(1.14*pi*r+.21*fan)
                bend += (.048*fan+.052*opening)*bow*cos(2.25*pi*r)
                # At the front, turn the end back under the next
                # section and loosen the secondary fringe above it.
                bend -= side*front*under*(.111+.052*fan+.029*opening)
            a = end-direction*ease(r)+bend+turn*r
            (x,h,z),angle,_ = trim(cut,a,t)
            # A cresting curl follows the normal of the skull, including
            # the nearly horizontal top where a radial offset flattens.
            normal = unit((sin(angle),max(0,(h-1598)/75),cos(angle)))
            rise = depth*(.35+.65*bow)
            rise += 3.6*crest*bow*sin(2*pi*r+bank)
            rise += (1.46 if fine else .74)*sin(7.6*r+phase)*bow
            rise -= (depth+4.5)*ease((r-.69)/.31)
            if crown:
                rise -= (depth+2)*under
            else:
                rise += (1.5 if fine else -1.4)*under
                rise -= (2.08 if fine else 4.6)*(1-ease(r/.147))*front
                rise += 2.13*wing*sin(pi*min(1,r/.59))
                rise += bow*(1.31*fan+.92*opening)*sin(2*pi*r+phase*.27)
            x += normal[0]*rise
            z += normal[2]*rise
            h += normal[1]*rise-drop*under
            if front>.43:
                h = max(h,1575+(29+2.92*sin(phase+bank))*ease((front-.43)/.27))
            if not crown:
                # Tuck individual tips close to the skin without burying
                # the whole fringe. Keep longer sideburns in front of the ear.
                x -= (1 if end>0 else -1)*7.4*temple*under
                z += 1.8*temple*under
                if cut==2 and h<1530:
                    z -= 6*ease((1530-h)/90)*under
            rows.append(((x,h,z),normal))
        # Near a steep temple or the peak of a parting, crossing the
        # hairline can turn a guide back on itself. Relax the free end
        # downwards and narrow the lock on these tight turns.
        pitch = .29*(rows[-1][0][1]-rows[0][0][1])/steps
        narrow = False
        for idx in range(steps-1,-1,-1):
            (x,h,z),normal = rows[idx]
            ceiling = rows[idx+1][0][1]-pitch
            if h>ceiling:
                narrow = True
                rows[idx] = (x,ceiling,z),normal
        if narrow:
            width *= .52
        # All fine guides keep six rows in the middle distance,
        # including both points of the arc. Kinu reads the full paths.
        if fine and compact:
            if not crown:
                del rows[3]
            del rows[-2]
        ribbon(mesh,rows,width,tint,u0,fine)
    return mesh


def ear(side):
    """A rolled helix meeting an open tragus and attached lobule.
    Positive u points toward the cheek. Most angular stations belong to
    the two crura and the rim, where the light changes over a millimetre.
    """
    mesh=Panel('Auricle · '+('R' if side>0 else 'L'),5)
    bands=((.018,6.7,8),(.094,6.72,12),(.162,6.73,16),
           (.219,6.79,20),(.281,6.9,24),(.337,7.03,28),
           (.392,7.17,32),(.448,7.4,36),(.507,7.61,40),
           (.571,7.78,40),(.639,7.67,40),(.701,7.31,40),
           (.761,7.89,40),(.817,10.5,40),(.874,12.81,40),
           (.932,12.66,40),(.982,10.9,40),(1.,8.21,40),
           (.967,4.8,32),(.741,-1.7,24),(.32,-6.1,16))
    previous=None
    for j,(r,span,n) in enumerate(bands):
        row=[]
        for i in range(n):
            a=i*2*pi/n
            v=r*sin(a)
            u=r*cos(a)
            def oval(x,y,w,h):
                return exp(-((u-x)/w)**2-((v-y)/h)**2)
            lobe=ease((-.395-v)/.422)
            # The front of the rim fades into the cheek, separating
            # the cartilaginous top from the softer dependent lobule.
            front=ease((u-.27)/.45)*ease((.73-v)/.39)
            margin=ease((r-.665)/.195)
            bowl=oval(-.041,-.068,.35,.29)
            canal=oval(.166,-.155,.166,.18)
            tragus=oval(.442,-.146,.174,.218)
            antitragus=oval(-.088,-.419,.193,.102)
            notch=oval(.247,-.373,.143,.117)
            # The antihelix branches into a short horizontal crus and
            # one which sweeps up and back around the triangular fossa.
            stem=exp(-((u+.413-.166*v-.73*v*v)/.138)**2-((v+.109)/.465)**4)
            superior=exp(-((u+.32-.334*v)/.126)**2)*oval(-.18,.47,.47,.27)
            inferior=exp(-((v-.287-.35*u)/.088)**2)*oval(-.137,.252,.403,.46)
            fossa=oval(.051,.511,.208,.177)
            scapha=exp(-((r-.665)/.097)**2)*ease((.25-u)/.52)*ease((v+.47)/.39)
            root=exp(-((v-.133+.231*u)/.091)**2)*oval(.448,.091,.43,.36)
            ridge=3.62*stem+3.03*superior+2.61*inferior+3.33*root
            # Ears sit at slightly different pitches. Turn the rim back
            # over the scapha and tuck its lower end into the lobe.
            y=1550.9+31.16*v+(1.53+.37*side)*u-.83*u*v-1.19*lobe
            z=15.3+u*(15.83+2.96*v)-6.46*v+1.26*u*v+.72*v*v
            z+=1.47*front*margin-1.72*notch+2.2*lobe+.6*side*v
            z-=1.04*oval(-.85,-.433,.24,.186)
            # Roll the superior helix forward over the triangular
            # fossa. The tip of the tragus projects back over the
            # entrance to the canal and breaks the circular silhouette.
            curl=oval(-.62,.67,.28,.24)
            y+=.76*curl-1.13*oval(-.32,-.84,.29,.18)
            z+=1.04*curl-.87*tragus-.62*oval(-.77,.12,.18,.19)
            # A shallower notch behind the tragus. The two lobes turn
            # under at slightly different heights. The root and the
            # crest above the canal keep the original fit to the skull.
            tubercle=oval(-.793,.503,.179,.163)
            ear_pad=oval(-.21,-.778,.37,.24)
            y+=.61*tubercle-(2.48+.67*side)*lobe-.57*ear_pad
            z+=.88*ear_pad-1.16*tubercle+.91*oval(-.34,.85,.33,.22)
            if j<=17:
                reach=span+ridge+4.42*tragus+2.98*antitragus-2.70*canal
                reach-=1.79*bowl+2.54*notch+1.91*fossa+1.55*scapha
                reach+=.69*stem+.43*inferior+.54*superior+.81*tragus
                reach-=.71*canal+.68*oval(.08,.128,.23,.09)
                reach+=(.74-1.11*front)*margin
                # The inner branch curves forward above the concha,
                # leaving a short furrow below its tip. Keep the upper
                # helix round where it meets the cartilage behind it.
                bridge=oval(-.209,.069,.253,.126)
                reach+=.86*stem+.89*superior+.93*inferior+.91*root
                reach+=.93*antitragus-.69*notch-.52*fossa-.56*scapha
                reach+=1.39*tubercle-.76*bridge
                reach+=lobe*(8.01+1.62*exp(-u*u*7)-reach)*.79
                reach-=front*margin*(.69+.36*max(0,span-7))
            else:
                reach=span
            x=76.51+reach-4.92*u+1.42*v-.68*side
            # The cheek attachment is broader than the free outer lip.
            # Give the root of the helix a slight forward tilt. Bring
            # the foot of the lobe back into the lower jaw at its base.
            seat=oval(.62,-.507,.36,.42)
            lower=oval(-.457,-.652,.21,.247)
            upper=oval(-.38,.778,.56,.31)
            x+=-1.13*lower+1.25*upper-1.47*seat
            y+=1.93*upper+.2*lower+.72*side*seat
            z+=1.46*seat-1.31*lower-1.52*upper
            shade=.752+.048*ridge+.148*tragus+.082*antitragus
            shade-=.357*canal+.157*bowl+.18*notch+.126*fossa+.132*scapha
            shade+=.107*margin*(1-lobe)*(1-front)
            shade+=.043*(superior+inferior)-.117*oval(.10,.07,.22,.11)
            shade-=.086*scapha+.047*fossa+.074*notch
            # Slightly warmer lobe and broken highlight at the upper
            # return, so the same value never follows the entire rim.
            shade+=.054*ear_pad+.06*tubercle-.093*oval(-.39,.79,.29,.18)
            shade+=.07*seat-.13*oval(.34,-.455,.157,.094)
            shade+=.045*upper-.08*oval(-.235,-.597,.257,.105)
            if j>=17:
                shade*=.74
            row.append(mesh.point((x*side,y,z),(.552*shade,.254*shade,.184*shade),
                                  (.5+.468*u,.5-.49*v,reach/14.4)))
        if previous:
            for face in between(previous,row):
                mesh.faces.append(face if side>0 else face[::-1])
        else:
            mesh.faces.append(tuple(reversed(row) if side>0 else row))
        previous=row
    return mesh


def bun():
    """A twisted chignon pinned behind the gathered wave."""
    mesh=Panel('Gathered sweep · pinned roll',3)
    n=42
    for j in range(19):
        theta=pi*.97*(j/18-.5)
        for i in range(n):
            a=i*2*pi/n-pi
            sweep=a+theta*.66
            curl=sin(10*a+3.1*theta)+.53*cos(15*a-theta*2)
            radius=(1+.026*curl)*cos(theta)**.8
            x=70*radius*sin(sweep)-4*cos(theta)
            y=1649+58*sin(theta)+6*sin(2*sweep)*radius
            z=-107+57*radius*cos(sweep)+5*sin(theta)
            shade=(1+.21*curl)*(.88-.33*cos(sweep))
            k=mesh.point((x,y,z),swatch(3,shade),(.5+.144*a,1-j/18,.5))
            if j:
                l=k-1 if i else k+n-1
                mesh.faces.append((l-n,k-n,k,l))
    mesh.faces.append(tuple(reversed(range(n))))
    mesh.faces.append(tuple(range(len(mesh.xyz)-n,len(mesh.xyz))))
    return mesh


def panels():
    for cut in range(len(CUTS)):
        yield base(cut,compact=True)
        yield sweep(cut,False)
        yield sweep(cut,True,compact=True)
    yield bun()
    for side in [-1,1]:
        yield ear(side)
