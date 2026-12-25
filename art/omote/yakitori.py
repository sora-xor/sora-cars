"""炭火やきとり • Charcoal grill with a takeaway hatch beside a four-seat counter."""
from math import sin, cos, pi, tau, hypot
from pathlib import Path
from random import Random
import runpy

design = runpy.run_path(str(Path(__file__).with_name('showcase.py')))
# The titles and menu cards share the same brush alphabet. Local x increases
# towards the viewer's left, while stroke coordinates read left to right.
glyphs = design['signs']
glyphs.update({
    '炭': '1.4 .6 1.4 2.3 8.6 2.3 8.6 .6/5 0 5 2.1/9.7 3.8 1.8 3.8 1.7 7.2 .5 9.6/3.7 5.3 3 7.1/8.8 5 7.3 6.7/5.9 4.4 5.8 6.7 4.8 8.3 2.5 9.6/5.9 6.1 7.2 8.2 9.6 9.6',
    '火': '1.9 2.1 1 4.9/8.7 2 6.8 4.5/5 .1 4.8 4.3 4 6.6 2.6 8.3 .4 9.6/5 3.5 6.3 6.9 7.8 8.4 9.8 9.6',
    'ね': '2.9 .3 2.6 9.7/.4 3.5 3.8 2.5 .4 7.7 4.3 3.4 6 2.3 7.4 2.6 8 3.5 8 7 7 9 5.4 9 4.6 8.1 5.4 7 7.1 7 9.6 8.9',
    'ぎ': '1 2.4 7 2/1 4.9 7.8 4.2/3.5 .2 5 4.4 7 6.6 5 6.2/2 6.3 1.6 8 2.9 9 7.1 9/7 .3 8 1.7/8.4 .2 9.6 1.6',
    'ま': '.8 2.6 8.8 2.3/1.4 4.9 8.2 4.4/5.2 .1 5.6 7.6 5 8.8 3.6 9.2 2 8.6 1.9 7.5 3.1 6.8 5.4 7 8.9 9',
    'も': '5 .3 3.3 6.9 3.6 8.3 4.6 9.2 6.8 9.1 8.4 8 8.4 6.3 7.6 5/1.2 2.2 4.1 2.9 7.2 2.8/1.8 4.2 1.2 5.4 2.1 6.1 6.6 6.1',
    'つ': '.4 4 4.8 2.6 7.4 2.7 8.7 3.8 9 5.5 8.1 6.9 6.4 7.9 3.4 8.6',
    'く': '7 .4 2.8 4.6 2.7 5.2 7.6 9.4',
    'か': '.4 3.5 4.9 2.9 5.8 3.6 5.8 6.2 4.8 9 3.3 8.6/4 .5 3 4.2 .7 9/7.1 1.9 8.5 3.7 9.4 5.9',
    'わ': '3.4 .3 3 9.6/.5 3.4 4.2 2.6 .3 7.8 4.2 3.5 6.1 2.7 7.7 3 8.8 4.1 9.1 6.2 8.2 8 5.8 9',
    'う': '3 .7 7.5 1.3/1.3 4.3 5.8 3.3 7.3 3.7 8 5.2 7.4 7.1 5.7 8.6 3.6 9.4',
    'し': '3 .5 2.7 7.4 3.4 8.9 5 9.2 7 8.5 9 6.3',
    'た': '.6 3 3 2.9 6 2.3/4 .3 3 4.6 1.1 9.5/5.3 4.7 7 4.3 9.4 4.5/5 6.8 5 8.2 6.4 9.1 9.5 9.1',
    'け': '1.8 .9 1.2 5.9 1.7 8.5 2.7 6.5/3.7 3.4 9.7 2.7/7.2 .2 7.4 6.2 6.6 8.3 5 9.4',
    'い': '1.2 1.5 1.2 5.2 2 7.4 3.3 8.4 4.5 6/6.7 1.9 8 3.3 9.1 6.7',
    'レ': '2 .7 2 9 6 7 9.3 4.3',
    'バ': '3 2 2.2 5.9 .4 8.4/5.9 2 8 5.8 9 8.8/7 .4 8 2/8.5 .2 9.7 1.7',
    '一': '.5 5 9.5 4.6',
    '八': '3.3 1.8 2.6 6.1 .5 9.3/6.4 1 7.6 5.9 9.6 9',
    '百': '.2 1.1 9.8 1.1/5 1.2 4.2 3.3/1.7 9.8 1.7 3.5 8.4 3.5 8.4 9.8/1.8 6 8.3 6/1.8 9 8.3 9',
    '十': '.3 4 9.7 4/5 0 5 10',
    '円': '1 9.7 1 .8 9 .8 9 9.5 7 9.3/5 .8 5 5/1 5 9 5',
})
s = design['Case']('炭火')
h = s.h
b, r, p = h.box, h.rod, h.paint
panel, disc = s.panel, s.disc
rng = Random(6108)
soot = p('Soot', '261b19', .76, .03)
chestnut = p('Charred chestnut', '4e291b', .48, .06, .07)
cedar = p('Smoked cedar', '864023', .52, .04, .14)
oak = p('Amber oak', 'bd6931', .41, .03, .18)
maple = p('Oiled maple', 'eaa453', .35, .07, .26)
brass = p('Aged brass', 'c99545', .26, .73, .21)
steel = p('Spun steel', 'acada1', .28, .68, .16)
black = p('Iron', '34302c', .5, .56, .06)
amber = p('Rice paper', 'ffd18a', .52, .02, 1.13)
porcelain = p('Glazed porcelain', 'eee3c1', .21, .08, .25)
sake = p('Celadon glaze', '709886', .28, .12, .17)
ink = p('Ink', '221826', .69, .02)
stamp = p('Seal red', 'd21c12', .52, .02, .27)
cloth = p('Madder cotton', 'a52215', .9, .01, .26)
hem = p('Faded cotton', 'dd5232', .85, .03, .26)
vinyl = p('Oxblood vinyl', '912217', .24, .05, .16)
slate = p('Stone pavers', '6a5851', .69, .06)
caramel = p('Amber glass', '61320e', .21, .21, .19)
green = p('Bottle green', '244736', .18, .22, .16)
cobalt = p('Indigo glaze', '253562', .28, .12, .21)
s.room([slate, chestnut, slate], chestnut, door=1.38, door_width=1.12)


def lathe(x, y, z, rings, n=10):
    """(height, radius, skin) rings. A change of skin needs no second sleeve."""
    prev = None
    for dz, radius, skin in rings:
        loop = h.ring([(x+radius*cos(a), y+radius*sin(a), z+dz)
                       for a in ((i+.5)*tau/n for i in range(n))])
        if prev is None:
            h.face(skin, loop[::-1])
        else:
            h.bridge(skin, prev, loop)
        prev = loop
    h.face(skin, prev)


# Cedar transom. Slatted shōji lights on either side of the name board.
b(soot, 0,-.146,2.335,5.22,.101,.31)
for k in (-1,1):
    panel(amber,1.845*k,-.087,2.331,1.49,.262)
    for i in range(14):
        b(chestnut,k*(1.123+i*.111),-.058,2.331,.036,.064,.294)
    for z in (2.206,2.46):
        b(oak,1.846*k,-.037,z,1.5,.028,.015)
b(cedar,0,-.061,2.332,2.242,.118,.295,.012)
panel(chestnut,0,.001,2.332,2.196,.267)
s.label(s.paper,-.303,.004,2.335,.211,'やきとり',.116,1.57)
s.label(amber,.701,.004,2.335,.201,'炭火',.092,1.39)
for x in (-1.043,.369,1.04):
    for z in (2.224,2.432):
        disc(brass,x,.006,z,.009,6)
h.finish('03 • Painted transom and slatted lights')


# The calligraphy follows each fold in the split noren. Extrude the strokes
# along the fabric with a slight taper at each end and a gap at the seam.
r(oak,(.635,.035,2.071),(2.125,.035,2.071),.014,10)
for x in (.659,2.101):
    b(brass,x,.029,2.102,.043,.059,.085)
    r(brass,(x-.021,.033,2.071),(x+.021,.033,2.071),.021,9)
for i,letter in enumerate('やきとり'):
    cx = 1.38+(.338*(1.5-i))
    def fold(u,t,rise=0):
        amplitude = sin(2.44*pi*u+.73*i+t*.38)
        drape = t*t*(.007*sin(i*3)-.008*u)
        return (cx-.165*u+drape, .034+.014*t*amplitude+.008*t*sin(i*2)+rise,
                2.052-.438*t+.009*t*t*(amplitude+cos(i*2)))
    for j in range(12):
        u, v = j/6-1, (j+1)/6-1
        for a,c in ((0,.19),(.19,.46),(.46,.74),(.74,.944),(.944,.955),(.955,1)):
            h.sheet(hem if a==.944 else cloth,[fold(u,a),fold(v,a),fold(v,c),fold(u,c)],(0,1,0))
    for x in (cx-.098,cx+.098):
        b(cloth,x,.035,2.057,.083,.035,.056,.006)
    for idx,path in enumerate(glyphs[letter].split('/')):
        vals = list(map(float,path.split()))
        pts = list(zip(vals[::2],vals[1::2]))
        last = None
        for j,(x,z) in enumerate(pts):
            dx = pts[min(j+1,len(pts)-1)][0]-pts[max(0,j-1)][0]
            dz = pts[min(j+1,len(pts)-1)][1]-pts[max(0,j-1)][1]
            scale = (.47 if j==0 else .31 if j==len(pts)-1 else .59)/hypot(dx,dz)
            loop = [fold((x-5+sign*dz*scale)*.143, .511+(z-5-sign*dx*scale)*.054, .008+.0004*idx)
                    for sign in (-1,1)]
            if last:
                h.sheet(s.pearl,[last[0],last[1],loop[1],loop[0]],(0,1,0))
            last=loop
h.finish('04 • Hand-lettered split cotton noren')


# The grilling station occupies the open hatch. Heat has darkened
# the upper corners of the metal hood and browned its backsplash.
b(chestnut,-1.184,-.061,1.087,.057,.128,2.036)
b(steel,-1.189,.009,1.114,.011,.014,1.945)
b(soot,-1.902,-.461,.498,1.38,.849,.882)
for j in range(14):
    x = -2.544+j*.099
    b(rng.choice((cedar,chestnut,chestnut)),x,-.047,.518,.094,.033,.821)
    disc(brass,x,-.028,.838,.005,5)
for z in (.118,.897):
    b(chestnut,-1.902,-.026,z,1.393,.041,.064)
b(steel,-1.904,-.485,.945,1.395,.909,.038,.011)
b(maple,-1.904,-.062,.981,1.395,.232,.07,.014)
b(oak,-1.904,.052,.975,1.35,.007,.018)
b(chestnut,-1.904,-.042,1.845,1.395,.107,.08)
# Plenum and extraction slot, set below the ceiling light.
h.loft(black,[[(x,y,z) for x,y in h.rect(-1.897,-.566,w,d)]
              for z,w,d in [(1.867,1.338,.792),(2.229,1.05,.421)]])
b(black,-1.9,-.6,2.333,.594,.298,.212)
b(steel,-1.897,-.566,1.882,1.371,.819,.091,.013)
b(soot,-1.897,-.154,1.884,1.204,.012,.047)
for j in range(36):
    panel(black,-2.468+j*.033,-.145,1.889,.019,.037)
for x in (-2.509,-1.28):
    for z in (1.865,1.898):
        disc(brass,x,-.152,z,.008,6)
r(amber,(-2.46,-.229,1.829),(-1.334,-.229,1.829),.017,9)
for j in range(8):
    b(soot,-1.897,-.398-.07*j,1.826,1.274,.034,.026)
b(black,-1.89,-.891,1.389,1.401,.047,.86)
for j in range(4):
    for k in range(8):
        panel((s.grey,black,soot,black)[j],-2.5+k*.173,-.864,1.072+.211*j,.169,.205)
h.finish('05 • Collection hatch, fireback and seasoned extraction hood')

coals = [p('Embers','ff6621',.67,.03,2.17), p('Banked coals','bb2910',.75,.01,.88),
         p('White ash','998476',.89,.02,.18)]
skin = [p('Caramelised glaze','b85118',.29,.035,.39),
        p('Crisp skin','d5842d',.31,.07,.49),p('Chicken thigh','f1b963',.35,.04,.39)]
scallion = p('Spring onion','89ab38',.43,.03,.37)
b(black,-1.922,-.477,1.036,1.032,.371,.143,.017)
b(coals[1],-1.922,-.477,1.11,1.003,.316,.017)
for y in (-.631,-.319):
    b(steel,-1.922,y,1.126,1.028,.028,.051)
    r(black,(-2.457,y,1.153),(-1.389,y,1.153),.009,7)
for i in range(9):
    panel(coals[1],-2.334+i*.104,-.288,1.037,.055,.021)
for j in range(3):
    for i in range(12):
        x,y = -2.377+i*.083,-.57+j*.094
        b(rng.choice(coals+[soot]),x,y,1.122,.073,.082,rng.uniform(.015,.054),.019)
# Skewers are fanned out a little as they run towards the serving shelf.
for j in range(12):
    x = -2.355+j*.078
    dx = (j-5.5)*.005
    z = 1.181+rng.uniform(.001,.004)
    r(maple,(x,-.677,z),(x+dx,-.164,z),.005,5)
    for i in range(5):
        y = -.591+i*.055
        u = x+dx*(y+.677)/.513
        if i%2 and j%3==1:
            r(scallion,(u-.025,y,z),(u+.025,y,z),.019,7)
            r(porcelain,(u-.024,y,z),(u-.027,y,z),.016,7)
            continue
        colour = rng.choice(skin[:2]) if j<7 else rng.choice(skin)
        ht = rng.uniform(.019,.028)
        h.loft(colour,[[(a,c,z+dz) for a,c in h.rect(u+du,y,w,d,.009)]
                       for dz,w,d,du in [(-ht,.033,.037,.002),(0,.063,.058,-.003),(ht,.041,.042,.005)]])
        b(chestnut,u+.003,y+.008,z+ht+.001,.026,.005,.002)
        panel(skin[2],u,y+.0295,z,.021,.004)
# A squat ceramic tare pot with a brush leaning on its rim.
lathe(-1.303,-.426,.965,[(0,.069,caramel),(.133,.083,caramel),(.155,.072,chestnut),
                         (.163,.078,oak),(.166,.068,caramel),(.139,.066,soot)])
r(maple,(-1.335,-.416,1.088),(-1.234,-.463,1.34),.009,7)
h.finish('06 • Binchōtan, twelve skewers and dipping crock')


# The bar returns behind the serving hatch. Split the foot rail to leave
# the working end clear. The missing seat lines up with the sliding leaf.
b(soot,.483,-1.351,.475,4.229,.314,.842)
for i in range(33):
    x = -1.561+i*.128
    b(chestnut if i%3 else cedar,x,-1.179,.481,.121,.054,.762)
for z in (.117,.792):
    b(cedar,.469,-1.138,z,4.182,.061,.081)
b(cedar,.484,-1.307,.867,4.22,.652,.107,.027)
b(maple,.484,-1.307,.929,4.219,.651,.046,.018)
b(oak,.484,-.984,.916,4.201,.012,.016)
b(chestnut,.484,-1.572,.997,4.206,.048,.093)
b(oak,.484,-1.561,1.054,4.204,.158,.032,.006)
r(brass,(-1.131,-.967,.252),(2.468,-.967,.252),.019,8)
for i in range(6):
    x = -1.074+i*.698
    r(brass,(x,-1.181,.252),(x,-.948,.252),.016,7)
    disc(brass,x,-.946,.252,.021,8)
for x in (-.896,-.263,.389,2.196):
    y = -.633+rng.uniform(-.057,.057)
    lathe(x,y,.056,[(0,.171,black),(.024,.171,black),(.055,.097,steel),
                    (.064,.041,steel),(.514,.041,steel),(.568,.124,black),
                    (.578,.161,black),(.587,.166,brass),(.596,.166,brass),
                    (.632,.166,vinyl),(.654,.152,vinyl),(.662,.119,vinyl)],16)
    # The narrow piping on the seat and a loop of polished tube below it.
    for z,radius,tube,m in ((.655,.164,.004,cloth),(.273,.127,.008,steel)):
        h.tube(m,[(x+radius*sin(a),y+radius*cos(a),z) for a in (k*tau/16 for k in range(16))],tube,5,True)
    r(steel,(x-.127,y,.273),(x+.127,y,.273),.008,6)
    lathe(x,-1.186,.952,[(0,.057,sake),(.012,.061,sake),(.028,.089,porcelain),
                        (.032,.092,cobalt),(.035,.084,porcelain),(.019,.063,porcelain)],10)
    for a in (-1,1):
        r(maple,(x+.107+a*.005,-1.063,.957),(x+.119+a*.005,-1.283,.962),.0034,5)
    lathe(x-.142,-1.339,.952,[(0,.03,sake),(.018,.038,sake),(.084,.041,sake),
                             (.092,.042,porcelain),(.095,.036,porcelain),(.076,.034,caramel)],9)
for x in (-.591,.699,1.915):
    b(chestnut,x,-1.413,.966,.361,.122,.027,.012)
    # Red-topped soy cruet with a short spout.
    lathe(x,-1.413,.979,[(0,.035,caramel),(.02,.047,caramel),(.097,.024,caramel),
                        (.102,.028,stamp),(.124,.021,stamp)])
    r(stamp,(x,-1.413,1.092),(x+.038,-1.413,1.106),.009,6)
    lathe(x+.101,-1.413,.979,[(0,.027,oak),(.077,.026,oak),(.085,.028,cedar),(.101,.024,cedar)],7)
    lathe(x-.108,-1.413,.979,[(0,.039,cobalt),(.116,.043,cobalt),(.121,.045,porcelain)],9)
    for i in range(7):
        q = (i-3)*.008
        r(maple,(x-.108+q,-1.41,.987),(x-.108+q*1.94,-1.416,1.22+rng.random()*.034),.004,5)
h.finish('07 • Oiled bar top, foot rail, four stools and tableware')


def bottle(x,y,z,ht,glass,label,foil,logo):
    scale = ht/.337
    shape = [(0,.056,glass),(.017,.061,glass),(.037,.061,glass),
             (.063,.061,foil),(.165,.061,label),(.189,.061,glass),
             (.224,.054,glass),(.251,.026,glass),(.306,.019,glass),
             (.308,.023,foil),(.325,.023,foil),(.329,.024,logo),(.337,.021,logo)]
    lathe(x,y,z,[(v*scale,w*scale,m) for v,w,m in shape],8)
    front = y+.057*scale
    disc(logo,x,front,z+.132*scale,.021*scale,7)
    for i in (-1,0,1):
        panel(logo,x+i*.014*scale,front,z+.085*scale,.009*scale,.024*scale)
    panel(brass,x-.019*scale,front,z+.196*scale,.006*scale,.038*scale)


b(chestnut,0,-2.374,1.254,5.24,.077,2.372)
b(soot,0,-2.302,1.463,5.205,.115,1.954)
for i in range(25):
    b(cedar if i%5 else chestnut,(i-12)*.207,-2.241,1.623,.20,.037,1.532)
b(steel,0,-2.216,.481,5.19,.372,.851)
b(steel,0,-2.194,.92,5.209,.42,.034,.012)
for z in (.965,1.363):
    b(oak,.018,-2.117,z,5.16,.262,.036,.007)
    b(brass,.018,-1.987,z,5.153,.014,.013)
for x in (-2.312,-1.141,.035,1.183,2.352):
    b(chestnut,x,-2.097,1.161,.038,.167,.362)
palette = [(green,porcelain,brass,cobalt),(caramel,amber,stamp,ink),
           (green,cobalt,porcelain,porcelain),(caramel,s.paper,ink,stamp),
           (caramel,stamp,brass,s.paper)]
for j in range(4):
    for i in range(6):
        x = -2.19+j*1.161+i*.183
        bottle(x,-2.116+rng.uniform(-.019,.026),.983,
               rng.uniform(.248,.354),*palette[(j*3+i//2)%5])
h.finish('08 • Back bar and wrapped bottle labels')


# A row of pinned tanzaku. Prices are per skewer, set vertically like
# the names. Some of the tags have been in the smoke longer than others.
for x in (-2.087,0,2.087):
    b(soot,x,-2.205,1.901,.074,.087,1.011)
for z in (1.444,2.284):
    b(chestnut,0,-2.181,z,5.212,.085,.072)
for i,(name,price) in enumerate([('もも','八十円'),('ねぎま','百円'),('つくね','百円'),
                                 ('かわ','八十円'),('レバー','百円'),('ししとう','八十円'),
                                 ('しいたけ','百円'),('ねぎ','八十円')]):
    x = 1.7325-i*.495
    # Each card rests independently against the stained board.
    z = 1.886+rng.uniform(-.013,.013)
    b(oak,x,-2.157,z,.294,.056,.744,.013)
    panel(s.paper if i%3 else porcelain,x,-2.126,z,.251,.698)
    disc(brass,x,-2.122,z+.323,.009,7)
    panel(stamp,x,-2.123,z-.108,.175,.007)
    size = .123 if len(name)<4 else .09
    for j,c in enumerate(name):
        s.label(ink,x,-2.124,z+.25-j*(size+.014),size,c,.098)
    for j,c in enumerate(price):
        s.label(stamp,x,-2.124,z-.153-j*.065,.057,c,.107)
    panel(stamp,x-.088,-2.122,z-.282,.031,.048)
r(amber,(-2.316,-2.02,2.31),(2.316,-2.02,2.31),.016,8)
b(cedar,0,-1.996,2.361,4.756,.276,.057,.006)
# Low, ribbed opal shades with bell-shaped spun metal caps.
for x in (-.621,.677,1.975):
    y = -1.178
    r(black,(x,y,2.069),(x,y,2.541),.007,6)
    lathe(x,y,1.819,[(0,.067,brass),(.028,.099,amber),(.097,.126,amber),
                     (.179,.122,amber),(.232,.072,amber),(.238,.078,brass),
                     (.261,.032,black),(.302,.024,black)],14)
    for i in range(5):
        z = 1.859+i*.04
        radius = (.108,.121,.128,.125,.106)[i]
        h.loft(brass,[[(x+radius*cos(a),y+radius*sin(a),z+dz) for a in
                       (k*tau/14 for k in range(14))] for dz in (0,.004)],False)
h.finish('09 • Menu tags and suspended opal lamps')

# Draught tower by the far end of the bar. The side of the collecting
# tray folds back under the lip, with punched slots between raised ridges.
x,y = 2.407,-1.383
b(steel,x,y,.97,.263,.29,.031,.014)
b(black,x,y,.988,.231,.262,.009)
for k in range(8):
    b(steel,x+(k-3.5)*.028,y,.995,.012,.246,.007)
lathe(x,y-.084,.997,[(0,.054,steel),(.02,.056,brass),(.034,.037,brass),
                     (.297,.037,steel),(.302,.043,brass),(.329,.043,brass)])
r(brass,(x,y-.079,1.237),(x,y+.041,1.237),.026)
h.tube(steel,[(x,y+.041,1.24),(x,y+.067,1.24),(x,y+.083,1.213),(x,y+.083,1.181)],.013,8)
r(black,(x,y+.024,1.237),(x,y-.021,1.369),.012,8)
r(porcelain,(x,y-.004,1.325),(x,y-.036,1.421),.023,9)
r(brass,(x,y-.091,1.32),(x,y-.091,1.371),.017,8)
r(brass,(x,y-.113,1.417),(x,y-.044,1.417),.074,16)
disc(stamp,x,y-.042,1.417,.067,16)
for k in range(5):
    a=k*tau/5
    h.sheet(amber,[(x+.033*sin(t),y-.04,1.417+.033*cos(t))
                  for t in (a-.61,a+.61)]+[(x+.058*sin(a),y-.04,1.417+.058*cos(a))],(0,1,0))
disc(amber,x,y-.04,1.417,.033,10)

# Steam towels from the warmer and a stack of lacquer trays.
for j in range(3):
    b(chestnut,1.341,-1.347,.963+j*.025,.352,.203,.02,.025)
    b(vinyl,1.341,-1.347,.972+j*.025,.361,.211,.006,.025)
for i in range(3):
    for j in range(3-i):
        u=1.341+(j+.5*i-1)*.084
        z=1.068+.064*i
        r(s.paper,(u,-1.423,z),(u,-1.271,z),.041,10)
        disc(porcelain,u,-1.269,z,.027,8)
        disc(s.paper,u,-1.267,z,.018,8)
# Blackened boards link the rear shelves to the ends of the bar.
for side in (-1,1):
    for j in range(14):
        b(cedar if j%2 else chestnut,side*2.584,-2.266+j*.161,.678,.046,.153,1.131)
    for z in (.137,1.241,1.312):
        b(oak if z>1.3 else chestnut,side*2.559,-1.248,z,.056,2.183,.053)
    for y0 in (-2.27,-.49):
        b(cedar,side*2.563,y0,1.89,.058,.074,1.222)
h.finish('10 • Beer tower, rolled oshibori and wainscot')
