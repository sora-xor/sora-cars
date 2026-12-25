"""レコード店 • Independent singles dealer with import racks and a listening deck."""
from pathlib import Path
from math import sin, cos, pi, tau
from random import Random
import runpy

Case = runpy.run_path(str(Path(__file__).with_name('showcase.py')))['Case']
s = Case('レコード店')
h = s.h
b,r,p = h.box, h.rod, h.paint
panel,disc,line = s.panel,s.disc,s.line
rng = Random(198603)
walnut = p('Waxed walnut','603723',.43,.04,.09)
oak = p('Sunlit end grain','bd7842',.45,.06,.17)
brass = p('Lacquered brass','c19250',.27,.56,.17)
black = p('Smoked lacquer','18171a',.25,.14)
vinyl = p('Pressed vinyl','17131b',.13,.42,.045)
shine = p('Lead-out groove','5a5655',.23,.52,.14)
rose = p('Rhodamine','d54d73',.46,.01,.31)
pink = p('Blush','f8a2ac',.48,.01,.28)
indigo = p('Navy','212543',.42,.06,.23)
jade = p('Viridian','0b584e',.52,.02,.18)
teal = p('Sea glass','49ada9',.48,.03,.29)
blue = p('Process blue','375ba4',.42,.03,.28)
salmon = p('Vermilion','e45130',.45,.01,.27)
saffron = p('Saffron','f4bb39',.38,.01,.35)
bone = p('Uncoated paper','d6c5a6',.62,.02,.22)
sand = p('Buff','cc9a73',.5,.02,.16)
phosphor = p('Tuner lamp','ed9e3e',.32,.2,.95)
pearl = p('Letter light','ffcd97',.27,.13,1.3)
dark, paper, red = s.dark, s.paper, s.red
inks=[black,rose,teal,indigo,blue,salmon,jade,saffron,paper]
tiles=[p('Cork tile',v,.63,.06,.04) for v in ['815743','7d4c3a','7b513b','6d4533']]
# Wide racks to the viewer's left of a recessed door.
s.room(tiles,walnut,-.928,1.112)
b(black,0,-.136,2.336,5.26,.096,.314)
for z in (2.206,2.457):
    b(brass,0,-.077,z,5.21,.026,.011)
for x,label in ((1.034,'レコード'),(-1.995,'新譜')):
    s.label(pearl,x,-.071,2.334,.206,label,.088 if x<0 else .138,1.26)
for x in (-1.511,.048,2.012):
    for j in (-1,1):
        panel(salmon,x,-.078,2.331+j*.032,.661,.012)
for x in (-2.453,-.915,.337,1.738,2.436):
    disc(saffron,x,-.077,2.327,.084)
    disc(black,x,-.075,2.327,.062)
    disc(paper,x,-.073,2.327,.024,8)
# Brass mullions with a catch and an upright carrier for the spot lamps.
for x in (1.113,):
    b(walnut,x,-.038,1.102,.049,.069,2.068,.011)
    b(brass,x,.002,1.102,.017,.011,2.064)
for x in (-2.066,.228,1.744):
    b(black,x,-.217,2.077,.836,.046,.056)
    for side in (-1,1):
        u=x+side*.318
        r(brass,(u,-.21,2.083),(u,-.21,1.966),.015,7)
        a=(u,-.185,1.994)
        v=(u-.042*side,-.281,1.889)
        r(black,a,v,.079,12)
        r(brass,(u-.04*side,-.27,1.903),v,.081,12)
        r(s.tube,v,(v[0],v[1]-.002,v[2]-.006),.068,12)
h.finish('03 • Backlit shop legend and brass downlights')


def record(x,y,z,radius,label):
    disc(vinyl,x,y,z,radius,28)
    for start in (.179,3.297):
        for j in range(4):
            a=start+j*.098
            h.sheet(shine,[(x+sin(t)*radius*k,y+.001,z+cos(t)*radius*k)
                    for t,k in ((a,.38),(a,.977),(a+.094,.977),(a+.094,.38))],(0,1,0))
    disc(label,x,y+.002,z,.331*radius)
    disc(black,x,y+.003,z,.04*radius,6)


def artwork(x,y,z,d,key):
    """Six original offset prints on square card. Coordinates run left to right."""
    a=key%6
    a1,a2,a3,a4=[
        (salmon,saffron,indigo,sand), (black,teal,rose,paper),
        (pink,rose,indigo,blue), (teal,paper,jade,saffron),
        (paper,blue,black,salmon), (indigo,saffron,rose,black),
        (rose,pink,jade,bone),(paper,blue,sand,jade),
        (blue,salmon,black,teal),(jade,saffron,black,teal),
        (black,saffron,rose,teal),(sand,salmon,paper,indigo)][key%12]
    def u(f):return x+(.5-f)*d
    def v(f):return z+(.5-f)*d
    def patch(m,depth,points):
        h.sheet(m,[(u(i),y+depth*.0009,v(j)) for i,j in points],(0,1,0))
    def block(m,depth,i,j,w,ht):
        panel(m,u(i),y+depth*.0009,v(j),w*d,ht*d)
    def dot(m,depth,i,j,radius,n=12):
        disc(m,u(i),y+depth*.0009,v(j),radius*d,n)
    panel(a1,x,y,z,d,d)
    if a==0:
        # Island and distant clouds.
        dot(a2,1,.65,.395,.233,18)
        block(a4,2,.5,.785,1,.43)
        patch(a3,3,[(.0,.59),(.28,.33),(.484,.64),(.762,.492),(1,.61),(1,.684),(0,.684)])
        for j in range(5):
            block(a2,4,.648,.724+j*.047,.37-j*.056,.018)
    elif a==1:
        # Night session. Trumpet player in profile.
        dot(a2,1,.44,.464,.347,18)
        patch(a4,2,[(.164,.865),(.281,.626),(.455,.572),(.627,.666),(.714,.899)])
        patch(a1,3,[(.367,.582),(.298,.394),(.352,.262),(.51,.263),(.56,.399),
                    (.622,.479),(.561,.487),(.548,.573),(.439,.573),(.434,.692),(.366,.647)])
        patch(a3,4,[(.17,.374),(.262,.334),(.277,.213),(.464,.146),(.52,.265),(.639,.257),(.664,.291),(.178,.422)])
        patch(a4,5,[(.557,.536),(.794,.422),(.88,.318),(.963,.522),(.828,.468),(.56,.565)])
        for j in range(3):
            block(a4,6,.632+j*.047,.49-j*.019,.011,.11)
    elif a==2:
        # Train windows, tracks, and a tower district.
        dot(a4,1,.599,.423,.24)
        for j in range(8):
            rise=.19+.29*(.5+.5*cos(j*2.176))
            block(a2,2,.086+.119*j,.709-rise*.5,.118,rise)
        block(a3,3,.5,.827,1,.346)
        for j in range(5):
            block(a4,4,.5,.713+.048*j,1,.009)
        for j in range(8):
            block(paper,5,.093+.113*j,.553-.074*(j%2),.038,.028)
    elif a==3:
        # Beach ball and diagonal parasol stripes.
        for j in range(4):
            u0=.019+j*.184
            patch(a2,1,[(u0,.0),(u0+.093,.0),(u0+.407,.98),(u0+.314,.98)])
        dot(a3,2,.513,.488,.257,16)
        dot(a4,3,.531,.456,.224,16)
        patch(a1,4,[(.289,.501),(.562,.37),(.745,.312),(.474,.56)])
    elif a==4:
        # Constructivist keyboard.
        patch(a2,1,[(0,.18),(1,.671),(1,.93),(0,.488)])
        dot(a4,2,.653,.351,.243,16)
        patch(a3,3,[(.12,.876),(.297,.304),(.84,.646)])
        for j in range(5):
            block(a1,4,.278+j*.076,.631-j*.021,.048,.121)
    else:
        # A pair of dancers under a spotlight.
        patch(a2,1,[(.428,0),(.551,0),(.802,.859),(.152,.86)])
        for j in range(2):
            X=.38+j*.21
            m=a4 if j==0 else a3
            dot(m,2+j,X,.313,.062,9)
            patch(m,2+j,[(X-.043,.383),(X+.054,.368),(X+.034,.541),
                         (X+.165,.774),(X+.12,.784),(X,.61),(X-.144,.802),
                         (X-.17,.774),(X-.04,.529)])
    # Japanese obi strips and reverse-coloured title slugs.
    if key%4!=2:
        block(paper,7,.091,.5,.104,.996)
        block(a3,8,.091,.087,.092,.108)
        for i in range(4):
            block(black,8,.091,.181+i*.065,.047,.039)
        block(red,8,.091,.856,.093,.086)
    for j in range(5):
        block(a2 if a==5 else a3,9,.281+j*.103,.091,.093 if j!=2 else .057,.044)
    block(a3,9,.761,.947,.366,.012)
    block(a3,9,.822,.966,.244,.008)


def jacket(x,y,z,key,d=.312,lean=0,turn=0):
    first=len(h.verts)
    b(bone,x,y-.006,z,d,.012,d)
    artwork(x,y+.001,z,d,key)
    if lean or turn:
        for i in range(first,len(h.verts)):
            a,c,e=h.verts[i]
            gy=(c-y)*cos(lean)-(e-z)*sin(lean)
            gz=(c-y)*sin(lean)+(e-z)*cos(lean)
            h.verts[i]=(x+(a-x)*cos(turn)-gy*sin(turn),y+(a-x)*sin(turn)+gy*cos(turn),z+gz)


# Keep the print on the actual tilted board, including its random yaw.
covers=[]
for bay,x in enumerate((.374,1.849)):
    b(walnut,x,-1.363,1.206,1.36,.108,1.85)
    for j in range(3):
        z=.906+j*.352
        b(oak,x,-1.206,z,1.374,.21,.031)
        for i in range(4):
            u=x+(i-1.5)*.337
            y,key,turn=-1.179+rng.uniform(-.008,.008),rng.randrange(12),rng.uniform(-.043,.043)
            jacket(u,y,z+.172,key,.303,.17,turn)
            if j==2:
                covers.append((16+(i+4*bay),u,y,z+.172,.303,.17,turn))
        b(brass,x,-1.101,z+.038,1.357,.015,.031)
        for t in (-1,1):
            b(s.rail,x+t*.635,-1.272,z-.068,.045,.072,.121)
    b(black,x,-1.29,2.056,1.373,.171,.105)
    r(s.tube,(x-.622,-1.209,1.999),(x+.622,-1.209,1.999),.013,7)
h.finish('04 • Import jackets and domestic pressings')

# Front flip bins with slanted risers and individually layered sleeves.
for j,x in enumerate((.374,1.849)):
    b(black,x,-.618,.292,1.378,.921,.479)
    b(walnut,x,-.592,.441,1.391,.957,.671)
    b(oak,x,-.566,.799,1.397,1.006,.045,.009)
    for side in (-1,1):
        b(brass,x+.657*side,-.103,.477,.011,.024,.59)
    for n in range(8):
        panel(oak,x,-.112,.166+.053*n,1.246-rng.random()*.245,.004)
    # A partly withdrawn disc and record on the face of each cabinet.
    record(x-.18,-.097,.474,.226,teal if j else rose)
    jacket(x+.084,-.079,.459,7 if j else 2,.469)
    for k in range(4):
        a=x+(k-1.5)*.341
        for i in range(10):
            b(rng.choice(inks),a,-.542-i*.046,.932+i*.012,.301,.033,.239,.003)
        turn=rng.uniform(-.047,.047)
        jacket(a,-.359,.987,(k+j*4+5)%12,.309,.247,turn)
        covers.append(((12,22,13,19,21,14,17,15)[j*4+k],a,-.359,.987,.309,.247,turn))
        if k<3:
            b(walnut,a+.17,-.689,.926,.019,.697,.224)
        b(walnut,a,-.285,.849,.34,.041,.066)
        panel(bone,a,-.261,.851,.172,.049)
        for i in range(5):
            panel(dark,a+.022*(i-2),-.258,.851,.015,.017)
        b(brass,a,-.271,.89,.337,.019,.012)
h.finish('05 • Flip bins and full-size vinyl displays')

# Listening deck with bent tone arm, black studio headphones and padded cups.
x=-2.026
b(black,x,-.717,.484,1.024,1.12,.86)
b(walnut,x,-.693,.683,1.031,1.22,.605,.016)
b(oak,x,-.693,1.0,1.074,1.247,.04,.01)
b(black,x,-.541,1.081,.81,.57,.122,.027)
for radius,height,mat in ((.247,1.151,brass),(.236,1.164,vinyl),(.071,1.173,salmon),(.006,1.19,s.edge)):
    r(mat,(x+.069,-.536,height-.012),(x+.069,-.536,height+.006),radius,32 if radius>.04 else 7)
r(s.rail,(x-.296,-.706,1.128),(x-.296,-.706,1.203),.043,12)
h.tube(s.edge,[(x-.294,-.721,1.2),(x-.236,-.493,1.211),(x-.184,-.456,1.201),(x-.111,-.446,1.198)],.008)
b(black,x-.113,-.444,1.185,.042,.023,.036)
for i in range(3):
    b(red if i==1 else s.edge,x-.351+i*.063,-.293,1.146,.045,.037,.021)
r(brass,(x,-.103,.89),(x,-.041,.89),.023,9)
for d in (-1,1):
    u=x+d*.136
    r(black,(u-d*.038,-.032,.52),(u+d*.06,-.032,.52),.083,14)
    r(brass,(u-d*.026,-.032,.52),(u+d*.012,-.032,.52),.085,14)
    r(black,(u-d*.052,-.032,.52),(u-d*.032,-.032,.52),.092,12)
h.tube(black,[(x-.13*cos(t),-.032,.518+.373*sin(t)) for t in (j*pi/14 for j in range(15))],.018,6)
h.tube(s.grey,[(x-.159,-.036,.479),(x-.172,-.042,.265),(x-.224,-.043,.136),
               (x-.333,-.03,.094),(x-.413,-.08,.157),(x-.475,-.132,.296)],.005,5)
# Listening shelf. A twelve-inch display sleeve and a pair of slim boxes.
b(walnut,x,-1.206,1.504,1.041,.099,1.06)
jacket(x,-1.08,1.603,4,.643,.092)
for i in (-1,1):
    a=x+.432*i
    b(black,a,-1.062,1.537,.168,.242,.6)
    for j in range(3):
        disc(s.grey,a,-.938,1.38+j*.175,.073,12)
        disc(vinyl,a,-.936,1.38+j*.175,.058,11)
        disc(oak,a,-.934,1.38+j*.175,.019,9)
h.finish('06 • Listening station and headphones')

# Stacked cassette spines behind the entrance.
b(walnut,-.929,-2.324,1.139,1.11,.082,1.993)
for row in range(8):
    z=.58+row*.191
    b(oak,-.928,-2.174,z,1.108,.286,.032)
    for i in range(18):
        x=-1.415+i*.057
        m=rng.choice(inks)
        y=-2.077+rng.random()*.023
        b(m,x,y,z+.092,.051,.135,.148)
        panel(bone,x,y+.069,z+.114,.046,.076)
        panel(black,x,y+.071,z+.136,.024,.012)
h.finish('07 • Cassette library')

