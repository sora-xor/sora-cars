"""江戸前 • A small neighbourhood sushi shop, seen from the pavement (+Y)."""
from math import sin, cos, tau
from pathlib import Path
import runpy

kit = runpy.run_path(str(Path(__file__).with_name('showcase.py')))
s = kit['Case']('江戸前寿司')
h = s.h
b, r, p = h.box, h.rod, h.paint
panel, line, disc = s.panel, s.line, s.disc

cedar = p('Oiled cedar', '83401f', .47, .02, .13)
hinoki = p('Planed cypress', 'efbe7d', .39, .015, .24)
heart = p('Cypress heartwood', 'c48a4c', .41, .03, .17)
pine = p('Stained pine', '552a1d', .43, .04, .09)
bronze = p('Bronze anodised sash', '664635', .32, .61, .13)
trim = p('Brass trim', 'e6b160', .26, .6, .27)
rim = p('Bottle green glass edge', '79b6ad', .21, .32, .26)
ink = p('Sumi', '211b21', .57, .015)
navy = p('Indigo cotton', '183363', .75, .01, .23)
navy['dye'] = True
thread = p('Unbleached cotton', 'fff2cf', .64, .015, .56)
wash = p('Paper lantern', 'ffda92', .59, .01, 1.58)
rice = p('Polished rice', 'fff2db', .56, .01, .33)
nori = p('Seaweed', '172524', .39, .07, .04)
green = p('Shiso', '538634', .48, .02, .22)
pink = p('Pickled ginger', 'ff9b88', .34, .04, .22)
tuna = p('Maguro', 'cd2135', .27, .04, .39)
toro = p('Chūtoro', 'f16a62', .22, .03, .32)
squid = p('Ika', 'f6ded5', .23, .04, .38)
prawn = p('Ebi', 'fa5224', .29, .03, .4)
egg = p('Tamago', 'ffbf23', .35, .03, .39)
eel = p('Glazed anago', 'ad5626', .22, .045, .32)
silver = p('Kohada', '9eb4be', .24, .22, .36)
roe = p('Ikura', 'ed5418', .19, .033, .39)
wine = p('Red vinyl', '9b2531', .38, .09, .13)
red = p('Vermilion lacquer', 'c7311b', .29, .08, .3)
roiro = p('Black lacquer', '21181b', .21, .06, .07)
celadon = p('Celadon glaze', '83a99e', .24, .085, .17)
bottle = p('Bottle glass', '284334', .19, .36, .13)
amber = p('Soy sauce', '602c1e', .23, .24, .11)
tile = [p('Slate tile',c,.45,.04,.07) for c in ('625858','75655c','645b5a')]
s.room(tile, bronze, door=0, door_width=1.18)

# Lettering runs left to right, along decreasing X. The brush strokes are
# shared by the indigo curtain, shop sign, cypress menu slips and sample tags.
kit['signs'].update({
    '上':'4 .4 4 9/4 4 8.8 4/.2 9 9.8 9',
    '並':'2.2 .3 3.4 2.8/7.9 .3 6.6 2.8/.4 2.8 9.6 2.8/3.6 2.8 3.6 9.2/6.4 2.8 6.4 9.2/1 4.5 2.3 7.7/9 4.5 7.7 7.7/0 9.2 10 9.2',
    '玉':'.9 1 9.1 1/1.4 4.7 8.6 4.7/.3 9 9.7 9/5 1 5 9/6.7 6.1 8.3 7.7',
    '子':'1.3 1 8.6 1 5 4 5 9.1 4.5 9.6 2.9 9.6/.2 5.3 9.8 5.3',
    'ま':'1 2.4 9 2/1.7 4.8 8.5 4.4/5.7 .2 5.8 8 5 9 3.1 9.2 2 8.6 2.1 7.4 3.5 6.9 6 7.1 8.9 8.7',
    'ぐ':'6.5 .5 2.1 4.9 6.7 9.7/6.4 3.7 7.7 5.7/8 2.3 9.4 4.3',
    'ろ':'1.7 1.6 7.4 .9 1.1 6.7 3.7 5 6.7 4.7 8.4 5.5 8.5 7.2 7 8.7 3.9 9.4',
    'え':'3 .5 7.4 1.3/1.8 3.7 7.9 3 1.3 9.4 4.4 6.3 5.9 6.3 6.6 8.6 7.5 9 9.6 8.7',
    'び':'.5 2.9 3.5 2 1.9 5.3 2 7.6 3.7 9 6 8.6 7 6.3 6.5 2 7.9 4.7 9.6 6/7.3 1.2 8.4 3/8.8 .3 9.9 2.1',
    'い':'1.1 1.7 1 4.7 1.6 7.2 3 8.6 4.2 6.5/6.4 2.3 7.9 3.7 8.9 6.5',
    'か':'.4 3.9 4.8 3.1 6.2 3.7 6.2 6.5 5.4 9.2 3.8 8.8/4 .5 2.9 5.1 .9 9.2/7.1 1.9 8.8 3.9 9.6 5.9',
    'り':'2.3 .8 1.8 4.4 2.3 6 3.5 3.9/7 .6 7.4 4.6 6.9 6.7 5.6 8.4 3.6 9.6',
    'の':'5.6 1.7 4.7 5.1 3.3 7.7 2 8.2 .8 6.8 .8 4.6 2.2 2.6 4.8 1.5 7.5 1.9 9.3 4.1 9.2 6.5 7.9 8.2 5.9 9',
    'と':'2.4 .5 4 4.8/8.4 2.4 3.5 5 1.7 6.6 1.8 8.1 3.5 9 6 9.1 8.8 8.6',
    'た':'.5 3 5.2 2.2/3.2 .2 2.6 4.5 .7 9.5/5.1 4.6 7.5 4.1 9.4 4.3/5.3 6.5 5 8 6 9 9.5 9',
    'こ':'1.8 2 4.5 1.7 8.2 1.9/1.8 5.6 1.4 7.2 2.6 8.3 5.1 8.7 8.9 8.4',
    'う':'2.8 .6 6.9 1.4/.7 4.4 5 3.3 7.3 3.8 8 5.3 7.6 7.1 6.4 8.5 3.5 9.6',
    'に':'2 .6 1.3 4 1.3 7 2 9.5 3 6.9/4.5 2.5 7 2.2 9.4 2.3/4.8 6 4.6 7.3 5.7 8.3 9.6 8.3',
    '円':'1 10 1 .9 9 .9 9 9.4 7.4 9.4/1 5.1 9 5.1/5 .9 5 5.1',
    '0':'5 1 2.4 1.9 1.8 5 2.4 8.2 5 9 7.5 8.2 8.1 5 7.5 1.9 5 1',
    '1':'2 3 5 1 5 9/2.2 9 7.8 9',
    '2':'2 3 3 1.5 5.5 1 7.6 2.1 7.4 4.3 1.8 9 8.5 9',
    '5':'8 1 2.6 1 2.2 4.7 4.9 3.8 7.4 4.7 7.9 7.3 6.4 8.9 3.5 9 1.8 7.4',
    '8':'5 1 2.4 1.8 2.4 3.7 7.8 6.2 7.7 8.2 5 9 2.3 8.2 2.2 6.2 7.6 3.7 7.6 1.8 5 1',
})
# Fluted transom, honey-coloured paper behind the fretwork.
b(pine,0,-.177,2.34,5.22,.05,.319)
for side in (-1,1):
    panel(wash,1.683*side,-.148,2.339,1.79,.286)
    for i in range(17):
        b(cedar,side*(.801+i*.11),-.119,2.34,.024,.041,.308)
    for z in (2.253,2.423):
        b(heart,side*1.683,-.099,z,1.79,.02,.016)
b(cedar,0,-.103,2.34,1.55,.062,.313,.018)
b(hinoki,0,-.058,2.34,1.504,.03,.278,.011)
s.label(ink,0,-.041,2.34,.217,'江戸前',.087,1.64)
for side in (-1,1):
    disc(trim,side*.673,-.041,2.34,.023)
    b(pine,side*2.51,-.09,1.086,.124,.102,2.04)
    b(cedar,side*2.51,-.034,1.086,.085,.023,2.04)
    for i in range(5):
        b(heart,side*(2.11+.075*i),-.087,1.086,.029,.026,2.02)
        b(cedar,side*(2.115+.075*i),-.068,1.086,.018,.013,2.02)
# Low protective lattice leaves a view of the bar and seats through its slats.
for j in range(19):
    b(cedar,.67+.076*j,-.089,.34,.031,.042,.54)
for z in (.107,.589):
    b(pine,1.376,-.105,z,1.49,.038,.049)
h.finish('03 • Cypress transom and waist lattice')

# Four individually cut panels hang from a pegged rod. The lettering follows
# the folds by sampling the same cloth surface as the cut edges and hem.
r(pine,(-1.04,.037,2.127),(1.04,.037,2.127),.019,10)
for side in (-1,1):
    b(bronze,(side*.987),.018,2.127,.048,.082,.078)
    r(trim,(1.021*side,.037,2.127),(1.055*side,.037,2.127),.025,10)
for j,x in enumerate((.708,.236,-.236,-.708)):
    def cloth(a,t,d=0):
        # a runs from the left to the right edge and t hangs from the rod.
        f = sin(10*a+1.7*j+.65*t)+.51*cos(15*a+2.2*j-1.4*t)
        return (x-.456*a+.012*sin(j+3*t)*t, .038+.008*t+.006*f*(.28+t)+d,
                2.133-.547*t+.009*t*(f+.59*sin(2*j)))
    def patch(m,u,v,w,k,d=0):
        h.sheet(m,[cloth(a,t,d) for a,t in ((u,v),(w,v),(w,k),(u,k))],(0,1,0))
    for i in range(12):
        a=i/12-.5
        for t,k in ((0,.095),(.095,.36),(.36,.63),(.63,.9),(.9,.922),(.922,.94),(.94,.948),(.948,1)):
            patch(thread if t in (.9,.94) else navy,a,t,a+1/12,k)
    r(navy,(x+.228,.037,2.126),(x-.228,.037,2.126),.024,8)
    if j in (1,2):
        for stroke in kit['signs']['寿司'[j-1]].split('/'):
            path=list(map(float,stroke.split()))
            pts=[((a-5)*.076,.48+(t-5)*.64/10) for a,t in zip(path[::2],path[1::2])]
            for (a,t),(u,v) in zip(pts,pts[1:]):
                n=max(1,round(abs(a-u)*16))
                length=((u-a)**2+((v-t)*1.2)**2)**.5
                da,dt=.044*(v-t)*1.2/length,-.036*(u-a)/length
                for i in range(n):
                    h.sheet(thread,[cloth(a+(u-a)*q+da*k,t+(v-t)*q+dt*k,.006)
                                    for q,k in ((i/n,1),(i/n,-1),((i+1)/n,-1),((i+1)/n,1))],(0,1,0))
    else:
        # A wave passing in front of a full moon, printed on the end panels.
        for i in range(32):
            a=i*tau/32
            c=(i+1)*tau/32
            h.sheet(thread,[cloth(radius*cos(angle),.48+radius*.84*sin(angle),.006)
                            for radius,angle in ((.29,a),(.32,a),(.32,c),(.29,c))],(0,1,0))
        for level in (.452,.538):
            for i in range(12):
                def wave(t):
                    return level+.034*sin(t*18)
                u=(i-6)*.041
                h.sheet(thread,[cloth(q,wave(q)+k,.006) for q,k in
                                ((u,0),(u,.036),(u+.041,.036),(u+.041,0))],(0,1,0))
h.finish('04 • Indigo noren and resist lettering')

# The narrow shop has three seats at the open end. The display cabinet
# and the till share the other end, leaving a passage behind the bar.
def turn(m,x,y,z,profile,n=10):
    h.loft(m,[[(x+rad*cos(i*tau/n),y+rad*sin(i*tau/n),z+dz)
               for i in range(n)] for rad,dz in profile])

b(pine,.622,-1.316,.475,3.86,.454,.836)
for i in range(37):
    b(cedar,.622+(18-i)*.104,-1.082,.494,.098,.022,.746)
b(heart,.622,-1.316,.885,3.902,.683,.098,.02)
b(hinoki,.622,-1.314,.941,3.915,.704,.034,.014)
b(pine,.622,-.963,.859,3.896,.034,.013)
b(heart,.622,-1.594,1.028,3.86,.112,.14)
b(hinoki,.622,-1.594,1.118,3.89,.198,.04,.013)
r(s.rail,(-.178,-.932,.241),(2.426,-.932,.241),.019)
for x in (-.136,1.038,2.383):
    r(s.rail,(x,-1.084,.241),(x,-.932,.241),.019)
for x in (.59,1.32,2.05):
    # Padded stools, turned column bases and foot rings.
    turn(s.grey,x,-.681,.056,[(.201,0),(.201,.021),(.091,.054),(.044,.062)],12)
    r(s.edge,(x,-.681,.114),(x,-.681,.627),.036)
    turn(pine,x,-.681,.565,[(.075,0),(.187,.055),(.19,.081)],16)
    turn(wine,x,-.681,.632,[(.183,0),(.195,.017),(.19,.064),(.169,.083)],16)
    h.tube(s.rail,[(x+.153*cos(i*tau/12),-.681+.153*sin(i*tau/12),.277)
                   for i in range(12)],.01,5,True)
    for sign in (-1,1):
        r(s.rail,(x,-.681,.277),(x+sign*.153,-.681,.277),.011,5)
    # Dark lacquer placemats, chopsticks on porcelain rests and green tea.
    b(roiro,x,-1.182,.962,.449,.278,.008,.012)
    b(red,x,-1.182,.966,.433,.267,.003,.013)
    b(s.paper,x+.113,-1.08,.978,.025,.045,.023,.007)
    for dy in (-.006,.006):
        r(hinoki,(x-.093,-1.08+dy,.972),(x+.18,-1.08+dy,.994),.004,5)
    turn(celadon,x+.134,-1.243,.967,[(.032,0),(.043,.045),(.045,.113),(.038,.113),(.037,.093)],10)
    r(green,(x+.134,-1.243,1.059),(x+.134,-1.243,1.061),.037,10)
    turn(s.pearl,x-.111,-1.211,.967,[(.032,0),(.052,.017),(.047,.018),(.034,.01)],10)
for x in (.218,.954,1.686,2.411):
    b(pine,x,-1.303,.974,.198,.149,.031,.014)
    turn(amber,x,-1.303,.989,[(.036,0),(.043,.013),(.02,.12)],9)
    turn(red,x,-1.303,1.105,[(.025,0),(.035,.026)],8)
    r(red,(x,-1.303,1.123),(x+.047,-1.303,1.129),.008,6)
h.finish('05 • Hinoki bar, tea cups and place settings')

# Cold case. The steel track, green glass edges and fluorescent under the
# cover remain just visible against the sliced fish and the shiso dividers.
b(s.rail,.924,-1.451,1.143,3.016,.287,.056,.017)
b(s.edge,.924,-1.45,1.425,3.017,.298,.034,.012)
r(s.tube,(-.521,-1.354,1.397),(2.371,-1.354,1.397),.009,6)
for i in range(4):
    x=.924+(i-1.5)*.994
    b(s.rail,x,-1.574,1.286,.024,.028,.25)
    h.bar(rim,(x,-1.302,1.164),(x,-1.337,1.409),.012,.012)
    b(s.edge,x,-1.453,1.395,.013,.248,.014)
for z,y in ((1.168,-1.301),(1.401,-1.336)):
    b(rim,.924,y,z,2.998,.009,.012)
for i in range(9):
    x=.924+(i-4)*.327
    m=(squid,toro,tuna,prawn,egg,pink,squid,toro,tuna)[i]
    b(roiro,x,-1.441,1.179,.302,.235,.019,.012)
    for j in range(9):
        a=x+(j-4)*.031
        h.sheet(green,[(a-.03,-1.525,1.184),(a,-1.544,1.323+.029*cos(j)),
                       (a+.03,-1.525,1.184)],(0,1,0))
    for j in range(4):
        b(m,x-.096+j*.063,-1.424,1.225,.061,.153,.073,.014)
        if m in (prawn,toro,tuna):
            line(toro if m==tuna else rice,x-.117+j*.063,-1.345,1.201,x-.077+j*.063,1.247,.006)
# Register and wood-banded rice tub.
b(s.grey,-.962,-1.332,1.027,.48,.46,.14,.014)
b(s.edge,-.962,-1.339,1.174,.416,.312,.18,.017)
b(ink,-.962,-1.163,1.201,.337,.053,.078,.012)
s.label(celadon,-.962,-1.135,1.201,.046,'1200',.12,1.11)
disc(trim,-.955,-1.1,1.014,.018)
turn(heart,-1.721,-1.991,.903,[(.202,0),(.23,.248)],18)
for z in (.955,1.109):
    r(ink,(-1.721,-1.991,z),(-1.721,-1.991,z+.021),.228,18)
r(hinoki,(-1.721,-1.991,1.15),(-1.721,-1.991,1.174),.254,18)
b(heart,-1.721,-1.991,1.192,.31,.034,.04)
h.finish('06 • Refrigerated neta case, till and rice tub')

# The tiled preparation wall faces the seats. Wooden strips list the fish.
b(pine,0,-2.386,1.294,5.246,.058,2.411)
b(s.grey,0,-2.175,.454,5.173,.444,.796)
b(s.edge,0,-2.18,.876,5.202,.459,.054)
for i in range(22):
    for j in range(4):
        panel((s.wall,celadon,s.wall)[(i+j*j)%3],(i-10.5)*.231,-2.352,1.0+.177*j,.227,.173)
for x in (-2.422,-1.14,.64,2.479):
    b(cedar,x,-2.327,1.605,.052,.083,1.445)
for j,word in enumerate(('まぐろ','いか','玉子','えび','のり','とろ','たこ','うに','かに')):
    x=2.247-j*.218
    b(hinoki,x,-2.269,1.958,.19,.045,.601,.01)
    disc(bronze,x,-2.244,2.214,.009,7)
    for k,ch in enumerate(word):
        s.label(ink,x,-2.242,2.103-.145*k,.113,ch,.107)
    panel(red,x-.01,-2.242,1.725,.042,.041)
# Bottles are stowed on a high shelf with a retaining rail.
for z in (1.244,1.709):
    b(heart,-1.125,-2.202,z,2.461,.312,.041)
    r(heart,(-2.33,-2.042,z+.128),(.08,-2.042,z+.128),.011,6)
    for end in (-2.33,.08):
        r(cedar,(end,-2.046,z),(end,-2.046,z+.137),.015,6)
    for i in range(12):
        x=-2.227+.196*i
        y=-2.159
        m=(amber,bottle,bottle,celadon)[i%4]
        turn(m,x,y,z+.02,[(.059,0),(.061,.231),(.025,.268),(.022,.362)],8)
        r(trim,(x,y,z+.376),(x,y,z+.404),.025,7)
        panel((red,s.paper,thread)[i%3],x,y+.063,z+.172,.082,.136)
        panel(ink,x,y+.064,z+.176,.019,.083)
        panel(red if i%3 else s.paper,x-.023,y+.064,z+.137,.012,.019)
# Two soft pools of amber beneath ribbed pendant shades.
for x in (.997,2.014):
    y=-1.223
    r(ink,(x,y,2.028),(x,y,2.535),.006,6)
    turn(wash,x,y,1.736,[(.136,0),(.151,.037),(.151,.231),(.109,.282)],16)
    for dz,size in ((0,.141),(.037,.155),(.229,.156),(.279,.117)):
        r(pine,(x,y,1.729+dz),(x,y,1.749+dz),size,16)
    for i in range(8):
        a=i*tau/8
        u,v=x+.151*cos(a),y+.151*sin(a)
        r(cedar,(u,v,1.773),(u,v,1.973),.004,4)
    r(bronze,(x,y,2.018),(x,y,2.096),.041,8)
h.finish('07 • Market slips, sake bottles and pendant shades')

# The street cabinet has a separate high shelf, a lit canopy and a
# black-lined recess for two tiers of wax food samples.
cx=-1.377
b(pine,cx,-.374,.346,1.486,.542,.578)
b(roiro,cx,-.618,1.28,1.473,.061,1.335)
for i in range(3):
    x=cx+(i-1)*.485
    b(cedar,x,-.093,.361,.47,.036,.417,.008)
    panel(pine,x,-.073,.36,.411,.36)
    panel(heart,x,-.071,.36,.393,.335)
    disc(trim,x,-.069,.462,.023)
for z in (.611,1.044,1.764):
    b(cedar,cx,-.347,z,1.456,.504,.056,.012)
    b(trim,cx,-.094,z-.014,1.458,.011,.011)
    if z>1:
        r(s.tube,(cx-.693,-.15,z-.042),(cx+.693,-.15,z-.042),.011,8)
        b(heart,cx,-.114,z-.04,1.46,.034,.053)
for x in (-2.094,-.66):
    b(pine,x,-.354,1.04,.035,.488,1.511)
    b(heart,x,-.102,1.02,.023,.018,1.46)
# The illuminated name strip sits clear of the outer noren panel.
b(heart,-1.585,-.273,1.88,1.02,.304,.231)
panel(wash,-1.585,-.118,1.88,.971,.189)
s.label(ink,-1.585,-.116,1.88,.132,'寿司',.094,1.48)
for dx in (-.306,.306):
    for u in (-1,1):
        panel(red,-1.585+dx,-.115,1.88+.016*u,.223,.009)
h.finish('08 • Illuminated food cabinet')

# Tilt the trays toward the street. The underside rests on two graduated
# blocks. All toppings and garnishes share their tray's local frame.
def tray(x,z,m,menu,price,selection,fillings):
    # Rotate the tray basis about X without introducing a shear.
    ct,st=.8,.6
    y=-.345
    def pos(a,d,t):
        return (x+a,y+d*ct+t*st,z+.149-d*st+t*ct)
    def block(mat,a,d,t,w,depth,height,radius=0):
        ring=h.rect(a,d,w,depth,radius)
        h.loft(mat,[[pos(i,j,t+k*height/2) for i,j in ring] for k in (-1,1)])
    def oval(mat,a,d,t,rx,ry,profile,n=8):
        h.loft(mat,[[pos(a+rx*cos(i*tau/n)*scale,d+ry*sin(i*tau/n)*scale,t+k)
                     for i in range(n)] for k,scale in profile])

    for d in (.113,-.14):
        ht=.134-d*st
        b(pine,x,y+d*ct-.009,z+ht/2,.266,.037,ht)
    block(m,0,0,-.009,.418,.395,.018,.032)
    block(m,0,0,.002,.414,.39,.005,.032)
    block(trim,0,0,.005,.39,.365,.002,.032)
    block(roiro,0,0,.007,.383,.358,.004,.032)
    for row in range(2):
        d=.021+row*.102
        for k in range(3):
            a=(k-1)*.126
            fish=selection[row*3+k]
            oval(rice,a,d,.009,.043,.023,[(0,.79),(.018,1),(.029,.77)])
            # Curved, tapered cut with both ends wrapping over the rice.
            def cut(t,v,offset=0):
                return pos(a+.057*t,d+.023*v-.006*t,.052-.026*t**4-.007*v*v+offset)
            ends=(-1,-.72,-.18,.46,.82,1)
            for t,u in zip(ends,ends[1:]):
                for v,w in ((-1,0),(0,1)):
                    h.sheet(fish,[cut(t,v),cut(u,v),cut(u,w),cut(t,w)],(0,1,1))
                h.sheet(fish,[cut(t,1),cut(u,1),cut(u,1,-.008),cut(t,1,-.008)],(0,1,0))
            if fish in (tuna,prawn,toro,silver,eel):
                for t in (-.57,-.18,.23):
                    for v,w in ((-1,0),(0,1)):
                        h.sheet(squid if fish in (prawn,silver) else heart if fish==eel else pink,
                                [cut(t+q*.156+i,q,.003) for i,q in ((0,v),(.084,v),(.084,w),(0,w))],
                                (0,1,1))
            if fish in (egg,eel):
                block(nori,a,d,.036,.017,.052,.037)
            if fish==prawn:
                for side in (-1,1):
                    h.sheet(prawn,[pos(a+.047,d-.005,.031),pos(a+.064,d+.02*side,.027),
                                   pos(a+.066,d-.003,.018)],(0,1,1))
    for i,filling in enumerate(fillings):
        step=.34/len(fillings)
        a=(i-(len(fillings)-1)*.5)*step
        size=step*.44
        oval(nori,a,-.105,.009,size,size,[(0,1),(.056,1)])
        oval(rice,a,-.105,.066,size*.84,size*.84,[(0,1),(.002,1)],7)
        oval(filling,a,-.105,.069,size*.41,size*.39,[(0,1),(.002,1)],6)
        if filling==roe:
            for j in range(6):
                q=j*tau/6
                oval(roe if j%2 else prawn,a+size*.45*cos(q),-.105+size*.45*sin(q),
                     .069,.008,.008,[(0,1),(.009,.63)],5)
    for side in (-1,1):
        for i in range(3):
            oval(green if side==1 else pink,side*(.162+i*.005),-.018+.015*i,.009,
                 .022,.018,[(0,1),(.019,.84),(.029,.33)],6)
    b(pine,x,-.111,z+.052,.358,.024,.085,.008)
    panel(thread,x,-.097,z+.052,.345,.072)
    s.label(ink,x+.102,-.094,z+.052,.046,menu,.1,1.12)
    s.label(red,x-.069,-.094,z+.052,.038,price,.138,.994)

tray(-.914,.639,red,'並','1200円',(tuna,squid,silver,prawn,tuna,egg),(green,green,tuna,tuna,tuna))
tray(-1.378,.639,roiro,'上','1800円',(silver,toro,toro,eel,prawn,prawn),(roe,tuna,tuna,roe))
tray(-1.842,.639,red,'上','1800円',(prawn,squid,tuna,egg,eel,toro),(tuna,roe,roe,tuna))
h.finish('09 • Lacquer trays, individual nigiri and maki')

# Big circular takeaway platters, radially arranged with a nest of ginger.
platters=(
    (-.918,'2000円',red,(tuna,squid,tuna,prawn,egg,silver),6),
    (-1.379,'2500円',trim,(toro,toro,squid,prawn,eel,tuna,silver),4),
    (-1.84,'2000円',cedar,(prawn,egg,silver,eel,tuna,squid),5),
)
for x,price,lip,toppings,rolls in platters:
    # Deep lacquered oke propped upright, with a brass hoop and red lip.
    origin=(x,-.367,1.345)
    def at(a,d,t):
        return (x+a,origin[1]-.6*d+.8*t,origin[2]+.8*d+.6*t)
    b(pine,x,-.405,1.131,.169,.204,.118)
    b(pine,x,-.52,1.276,.113,.077,.383)
    for mat,d,t,size in ((pine,-.078,-.012,.209),(trim,-.052,-.037,.212),
                        (lip,-.013,.004,.21),(roiro,.003,.006,.197)):
        r(mat,at(0,0,d),at(0,0,t),size,24)
    count=len(toppings)*2
    for i in range(count):
        theta=(i+rolls*.17)*tau/count
        def xy(a,d,t):
            return at(a*cos(theta)-d*sin(theta),a*sin(theta)+d*cos(theta),t)
        fish=toppings[i%len(toppings)]
        h.loft(rice,[[xy(.137+.043*cos(k*tau/7)*f,.024*sin(k*tau/7)*f,z)
                      for k in range(7)] for f,z in ((.94,.005),(1,.036))])
        h.loft(fish,[[xy(.137+.053*cos(k*tau/8)*f,.025*sin(k*tau/8)*f,z)
                      for k in range(8)] for f,z in ((1,.03),(.89,.05))])
        if fish in (egg,eel):
            h.sheet(nori,[xy(a,d,.051) for a,d in ((.13,-.026),(.144,-.026),(.144,.026),(.13,.026))],(0,1,1))
        elif fish in (prawn,toro,silver):
            for a in (.125,.149):
                h.sheet(pink if fish==toro else squid,[xy(a+u+.3*d,d,.052) for u,d in ((0,-.019),(.006,-.019),(.006,.019),(0,.019))],(0,1,1))
    for i in range(rolls):
        a,d=.053*cos(i*tau/rolls),.053*sin(i*tau/rolls)
        size=.025 if rolls==6 else .03
        r(nori,at(a,d,.007),at(a,d,.062),size,8)
        r(rice,at(a,d,.062),at(a,d,.064),size*.84,7)
        filling=roe if rolls==4 else (green,tuna)[i%2]
        r(filling,at(a,d,.064),at(a,d,.068),size*(.72 if rolls==4 else .43),6)
    for i in range(4):
        a,d=.012*cos(i*tau/4),.012*sin(i*tau/4)
        r(pink,at(a,d,.006),at(a,d,.071-i*.009),.016,6)
    b(pine,x,-.136,1.121,.268,.029,.092,.006)
    panel(thread,x,-.12,1.122,.252,.076)
    s.label(red,x,-.117,1.122,.041,price,.128,1.09)
h.finish('10 • Takeaway oke with brass hoops and ginger rosettes')
