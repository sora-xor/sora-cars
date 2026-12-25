"""A wrapped obi, a pair of silk loops and a tied obijime.

Dimensions in millimetres in the same rest frame as the printed robe.
The shared wrap uses patch -2. Patch -3 is the trim of the wider cut.
Stroll fits the sash to the wearer before putting it in the crowd batch.
"""
from math import sin, cos, pi, tau, exp
from mathutils import Vector


def point(x, h, z):
    return Vector((x, h, z))


def wrap(a,h,relief=0):
    t=(h-978)/170
    # The body is narrower at the ribs. Pull in the turn underneath
    # the cord, with a shallow return on its top and bottom edges.
    width=199-15*t
    depth=158-10*t
    ease=1.6*cos(3*a+7*t)+1.2*sin(8*a-2*t)
    roll=2.2*exp(-((t-.81)/.13)**2)-2.6*exp(-((t-.49)/.14)**2)
    r=relief+ease+roll
    y=h+4.4*sin(a-.26)+2.7*cos(3*a+.4)+2.1*sin(a*2+4*t)
    return point((width+r)*sin(a),y,(depth+r)*cos(a))


def build(cut):
    ground=cut.cloth('Satin ground',0xfff5df,.67,-2)
    dark=cut.cloth('Fold in shadow',0x928272,.72,-2)
    border=cut.cloth('Gilt weft',0xe5bc71,.49,-2)
    chevron=cut.cloth('Figured silk',0xa68663,.65,-2)
    red=cut.cloth('Cord • persimmon',0xb7432f,.66,-3)
    rope=cut.cloth('Cord • ivory',0xffebbe,.64,-3)
    welt=cut.cloth('Silk selvedge',0xe9c27f,.62,-3)
    bow=cut.cloth('Bow • folded silk',0xecd8bc,.71,-3)
    under=cut.cloth('Bow • return',0x906456,.78,-3)
    # Folded edges are continuous with the main panel. Thin bands of
    # contrasting weft follow the grain as it rises over the right hip.
    profile=[(984,-24),(976,-7),(977,0),(980,3),(984,3),(989,1),(994,0),
             (999,1),(1003,1),(1010,0),(1030,0),(1051,-1),(1064,-1),
             (1085,0),(1108,1),(1122,0),(1127,1),(1131,1),(1136,0),
             (1141,3),(1145,4),(1149,2),(1150,-2),(1145,-8),(1139,-23)]
    first=None
    for i,(h,r) in enumerate(profile):
        ids=[cut.v(wrap(tau*j/56,h,r)) for j in range(56)]
        if i:
            cloth=dark if i in (1,2,23,24) else border if i in (5,8,17,20) else ground
            cut.join(cloth,prev,ids)
        else:
            first=ids
        prev=ids
    cut.join(dark,prev,first)

    # Interlocked lozenges run between the two brocade borders. Make each
    # open centre follow the curvature, including around the side seam.
    for h in (1023,1100):
        for j in range(18):
            angle=(j+(.5 if h>1065 else 0))*tau/18
            outer,inner=[],[]
            for da,dh in ((-.17,0),(-.085,-9),(0,-18),(.085,-9),
                          (.17,0),(.085,9),(0,18),(-.085,9)):
                outer.append(cut.v(wrap(angle+da,h+dh,2.7)))
                inner.append(cut.v(wrap(angle+.61*da,h+.58*dh,2.8)))
            cut.join(chevron,outer,inner)
            cut.face(border,[cut.v(wrap(angle+da,h+dh,3.1))
                             for da,dh in ((-.039,0),(0,-5),(.039,0),(0,5))])

    # Two distinct cords run under tension towards the square knot.
    # Twisting together over the front gives alternating bright edges
    # without doubling the geometry hidden at the back of the sash.
    for side in (-1,1):
        line=[wrap(tau*j/64,1060+side*4,5) for j in range(65)]
        cut.tube(red,line,6,6)
        twist=[]
        for k in range(101):
            a=(k-50)*.028
            phase=a*33+side*.5
            twist.append(wrap(a,1060+side*(5+2.6*sin(phase)),10+2.1*cos(phase)))
        cut.tube(rope,twist,2.35,4)
        # The end doubles back, passes under the other cord, then
        # returns over the centre. Keep an opening at either side.
        loop=[]
        for x,y,z in ((54,1,9),(39,3,11),(24,10,13),(12,15,15),
                      (3,15,16),(-13,7,16),(-21,1,13),(-19,-6,11),
                      (-13,-9,10),(-4,-5,7),(10,7,6),(30,6,7)):
            loop.append(wrap(side*x/192,1060+side*y,z+side*2))
        cut.tube(red,loop,6.4,7)
        cut.tube(rope,[p+point(0,side*2,5.5) for p in loop],1.7,5)
    cut.tube(welt,[wrap(x/192,h,z) for x,h,z in (
        (-3,1072,8),(-5,1070,17),(-4,1066,24),(0,1058,26),(4,1052,22),(4,1046,10))],5,7)

    # A butterfly knot sits on the back. The broad ends are hollow and
    # their lower plies turn outwards, casting onto the cloth beneath.
    for side in (-1,1):
        prev=None
        for j in range(9):
            t=j/8
            x=side*(11+124*t)
            h=1068+t*(22+7*side)
            width=31+42*sin(t*pi*.62)
            row=[]
            for i in range(16):
                a=tau*i/16
                y=h+width*cos(a)+7*t*sin(2*a)
                z=-178-(20+23*t)*sin(a)+16*t*t+4*sin(3*a+t)
                # Gather the loop in two tucks where it enters the knot.
                z+=sin(a)*(8*cos(7*cos(a)+t)+4*sin(4*cos(a)-side))*(1-t)
                row.append(cut.v(point(x+side*9*t*cos(a),y,z)))
            if prev:
                cut.join(bow if j<8 else under,row if side>0 else prev,prev if side>0 else row)
            prev=row
        tail=[]
        for j in range(6):
            t=j/5
            tail.append([point(side*(24+54*t+(22+27*t)*u),
                               1077-127*t+13*side*u*t,-180+22*t+7*cos(u*5+t))
                         for u in (-1,-.75,-.4,0,.4,.75,1)])
        cut.panel(bow,tail,point(0,0,-1),4,under)
    cut.sweep(bow,[[point(w*sin(a),h,-187+d*cos(a)) for a in (tau*j/16 for j in range(16))]
                   for h,w,d in ((1022,15,23),(1027,28,36),(1040,30,42),(1076,27,43),
                                 (1109,32,38),(1117,29,33),(1121,17,27))])
    return cut.finish()
