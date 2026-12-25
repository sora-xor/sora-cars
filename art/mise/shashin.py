"""写真店 · a family camera dealer and DPE counter in Shōwa 61. Street at +Y."""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import runpy

CLOSE = globals().get('CLOSE',False)
press = runpy.run_path(str(Path(__file__).with_name('paper.py')))
imprint, soft = press['imprint'], press['soft']

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads' / 'coachworks.py'))['Workshop']
w = Workshop('写真店')
paint, box, rod, bar = w.paint, w.box, w.rod, w.bar
rng = Random(198611)

alloy = paint('Aluminium', 'b8bbba', .23, .71)
edge = paint('Polished edge', 'e1e4e1', .19, .79, .13)
graphite = paint('Milled barrel', '292938', .37, .36)
black = paint('Leatherette', '11131d', .61, .11)
rubber = paint('Gasket', '262629', .7, .04)
lens = paint('Multicoat', '1c3b68', .13, .47, .17)
spot = paint('Spectral glints', '81edf1', .15, .22, .95)
white = paint('Fluorescent white', 'fff5da', .32, .03, 1.82)
milk = paint('Opal sign', 'fff4dd', .35, .08, .86)
bone = paint('Warm laminate', 'e5d8be', .53, .05, .12)
wall = paint('Shadow ivory', '908a78', .58, .04)
floor = paint('Marbled lino', '716f65', .44, .12)
oak = paint('Woodgrain veneer', '93513b', .37, .09)
red = paint('Vermilion', 'ec341b', .33, .13, .38)
orange = paint('Signal orange', 'fa7015', .4, .12, .32)
gold = paint('Process yellow', 'ffca19', .39, .09, .37)
green = paint('Film green', '038963', .34, .09, .32)
blue = paint('Cobalt', '1c4f93', .35, .1, .28)
felt = paint('Showcase cloth', '023f41', .89, .01)
sky = paint('Twilight pink', 'f89172', .47, .03, .35)
water = paint('Lake', '5aa6bd', .41, .05, .25)
indigo = paint('Distant hills', '343269', .4, .05, .2)
labels = (green, orange, gold, blue, red)


def panel(m, x, y, z, a, b):
    w.sheet(m,[(x+u*a*.5,y,z+v*b*.5) for u,v in ((1,-1),(-1,-1),(-1,1),(1,1))],(0,1,0))


def disk(m, x, y, z, r, n=12):
    w.sheet(m,[(x+cos(tau*i/n)*r,y,z+sin(tau*i/n)*r) for i in range(n)],(0,1,0))


def pen(m, x, y, z, t, points):
    for a,b in zip(points, points[1:]):
        dx,dz=b[0]-a[0],b[1]-a[1]
        k=t*.5/(dx*dx+dz*dz)**.5
        w.sheet(m,[(x+p[0]-q*dz*k,y,z+p[1]+q*dx*k)
                   for p,q in [(a,1),(b,1),(b,-1),(a,-1)]],(0,1,0))


def lettering(m,x,y,z,sz,text):
    glyph={
        'カ':'1,3 9,3 8,9 6,8.5/5,0 4,5 3,7 1,9',
        'メ':'2,2 9,8/8,0 6,5 4,7 1,9',
        'ラ':'2,1 8,1/1,4 9,4 8,6.5 6,8.3 3,9',
        'フ':'1,1 9,1 8,5 6,7 2,9',
        'ィ':'1,7 5,5 8,3/5,5 5,10',
        'ル':'3,1 3,5 2,8 .5,9/6,0 6,9 8,7.5 10,5',
        'ム':'5,0 2,6 1,9 9,8/7,5 10,10',
        'D':'1,0 6,0 9,3 9,7 6,10 1,10 1,0',
        'P':'1,10 1,0 7,0 9,1.5 9,4 7,5.5 1,5.5',
        'E':'9,0 1,0 1,10 9,10/1,5 8,5'
    }
    for i,key in enumerate(text):
        for j,path in enumerate(glyph[key].split('/')):
            points=[tuple(map(float,p.split(','))) for p in path.split()]
            pen(m,x,y+j*.0004,z,sz*.137,
                [(sz*(1.22*((len(text)-1)*.5-i)+.5-a*.1),sz*(.5-b*.1)) for a,b in points])


# Recessed threshold, split wall panelling and three pairs of surface battens.
box(floor,0,-1.25,.029,5.4,2.5,.058)
box(wall,0,-2.47,1.31,5.4,.06,2.58)
box(bone,0,-1.25,2.574,5.4,2.5,.052)
for sign in (-1,1):
    box(wall,2.66*sign,-1.21,1.31,.08,2.42,2.58)
    box(oak,2.608*sign,-1.21,.425,.026,2.41,.73)
    box(alloy,2.595*sign,-1.21,.81,.06,2.41,.038)
for x in (-1.97,0,1.97):
    box(alloy,x,-1.18,2.495,.33,1.85,.108)
    for dx in (-.089,.089):
        rod(white,(x+dx,-2,2.435),(x+dx,-.36,2.435),.022)
for i in range(-5,6):
    box(wall,i*.443,-1.24,.059,.005,2.43,.002)
for i in range(5):
    box(wall,0,-.31-i*.446,.059,5.25,.005,.002)
box(felt,-.775,-.447,.066,.954,.63,.012)
for i in range(3):
    box(alloy,-.778,-.025-i*.042,.071,1.24,.019,.024)
w.finish('01 • Lino, fluorescent fittings and threshold')

# A folded aluminium shopfront, seals and catches on the partly open leaf.
for x in (-2.632,-1.409,-.176,1.438,2.632):
    box(alloy,x,-.046,1.29,.087,.102,2.54)
    for s in (-1,1):
        box(rubber,x+s*.041,-.037,1.227,.018,.052,2.29)
        box(edge,x+s*.026,.008,1.292,.006,.008,2.51)
for z,h in ((2.52,.115),(2.155,.084)):
    box(graphite,0,-.035,z,5.36,.102,h)
    box(edge,0,.023,z+h*.31,5.34,.012,.009)
box(milk,0,-.046,2.327,5.22,.082,.294)
for j,m in enumerate((red,orange,gold,green,blue)):
    for x,width in ((2.197,.80),(-.782,1.14)):
        panel(m,x,-.002,2.414-j*.043,width,.043)
lettering(red,.265,.002,2.325,.215,'カメラ')
lettering(black,1.254,.002,2.325,.198,'フィルム')
lettering(blue,-2.023,.002,2.325,.203,'DPE')
for x in (-1.29,-.904):
    box(alloy,x,-.158,1.08,.045,.054,2.01)
for z in (.142,1.041,2.016):
    box(alloy,-1.099,-.158,z,.406,.054,.075)
w.tube(edge,[(-.969,-.143,.855),(-.969,-.079,.855),(-.969,-.079,1.198),(-.969,-.143,1.198)],.014)
for x in (-1.25,-.947):
    box(red,x,-.127,1.038,.071,.006,.047)
box(graphite,-.78,-.148,2.073,1.21,.18,.072)
box(rubber,-.789,-.065,2.044,.149,.04,.054,.014)
w.finish('02 • Sliding door, clerestory and enamel lettering')


def photo(x,y,z,a,b):
    """Framed print on film stock, in overlapping screen-print colours."""
    panel(bone,x,y,z,a*1.06,b*1.09)
    panel(sky,x,y+.002,z,a,b)
    disk(gold,x-a*.27,y+.004,z+b*.26,min(a,b)*.14,18)
    for j,(m,points) in enumerate([
        (indigo,[(0,.29),(.17,.39),(.39,.77),(.49,.77),(.77,.32),(1,.29),(1,0),(0,0)]),
        (milk,[(.273,.567),(.39,.77),(.49,.77),(.612,.574),(.49,.64),(.44,.601),(.394,.664),(.354,.614)]),
        (blue,[(0,.44),(.19,.31),(.4,.27),(.62,.33),(.76,.415),(1,.38),(1,0),(0,0)]),
        (water,[(0,.265),(1,.265),(1,0),(0,0)])]):
        w.sheet(m,[(x+(.5-u)*a,y+.006+.002*j,z+(v-.5)*b) for u,v in points],(0,1,0))
    for j in range(3):
        panel(sky,x-.27*a,y+.014,z-b*(.295+j*.065),a*(.17-.033*j),b*.031)


# Travel print and carousel of hanging sample prints.
box(black,2.036,-.839,1.464,1.125,.069,1.363)
photo(2.036,-.8,1.632,1.023,.8)
for i in range(4):
    x=1.615+i*.264
    panel(bone,x,-.792,1.074,.226,.19)
    panel(labels[i],x,-.79,1.093,.197,.126)
    panel(black,x,-.787,1.003,.141,.012)
for z in (1.98,1.635):
    rod(graphite,(-2.52,-2.21,z),(-.21,-2.21,z),.007,5)
    for j in range(7):
        x=-2.32+.306*j
        if j%3==2:
            photo(x,-2.19,z-.128,.24,.211)
        else:
            panel(bone,x,-2.189,z-.128,.235,.231)
            panel(rng.choice(labels),x,-2.187,z-.113,.211,.178)
            disk(orange,x,-2.183,z-.107,.059,9)
        box(alloy,x,-2.178,z,.025,.023,.064)
w.finish('03 • Lake at sunset and test prints')


iris = soft(paint('Optical coating','27496d',.112,.4,.18))
violet = paint('Rear reflection','60648b',.23,.47,.16)
shutter = paint('Iris diaphragm','161c2a',.46,.19)
focus = paint('Engraved marks','f7efe0',.45,.12,.31)
if CLOSE:
    blade=paint('Iris blade','243342',.36,.56)
    knurl=paint('Focus grip','38373b',.61,.04)
    glint=paint('Coating at grazing angle','457466',.16,.44,.18)


def camera(x,y,z,i):
    # An SLR, a rangefinder and a longer zoom on the green felt stands.
    body=(alloy,graphite,graphite,edge)[i%4]
    rangefinder=i%4==1
    corners=5 if CLOSE else 2
    box(black,x,y,z+.062,.207,.094,.115,.011,corners)
    for q,h in ((.012,.018),(.127,.026)):
        box(body,x,y,z+q,.21,.095,h,.009,corners)
    if rangefinder:
        box(alloy,x,y,z+.14,.209,.095,.025,.006)
        for u,a in ((-.078,.033),(.022,.052),(.077,.025)):
            panel(black,x+u,y+.049,z+.129,a,.029)
            panel(lens,x+u+.001,y+.051,z+.129,a-.006,.022)
            panel(edge,x+u+.001,y+.052,z+.138,a-.009,.003)
    else:
        w.loft(body,[[(a,b,z+c) for a,b in w.rect(x,y+.017,d,e)]
                     for c,d,e in ((.137,.104,.077),(.174,.057,.069))])
        box(black,x,y+.012,z+.178,.043,.042,.01)
        for sign in (-1,1):
            box(alloy,x+sign*.018,y+.012,z+.185,.006,.042,.005)
        panel(white,x,y+.057,z+.155,.051,.008)
    # A grooved control dial, shutter release and raised handgrip.
    for dx in (-.078,.078):
        rod(body,(x+dx,y,z+.137),(x+dx,y,z+.158),.019,24 if CLOSE else 12)
        rod(graphite,(x+dx,y,z+.149),(x+dx,y,z+.154),.02,24 if CLOSE else 12)
        if CLOSE:
            for j in range(16):
                a=tau*j/16
                v=x+dx+.0199*cos(a),y+.0199*sin(a)
                rod(edge,(*v,z+.149),(*v,z+.154),.0009,5)
            # Flat-head screws and a strap lug mounted in the top plate.
            u=x+dx*.94
            rod(edge,(u,y+.048,z+.125),(u,y+.05,z+.125),.0045,12)
            panel(black,u,y+.0504,z+.125,.006,.0012)
            box(edge,x+dx*1.38,y,z+.111,.011,.029,.008,.004,4)
    rod(edge,(x+.078,y,z+.158),(x+.078,y,z+.164),.011,18 if CLOSE else 8)
    box(rubber,x+.083,y+.047,z+.059,.038,.024,.079,.009,corners)
    panel(red,x+.078,y+.051,z+.106,.019,.009)
    # Profile measured from the mount to the front bezel. Recess the
    # convex optical element into the bezel instead of a painted dot.
    depth=[.128,.105,.158,.141][i%4]
    radius=[.054,.041,.062,.052][i%4]
    c=z+.068
    def ring(r,q,n=42 if CLOSE else 18):
        return [(x+radius*r*cos(tau*k/n),y+q,c-radius*r*sin(tau*k/n)) for k in range(n)]
    last=None
    profile=[(alloy,.93,.044),(alloy,.93,.061),(graphite,1,.063),
                    (graphite,1,depth-.032),(rubber,1.04,depth-.03),(rubber,1.04,depth-.014),
                    (body,1,depth-.012),(body,1,depth),(black,.79,depth),(graphite,.73,depth-.006),
                    (iris,.61,depth-.002),(lens,.48,depth-.001),(shutter,.34,depth+.001)]
    if CLOSE:
        # Stepped filter thread, machined bevels and a multi-coated front
        # element curving back into the barrel at the outer rim.
        profile=profile[:7]+[(body,1,depth-.0015),(edge,.979,depth),(black,.785,depth),
                 (graphite,.767,depth-.001),(black,.755,depth-.004),
                 (edge,.746,depth-.0048),(black,.737,depth-.007),(glint,.70,depth-.006),
                 (iris,.61,depth-.003),(iris,.56,depth-.0018),(lens,.47,depth-.0005),
                 (lens,.4,depth+.0005),(shutter,.34,depth+.001)]
    for mat,r,q in profile:
        loop=w.ring(ring(r,q))
        if last is not None: w.bridge(mat,last,loop)
        last=loop
    w.face(black,last)
    if CLOSE:
        # Axial ribs on the rubber focusing ring catch the shelf light.
        for j in range(32):
            a=tau*j/32
            def grip(t,r,q):
                return (x+radius*r*cos(a+t),y+depth+q,c-radius*r*sin(a+t))
            ribs=[(-.064,1.034),(-.034,1.071),(.034,1.071),(.064,1.034)]
            lo,hi=[w.ring([grip(t,r,d) for t,r in ribs]) for d in (-.029,-.015)]
            for s in range(3):
                w.face(knurl,[lo[s],lo[s+1],hi[s+1],hi[s]])
            w.face(rubber,lo[::-1])
            w.face(rubber,hi)
        # Overlapping blades surround a recessed polygonal aperture.
        for j in range(7):
            def iris_pt(t,r):
                a=tau*(j+t)/7
                return (x+radius*r*cos(a),y+depth+.0015,c-radius*r*sin(a))
            w.sheet(blade if j%2 else shutter,
                    [iris_pt(.02,.201),iris_pt(.58,.337),iris_pt(1.55,.337),iris_pt(.98,.201)],(0,1,0))
        disk(red,x,y+depth+.001,c+radius*.88,.0022,10)
    for k in range(12):
        a=tau*k/12
        def p(r,d):return (x+r*radius*cos(a+d),y+depth+.001,c-r*radius*sin(a+d))
        w.sheet(focus,[p(.836,-.018),p(.934,-.018),p(.934,.018),p(.836,.018)],(0,1,0))
    disk(spot,x+radius*.364,y+depth+.002,c+radius*.38,radius*.113,18 if CLOSE else 7)
    disk(violet,x-radius*.28,y+depth+.002,c-radius*.19,radius*.103,18 if CLOSE else 7)
    panel(focus,x+.072,y+.061,z+.075,.01,.024)


# Stepped green felt plinths. Leave the street-side glazing clear.
for x,a in ((2.02,1.13),(.623,1.524)):
    box(graphite,x,-.421,.303,a,.787,.488)
    box(felt,x,-.028,.332,a,.019,.422)
    for z,h,m in ((.102,.072,black),(.536,.051,alloy),(.476,.011,edge)):
        box(m,x,-.012,z,a,.028,h)
    for j,m in enumerate((red,orange,gold)):
        panel(m,x,.004,.368-j*.039,a-.048,.039)
    for j in range(4):
        box(black,x-a*.5+.131+j*.066,-.017,.18,.043,.008,.073)
    box(felt,x,-.402,.565,a,.762,.04)
    rod(white,(x-a*.46,-.127,2.041),(x+a*.46,-.127,2.041),.017)
for i in range(3):
    base=.584+i*.364
    if i: box(alloy,.628,-.372,base-.013,1.53,.533,.026)
    for j in range(4):
        x=.07+j*.372
        box(felt,x,-.343,base+.032,.297,.277,.064)
        camera(x,-.353,base+.065,i*4+j)
        box(bone,x,-.195,base+.041,.159,.018,.072)
        panel(red,x,-.184,base+.057,.136,.011)
        imprint(w,33+(i*4+j)%6,x,-.181,base+.041,.155,.068)
    box(edge,.627,-.095,base-.005,1.54,.02,.018)
for x in (-.109,1.367):
    box(edge,x,-.632,1.343,.031,.036,1.545)
for j in range(4):
    x=1.644+j*.249
    for ring in range(3):
        z=.584+ring*.052
        rod(black if ring==1 else graphite,(x,-.39,z),(x,-.39,z+.052),.073-ring*.004,28 if CLOSE else 10)
    disk(blue,x,-.309,.687,.023)
    box(bone,x,-.185,.62,.115,.038,.063)
    panel(red,x,-.164,.627,.093,.011)
w.finish('04 • Secondhand cameras, lens barrels and price rail')


def cartons(x,y,z,n,rows,step):
    for j in range(rows):
        for i in range(n):
            xc=x+i*step
            m=labels[(j//2+i//3)%5]
            zc=z+(j+.5)*step*.781
            yr=y+rng.uniform(-.003,.003)
            box(m,xc,yr-step*.5,zc,step*.98,step,.774*step)
            panel(milk,xc,yr+.001,zc+step*.103,step*.88,step*.147)
            panel(black,xc+.08*step,yr+.001,zc-.147*step,step*.39,step*.071)
            imprint(w,39+(j//2+i//2+rows)%6,xc,yr+.003,zc,step*.942,step*.746)


# Stock boxes behind the camera bay, film cartons on the display riser.
box(wall,.68,-.956,1.274,1.61,.113,1.64)
for i in range(4):
    box(oak,.669,-.757,.82+i*.324,1.533,.31,.034)
    cartons(.03,-.661,.839+i*.324,10,2,.139)
cartons(1.628,-.57,.592,8,3,.11)
cartons(1.799,-.562,.851,5,2,.11)
cartons(1.855,-.558,1.023,4,1,.11)
box(green,.655,-.784,1.981,1.5,.127,.198)
for j in range(3):
    panel((orange,gold,milk)[j],.655,-.717,2.026-j*.049,1.41,.027)
w.finish('05 • Colour film and developer stock')

# Over-the-counter photo processing. Negative cutter, bag carousel and till.
box(wall,-2.02,-.51,.538,1.17,.943,.954)
box(bone,-2.02,-.49,1.033,1.18,.976,.044)
box(blue,-2.02,-.027,.684,1.136,.03,.593)
lettering(milk,-2.024,-.008,.728,.213,'DPE')
for i,m in enumerate((red,orange,gold,green,blue)):
    panel(m,-2.021,-.01,.431-i*.039,1.124,.039)
for i in range(4):
    box(graphite,-2.022,-.024,.155+i*.022,1.043,.036,.011)
for col in range(4):
    for row in range(3):
        x,z=-2.487+col*.307,1.647+row*.164
        box(oak,x,-1.119,z,.305,.241,.154)
        for j in range(6):
            box(bone if j%4 else gold,x+.042*(j-2.5),-.996,z,.034,.054,.1+rng.random()*.036)
box(wall,-2.016,-1.038,1.32,1.129,.359,.52)
box(bone,-2.223,-.436,1.238,.457,.421,.368,.021)
for i in range(6):
    box(graphite,-2.227,-.224,1.103+i*.019,.303,.008,.009)
box(black,-2.239,-.223,1.331,.316,.016,.082)
for i in range(5):
    panel(spot,-2.158-i*.042,-.213,1.33,.017,.044)
box(orange,-1.669,-.46,1.092,.317,.401,.076,.012)
for i in range(13):
    box(bone,-1.667,-.541+i*.019,1.165+rng.random()*.029,.257,.013,.145)
box(graphite,-1.674,-.274,1.102,.307,.103,.036)
rod(white,(-2.51,-.349,2.065),(-1.495,-.349,2.065),.019)
box(alloy,-.144,-1.708,.73,.46,.673,1.332)
box(graphite,-.144,-1.708,1.497,.5,.701,.283)
box(bone,-.144,-1.694,1.72,.45,.657,.167)
for i in range(8):
    panel(rubber,-.153,-1.361,1.061+.026*i,.255,.011)
box(red,-.216,-1.352,1.464,.079,.026,.037)
w.finish('06 • Processing counter, bag bins and cash register')
