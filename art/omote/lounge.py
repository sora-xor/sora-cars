"""ラウンジ • A small hotel gallery lounge with lacquer, mohair and brass fittings."""
from pathlib import Path
from math import cos, sin, pi, tau
import runpy

u = runpy.run_path(str(Path(__file__).with_name('vestibule.py')))
h = u['fittings']('ラウンジ', 611204)
b, r, p = h.box, h.rod, h.paint
pick, rand = h.rng.choice, h.rng.uniform


def front(*args): u['face'](h,*args)


def turn(*args): u['turn'](h,*args)


walnut=p('Walnut veneer','562717',.3,.07,.081)
veneer=p('Walnut edging','824024',.28,.13,.18)
ebony=p('Dark lacquer','241818',.19,.22,.071)
amber=p('Aged brass','ae7737',.22,.64,.23)
gold=p('Gold leaf','f6c96c',.26,.5,.37)
velour=p('Burgundy mohair velvet','7b2330',.8,.015,.23)
welt=p('Claret velvet welt','b65c48',.76,.01,.21)
damask=p('Petrol blue woven damask','19565c',.73,.008,.21)
piping=p('Silk piping','4d8c86',.59,.01,.26)
opal=p('Opaline glass','ffdb94',.31,.05,2.46)
saffron=p('Pleated amber silk','ffb862',.58,.04,1.17)
parchment=p('Silk mat','ecd1a7',.63,.01,.32)
marble=p('Rosso marble','5c3436',.21,.18,.12)
stone=p('Sienna marble','cdb198',.24,.15,.11)
carpet=p('Blue wool carpet','213242',.91,.01,.16)
stripe=p('Ocher wool braid','d59f5b',.83,.01,.19)
leaf=p('Nandina leaf','536b33',.45,.03,.19)
celadon=p('Celadon glaze','447776',.19,.18,.2)
china=p('Ivory porcelain','f8e6c1',.2,.09,.35)
rose=p('Camellia','b83538',.62,.02,.31)
air=p('Skylight enamel','62bfb6',.22,.21,.78)
u['shell'](h,h.wood,marble,True)
u['doorway'](h,1.721,1.272)

# Dark polished stone apron and an inset band of backlit brass lettering.
for x in (1.005,-2.374):
    b(h.bronze,x,-.086,1.451,.091,.124,2.757)
    b(gold,x,-.011,1.427,.027,.041,2.727)
b(ebony,-.68,-.092,.156,3.301,.168,.194)
for i in range(7):
    b(marble,-2.075+i*.465,-.014,.167,.456,.032,.162)
for z in (.085,.262):b(amber,-.68,.002,z,3.271,.015,.012)
b(stone,-.68,-.112,.285,3.31,.241,.03,.012)
b(ebony,-.68,-.08,2.597,3.301,.116,.363)
for z in (2.436,2.757): b(amber,-.68,-.013,z,3.262,.033,.014)
for i in range(6):
    for side in (-1,1):
        x=-.68+side*(.768+i*.149)
        b(walnut,x,-.013,2.596,.134,.041,.28)
        b(amber,x+.057,-.001,2.59,.008,.031,.273)
u['letters'].update({
    'ラ':'1.8 1.3 8.3 1.3/.7 4 9.2 4 8.3 6.4 6.5 8.3 3.8 9.5',
    'ウ':'5 0 5 2.3/1.1 5.4 1.1 2.5 9 2.5 8.4 5.5 7 7.7 4.1 9.4',
    'ン':'1.1 1.9 3.9 4/1 9 4.9 7.7 7.1 5.8 9.4 2.7',
    'ジ':'2 1.4 4.7 2.9/.6 4.2 3.4 5.5/1.5 9.4 5.2 8.1 7.8 5.6 9.5 3.1/7.3 .7 8.4 2.3/8.8 .2 9.9 1.8',
})
u['legend'](h,'ラウンジ',opal,-.68,-.011,2.606,.224)
for x in (-1.285,-.075):
    u['disk'](h,amber,x,-.012,2.596,.044)
    u['disk'](h,opal,x,-.009,2.596,.023,12)
for x in (-1.76,0,1.76):
    for y in (-.49,-1.914): u['light'](h,x,y)
h.finish('03 • Stonework, lounge name and recessed lights')

# Two silk-mounted photographs sit at y = -2.302. The stepped gilt moulding
# and inner reveal throw a narrow shadow across the mat without hiding the art.
for x in (.085,-1.445):
    z=1.896
    b(ebony,x,-2.37,z,1.461,.091,1.461)
    b(parchment,x,-2.321,z,1.364,.031,1.364)
    for half,w,m,y,d in ((.704,.047,walnut,-2.319,.085),(.722,.011,amber,-2.274,.013),
                         (.683,.015,gold,-2.279,.019),(.598,.007,amber,-2.302,.009)):
        for side in (-1,1):
            b(m,x+side*half,y,z,w,d,2*half+w)
            b(m,x,y,z+side*half,2*half-w,d,w)
    b(amber,x,-2.383,1.087,.239,.056,.079,.009)
    front(ebony,x,-2.351,1.087,.22,.06)
    for i in range(2):
        front(h.silk,x,-2.348,1.102-i*.023,.146-i*.041,.009)
    # A small brass picture light and projecting bent arm above each mount.
    b(amber,x,-2.353,2.762,.126,.137,.103,.011)
    h.tube(h.metal,[(x,-2.33,2.778),(x,-2.264,2.806),(x,-2.122,2.806),
                    (x,-2.08,2.779),(x,-2.08,2.739)],.013,7)
    r(amber,(x-.366,-2.08,2.73),(x+.366,-2.08,2.73),.049,12)
    r(opal,(x-.318,-2.071,2.699),(x+.318,-2.071,2.699),.028,9)
for z in (.172,.951,2.937):
    b(walnut,-.68,-2.309,z,3.571,.148,.064)
    b(amber,-.68,-2.229,z+.016,3.561,.016,.012)
for i in range(30):
    x=-2.374+i*.1165
    b(pick(h.wood),x,-2.345,.554,.111,.116,.699)
for side in (-1,1):
    x=-.68+side*1.677
    for dx in (-.082,0,.082):
        b(veneer,x+dx,-2.336,1.94,.047,.151,1.908)
        b(amber,x+dx+.014,-2.256,1.943,.009,.016,1.883)
h.finish('04 • Framed prints, gilt liners and gallery lights')


def rug(x,y):
    # A dark field, inset border and repeating stepped lozenges.
    b(carpet,x,y,.054,3.267,1.889,.014,.053,2)
    for side in (-1,1):
        for i,width in enumerate((.012,.019,.008)):
            a,d=1.588-i*.042,.9-i*.042
            b(stripe,x+side*a,y,.062,width,d*2,.002)
            b(stripe,x,y+side*d,.062,a*2,width,.002)
        for i in range(14):
            a=x+(i-6.5)*.202
            c=y+side*.718
            for z,m,w in ((.062,stripe,.074),(.064,velour,.048)):
                h.sheet(m,[(a+dx*w,c+dy*w,z) for dx,dy in
                        ((1,0),(0,1),(-1,0),(0,-1))],(0,0,1))


rug(-.68,-1.245)
b(velour,1.734,-.826,.06,1.291,1.196,.023,.035)
for side in (-1,1):
    for dx in (.551,.582):
        b(stripe,1.734+side*dx,-.826,.073,.012,1.113,.002)
h.finish('05 • Woven rug and threshold runner')


def seat(x,y,theta,count,material,seam):
    # Local +Y faces the table. Seat and back share a rounded section,
    # with a gently crowned cushion, a rolled front welt and raked backs.
    def pt(a,d,z):
        return (x+a*cos(theta)-d*sin(theta),y+d*cos(theta)+a*sin(theta),z)

    def ring(width,depth,radius,z,a=0,d=0):
        return [pt(i,j,z) for i,j in h.rect(a,d,width,depth,radius,2)]

    size=.567*count
    half=size*.5
    for i in (-1,1):
        for j in (-1,1):
            foot=pt(i*(half+.016),j*.249,.061)
            r(amber,foot,pt(i*(half+.016),j*.249,.094),.032,7)
            r(walnut,pt(i*(half+.016),j*.249,.094),pt(i*half,j*.212,.225),.039,7)
    h.loft(walnut,[ring(size+.186,.639,.045,.176),ring(size+.212,.666,.05,.241)])
    h.loft(material,[ring(size+.202,.652,.042,.24),ring(size+.23,.695,.068,.301),
                     ring(size+.222,.674,.054,.368)])
    for i in range(count):
        a=(i-(count-1)*.5)*.567
        h.loft(material,[ring(w,d,rad,z,a,dy) for w,d,rad,z,dy in (
            (.522,.485,.069,.346,.086),(.564,.533,.078,.383,.089),(.561,.531,.078,.46,.091),
            (.524,.489,.09,.495,.085),(.365,.349,.104,.508,.078))])
        h.tube(seam,ring(.562,.534,.078,.46,a,.091),.005,5,loop=True)
        h.loft(material,[ring(w,d,rad,z,a,dy) for w,d,rad,z,dy in (
            (.546,.223,.056,.354,-.223),(.563,.251,.07,.55,-.23),(.56,.215,.061,.817,-.275),
            (.535,.185,.053,.88,-.277),(.432,.129,.044,.901,-.277))])
        for dx in (-.133,.133):
            r(seam,pt(a+dx,-.181,.693),pt(a+dx,-.124,.693),.016,8)
        h.tube(seam,ring(.544,.191,.055,.872,a,-.277),.006,5,loop=True)
    for side in (-1,1):
        a=side*(half+.062)
        h.loft(material,[ring(w,d,rad,z,a,dy) for w,d,rad,z,dy in (
            (.12,.607,.054,.293,0),(.143,.671,.057,.431,-.008),
            (.161,.692,.071,.617,-.014),(.134,.662,.062,.669,-.016),
            (.082,.567,.032,.689,-.017))])
        h.tube(seam,ring(.161,.692,.071,.617,a,-.014),.005,5,loop=True)
        h.bar(veneer,pt(a,-.301,.334),pt(a,.313,.334),.154,.051)


seat(-.68,-1.813,0,3,velour,welt)
for side in (-1,1):
    seat(-.68+side*1.127,-.774,side*1.887,1,damask,piping)
h.finish('06 • Three-seat mohair settee and two club chairs')


def floor_lamp(x,y):
    turn(x,y,.047,[(ebony,.179,0),(walnut,.204,.047),(gold,.191,.064),
                   (amber,.138,.071),(walnut,.052,.147),(gold,.038,.16)],14)
    r(amber,(x,y,.188),(x,y,1.329),.019,9)
    turn(x,y,1.083,[(gold,.035,0),(celadon,.065,.052),(celadon,.086,.13),
                    (celadon,.073,.165),(amber,.059,.176),(amber,.026,.21)],13)
    # Give every second vertical fold a slightly brighter silk face.
    def point(k,level):
        a=k*tau/40
        radius=(.147 if level else .219)+.013*(k%2)
        return (x+cos(a)*radius,y+sin(a)*radius,1.21+.294*level)
    for k in range(40):
        h.sheet(saffron if k%2 else opal,[point(k,0),point(k+1,0),point(k+1,1),point(k,1)],
                (cos(k*tau/40),sin(k*tau/40),.2))
    for z,rad in ((1.212,.232),(1.507,.16)):
        r(amber,(x,y,z-.006),(x,y,z+.006),rad,20)
    r(gold,(x,y,1.506),(x,y,1.535),.019,8)
    r(amber,(x+.116,y,1.127),(x+.116,y,1.213),.003,5)
    r(gold,(x+.116,y,1.11),(x+.116,y,1.136),.007,6)


for x in (-2.046,.686):floor_lamp(x,-1.787)
h.finish('07 • Matched pair of pleated silk reading lamps')


# Oval stone top on a pair of turned walnut pedestals. The teacups have
# individual handles, gilded rims, saucers and dark coffee surfaces.
for x in (-1.017,-.343):
    turn(x,-.934,.062,[(walnut,.141,0),(amber,.156,.03),(walnut,.121,.055),
         (veneer,.066,.136),(walnut,.071,.359),(amber,.141,.39),(ebony,.153,.403)],10)
for m,z,t,w,d in ((ebony,.473,.031,1.082,.532),(amber,.492,.011,1.117,.564),
                  (stone,.515,.036,1.134,.583)):
    b(m,-.68,-.934,z,w,d,t,.245,5)
for x,y,side in ((-.34,-.94,1),(-.989,-1.016,-1)):
    turn(x,y,.533,[(china,.066,0),(china,.088,.01),(gold,.089,.014),
                   (china,.081,.017),(china,.039,.009),(china,.031,.021),
                   (china,.045,.081),(gold,.045,.086),(china,.04,.086),(ebony,.039,.077)],12)
    h.tube(china,[(x+side*a,y,.533+z) for a,z in
           ((.037,.073),(.058,.077),(.068,.063),(.061,.042),(.034,.033))],.005,6)
for i,m in enumerate((velour,damask)):
    b(m,-.681+.031*i,-.852,.544+.021*i,.199,.274,.021,.007)
    front(parchment,-.681+.031*i,-.713,.544+.021*i,.184,.012)
h.finish('08 • Marble table, periodicals and coffee for two')


# A bronze host stand and a fanned screen by the door. A small call bell
# and a wedge telephone face the entrance, beneath the brass counter rail.
x=1.787
b(ebony,x,-2.221,1.702,1.427,.361,3.269)
for i in range(19):
    a=x+(i-9)*.073
    b(walnut,a,-2.024,1.801,.057,.072,2.918)
    b(amber,a-.018,-1.986,1.808,.009,.009,2.893)
for dz in (-.4,.4):
    b(amber,x,-1.97,2.139+dz,1.366,.034,.041)
b(ebony,x,-1.947,2.139,1.089,.041,.373)
u['legend'](h,'受付',gold,x,-1.921,2.139,.177)
for side in (-1,1):
    b(amber,x+.358*side,-1.923,2.139,.183,.021,.011)
b(ebony,x,-1.885,.502,1.269,.531,.901,.037)
for i in range(6):
    b(pick(h.wood),x+(i-2.5)*.199,-1.618,.51,.189,.091,.758,.012)
for z in (.094,.846,.941):
    b(amber,x,-1.877,z,1.284,.592,.022,.024)
b(stone,x,-1.874,.985,1.349,.652,.067,.037,2)
turn(x,-1.685,1.02,[(walnut,.076,0),(ebony,.078,.017),(amber,.065,.029),
     (amber,.058,.069),(gold,.036,.083),(h.metal,.006,.092),(gold,.013,.108)],12)
b(damask,2.164,-1.769,1.064,.236,.211,.091,.021)
b(celadon,2.164,-1.85,1.118,.281,.067,.057,.023)
for side in (-1,1):
    b(damask,2.164+.11*side,-1.847,1.113,.081,.084,.083,.031,2)
for i in range(3):
    for j in range(4):b(parchment,2.126+i*.038,-1.783+j*.029,1.111,.028,.021,.013)
h.tube(ebony,[(2.283,-1.807,1.112),(2.36,-1.784,1.076),(2.339,-1.72,1.026),
              (2.288,-1.712,1.038)],.006,5)
h.finish('09 • Reception desk, bronze screen and telephone')


# An asymmetrical arrangement of flowering camellia above the marble desk.
x,y=1.353,-1.797
turn(x,y,1.02,[(celadon,.075,0),(celadon,.106,.053),(air,.109,.062),
     (celadon,.112,.116),(celadon,.092,.162),(celadon,.052,.197),(amber,.051,.217),
     (celadon,.057,.224),(ebony,.046,.219)],15)
for j in range(5):
    theta=j*2.4
    top=1.426+rand(.01,.207)
    def branch(t):
        return (x+cos(theta)*.201*t*t,y+sin(theta)*.167*t*t,1.233+t*(top-1.233))
    h.tube(veneer,[branch(i*.25) for i in range(5)],.005,5)
    for k in range(7):
        a=k*2.4+j
        cx,cy,cz=branch(.15+.117*k)
        def blade(s,d,dz):
            return (cx+cos(a)*s-sin(a)*d,cy+sin(a)*s+cos(a)*d,cz+dz)
        for side in (-1,1):
            h.sheet(leaf,[(cx,cy,cz),blade(.039,.021*side,.021),blade(.084,0,.033),
                          blade(.045,0,.035)],(0,0,1))
    cx,cy,cz=branch(1.)
    for k in range(5):
        a=k*tau/5
        u['disk'](h,rose,cx+cos(a)*.019,cy+.001*k,cz+sin(a)*.019,.022,7)
    u['disk'](h,gold,cx,cy+.006,cz,.013,8)
h.finish('10 • Camellia and celadon vase')
