"""電器店 • Satellite news, analogue component systems and the evening demonstration."""
from pathlib import Path
from math import pi, tau, sin, cos
from random import Random
import runpy

Case = runpy.run_path(str(Path(__file__).with_name('showcase.py')))['Case']
s = Case('電器店')
h = s.h
b, r, paint = h.box, h.rod, h.paint
panel, disc, line = s.panel, s.disc, s.line
rng = Random(860908)
black, trim, silver = s.dark, s.grey, s.edge
nickel = paint('Brushed aluminium','aeb1ab',.3,.52,.08)
blue = paint('Cobalt enamel','18436b',.4,.23,.29)
ink = paint('Midnight cobalt','182438',.38,.25)
body = paint('Graphite ABS','35363b',.36,.12)
grille = paint('Speaker cloth','252328',.78,.02)
plastic = paint('Ivory ABS','ddd1aa',.42,.03,.14)
cone = paint('Paper cone','6e6961',.79,.03)
beech = paint('Beech veneer','996046',.38,.04,.07)
honey = paint('Amber meter','ffac40',.2,.06,1.1)
led = paint('Record LED','f63115',.3,.07,1.06)
vac = paint('Vacuum fluorescent','51efca',.2,.035,1.1)
tangerine = paint('Tangerine','f08a1e',.41,.075,.34)
sky = paint('Phosphor blue','4b96c2',.18,.18,.94)
sea = paint('Phosphor marine','164c77',.19,.17,.85)
night = paint('Phosphor violet','323056',.14,.16,.72)
sunset = paint('Peach sky','f6957a',.17,.16,.85)
apple = paint('Green gun','69c88a',.14,.17,.85)
highlight = paint('Curved glass specular','d2e3e9',.08,.44,.71)
pavement = [paint('Marble vinyl',c,.37,.11) for c in ('898472','938875','8d8576','85816d')]
s.room(pavement, nickel)

# Backlit overdoor with snap-on metal caps and a blue wave band.
b(blue,0,-.122,2.332,5.26,.092,.322)
for x in (-1.63,1.63):
    b(s.pearl,x,-.068,2.335,1.858,.044,.274,.012)
    for i in (-1,1):
        b(nickel,x+i*.934,-.073,2.335,.023,.078,.306)
s.label(ink,1.63,-.043,2.34,.21,'テレビ',.13)
s.label(ink,-1.63,-.043,2.34,.21,'ステレオ',.123)
for i in range(25):
    x=(i-12)*.048
    ht=.037+.17*(.5+.5*sin(i*.7+1))**1.2
    panel(s.pearl if i<17 else tangerine,x,-.072,2.339,.027,ht)

# Laminated display tables with metal price rails.
for side in (-1,1):
    x=1.583*side
    b(ink,x,-.617,.203,1.955,1.146,.285)
    b(blue,x,-.568,.349,1.982,1.09,.394)
    for z,c,ht in ((.174,nickel,.022),(.282,s.pearl,.014),(.317,tangerine,.047),
                   (.512,ink,.051),(.553,nickel,.042)):
        b(c,x,-.024,z,1.977,.026,ht)
    b(s.paper,x,-.599,.559,2.006,1.185,.038)
    r(s.tube,(x-.962,-.168,2.045),(x+.962,-.168,2.045),.017,8)
    for i in (-1,1):
        b(s.rail,x+i*.961,-.168,2.063,.058,.081,.103)
h.finish('03 • Radiogram fascia, plinths and shelf lighting')


def screen(x,y,z,width,height,mode):
    """Rounded CRT raster. All picture details follow the same convex glass."""
    def warp(u,v,bias):
        return (x-u*width*.5*(1-.041*v*v),
                y+bias-.0145*(u*u+v*v),
                z+v*height*.5*(1-.048*u*u))

    def patch(m,pts,bias):
        h.sheet(m,[warp(a,c,bias) for a,c in pts],(0,1,0))

    def stripe(m,left,right,bottom,top,bias):
        # A bowed tube needs subdivisions even on an apparently straight scanline.
        n=max(1,round((right-left)*4))
        for j in range(n):
            u=left+(right-left)*j/n
            v=left+(right-left)*(j+1)/n
            patch(m,[(u,bottom),(u,top),(v,top),(v,bottom)],bias)

    if mode==0:
        # Colour bars above the PLUGE strip.
        bars=(s.pearl,honey,sky,apple,sunset,s.red,night)
        for j in range(7):
            u=-1+j*2/7
            v=u+2/7
            for k in range(5):
                patch(bars[j],[(u,-.6+k*.32),(v,-.6+k*.32),(v,-.28+k*.32),(u,-.28+k*.32)],0)
            stripe(black if j%2 else bars[6-j],u,v,-.792,-.6,0)
            stripe((sea,s.pearl,night,grille,black,body,black)[j],u,v,-1,-.792,0)
    elif mode==3:
        # A time check between broadcasts.
        for j in range(8):
            stripe(night,-1,1,j*.25-1,j*.25-.75,0)
        for i in range(24):
            a=i*tau/24
            ri=.51 if i%2==0 else .57
            patch(s.pearl,[(d*cos(t),1.33*d*sin(t)) for d,t in
                  ((ri,a-.02),(.617,a-.02),(.617,a+.02),(ri,a+.02))],.003)
        patch(honey,[(-.026,-.018),(-.326,.257),(-.294,.31),(.02,.023)],.003)
        patch(s.pearl,[(-.014,.026),(.181,.58),(.215,.55),(.018,-.017)],.005)
        patch(led,[(-.034,-.018),(.418,-.529),(.437,-.525),(.026,.03)],.006)
        patch(s.paper,[(.041*cos(j*tau/12),.055*sin(j*tau/12)) for j in range(12)],.007)
    else:
        # Foothills in the travel programme. The silhouette has a different
        # aspect and light on each set to suggest a row of independent tuners.
        day=mode==1
        for j in range(8):
            stripe((sky if day else sunset) if j>=3 else (sea if day else night),-1,1,
                   j*.25-1,j*.25-.75,0)
        a=.591 if day else -.52
        patch(s.tube if day else s.pearl,[(a+.152*cos(t),.53+.205*sin(t))
              for t in (i*tau/16 for i in range(16))],.003)
        crest=[.04,.12,.018,.19,.24,.13,.31,.54,.57,.36,.24,.07,-.04,.1,.14,-.04,.034]
        if day: crest.reverse()
        for i in range(16):
            u=-1+i*.125
            e,f=crest[i],crest[i+1]
            patch(night if not day else sea,[(u,-.28),(u,e),(u+.125,f),(u+.125,-.28)],.005)
            t=-.296+.025*cos(2*i)
            patch(ink,[(u,-.36),(u,t),(u+.125,-.296+.025*cos(2*(i+1))),(u+.125,-.36)],.006)
        patch(s.paper,[(-.226,.32),(-.10,.53),(.009,.555),(.195,.344),
                       (.062,.393),(.029,.346),(-.112,.407)],.0065)
        for j in range(4):
            stripe(sunset if not day else sky,a-.14+j*.019,a+.06,-.64+j*.07,-.627+j*.07,.004)
        # Lower third and station bug.
        stripe(blue,-.92,.13,-.889,-.68,.004)
        stripe(s.pearl,-.89,-.61,-.844,-.727,.006)
        for j in range(5):
            stripe(s.pearl,-.54+j*.109,-.465+j*.109,-.823,-.753,.006)
        stripe(s.pearl,.697,.824,.757,.823,.004)
    # Two traces of the reflected fluorescent shop light.
    stripe(highlight,-.86,-.234,.854,.876,.003)
    stripe(highlight,-.827,-.516,.802,.819,.003)


def television(x,z,mode):
    y=-.187
    case=(body, nickel, ink, s.wood)[mode]
    for sign in (-1,1):
        b(black,x+sign*.24,y-.282,z+.022,.115,.438,.044)
    b(case,x,y-.279,z+.295,.844,.558,.521,.041,2)
    b(trim,x,y+.002,z+.295,.796,.019,.481)
    b(black,x+.053,y+.016,z+.298,.646,.028,.464)
    # Deep moulded bezels, with the back rim visible around the screen.
    rings=[]
    for dy,w,d,rad in ((.029,.65,.465,.054),(.049,.611,.446,.059),(.039,.571,.415,.066)):
        rings.append([(a,y+dy,c) for a,c in h.rect(x+.053,z+.298,w,d,rad,3)][::-1])
    h.loft(body,rings,False)
    screen(x+.053,y+.071,z+.298,.579,.429,mode)
    u=x-.333
    b(grille,u,y+.014,z+.302,.104,.024,.439)
    for j in range(11):
        panel(trim,u,y+.028,z+.114+j*.013,.089,.005)
    for j in range(2):
        v=z+.453-j*.10
        r(nickel,(u,y+.021,v),(u,y+.052,v),.039,12)
        disc(body,u,y+.053,v,.033)
        line(s.paper,u,y+.055,v,u+.008,v+.028,.004)
    for j in range(4):
        b(nickel,u+(j-1.5)*.021,y+.033,z+.279,.017,.02,.024)
    disc(led,u+.039,y+.028,z+.31,.007,7)
    panel(s.edge,u,y+.028,z+.506,.068,.008)


for row in range(2):
    z=.58+row*.666
    for i in range(2):
        television(1.119+i*.921,z,(1,2,3,0)[row*2+i])
    if row==0:
        b(ink,1.587,-.481,z+.626,1.954,.744,.071)
    for x in (.629,1.584,2.535):
        b(nickel,x,-.781,z+.32,.028,.065,.65)
    for x in (1.156,2.068):
        b(s.paper,x,-.097,z+.038,.221,.016,.092)
        panel(s.red,x,-.088,z+.062,.205,.019)
        for j in range(5):
            panel(black,x-.053+.022*j,-.087,z+.022,.011,.031)
h.finish('04 • Four convex picture tubes, tuners and demonstration broadcasts')


def speaker(x,y,z,w):
    b(s.wood,x,y-.204,z+.397,w,.408,.794,.013)
    b(grille,x,y+.003,z+.397,w-.036,.013,.757)
    for dx in (-1,1):
        b(beech,x+dx*(w*.5-.009),y+.001,z+.397,.012,.017,.779)
    for v,ratio in ((.237,.4),(.527,.195),(.695,.12)):
        radius=w*ratio
        rings=[[(x+rr*radius*cos(t),y+d,z+v+rr*radius*sin(t))
                for t in (-j*tau/16 for j in range(16))]
               for rr,d in ((1,.012),(.959,.027),(.864,.032),(.796,.025),(.32,.013),(.238,.033),(.096,.039))]
        last=None
        for ring,m in zip(rings,(black,silver,body,trim,cone,grille,grille)):
            nxt=h.ring(ring)
            if last is not None:
                h.bridge(m,last,nxt)
            last=nxt
        h.face(grille,last)
        for i in range(4):
            a=.785+i*pi*.5
            disc(black,x+cos(a)*radius*.913,y+.033,z+v+sin(a)*radius*.913,.006,6)


def component(x,y,z,index):
    b(body,x,y-.18,z+.083,.766,.384,.153,.013)
    b(nickel,x,y+.016,z+.083,.748,.026,.144,.004)
    b(silver,x,y+.031,z+.147,.728,.006,.004)
    if index==0:
        panel(black,x+.069,y+.031,z+.094,.448,.077)
        for j in range(26):
            panel(vac if j%4==0 else silver,x-.128+.0159*j,y+.032,z+.091,.003,.016 if j%4 else .032)
        panel(led,x-.029,y+.033,z+.09,.006,.061)
    elif index==1:
        for a in (-.062,.123):
            b(black,x+a,y+.032,z+.09,.149,.009,.096)
            panel(honey,x+a,y+.037,z+.09,.135,.074)
            for i in range(11):
                panel(black,x+a+(i-5)*.011,y+.038,z+.109-.00043*(i-5)**2,.003,.011)
            line(black,x+a,y+.039,z+.055,x+a-.018,z+.108,.004)
    else:
        b(black,x+.134,y+.032,z+.091,.24,.009,.096)
        panel(trim,x+.134,y+.038,z+.096,.207,.06)
        for dx in (-.054,.054):
            disc(plastic,x+.134+dx,y+.041,z+.094,.024)
            disc(black,x+.134+dx,y+.043,z+.094,.014,8)
        for j in range(11):
            panel(vac if j<8 else led,x-.025-j*.012,y+.032,z+.102,.007,.018)
    for a,rad in ((-.297,.057),(-.208,.029),(.316,.018)):
        r(nickel,(x+a,y+.023,z+.081),(x+a,y+.078,z+.081),rad,12)
        disc(silver,x+a,y+.079,z+.081,rad*.837)
        line(trim,x+a,y+.082,z+.081,x+a+.43*rad,z+.081+.68*rad,.003)
    for j in range(7):
        b(trim,x-.078+j*.035,y+.039,z+.026,.027,.016,.011)


for x in (-2.265,-.898):
    speaker(x,-.371,.579,.498)
for i in range(3):
    component(-1.587,-.291,.581+.168*i,i)
# Dust cover laid back over a turntable, pickup pivot and polished platter rim.
b(body,-1.586,-.53,1.125,.745,.525,.069,.021)
for z,rad,m in ((1.167,.222,silver),(1.182,.216,black),(1.196,.064,tangerine),(1.206,.008,silver)):
    r(m,(-1.51,-.52,z-.009),(-1.51,-.52,z+.009),rad,24 if rad>.02 else 8)
r(nickel,(-1.845,-.677,1.158),(-1.845,-.677,1.236),.06,12)
h.tube(silver,[(-1.845,-.677,1.231),(-1.79,-.521,1.23),(-1.753,-.453,1.229),(-1.672,-.42,1.228)],.009)
b(black,-1.675,-.42,1.218,.033,.041,.029)
b(trim,-1.584,-.776,1.386,.737,.038,.45)
h.finish('05 • Component stereo, analogue dials and three-way loudspeakers')

# Back stock and cartons, in a staggered row so parallax exposes the depth.
for x in (1.628,-1.628):
    b(s.wood,x,-2.34,1.218,1.93,.14,2.21)
    for i in range(4):
        z=.247+i*.52
        b(beech,x,-2.047,z,1.934,.584,.038)
        for j in range(3):
            u=x+(j-1)*.621
            m=rng.choice((plastic,beech,s.wall))
            b(m,u,-2.015,z+.24,.61,.494,.442)
            panel(blue,u,-1.765,z+.128,.601,.066)
            panel(s.paper,u+.163,-1.763,z+.347,.201,.131)
            panel(trim,u+.16,-1.761,z+.368,.164,.021)
            panel(trim,u+.183,-1.761,z+.318,.121,.011)
# Illuminated radio selector and a cassette deck in the back bay.
for i in range(2):
    b(blue,-1.58,-1.608,1.375+.326*i,1.88,.678,.055)
    for j in range(2):
        component(-1.98+.808*j,-1.339,1.414+.326*i,2 if j else 0)
h.finish('06 • Cartons and sales stock')

# Portable cassette units with telescoping aerials and a folding carry handle.
b(ink,-1.58,-1.446,1.779,1.88,.892,.058)
for x in (-2.476,-.687):
    b(nickel,x,-1.275,1.296,.038,.065,1.437)
for index in range(2):
    x=-2.023+index*.887
    y=-1.135
    z=1.808
    m=nickel if index else s.red
    b(m,x,y,z+.145,.789,.164,.288,.021,2)
    b(grille,x,y+.083,z+.121,.758,.014,.215)
    for side in (-1,1):
        u=x+side*.255
        r(body,(u,y+.082,z+.123),(u,y+.108,z+.123),.107,16)
        disc(nickel,u,y+.109,z+.123,.098,16)
        disc(black,u,y+.111,z+.123,.089,16)
        disc(trim,u,y+.113,z+.123,.069,16)
        disc(black,u,y+.115,z+.123,.036)
        for j in range(-4,5):
            half=(.085**2-(j*.018)**2)**.5
            panel(body,u,y+.116,z+.123+j*.018,half*2,.006)
        b(body,x+.315*side,y,z+.346,.032,.044,.153,.008)
    b(body,x,y,z+.418,.658,.044,.03,.009)
    panel(ink,x,y+.084,z+.256,.637,.037)
    for j in range(45):
        panel(silver,x+(j-22)*.013,y+.086,z+.258,.003,.017 if j%5==0 else .009)
    panel(tangerine,x+.083,y+.088,z+.256,.005,.037)
    b(m,x,y+.097,z+.135,.239,.023,.151)
    panel(black,x,y+.11,z+.149,.178,.089)
    panel(cone,x,y+.112,z+.152,.136,.044)
    for side in (-1,1):
        disc(black,x+.045*side,y+.114,z+.153,.016,9)
    for j in range(6):
        b(led if not j else black,x+(j-2.5)*.036,y+.025,z+.298,.029,.092,.026)
    r(silver,(x-.314,y-.054,z+.281),(x+.39,y-.054,z+.528),.005,5)
    b(black,x+.383,y-.054,z+.526,.03,.016,.014)
h.finish('07 • Portable tape decks and telescoping aerials')

# Till at the end of the aisle. Leave space between the counter and the
# cassette rack for the shopkeeper to reach the open cash drawer.
b(s.wood,0,-1.381,.457,1.212,.437,.786,.016)
b(trim,0,-1.381,.104,1.163,.401,.087)
b(beech,0,-1.139,.478,1.17,.052,.677)
for i in range(13):
    b(s.wood,(i-6)*.088,-1.109,.476,.007,.012,.663)
b(blue,0,-1.093,.632,1.184,.034,.206)
b(tangerine,0,-1.073,.567,1.18,.01,.031)
b(plastic,0,-1.361,.881,1.265,.537,.073,.015)
b(nickel,0,-1.088,.86,1.232,.012,.014)
for x in (-.566,.566):
    b(nickel,x,-1.086,.474,.023,.016,.743)

# A cash register with an enamel drawer, stepped keys, paper roll, pole
# display and a vacuum fluorescent zero facing the customer.
x=.186
b(black,x,-1.366,.938,.426,.41,.037,.009)
b(plastic,x,-1.366,1.001,.413,.414,.111,.014)
b(ink,x,-1.156,1.013,.387,.012,.034)
b(plastic,x,-1.317,1.126,.391,.234,.147,.022,2)
b(black,x,-1.193,1.098,.357,.014,.018)
for row in range(4):
    for col in range(7):
        b(tangerine if col==6 else black if col>2 else trim,
          x+(col-3)*.042,-1.448-row*.029,1.063+(3-row)*.01,.036,.023,.028)
r(s.paper,(x+.031,-1.314,1.188),(x+.121,-1.314,1.188),.048,12)
r(nickel,(x-.1,-1.28,1.18),(x-.1,-1.28,1.309),.015,8)
b(body,x-.1,-1.276,1.34,.254,.071,.084,.014)
panel(black,x-.1,-1.239,1.34,.213,.055)
for dx in (-.011,.011):
    panel(vac,x-.174+dx,-1.237,1.34,.004,.031)
    panel(vac,x-.174,-1.237,1.34+dx*1.58,.023,.004)
b(ink,-.263,-1.357,.935,.264,.339,.034,.012)
b(s.paper,-.261,-1.367,.962,.242,.304,.017)
r(s.red,(-.325,-1.422,.978),(-.273,-1.287,.978),.007,6)
b(apple,-.264,-1.16,.931,.218,.109,.023,.01)
panel(s.paper,-.282,-1.074,.731,.262,.155)
for j in range(3):
    panel(s.red if not j else ink,-.282,-1.072,.769-.042*j,.19-j*.017,.014)

# Clear blister packs with different stock levels on a slotted wall.
b(ink,0,-2.393,1.49,1.177,.051,1.031)
for j in range(4):
    z=1.098+j*.211
    b(nickel,0,-2.351,z-.08,1.155,.095,.016)
    for i in range(8):
        u=(i-3.5)*.138
        if (i,j) in ((1,2),(6,0),(3,1)):continue
        y=-2.334+rng.randint(0,4)*.018
        m=[blue,led if i==1 else s.red,black,apple][(i//3+j)%4]
        b(plastic,u,(y-2.365)*.5,z,.121,y+2.365,.144)
        panel(m,u,y+.001,z+.014,.119,.111)
        panel(s.paper,u+.022,y+.002,z+.039,.056,.014)
        panel(ink,u,y+.002,z-.009,.087,.032)
        panel(m,u-.024,y+.002,z-.057,.051,.013)
for dx in (-.45,.45):
    b(nickel,dx,-2.316,1.971,.028,.185,.049)
r(s.tube,(-.512,-2.221,1.955),(.512,-2.221,1.955),.013,8)
b(blue,0,-2.221,1.996,1.086,.097,.078)

# The clock on the rear wall can be seen through the sliding door.
r(s.wood,(0,-2.411,2.229),(0,-2.345,2.229),.164,32)
disc(nickel,0,-2.344,2.229,.158,32)
disc(s.paper,0,-2.342,2.229,.148,32)
for i in range(12):
    a=i*tau/12
    line(ink,.116*cos(a),-2.34,2.229+.116*sin(a),.137*cos(a),2.229+.137*sin(a),.011)
line(ink,0,-2.338,2.229,-.085,2.256,.012)
line(ink,0,-2.336,2.229,.097,2.289,.008)
disc(s.red,0,-2.334,2.229,.012)
h.finish('08 • Register and blank tapes')

