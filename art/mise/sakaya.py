"""酒屋 · family rice wine merchant on a traditional shopping street, Shōwa 61."""
from math import sin, cos, pi, tau
from pathlib import Path
import runpy

Store=runpy.run_path(str(Path(__file__).with_name('merchant.py')))['Store']
h=Store('Sakaya')
h.furnish('酒屋')
h.shop()
b,r,p,rng=h.box,h.rod,h.paint,h.random
navy=p('Indigo cotton','132947',.87,.01,.16)
blue=p('Bleached fold','233b5a',.84,.01,.15)
slip=p('Linen selvage','dfd7b9',.75,.01,.23)
cream=p('Washi','ffefca',.72,.02,.24)
scarlet=p('Vermilion','cd2518',.43,.04,.33)
gold=p('Gold foil','efb146',.24,.43,.39)
yellow=p('Bottle case yellow','df990d',.42,.07,.24)
black=p('Lampblack ink','221b18',.64,.01)
straw=p('Rice straw','ba8046',.75,.02,.18)
reed=p('Reed','966133',.75,.02,.16)
rope=p('Pale rice cord','ddb469',.79,.01,.22)
brown=p('Amber glass','77351a',.18,.28,.23)
green=p('Pine glass','084a33',.21,.21,.31)
cedar=p('Olive glass','505718',.23,.17,.21)
dark=p('Dark brown glass','3a1913',.17,.24,.19)
highlight=p('Reflected skylights','def0dc',.19,.28,.48)
glass=(green,brown,dark,cedar)
frost=p('Enamelled steel','d0d4bc',.39,.22,.21)
tube=p('Label light','fff3d5',.25,.08,.96)
aqua=p('Pale jade','8ab69f',.38,.08,.31)
# The separately baked close-up edition supplies its own printed stock.
stock=globals().get('stock')
if stock: stock.prepare(h)


def panel(m,x,y,z,a,d):
    h.sheet(m,[(x+i*.5*a,y,z+j*.5*d) for i,j in [(1,-1),(-1,-1),(-1,1),(1,1)]],(0,1,0))


def disk(m,x,y,z,a,n=9):
    h.sheet(m,[(x+a*cos(tau*i/n),y,z+a*sin(tau*i/n)) for i in range(n)],(0,1,0))


def pen(m,x,y,z,t,pts):
    for (u,v),(a,d) in zip(pts,pts[1:]):
        dx,dz=a-u,d-v
        k=t*.5/(dx*dx+dz*dz)**.5
        h.sheet(m,[(x+i-s*dz*k,y,z+j+s*dx*k)
                   for i,j,s in ((u,v,1),(a,d,1),(a,d,-1),(u,v,-1))],(0,1,0))


def glyph(m,x,y,z,k,char):
    paths={
      '酒':'1,.8 2.7,2/.6,3.7 2.4,4.8/.8,9.5 2.7,6/3.3,.9 10,.9/3.8,10 3.8,3.1 9.6,3.1 9.6,10/5.7,1 5.7,4.1 5.4,5.4 4.5,6.3/7.6,1 7.6,5.4 9.5,5.4/4,7.4 9.3,7.4/4,9.6 9.4,9.6',
      '春':'1.1,1.4 9,1.4/1.5,2.9 8.5,2.9/.4,4.4 9.6,4.4/4.8,.1 4.1,3.7 2.8,5.7 .3,7.4/6.3,4.5 7.6,6.1 9.7,7.3/2.9,10 2.9,6.2 7.1,6.2 7.1,10/3,8 7,8/3,9.9 7,9.9',
      '生':'3,.5 2.2,2.9 .5,4.7/5.5,0 5.5,9.5/2.3,2.7 9.4,2.7/1.5,6 8.9,6/.3,9.6 9.8,9.6',
      'ビ':'2,.7 2,7.7 3.2,9 9,9/2,4.8 5.6,4 8.7,2.8/6.7,.2 7.9,1.8/8.6,0 9.8,1.6',
      'ー':'.5,5 9.7,5',
      'ル':'3,.8 3,5 2,7.9 .5,9/6,0 6,9.2 8,7.6 10,4.8'
    }
    for i,s in enumerate(paths[char].split('/')):
        pts=[tuple(map(float,point.split(','))) for point in s.split()]
        pen(m,x,y+.00018*i,z,k*(.09 if char in '酒春' else .12),
            [((.5-u*.1)*k,(.5-v*.1)*k) for u,v in pts])


def bottle(x,y,z,k,j,near=True):
    """Five body sections, a corked neck, a foil cap and folded brewery paper."""
    if stock: return stock.bottle(x,y,z,k,j,near)
    m=glass[j%4]
    label=(cream,slip,aqua,scarlet,navy)[j%5]
    ink=black if j%5<3 else cream
    foil=(gold,scarlet,h.bright)[j%3]
    # Front polygon square to the street. Printed slips sit just outside it.
    profiles=[(m,.056,0),(m,.057,.235),(m,.046,.278),(m,.022,.303),
              (m,.022,.376),(foil,.024,.379),(foil,.024,.405)]
    if not near: profiles.pop(2)
    h.turned(x,y,z,[(c,a*k,d*k) for c,a,d in profiles],8 if near else 6)
    fy=y+(.058 if near else .052)*k
    panel(label,x,fy,z+.129*k,.086*k,.15*k)
    panel(ink,x+.008*k,fy+.001,z+.132*k,.013*k,.104*k)
    panel(ink,x-.011*k,fy+.001,z+.158*k,.009*k,.055*k)
    panel(scarlet if j%5!=3 else gold,x-.023*k,fy+.001,z+.085*k,.017*k,.02*k)
    if near:
        panel(foil,x,fy+.001,z+.19*k,.082*k,.009*k)
        panel(cream,x,y+.023*k,z+.349*k,.037*k,.033*k)
        panel(highlight,x+.026*k,y+.047*k,z+.222*k,.006*k,.032*k)


# A cold case behind the branded empties. Copper handles on the glazed doors.
x=-1.702
b(h.iron,x,-1.339,1.117,1.635,.264,2.15)
b(aqua,x,-1.199,1.023,1.609,.017,1.764)
b(frost,x,-.942,.225,1.641,.745,.365,.019)
b(h.black,x,-.564,.221,1.479,.021,.227)
for j in range(7):
    b(h.iron,x,-.549,.13+.031*j,1.44,.012,.014)
for u in (-.782,.782):
    b(frost,x+u,-.935,1.188,.076,.628,1.595)
    r(h.lamp,(x+u*.932,-.801,.451),(x+u*.932,-.801,1.863),.017,6)
for i in range(4):
    z=.427+i*.366
    b(frost,x,-.931,z,1.521,.562,.041)
    b(h.bright,x,-.641,z+.01,1.517,.022,.016)
    for k in range(10):
        bottle(x+(k-4.5)*.139,-.772,z+.021,.76,i*2+k//3,False)
for u in (-.752,-.022,.022,.752):
    b(h.bright,x+u,-.626,1.16,.033,.052,1.526)
for s in (-1,1):
    h.tube(black,[(x+s*.039,-.603,1.041),(x+s*.039,-.541,1.041),
                 (x+s*.039,-.541,1.305),(x+s*.039,-.603,1.305)],.012,5)
b(frost,x,-.919,2.046,1.648,.666,.321,.018)
b(scarlet,x,-.584,2.052,1.592,.026,.241)
for i,char in enumerate('生ビール'):
    glyph(tube,x+.347-i*.232,-.569,2.052,.174,char)
for s in (-1,1):
    for j in range(4):
        panel(gold,x+s*.607,-.568,1.988+j*.037,.148,.018)
h.finish('02 • Cold beer, compressor grille and copper handles')

# Two bolted steel crate stacks. Six-packs are visible from the road.
def delivery(cx,cy,z,m,full=False):
    b(m,cx,cy,z+.037,.687,.411,.074,.014)
    if full:
        for i in range(5):
            for j in range(2):
                bottle(cx+(i-2)*.123,cy+.139*j-.07,z+.072,.946,1+j,False)
    else:
        b(h.black,cx,cy,z+.172,.611,.357,.192)
    for s in (-1,1):
        for k in range(2):
            b(m,cx,cy+s*.192,z+.157*k+.126,.668,.031,.056)
            b(m,cx+s*.323,cy,z+.157*k+.126,.032,.402,.056)
        for i in range(6):
            b(m,cx+(i-2.5)*.126,cy+s*.193,z+.16,.024,.032,.24)
        for i in range(3):
            b(m,cx+s*.324,cy+.144*(i-1),z+.16,.033,.022,.23)
    if stock: return stock.case(cx,cy,z,m)
    panel(m,cx,cy+.211,z+.174,.24,.096)
    disk(cream,cx,cy+.212,z+.174,.043,11)
    disk(scarlet,cx,cy+.213,z+.174,.032,11)
    for u in (-.076,.076):panel(cream,cx+u,cy+.212,z+.174,.048,.024)


for i,x in enumerate((-2.099,-1.305)):
    for j in range(2+i):
        delivery(x,-.23,.04+.312*j,(scarlet,yellow)[(i+j)%2],j==1+i)
h.price(-1.151,-.042,1.058,'260',.85)
h.finish('03 • Bottle returns and yellow delivery crates')

# Cypress sake barrels wrapped in split rice straw. Use raised rope hoops,
# tied cords, brush lettering and individually printed roundel designs.
def cask(x,y,z,j):
    if stock: return stock.cask(x,y,z,j)
    profile=[(reed,.284,0),(reed,.305,.039),(straw,.338,.144),
             (straw,.348,.394),(straw,.311,.556),(reed,.286,.593)]
    h.turned(x,y,z,profile,18)
    for a,k in ((.069,.324),(.111,.337),(.481,.339),(.524,.328)):
        h.turned(x,y,z,[(reed,k-.005,a-.017),(rope,k+.005,a-.008),
                        (rope,k+.005,a+.008),(reed,k-.004,a+.017)],16)
    for i in range(12):
        t=tau*(i+.5)/12
        if .16*tau<t<.34*tau: continue
        pts=[(x+q*cos(t),y+q*sin(t),z+v) for q,v in ((.315,.01),(.35,.126),(.356,.452),(.301,.585))]
        h.tube(rope,pts,.011,4)
    # Sewn paper front wrapped around the stave profile.
    for i in range(8):
        a=1.42*(i/8-.5)
        c=1.42*((i+1)/8-.5)
        h.sheet(cream,[(x+sin(t)*.354,y+cos(t)*.354,z+d)
                       for t,d in ((a,.136),(c,.136),(c,.458),(a,.458))],(0,1,0))
    yy=y+.358
    disk((scarlet,navy,black)[j],x,yy,z+.296,.145,18)
    disk(cream,x,yy+.001,z+.296,.13,18)
    if j==0:
        glyph(black,x,yy+.002,z+.296,.194,'春')
    elif j==1:
        # Sun, silhouetted peak and a snow line.
        disk(scarlet,x-.055,yy+.002,z+.349,.042,14)
        h.sheet(navy,[(x+u,yy+.003,z+d) for u,d in
                      ((-.107,.238),(.002,.36),(.033,.36),(.108,.238))],(0,1,0))
        h.sheet(cream,[(x+u,yy+.004,z+d) for u,d in
                      ((-.046,.301),(.002,.36),(.033,.36),(.069,.298),(.028,.318),(.004,.31),(-.013,.321))],(0,1,0))
        panel(navy,x,yy+.004,z+.219,.148,.011)
    else:
        disk(scarlet,x,yy+.002,z+.296,.11,16)
        glyph(cream,x,yy+.003,z+.296,.154,'酒')
    for s in (-1,1):
        for i in range(3):
            panel(scarlet,x+s*.163,y+.325,z+.27+i*.029,.028,.014)


b(h.wood,1.64,-.535,.177,1.72,.932,.271)
for i in range(10):
    b(rng.choice(h.meranti),.888+i*.168,-.053,.172,.162,.032,.244)
for v in (.066,.277):
    b(h.iron,1.64,-.033,v,1.67,.017,.033)
for k in range(2):
    cask(1.25+.756*k,-.46,.313,k)
b(h.brown,1.631,-.46,.926,1.386,.642,.044)
cask(1.627,-.46,.948,2)
h.price(1.011,-.103,.432,'1650',.853)
h.finish('04 • Straw-wrapped sake casks')

# Bottle gallery on the rear wall. Actual liquor bottles on the front rail
# and boxed gifts with paper seals on the shelves behind.
for x in (-2.503,-.856,.846,1.682,2.516):
    b(h.wood,x,-2.119,1.078,.084,.479,2.078)
for i in range(5):
    z=.204+i*.438
    b(h.wood,0,-2.141,z,5.08,.432,.061)
    b(h.brown,0,-1.912,z+.012,5.012,.025,.029)
    if stock:
        stock.shelf(i,z+.0305)
        continue
    for j in range(24):
        x=(j-11.5)*.203
        k=.305+.059*rng.random()
        m=(h.ink,navy,h.tag,straw,green)[(i+j//3)%5]
        b(m,x,-2.117,z+.032+k*.5,.177,.274,k)
        panel(cream if m!=h.tag else navy,x,-1.979,z+.05+k*.5,.066,k*.82)
        panel(black if m!=h.tag else gold,x,-1.978,z+.068+k*.5,.017,k*.522)
        panel(scarlet,x-.012,-1.976,z+.116,.023,.021)
for x in (.706,2.502):
    b(h.wood,x,-1.426,1.04,.071,.427,1.991)
for j in range(4):
    z=.44+.452*j
    b(h.wood,1.61,-1.429,z,1.78,.412,.06)
    b(h.brown,1.61,-1.207,z,1.803,.041,.031)
    for k in range(9):
        bottle(.856+.187*k,-1.354,z+.03,.973,j*3+k//3,True)
    r(h.bright,(.7,-1.197,z+.086),(2.507,-1.197,z+.086),.009,5)
b(h.wood,-.069,-1.624,.468,1.324,.428,.859)
b(straw,-.069,-1.625,.915,1.359,.456,.052)
for k in range(4):b(rng.choice(h.meranti),-.536+.309*k,-1.399,.462,.306,.018,.782)
b(frost,-.345,-1.675,1.08,.393,.314,.278,.022)
b(black,-.345,-1.514,1.148,.264,.012,.063)
for i in range(5):panel(highlight,-.258-.044*i,-1.504,1.151,.015,.033)
for k in range(3):
    bottle(.051+.17*k,-1.632,.941,1.104,4+k)
if stock: stock.counter()
h.finish('05 • Cedar bottle gallery, gift boxes and counter')

# Indigo noren on a bamboo pole, offset fabric leaves and stitched hems.
r(h.brown,(-1.132,-.106,2.329),(1.132,-.106,2.329),.024)
for u in (-1.077,1.077):
    b(h.iron,u,-.109,2.384,.044,.053,.143)
for i in range(3):
    x=.56*(i-1)
    z=1.719+(.02,-.018,.007)[i]
    y=-.095+(.021,0,.011)[i]
    if stock:
        stock.curtain(i,x,y,z)
        continue
    b(navy,x,y,(z+2.273)*.5,.542,.019,2.273-z)
    for s in (-1,1):
        b(blue,x+s*.251,y+.005,(z+2.273)*.5,.042,.031,2.273-z)
        b(navy,x+s*.189,y-.009,2.304,.057,.072,.119,.011)
        b(slip,x+s*.251,y+.023,(z+2.265)*.5,.006,.004,2.242-z)
    for t in (.027,.042):
        panel(slip,x,y+.022,z+t,.495,.006)
    if i==1:
        glyph(cream,x,y+.012,1.992,.396,'酒')
    else:
        disk(cream,x,y+.013,2.019,.166,22)
        disk(navy,x,y+.014,2.019,.149,22)
        # White plum blossom flanking the merchant's mark.
        for n in range(5):
            t=tau*n/5+pi*.5
            disk(cream,x+.078*cos(t),y+.015+n*.0003,2.019+.078*sin(t),.05,10)
        disk(cream,x,y+.017,2.019,.039)
        disk(navy,x,y+.018,2.019,.024)
h.finish('06 • Plum-blossom noren')
