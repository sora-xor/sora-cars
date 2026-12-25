"""薬局 • Lacquered dispensary drawers, a grocer's balance and a tonic window."""
from math import tau, sin, cos
from pathlib import Path
from random import Random
import runpy

u = runpy.run_path(str(Path(__file__).with_name('showcase.py')))
u['signs'].update({
    'タ': '4.45 .36 3.25 2.98 1.02 5.02/3.67 2.07 8.71 2.07 7.55 5.26 5.75 7.61 2.46 9.55/3.28 4.02 6.57 6.28',
    'ミ': '1.86 1.03 5.51 1.51 8.39 2.27/2.03 4.3 5.14 4.66 7.85 5.46/1.52 7.55 5.19 7.98 8.64 9.02',
    'ン': '1.09 1.42 4.19 3.82/1.16 8.84 4.46 7.93 7.23 5.76 9.3 2.09',
    '薬': '.2 1.1 9.8 1.1/3 0 3 2/7 0 7 2/5 1.6 4.5 2.6/3.5 2.65 6.5 2.65 6.5 5.55 3.5 5.55 3.5 2.65/3.5 4.1 6.5 4.1/.7 2.4 2.55 3.8/.45 5.9 2.74 4.65/9.2 2.32 7.37 3.71/7.37 4.45 9.64 5.91/.16 7.08 9.84 7.08/5 5.65 5 10/4.1 7.12 2.64 8.53 .3 9.46/5.94 7.12 7.43 8.53 9.73 9.46',
    '局': '.5 9.67 1.4 7.2 1.6 5.1 1.6 .8 8.6 .8 8.6 3.14 1.6 3.14/1.6 4.65 9.37 4.65 9.17 8.77 8.67 9.5 7.49 9.51/3.25 9 3.25 6.06 7.12 6.06 7.12 8.62 3.25 8.62',
    'く': '7.35 .6 4.8 3 2.36 4.84 5.4 7.06 7.42 9.34',
    'す': '.47 3.21 4.57 2.71 9.55 2.54/5.9 .24 6 6.04 5.6 6.64 4.68 6.74 4 6.1 3.96 5.07 4.44 4.5 5.47 4.38 6.07 4.97 6.28 6.16 6.04 7.4 5.13 8.67 3.37 9.54',
    'り': '3.01 .94 2.54 3.7 2.82 5.53 3.71 3.67/6.68 .73 7.23 3.26 7.17 5.62 6.77 7.06 5.79 8.32 3.86 9.4',
})
s=u['Case']('薬局')
h=s.h
b,r,p=h.box,h.rod,h.paint
panel,disc,line=s.panel,s.disc,s.line
rng=Random(19861104)
paper,metal,black,silver=s.paper,s.rail,s.dark,s.edge
enamel=p('Jade enamel','006858',.32,.19,.21)
tint=p('Turquoise acrylic','219994',.32,.085,.31)
celadon=p('Fired tile','a3cac1',.28,.08,.14)
porcelain=p('Enamelled white','eeefe3',.29,.08,.32)
vermilion=p('Vermilion acrylic','de3727',.31,.05,.49)
cobalt=p('Cobalt carton','1c5392',.52,.03,.25)
navy=p('Blue-black ink','1e3040',.67,.02,.09)
lemon=p('Rayon yellow','f9cb45',.38,.06,.41)
orange=p('Pumpkin','ec762b',.54,.04,.31)
mint=p('Mint','84b991',.46,.1,.17)
rose=p('Rouge','e88d8b',.58,.04,.24)
silverfoil=p('Foil','e6ebe5',.16,.62,.18)
amber=p('Amber glass','713313',.14,.23,.13)
glint=p('Reflected strip','f7dba5',.12,.33,.68)
china=p('Glazed stoneware','dfdabc',.25,.065,.26)
walnut=p('Walnut','543427',.47,.025,.08)
honey=p('Oak','935e36',.41,.05,.11)
bronze=p('Aged brass','a08156',.29,.66,.145)
opal=p('Fluorescent diffuser','faf9e9',.24,.02,1.13)
lacquer=p('Dark green housing','144745',.22,.14,.11)
s.room([celadon,china],s.edge,1.432,1.076)


def cross(x,y,z,w,m):
    panel(m,x,y,z,w*.342,w)
    for side in (-1,1):
        panel(m,x+side*w*.333,y,z,w*.333,w*.342)


# Slender transom lightbox with folded aluminium edge and red return band.
b(metal,0,-.158,2.333,5.292,.103,.317)
b(enamel,0,-.103,2.333,5.255,.057,.294)
b(opal,-.832,-.067,2.338,1.358,.097,.291,.013)
s.label(vermilion,-.832,-.016,2.338,.212,'薬局',.085,1.854)
for side in (-1,1):
    x=-.832+side*.517
    cross(x,-.016,2.336,.16,enamel)
    left,right=(-2.604,-1.511) if side<0 else (-.153,2.604)
    for z,ht,col in ((2.344,.041,opal),(2.29,.037,vermilion)):
        panel(col,(left+right)*.5,-.072,z,right-left,ht)
for x,w in ((-.872,3.445),(2.277,.608)):
    b(s.grey,x,-.474,.261,w,.866,.405)
    b(enamel,x,-.057,.271,w,.059,.321)
    for z,ht,col in ((.166,.019,silver),(.217,.051,vermilion),(.257,.026,porcelain),(.397,.032,tint)):
        b(col,x,-.022,z,w,.016,ht)
    b(porcelain,x,-.455,.46,w,.899,.046,.006)
    b(metal,x,-.225,2.054,w,.195,.078,.011)
    r(s.tube,(x-w*.476,-.213,2.001),(x+w*.476,-.213,2.001),.017,8)
    for side in (-1,1):
        b(porcelain,x+side*w*.47,-.213,2.025,.041,.063,.091)
# A hanging enamel blade behind the left-hand glass. No opaque window
# backing here, so the customer sees through to the dispensing cabinet.
for x in (2.164,2.386):
    r(s.grey,(x,-.186,1.952),(x,-.186,2.067),.004,6)
b(metal,2.275,-.186,1.456,.382,.081,1.005,.018)
b(s.pearl,2.275,-.144,1.456,.344,.033,.966,.007)
for i,c in enumerate('くすり'):
    s.label(vermilion,2.275,-.124,1.766-i*.302,.234,c,.133)
for side in (-1,1):
    panel(enamel,2.275,-.124,1.456+side*.456,.309,.027)
h.finish('03 • Lightbox, pedestal and suspended kana')


def carton(x,y,z,w,ht,base,ink,style):
    """A die-cut box facing the glass. y is the front and z the shelf."""
    b(base,x,y-.054,z+ht*.5,w,.108,ht)
    if style==0:
        panel(ink,x,y+.002,z+.819*ht,w*.953,ht*.247)
        cross(x,y+.002,z+.46*ht,.594*w,ink)
    elif style==1:
        panel(ink,x+.312*w,y+.002,z+.51*ht,.213*w,.887*ht)
        for j in range(3):
            panel(ink,x-.131*w,y+.002,z+(.735-.155*j)*ht,.411*w,.087*ht)
    elif style==2:
        line(ink,x-.439*w,y+.002,z+.348*ht,x+.439*w,z+.663*ht,.144*ht)
        panel(ink,x,y+.002,z+.162*ht,.668*w,.049*ht)
    else:
        panel(ink,x,y+.002,z+ht*.469,w*.993,ht*.339)
        for i in range(3):
            panel(base,x+(i-1)*w*.211,y+.003,z+ht*.472,w*.13,ht*.166)


def bottle(x,y,z,a,ht,glass,label,ink,lid):
    # Wrap the label around the body. Use one ring at each change of
    # finish so labels never intersect the glass, even from the side.
    n=8
    prev=None
    for m,w,t in ((glass,1,0),(glass,1,.166),(label,1,.234),
                  (ink,1,.311),(label,1,.627),(glass,1,.713),
                  (glass,.571,.822),(lid,.625,.822),(lid,.625,1)):
        loop=h.ring([(x+cos(theta)*w*a,y+sin(theta)*w*a,z+t*ht)
                     for theta in ((i+.5)*tau/n for i in range(n))])
        if prev is not None:
            h.bridge(m,prev,loop)
        else:
            h.face(m,loop[::-1])
        prev=loop
    h.face(lid,loop)
    for t in (-.33,0,.33):
        panel(ink,x+t*a,y+a*.972,z+.49*ht,.19*a,.128*ht)
    panel(glint,x+.284*a,y+.966*a,z+.683*ht,.12*a,.071*ht)


# Gondola against the far wall. Lots, rather than individual packs, vary
# in size, box design, colour and how far forward the stock has been faced.
combos=[(paper,enamel),(cobalt,paper),(orange,navy),(paper,vermilion),
        (mint,navy),(lemon,vermilion),(paper,cobalt),(rose,porcelain),(enamel,paper)]
b(lacquer,-1.184,-2.362,1.558,2.777,.09,1.799)
for i in range(3):
    x=-2.076+i*.893
    b(paper,x,-2.313,1.605,.862,.026,1.589)
    for j in range(6):
        z=.79+j*.282
        b(celadon,x,-2.117,z,.887,.416,.032)
        b(enamel,x,-1.91,z,.882,.018,.029)
        if j==5: continue
        for side in (-1,1):
            k=rng.randrange(9)
            base,ink=combos[k]
            ht=rng.uniform(.156,.238)
            qty=rng.choice([3,4,5])
            for index in range(qty):
                u=x+side*.216+((index+.5)/qty-.5)*.412
                carton(u,-1.942-rng.uniform(0,.031),z+.017,.397/qty,ht,base,ink,k%4)
            panel(lemon if k%3==2 else porcelain,x+side*.199,-1.898,z,.132,.056)
            panel(navy,x+side*.199,-1.897,z,.076,.014)
for i in range(4):
    x=-2.523+i*.893
    b(metal,x,-2.065,1.504,.029,.364,1.769)
    b(silver,x,-1.881,1.504,.014,.014,1.767)
h.finish('04 • Cartons sorted in short runs on gondola shelves')


# Warm timber from an older dispensing room shows behind the new metal
# frontage. Each cell has its own capsule-shaped brass drawer pull.
b(walnut,1.414,-2.211,1.556,2.321,.383,1.692)
for j in range(6):
    for i in range(8):
        x,z=.46+i*.271,.986+j*.225
        y=-1.992+rng.uniform(-.012,.012)
        b(honey if (i+2*j)%5 else s.wood,x,y-.053,z,.264,.106,.217)
        panel(paper,x,y+.002,z+.036,.089,.089)
        for k in range(3):
            panel(black,x,y+.003,z+.061-.024*k,rng.uniform(.023,.049),.008)
        b(bronze,x,y+.012,z-.047,.079,.032,.031,.011)
for z in (.803,2.268,2.356):
    b(honey,1.413,-2.19,z,2.381,.509,.053,.01)
# Open till and paper bags.
b(lacquer,1.41,-1.511,.499,2.297,.658,.881,.017)
for i in range(11):
    for j in range(4):
        b(celadon,.364+i*.209,-1.179,.24+j*.192,.204,.039,.187)
b(enamel,1.407,-1.49,.914,2.351,.736,.083,.016)
b(paper,1.407,-1.491,.964,2.368,.741,.042,.013)
for j in range(6):
    b(paper if j%2 else china,2.341+j*.006,-1.436,.994+j*.008,.327,.376,.008)
b(s.grey,1.989,-1.492,1.031,.422,.442,.092,.009)
b(china,1.989,-1.514,1.153,.404,.371,.197,.024)
b(black,1.989,-1.322,1.174,.324,.027,.101,.009)
for j in range(3):
    for i in range(6):
        b(s.red if i==5 else paper,1.871+i*.046,-1.338-j*.04,1.256,.038,.034,.027,.004)
r(black,(1.993,-1.588,1.252),(1.993,-1.588,1.417),.022)
b(china,1.993,-1.588,1.437,.306,.136,.136,.026)
panel(navy,1.993,-1.516,1.437,.276,.086)
for i in range(4):
    panel(mint,1.94+i*.033,-1.514,1.437,.019,.046)
h.finish('05 • Dispensing cabinet, tiled counter and till')


# Analogue pan scale. The signed faceplate, graduations, needle and
# rolled rim are separate from the painted cast-metal housing.
x=1.527
b(metal,x,-1.461,1.015,.422,.321,.056,.019)
b(enamel,x,-1.477,1.189,.295,.221,.322,.046,2)
r(lacquer,(x,-1.619,1.221),(x,-1.312,1.221),.202,24)
r(metal,(x,-1.314,1.221),(x,-1.274,1.221),.193,28)
disc(s.pearl,x,-1.272,1.221,.176,28)
for j in range(51):
    a=(j-25)*tau/60
    lo=.117 if j%5==0 else .139
    line(black,x+lo*sin(a),-1.269,1.221+lo*cos(a),
         x+.16*sin(a),1.221+.16*cos(a),.008 if j%5==0 else .004)
line(s.red,x-.024,-1.267,1.178,x+.081,1.34,.008)
disc(metal,x,-1.264,1.221,.016)
panel(enamel,x,-1.27,1.166,.058,.023)
r(metal,(x,-1.469,1.376),(x,-1.469,1.473),.031,8)
h.loft(silver,[
    [(x+radius*cos(i*tau/16),-1.469+radius*sin(i*tau/16),z) for i in range(16)]
    for radius,z in ((.129,1.462),(.24,1.517),(.242,1.529),(.233,1.529),(.123,1.481))])
h.finish('06 • Enamelled spring scale with aluminium pan')


# Window counter. Feature pyramids sit on graduated blocks, in front
# of two rows of larger cartons. The outer edge is clear for the poster.
for j in range(3):
    z=.548+j*.291
    y=-.207-j*.278
    b(tint,-.866,y,z-.038,3.289,.272,.067,.011)
    b(porcelain,-.866,y,z-.006,3.291,.274,.012)
    if j:
        b(enamel,-.866,y,.488+j*.143,3.239,.249,j*.286)
    for i in range(4):
        x=-2.083+i*.811
        if j==2 and i in (1,2): continue
        if (j==0 and i in (0,2)) or (j==1 and i==1):
            for k in range(5):
                bottle(x+(k-2)*.143,y+.013,z,.059,.231 if i else .217,
                       amber if i else enamel,lemon if i else paper,vermilion,bronze if i else porcelain)
        else:
            base,ink=combos[(i+4*j)%9]
            for k in range(4):
                carton(x+(k-1.5)*.178,y+.111,z,.17,.249 if j else .174,base,ink,(i+j)%4)
        panel(lemon if i%3==1 else paper,x,y+.143,z-.041,.194,.059)
        for k in range(4):
            panel(navy,x-.043+.024*k,y+.144,z-.041,.014,.021)
for i in range(3):
    bottle(2.275+(i-1)*.159,-.347,.483,.071,.316,amber,porcelain,enamel,vermilion)
h.finish('07 • Window steps, labelled tonic bottles and dental boxes')


# A tabletop campaign display. Large amber bottle in front of the
# orange sun. The smaller packs stand on either side of the enlarged one.
x=-.865
b(enamel,x,-.878,1.53,1.566,.038,.791,.014)
b(cobalt,x,-.854,1.532,1.528,.019,.751)
for i in range(6):
    panel(tint,x,-.84,1.235+i*.086,1.517,.013+i*.009)
disc(lemon,x,-.838,1.517,.346,32)
disc(orange,x,-.836,1.517,.306,32)
b(s.pearl,x,-.824,1.881,1.437,.044,.211,.014)
s.label(vermilion,x,-.799,1.879,.157,'ビタミン',.119,1.512)
for side in (-1,1):
    cross(x+side*.574,-.798,1.879,.107,enamel)
    for k in range(2):
        u=x+side*(.37+k*.219)
        b(paper,u,-.706,1.159,.204,.159,.052,.009)
        bottle(u,-.703,1.185,.068,.363-.032*k,amber,paper,vermilion,bronze)
        panel(lemon,u,-.622,1.157,.136,.049)
        panel(navy,u,-.62,1.157,.073,.013)
# An oversized display bottle, with stepped shoulders and a
# crimped gold cap catching the daylight tube above it.
for z0,z1,a,m in ((1.132,1.206,.144,amber),(1.205,1.444,.144,s.pearl),
                  (1.444,1.542,.144,amber),(1.542,1.589,.109,amber),(1.589,1.699,.094,bronze)):
    r(m,(x,-.667,z0),(x,-.667,z1),a,16)
for i in range(8):
    u=x+(i-3.5)*.019
    y=-.668+(.094**2-(u-x)**2)**.5
    r(glint,(u,y,1.601),(u,y,1.687),.003,5)
disc(vermilion,x,-.519,1.336,.091,20)
cross(x,-.516,1.336,.116,porcelain)
h.finish('08 • Enamel vitamin display and oversize bottle')
