"""Shōwa 61 · the late noodle counter. Local +Y faces the street."""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import runpy

CLOSE = globals().get('CLOSE',False)
press = runpy.run_path(str(Path(__file__).with_name('paper.py')))
imprint, soft = press['imprint'], press['soft']

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']
h = Workshop('食堂')
box, rod, paint = h.box, h.rod, h.paint
rng = Random(198614)
iron = paint('Stove black', '211a1e', .46, .41)
gasket = paint('Gasket', '1c1c23', .61, 0)
sash = paint('Anodised bronze', '634134', .31, .65)
steel = paint('Brushed alloy', 'a29d92', .34, .68, .09)
nickel = paint('Polished stainless', 'd5ceb7', .22, .81, .18)
cedar = paint('Cedar', '854123', .55, .04, .11)
wood = paint('Counter edge', 'de8a43', .28, .1, .29)
lacquer = paint('Lacquer red', 'b22417', .29, .14, .24)
vinyl = paint('Red vinyl', 'e23a18', .39, .04, .17)
chalk = paint('Opal shade', 'fff3c5', .18, .02, 2.15)
milk = paint('Warm glass', 'ffe2a6', .31, .04, .89)
amber = paint('Caramel', 'e89949', .38, .1, .43)
cream = paint('Menu paper', 'fff4cf', .63, 0, .41)
celadon = paint('Turquoise tile', '468680', .43, .15, .15)
mint = paint('Celadon', '90bbb2', .26, .1, .27)
ash = paint('Grout', '504440', .7, 0)
pine = paint('Kitchen slats', 'a85d2b', .61, .04, .18)
tile = [paint('Brick %d'%i,c,.5,.02,.03) for i,c in enumerate(('a44b32','874032','78392a','ac5536'))]
glass = paint('Amber bottle', '55301b', .19, .5, .17)
bowl = paint('Bone china', 'fff6dd', .22, .12, .42)
black = paint('Ink', '381e19', .62, 0)
blue = paint('Blue glaze', '254979', .39, .13, .22)
green = paint('Scallion', '82a33a', .52, 0, .35)
soup = paint('Soy broth', 'b7641b', .29, .1, .29)
egg = paint('Egg', 'ffb818', .36, .03, .56)
pink = paint('Ginger', 'f46b68', .28, .04, .36)


def turn(m,x,y,z,profile,n=10):
    if CLOSE:
        radius=max(r for r,_ in profile)
        n=max(n,12 if radius<.02 else 20 if radius<.09 else 30)
    h.loft(m,[[(x+r*cos(i*tau/n), y+r*sin(i*tau/n), z+d) for i in range(n)] for r,d in profile])


def card(m,x,y,z,w,d):
    h.sheet(m,[(x-w/2,y,z-d/2),(x-w/2,y,z+d/2),(x+w/2,y,z+d/2),(x+w/2,y,z-d/2)],(0,1,0))


# The grout and threshold continue beneath the open track.
box(ash,0,-1.25,.034,5.4,2.5,.068)
box(cedar,0,-1.25,2.555,5.4,2.5,.09)
box(ash,0,-2.454,1.3,5.4,.092,2.6)
for side in (-1,1):
    box(ash,side*2.65,-1.22,1.3,.1,2.44,2.6)
    box(celadon,side*2.589,-1.38,.71,.02,2.06,1.26)
    box(cedar,side*2.585,-1.38,1.36,.031,2.06,.057)
    box(amber,side*2.591,-1.38,1.92,.028,2.06,1.08)
for i in range(18):
    for j in range(8):
        x,y = -2.55+.30*i, -.145-.30*j
        r = .147
        h.sheet(cedar if (i+j)%2 else pine,[(x-r,y-r,.07),(x+r,y-r,.07),(x+r,y+r,.07),(x-r,y+r,.07)],(0,0,1))
for k in range(10):
    box(black,0,-.28-.216*k,2.478,5.18,.072,.063)
for x in (-2.555,2.555):
    box(ash,x,-.152,1.296,.278,.338,2.556)
    for j in range(21):
        box(rng.choice(tile),x,.027,.096+j*.118,.268,.031,.107)
    for dx in (-.131,.131):
        box(sash,x+dx,.032,1.296,.018,.058,2.547)
h.finish('01 · Glazed brick piers, tile floor and joists')

# Display glazing beside two sliding aluminium sashes. The left leaf
# runs back over the fixed window and leaves a full-width entrance.
box(black,0,-.106,2.421,4.93,.264,.311)
box(sash,0,-.09,2.241,4.92,.244,.078)
for z in (2.31,2.541):
    box(steel,0,.036,z,4.9,.032,.022)
for i in range(34):
    x = -2.345+i*.142
    card(lacquer if i%2 else cedar,x,.03,2.425,.135,.188)
for x in (-2.405,-.61,1.202,2.405):
    box(sash,x,-.169,1.136,.093,.224,2.193)
    box(steel,x,-.048,1.137,.024,.023,2.197)
box(iron,-1.507,-.154,.09,1.814,.27,.047)
for y in (-.066,-.134,-.21):
    box(steel,-1.507,y,.118,1.796,.015,.013)
for i,(x,y) in enumerate([(-1.945,-.09),(-1.613,-.178),(.295,-.175)]):
    w = .894 if i<2 else 1.786
    for s in (-1,1):
        box(sash,x+s*(w/2-.023),y,1.156,.046,.053,2.096)
    for z in (.16,.55,1.992,2.191):
        box(sash,x,y,z,w,.06,.058)
        box(nickel,x,y+.033,z+.02,w,.008,.008)
    box(gasket,x,y,.36,w-.03,.029,.32)
    card(celadon,x,y+.019,.36,w-.071,.27)
    if i<2:
        for z in (.914,1.15):
            rod(steel,(x+.394,y,z),(x+.394,y+.07,z),.013,6)
        rod(nickel,(x+.394,y+.07,.907),(x+.394,y+.07,1.157),.016,8)
    else:
        for dx in (-.315,.315):
            box(sash,x+dx,y,1.376,.033,.045,1.657)
        box(lacquer,x,y+.028,.86,w-.062,.016,.04)
h.finish('02 · Bronze sliders and stacking rails')

# Hand-painted 営業中 on a thin vertical board suspended from a wire.
lines = [
    ['1,4 1,3 9,3 9,4','2,1 3,2.7','4.5,.6 5.4,2','8.6,.8 7.2,2.5',
     '3,4 7,4 7,5.8 3,5.8 3,4','5,5.8 4.3,7','2,7 8,7 8,9 2,9 2,7'],
    ['.6,2.5 9.4,2.5','1.5,.8 2.6,2.4','8.5,.8 7.4,2.4','4,.4 4,2.5','6,.4 6,2.5',
     '3,2.5 4,4','7,2.5 6,4','1.6,4 8.4,4','2,5.4 8,5.4','.8,6.8 9.2,6.8',
     '5,4 5,9.6','4.2,6.8 2.8,8 1,9','5.8,6.8 7.2,8 9,9'],
    ['1,2.3 9,2.3 9,6.7 1,6.7 1,2.3','5,.4 5,9.6']]
cx=-1.934
box(cedar,cx,-.015,1.498,.278,.04,.82)
card(milk,cx,.007,1.498,.246,.784)
h.tube(steel,[(cx-.098,-.01,1.9),(cx,-.06,2.106),(cx+.098,-.01,1.9)],.004,5)
for j,paths in enumerate(lines):
    for path in paths:
        pts=[tuple(float(a) for a in t.split(',')) for t in path.split()]
        for (a,b),(c,d) in zip(pts,pts[1:]):
            h.bar(lacquer,(cx+(5-a)*.022,.014,1.854-.25*j-b*.022),(cx+(5-c)*.022,.014,1.854-.25*j-d*.022),.012,.017)
h.finish('03 · Open for service')

# Individual handwritten strokes on the paper menu strips, in ten-unit squares.
strokes = {
    'ラ':'2181 1383644629',
    'ー':'5159',
    'ン':'1233 288682',
    'メ':'81574629 325468',
    'ソ':'1235 81674529',
    'ス':'118173564739 5689',
    'ミ':'2182 2465 1779',
    'カ':'1383747938 51463419',
    'ツ':'0224 3143 91764429',
    'レ':'21288993',
    'チ':'714223 1595 52573619',
    'ヤ':'149263 314558',
    'ハ':'324608 628699',
    'ウ':'4153 151383764829',
    '玉':'1181 2484 0999 5159 6677',
    '子':'21815359 1595 5938',
    '中':'1216868212 5059',
    '華':'1292 3133 7173 1484 1696 1898 5459 3437 7477',
    '丼':'1292 1686 313618 7179 4455',
    '牛':'413327 3383 1696 5159',
    '大':'1494 51553319 556789',
    '盛':'12882618 4449 24848929 4146 7147 1999',
    '定':'4152 14128284 3484 5558 5686 263819 385989',
    '食':'155194 5258 2833837727 3585 3829 5689 8868',
    '水':'515938 14433618 85935479',
    '茶':'1292 3133 7173 165484 2686 5559 3829 6879',
    '酒':'0112 0415 0618 3191 3339898333 515533 717513 3686',
    '生':'2224 2282 1696 1999 5159',
    '小':'515938 2306 7387',
    '皿':'1686 2823888228 4248 6268 1999',
}
menus=(('生','中華','ラーメン','ミソラーメン','カレー','カツカレー','牛丼','大盛'),
       ('水','茶','酒','小皿','玉子','定食','カツ丼','ラーメン'))


def letter(c,x,y,z):
    for p in strokes[c].split():
        points=list(zip(map(int,p[::2]),map(int,p[1::2])))
        for (u,v),(a,b) in zip(points,points[1:]):
            w,dx,dz=.005,a-u,v-b
            d=(dx*dx+dz*dz)**.5
            if d==0: continue
            ux,uz=x+(.5-u*.1)*.082,z-v*.008
            ax,az=x+(.5-a*.1)*.082,z-b*.008
            du,dv=dz/d*w,dx/d*w
            h.sheet(black,[(ux+du,y,uz+dv),(ux-du,y,uz-dv),(ax-du,y,az-dv),(ax+du,y,az+dv)],(0,1,0))


# Vitreous wall tiles and backsplash, narrow pass, postcard menu slips.
for i in range(29):
    for j in range(8):
        card(mint if j!=5 else celadon,-2.478+i*.177,-2.406,.147+.171*j,.172,.166)
box(pine,0,-2.382,1.947,5.23,.041,1.116)
for x in [-2.58+i*.164 for i in range(32)]:
    box(cedar,x,-2.336,1.955,.013,.043,1.09)
for x in (-1.941,.565):
    box(black,x,-2.281,1.704,1.16,.14,.762)
    for i in range(8):
        card(milk if i%4==0 else cream,x-.489+i*.139,-2.209,1.702,.129,.683)
        xx=x-.489+i*.139
        for j,c in enumerate(menus[int(x>0)][i]):
            letter(c,xx,-2.204,1.995-j*.091)
        card(lacquer,xx,-2.204,1.44,.055,.031)
        card(lacquer,xx,-2.204,1.498,.039,.019)
box(steel,-.662,-2.24,1.628,1.299,.228,.911)
box(iron,-.662,-2.165,2.129,1.35,.539,.16)
box(nickel,-.662,-2.142,2.097,1.382,.618,.034)
box(chalk,-.662,-1.916,2.033,1.25,.046,.029)
for x in (-1.156,-.945,-.73,-.28):
    rod(iron,(x,-1.985,2.045),(x,-1.985,1.663),.011,5)
    rod(nickel,(x,-2.004,1.635),(x,-1.962,1.635),.065,9)
    rod(steel,(x,-1.956,1.635),(x,-1.95,1.635),.042,9)
box(steel,0,-2.149,.546,5.06,.5,.946)
box(nickel,0,-2.133,1.038,5.08,.526,.044)
for x in (-.92,-.412):
    turn(steel,x,-2.029,1.064,[(.181,0),(.203,.024),(.203,.292)],12)
    turn(nickel,x,-2.029,1.35,[(.218,0),(.218,.022),(.086,.07)])
    rod(iron,(x,-2.029,1.414),(x,-2.029,1.46),.039,8)
    for s in (-1,1): box(iron,x+s*.208,-2.016,1.31,.056,.109,.025)
h.finish('04 · The kitchen, menu rail, ladles and stockpots')

# A high-mounted CRT with a green-blue picture, tuner, speaker and twin aerial.
box(iron,1.895,-2.18,1.33,1.25,.54,.059)
box(black,1.834,-2.112,1.68,1.062,.511,.656,.06)
box(steel,1.862,-1.847,1.68,.985,.04,.605)
box(gasket,1.962,-1.827,1.68,.77,.046,.568)
box(mint,1.962,-1.802,1.68,.719,.049,.51,.021)
card(celadon,1.962,-1.775,1.58,.686,.238)
for i in range(5):
    card(blue,1.923,-1.772,1.72+i*.029,.541-i*.079,.026)
for j in range(2):
    rod(iron,(1.466,-1.837,1.895-j*.142),(1.466,-1.755,1.895-j*.142),.061,10)
for j in range(8):
    card(black,1.466,-1.815,1.615-j*.021,.134,.011)
for s in (-1,1):
    rod(iron,(1.864,-2.094,1.959),(1.864+.33*s,-2.142,2.417),.008,5)
for x in (.257,.62,.992,-2.161):
    for i in range(4):
        turn(bowl,x,-2,1.06+.052*i,[(.066,0),(.124,.083)],9)
        turn(blue,x,-2,1.129+.052*i,[(.124,0),(.124,.009)],9)
h.finish('05 · Television and the crockery stacks')

# Laminated vermilion counter with tubular footrest and upholstered stools.
box(iron,.292,-1.445,.501,3.91,.47,.86)
for i in range(22):
    box(cedar if i%2 else pine,-1.586+.178*i,-1.192,.511,.17,.056,.759)
box(lacquer,.291,-1.394,.951,4.11,.57,.103,.023)
box(wood,.291,-1.107,.928,4.056,.012,.015)
box(cedar,.291,-1.667,1.132,4.108,.073,.263)
box(wood,.291,-1.651,1.283,4.143,.204,.045)
for x in (-1.583,-.34,1.03,2.084):
    rod(steel,(x,-1.201,.261),(x,-1.036,.261),.022,7)
rod(nickel,(-1.631,-1.018,.261),(2.159,-1.018,.261),.027)
for i in range(4):
    x=-1.222+i*.74
    y=-.744+.037*(i%2)
    turn(iron,x,y,.071,[(.186,0),(.17,.027),(.076,.049)])
    turn(nickel,x,y,.114,[(.076,0),(.047,.059),(.047,.391),(.124,.438)])
    turn(steel,x,y,.55,[(.154,0),(.179,.029),(.179,.05)],12)
    turn(vinyl,x,y,.598,[(.177,0),(.192,.031),(.192,.061),(.161,.089)],12)
for x in (-1.373,-.124,1.281):
    turn(black,x,-1.525,1.006,[(.056,0),(.07,.177)],9)
    for j in range(10):
        u,v=rng.uniform(-.045,.045),rng.uniform(-.027,.027)
        rod(cream,(x+u,-1.525+v,1.142),(x+u*1.49,-1.525+v*1.57,1.299+rng.random()*.024),.006,4)
    turn(glass,x+.174,-1.476,1.006,[(.051,0),(.046,.068),(.018,.114)])
    turn(vinyl,x+.174,-1.476,1.119,[(.026,0),(.033,.019)])
    turn(bowl,x-.158,-1.441,1.003,[(.04,0),(.035,.085)])
    box(cream,x+.314,-1.537,1.073,.152,.101,.139)
    box(lacquer,x+.314,-1.537,1.133,.155,.109,.021)
h.finish('06 · Counter, vinyl stools and chopstick pots')

# A glowing shokuhin sampuru case. Three lit tiers carry resin portions.
box(black,1.811,-.371,1.104,1.141,.052,2.128)
box(lacquer,1.811,-.178,.345,1.128,.331,.532)
for i in range(16):
    box(cedar,1.328+i*.064,-.013,.353,.031,.042,.469)
for x in (1.269,2.353):
    box(sash,x,-.147,1.39,.041,.405,1.651)
    box(nickel,x,.051,1.39,.019,.022,1.652)
for z in (.639,1.115,1.591,2.067):
    box(steel,1.812,-.153,z,1.116,.395,.047)
    box(sash,1.812,.042,z,1.125,.039,.046)
    box(chalk,1.812,-.027,z-.05,1.025,.028,.046)
    if z>2: break
broth=soft(paint('Miso','a1572c',.24,.04,.42))
roast=soft(paint('Char siu','de9155',.29,.1,.32))
noodles=soft(paint('Egg noodles','edbf71',.4,.015,.36))
prawn=paint('Shrimp tail','d14521',.31,.08,.42)
topping=soft(paint('Tempura','daa538',.39,.02,.43))
soft(bowl)
soft(egg)
if CLOSE:
    from mathutils import Vector
    crumb=paint('Light batter','f0bd60',.56,.01,.32)
    crust=paint('Toasted batter','c77f25',.47,.02,.25)
    coral=paint('Shell ridges','ef7542',.35,.03,.35)
    carmine=paint('Shell edges','a93318',.38,.03,.27)
    soba=paint('Buckwheat','ad8c64',.42,.01,.32)
    scallion=paint('Cut onion','c1da7b',.52,.01,.31)
    oil=paint('Broth oil','df983c',.14,.06,.29)
    sweetcorn=paint('Sweetcorn','fada45',.33,.01,.38)
    seaweed=paint('Toasted laver','18271e',.51,.18,.12)
    crinkle=paint('Laver ridges','26382d',.44,.09,.16)
    shoots=paint('Tender shoots','456126',.46,.01,.25)


def wheel(x,y,z,sections,n,cap=True):
    """Join rings with a material per profile segment and no hidden disks."""
    prev=None
    for m,r,hgt in sections:
        row=h.ring([(x+r*cos(tau*k/n),y+r*sin(tau*k/n),z+hgt) for k in range(n)])
        if prev:
            h.bridge(m,prev,row)
        elif cap:
            h.face(m,row[::-1])
        prev=row
    if cap:
        # Tiny yolk and broth caps stay well conditioned after meshopt
        # compression when the triangles meet at the centre.
        centre=h.ring([(x,y,z+hgt)])[0]
        for k in range(n):
            h.face(m,[centre,prev[k-1],prev[k]])


def sample_bowl(x,y,z,rim,liquid):
    # A separate foot ring, two underglaze lines, a rolled white lip
    # and a meniscus catching the strip light just below the rim.
    wheel(x,y,z,[(bowl,.068,0),(bowl,.071,.003),(bowl,.071,.012),(bowl,.076,.016),
                 (bowl,.093,.031),(bowl,.115,.055),(bowl,.133,.083),(bowl,.148,.111),
                 (rim,.15,.115),(bowl,.155,.127),(rim,.157,.132),(bowl,.161,.14),
                 (bowl,.164,.146),(bowl,.164,.15),(bowl,.162,.153),(bowl,.158,.154),
                 (bowl,.154,.152),(bowl,.152,.148),(liquid,.148,.147),(liquid,.143,.146)],48)
    for k in range(13):
        a=1.93*k
        d=.124+.013*cos(k*4.8)
        u,v=x+d*cos(a),y+d*sin(a)
        radius=.0025+.0018*cos(k*.8)
        h.sheet(oil,[(u+radius*cos(tau*j/8),v+radius*sin(tau*j/8),z+.1464)
                     for j in range(8)],(0,0,1))


def ebi(x,y,z,side):
    """Two curved pieces of tempura in the top shelf's soba sample."""
    flakes=Random(198604+side)

    def axis(t):
        return Vector((x+side*(.029+.033*t+.008*sin(t*pi)),
                       y+.082-.195*t+.005*side,
                       z+.158+.104*t-.012*sin(t*pi)+.007*side*t))

    def shell(t,a):
        origin=axis(t)
        u,v=h.axes(axis(t-.01),axis(t+.01))
        r=.032+.004*sin(4*t)-.012*t**3
        # Round off both ends without pinching the middle of the crust.
        r*=1-.64*(max(0,1-t/.12)**2)-.35*(max(0,(t-.84)/.16)**2)
        r*=1+.063*sin(6*a-11*t)+.056*cos(9*a+19*t)+.034*sin(17*a-56*t+side)
        return origin+r*(u*cos(a)+v*sin(a))

    h.loft(topping,[[shell(j/34,tau*k/40) for k in range(40)] for j in range(35)])
    # Irregular bubbles of batter rooted in the skin. Each has a wide
    # foot and a narrow toasted crest with its own orientation.
    for i in range(256):
        t=flakes.uniform(.035,.98)
        a=i*2.4+.29*sin(7*i)
        p=shell(t,a)
        n=(p-axis(t)).normalized()
        u,v=h.axes(p,p+n)
        r=flakes.uniform(.0028,.0083)
        phi=flakes.random()*tau
        arcs=[phi+k*tau/7 for k in range(7)]
        offsets=[(u*cos(q)+v*.84*sin(q))*r*flakes.uniform(.79,1.24) for q in arcs]
        h.loft(flakes.choice([crumb,crumb,crust,topping,topping,topping]),[
            [p+n*(d*r)+off*w+u*(.59*d*r) for off in offsets]
            for d,w in ((-.68,.58),(.03,1),(.41,.71),(.62,.27))])
    # Two cupped shell fans and a smaller central blade. Each narrows
    # again at the very tip, with raised ribs along the outer edges.
    base=axis(.96)
    for wing in [-1,1,0]:
        length=.058 if wing else .048
        def fan(t,q):
            r=(.0045+.010*sin(pi*t*.81))*(1-.94*max(0,(t-.86)/.14)**2)
            if not wing:r*=.62
            # Stagger the roots inside the batter. Coincident starts
            # would put two identical end caps on the same plane.
            return base+Vector((wing*(.003+.021*t**1.12)+side*.006*t+r*sin(q),
                                -.022*t+.004*wing*side+.0037*cos(q)-.003*sin(q)**2,
                                length*t+.003*wing*side*t+.003*sin(pi*t)))
        # Reverse the ring so the front of the shell faces the window.
        h.loft(prawn if wing else carmine,[[fan(j/12,-tau*k/14) for k in range(14)] for j in range(13)])
        for q in (-.93,0,.93):
            h.tube(coral if q else carmine,[fan(.105+.083*j,q) for j in range(11)],.00085,7)


def garnish(x,y,z,i,j):
    if not j:
        # Waves in dried nori catch the light at the free edge. The lower
        # corners sit just under the broth and curl toward the meat.
        previous=None
        for k in range(9):
            t=k/8
            line=[]
            for s in range(15):
                q=s/14-.5
                twist=.006*sin(s*2.4+i)+.002*cos(s*.71+t*6)
                line.append((x+.01+.067*t+.087*q,
                             y-.085-.022*t+.025*q*q+twist,
                             z+.132+.126*t-.053*q+.003*sin(s*2.9+i)*t))
            current=h.ring(line)
            if previous:
                for s in range(14):
                    face=[previous[s],current[s],current[s+1],previous[s+1]]
                    h.face(crinkle if s%5==0 else seaweed,face)
            previous=current
        # Slender tapering stalks with split tips, laid across the noodles.
        for s in range(8):
            q=s/7-.5
            tone=(scallion,green,shoots)[s%3]
            previous=None
            for k in range(8):
                t=k/7
                base=x-.092+q*.052
                u=base+t*(.101+.029*cos(s*2.2+i))
                v=y-.081+.061*q+.008*sin(t*2.5+s)
                w=z+.142+.053*t+.021*sin(t*2.7)+.019*sin(s*3.7)*t
                width=.005*(1-.93*t*t)
                line=h.ring([(u,v-width,w+width),(u,v,w),(u,v+width,w+width*.56)])
                if previous:
                    for a in range(2):
                        h.face(tone,[previous[a],line[a],line[a+1],previous[a+1]])
                previous=line
    if not j and i==0:
        # Scalloped narutomaki with an inset pink spiral.
        u,v=x+.071,y-.048
        ring=[(.033+.002*cos(14*t),t) for t in [tau*k/42 for k in range(42)]]
        h.loft(cream,[[(u+d*cos(a),v+d*sin(a),z+q) for d,a in ring] for q in (.148,.16)])
        h.tube(pink,[(u+(.002+.0007*k)*cos(.36*k),v+(.002+.0007*k)*sin(.36*k),z+.161)
                     for k in range(36)],.0021,7)
    if not j and i==2:
        for k in range(12):
            a=2.4*k
            d=.009*(k**.5)
            u,v=x+.064+d*cos(a),y-.053+d*sin(a)
            turn(sweetcorn,u,v,z+.15,[(.006,0),(.008,.01),(.006,.015),(.003,.016)],9)
        box(cream,x+.011,y-.034,z+.165,.047,.038,.016,.004,4)


for i in range(3):
    for j in range(2):
        x,y,z=1.551+.503*j,-.144,.665+i*.476
        rim=lacquer if i==2 else blue
        if CLOSE:
            sample_bowl(x,y,z,rim,soup if i!=2 else broth)
            garnish(x,y,z,i,j)
        else:
            turn(bowl,x,y,z,[(.069,0),(.069,.013),(.079,.017),(.127,.072),(.161,.136)],20)
            for height,radius in ((.117,.154),(.13,.16)):
                turn(rim,x,y,z+height,[(radius,0),(radius+.002,.005)],20)
            turn(bowl,x,y,z+.136,[(.164,0),(.161,.01)],20)
            turn(soup if i!=2 else broth,x,y,z+.142,[(.151,0),(.151,.005)],18)
        for k in range(6):
            # A sheen of curved noodles with chopped scallions.
            a=k*1.03
            radius=.103-.015*(k%3)
            if CLOSE:
                a+=.71*i+.92*j
                shape=[]
                for b in range(17):
                    d=radius+.011*sin(b*.72+i+k)
                    # Dip the cut ends under the surface of the broth.
                    sink=.024*max(0,1-min(b,16-b)/3)**2
                    shape.append((x+d*cos(a+b*.156),y+d*sin(a+b*.156),z+.149+.007*sin(.58*b+a)-sink))
                h.tube(soba if i==2 and j else cream if j else noodles,shape,.006 if j else .004,8)
                # Chopped scallions have open centres and a pale cut edge.
                q=x+.065*cos(a),y+.057*sin(a),z+.146
                wheel(*q,[(green,.009,0),(green,.011,.014),(scallion,.008,.015),
                          (green,.007,.013),(green,.007,0)],14,False)
                continue
            shape=[(x+radius*cos(a+b*.39),y+radius*sin(a+b*.39),z+.15+.008*sin(1.7*b+a)) for b in range(6)]
            h.tube(cream if j else noodles,shape,.006 if j else .0045,5)
            q=x+.056*cos(a),y+.048*sin(a),z+.15
            turn(green,*q,[(.011,0),(.012,.013)],6)
            turn(black,q[0],q[1],q[2]+.013,[(.006,0),(.006,.0015)],5)
        if not j:
            for k in range(1 if i!=1 else 3):
                u=x+(k-1)*.081
                q=y+.068+.014*k
                turn(roast,u,q,z+.148+k*.014,[(.046,0),(.049,.016),(.042,.019)],10)
                samples=[b/3 for b in range(34)] if CLOSE else range(12)
                spiral=[(u+(.008+b*.0028)*cos(b*.84),q+(.008+b*.0028)*sin(b*.84),z+.168+k*.014) for b in samples]
                h.tube(cream,spiral,.004,8 if CLOSE else 5)
            if not CLOSE:
                h.bar(black,(x+.01,y-.09,z+.151),(x+.077,y-.104,z+.262),.017,.091)
                h.bar(green,(x-.11,y-.061,z+.15),(x+.01,y-.106,z+.226),.021,.052)
        if i==2 and j and CLOSE:
            ebi(x,y,z,-1)
            ebi(x,y,z,1)
        elif i==2 and j:
            for q in (-.054,.053):
                a=(x+q*.41,y+.072,z+.161)
                b=(x+q,y-.109,z+.249)
                rod(topping,a,b,.031,8)
                for k in range(5):
                    u=x+q*(.41+.11*k)
                    turn(topping,u,y+.068-k*.034,z+.155+.017*k,[(.027,0),(.036,.023),(.025,.046)],7)
                for s in [-1,1]:
                    h.bar(prawn,b,(x+q+.025*s,y-.134,z+.31),.029,.014)
        elif i==1 and j:
            box(amber,x,y,z+.164,.152,.107,.029,.023)
            for k in range(4):
                box(roast,x+.037*(k-1.5),y,z+.181,.011,.088,.004)
        elif i!=1:
            u=x if j else x+.068
            if CLOSE:
                wheel(u,y+.048,z+.15,[(cream,.035,0),(cream,.044,.01),(cream,.048,.018),
                    (cream,.047,.023),(cream,.043,.026),(cream,.028,.026),(egg,.026,.029),
                    (egg,.021,.037),(egg,.014,.041),(egg,.006,.043)],30)
            else:
                turn(cream,u,y+.048,z+.15,[(.035,0),(.048,.019),(.043,.026)],13)
                turn(egg,u,y+.048,z+.176,[(.026,0),(.021,.011),(.008,.017)],11)
        box(cream,x,.052,z-.032,.239,.02,.081)
        imprint(h,51+2*i+j,x,.064,z-.032,.235,.079)
for x in (-1.29,-.08,1.127):
    rod(iron,(x,-1.176,2.56),(x,-1.176,2.238),.008,6)
    turn(lacquer,x,-1.176,2.06,[(.167,0),(.151,.049),(.059,.127),(.048,.178)],11)
    turn(chalk,x,-1.176,2.004,[(.051,0),(.108,.038),(.149,.056)],11)
h.finish('07 · Illuminated sample bowls and pendants')

# Cases of brown returnable bottles in the alcove beside the entrance.
for z in (.19,.582,.974):
    box(cedar,-2.404,-1.205,z,.364,1.37,.056)
for y in (-1.866,-.534):
    box(black,-2.407,y,.644,.384,.04,1.152)
for j in range(2):
    for i in range(7):
        z=.22+j*.392
        y=-1.753+i*.18
        x=-2.315+(rng.random()-.5)*.048
        turn(glass,x,y,z,[(.063,0),(.063,.203),(.025,.237),(.021,.325)],7)
        turn(cream,x,y,z+.076,[(.065,0),(.065,.093)],7)
        turn(lacquer if j else blue,x,y,z+.286,[(.026,0),(.026,.038)],7)
for j in range(2):
    rod(nickel,(-2.224,-1.862,.345+j*.392),(-2.224,-.54,.345+j*.392),.012)
h.finish('08 · Alcove of returnable bottles')
