"""A timber shop selling loose leaf tea, sweets and paper-wrapped gifts.
The narrow limestone threshold runs along the +Y edge of the sill.
"""
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
from random import Random
import runpy

CLOSE = globals().get('CLOSE',False)
press = runpy.run_path(str(Path(__file__).with_name('paper.py')))
imprint, soft = press['imprint'], press['soft']

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']
h = Workshop('甘味処')
box, rod, paint = h.box, h.rod, h.paint
rng = Random(196104)
black = paint('Soot', '211b1d', .45, .21)
timber = paint('Smoked chestnut', '412622', .58, .04)
cedar = paint('Heartwood', '783821', .51, .03, .108)
elm = paint('Rift sawn elm', 'ad5e32', .61, .03, .18)
bamboo = paint('Shaved bamboo', 'db9e58', .62, .03, .29)
reed = paint('Rush', 'bd8a58', .73, .02, .13)
plaster = paint('Clay and lime', 'b6875a', .81, .02, .18)
stone = paint('Veranda edge', '77716a', .79, .05)
smoke = paint('Ash grout', '413e41', .82, .02)
gold = paint('Gilt edge', 'db9d46', .21, .73, .31)
brass = paint('Chased brass', 'a36b39', .29, .64, .155)
red = paint('Red urushi', '8d251b', .24, .12, .23)
foil = paint('Vermilion seal', 'cd3525', .4, .05, .24)
ink = paint('Sealed ink', '211a23', .3, .1)
lantern = paint('Lit paper', 'ffce78', .6, .03, 1.63)
shoji = paint('Gold silk', 'ffd587', .62, .01, .94)
opal = paint('Opal strip', 'fff0bd', .32, .02, 2.11)
cream = paint('Washi paper', 'fff2d0', .68, .01, .4)
cloth = paint('Dyed cotton', '23534e', .74, .01, .12)
cloth['dye'] = True
can = paint('Dark tea enamel', '224a3b', .41,.12,.22)
sage = paint('Young tea', '7a9452',.53,.03,.24)
glaze = paint('Seto ware', '456785', .23,.21,.31)
leaf = paint('Evergreen', '305739',.62,.03,.18)
mochi = [paint('Sweet %d'%i,c,.53,.05,.42) for i,c in enumerate(('fbe2ce','ed9894','b3c475','e59839','864039','ffc966'))]


def turn(m,x,y,z,profile,n=10):
    if CLOSE:
        radius=max(r for r,_ in profile)
        n=max(n,10 if radius<.02 else 22 if radius<.10 else 34)
    h.loft(m,[[(x+r*cos(i*tau/n), y+r*sin(i*tau/n), z+d) for i in range(n)] for r,d in profile])


def panel(m,x,y,z,w,d):
    h.sheet(m,[(x-w/2,y,z-d/2),(x-w/2,y,z+d/2),(x+w/2,y,z+d/2),(x+w/2,y,z-d/2)],(0,1,0))


def crest(m,x,y,z,r):
    # Five petals with indented tips. The gaps reveal the cloth beneath.
    rod(m,(x,y,z),(x,y+.003,z),r*.169,9)
    for i in range(5):
        a=i*tau/5
        p=[(x+(v*sin(a)+u*cos(a))*r,y,z+(v*cos(a)-u*sin(a))*r)
           for u,v in ((0,.206),(.327,.541),(.279,.822),(.1,.964),(0,.841),(-.101,.964),(-.269,.822),(-.33,.541))]
        for j in range(1,len(p)-1):
            h.sheet(m,[p[0],p[j],p[j+1]],(0,1,0))


# A modest counter set slightly back from the stone footway.
box(smoke,0,-1.248,.042,5.4,2.496,.084)
box(timber,0,-1.25,2.559,5.4,2.5,.082)
box(plaster,0,-2.455,1.3,5.4,.09,2.6)
for s in (-1,1):
    box(plaster,s*2.659,-1.223,1.3,.082,2.446,2.6)
    box(timber,s*2.602,-1.354,.456,.042,2.22,.789)
    box(timber,s*2.594,-1.36,.87,.058,2.22,.062)
    for j in range(3):
        box(cedar,s*2.573,-.423-j*.944,1.344,.09,.091,2.335)
for i in range(11):
    box(stone,-2.45+.49*i,-.212,.087,.482,.417,.036)
for i in range(14):
    box(reed if i%4 else bamboo,-2.463+i*.379,-1.408,.093,.371,1.945,.036)
for j in range(7):
    box(cedar,0,-.218-.331*j,2.487,5.28,.082,.091)
for x in (-2.52,-.82,.86,2.52):
    box(timber,x,-1.317,2.432,.143,2.288,.091)
h.finish('01 · Chestnut, clay plaster and limestone')

# Round marumado shoji recessed inside a plaster reveal.
box(timber,-1.633,-2.332,.542,1.938,.143,.924)
box(elm,-1.633,-2.294,1.031,1.931,.226,.073)
for s in (-1,1):
    box(timber,-1.624+.904*s,-2.359,1.693,.081,.113,1.587)
x,z,r = -1.632,1.699,.609
rod(timber,(x,-2.405,z),(x,-2.351,z),r+.06,40)
rod(shoji,(x,-2.356,z),(x,-2.336,z),r,40)
for i in range(-6,7):
    dx=i*.092
    ht=sqrt(r*r-dx*dx)
    box(cedar,x+dx,-2.321,z,.015,.022,2*ht)
for i in range(-2,3):
    dz=i*.211
    w=sqrt(r*r-dz*dz)
    box(timber,x,-2.313,z+dz,2*w,.029,.021)
h.tube(cedar,[(x+r*cos(i*tau/36),-2.306,z+r*sin(i*tau/36)) for i in range(36)],.033,7,True)
# Stem and summer flowers silhouetted against the paper.
turn(glaze,-1.9,-2.224,1.06,[(.059,0),(.105,.108),(.103,.154),(.027,.229),(.043,.249)])
for dx,dz in ((-.18,.26),(.21,.49),(.347,.192),(-.05,.554)):
    p=(-1.9,-2.229,1.26)
    q=(-1.9+dx,-2.186,1.26+dz)
    rod(leaf,p,q,.007,5)
    crest(foil,*q,.065)
    for s in (-1,1):
        a=(-1.9+dx*.4,-2.187,1.26+dz*.4)
        h.sheet(leaf,[a,(a[0]+s*.136,a[1]-.012,a[2]+.076),(a[0]+s*.046,a[1],a[2]+.08)],(0,1,0))
h.finish('02 · Round shoji, vase and flowering branches')

# The rear tea chest. Lit shelves have individual paper-wrapped tea tins.
for x in (-.681,.106,.895,1.682,2.467):
    box(timber,x,-2.189,1.238,.055,.427,2.316)
for z in (.13,.531,.931,1.279,1.636,1.997,2.36):
    box(cedar,.902,-2.187,z,3.222,.431,.041)
    box(elm,.902,-1.965,z,3.247,.022,.019)
    if z>1.3: box(shoji,.902,-2.028,z-.038,3.163,.027,.026)
for j in range(4):
    x=-.292+j*.786
    for k in range(2):
        for side in (-1,1):
            y=-1.968
            z=.329+.397*k+.091*side
            box(elm if (k+j)%3 else cedar,x,y,z,.717,.063,.171)
            box(black,x,-1.929,z,.138,.027,.061)
            h.tube(brass,[(x-.048,-1.908,z),(x-.052,-1.876,z-.03),(x+.048,-1.876,z-.03),(x+.048,-1.908,z)],.007,5)
for row in range(4):
    bottom=(.954,1.302,1.66,2.02)[row]
    for column in range(4):
        x=-.29+.787*column
        c=(can,red,glaze,black)[(row+column)%4]
        if (row+2*column)%4==0:
            for level in range(3):
                box(c,x-.06,-2.163,bottom+.047+level*.096,.552,.296,.089)
                box(cream,x-.09,-2.163,bottom+.047+level*.096,.084,.301,.091)
            continue
        for i in range(3):
            u=x+(i-1)*.221
            hh=.247-rng.random()*.034
            if CLOSE:
                # Rolled foot and slip lid with a recessed lacquer centre.
                # The top ring is continuous, avoiding a second coplanar cap.
                turn(c,u,-2.161,bottom,[(.083,0),(.088,.003),(.088,.008),(.087,.01),(.087,hh)],28)
                turn(gold,u,-2.161,bottom+hh,[(.089,0),(.092,.003),(.092,.019),(.091,.023),
                                            (.088,.026),(.082,.026),(.08,.023)],28)
                turn(c,u,-2.161,bottom+hh+.022,[(.079,0),(.079,.0016)],28)
            else:
                turn(c,u,-2.161,bottom,[(.084,0),(.087,.012),(.087,hh)],12)
                turn(gold,u,-2.161,bottom+hh,[(.092,0),(.092,.018),(.089,.026)],12)
            imprint(h,64+(row+column)%4,u,-2.161,bottom+hh*.5,.088,.172,.089,segments=12 if CLOSE else 6)
h.finish('03 · Tea caddies, gift boxes and fitted drawers')

# Under the counter, individual battens cast heavy stripes at street level.
box(timber,-.719,-.826,.437,3.474,.687,.649)
for i in range(44):
    box(cedar if i%4 else elm,-2.405+i*.078,-.466,.44,.048,.053,.601)
box(elm,-.719,-.837,.766,3.551,.766,.074,.015)
box(black,-.719,-.85,.846,3.47,.646,.097)
box(red,-.719,-.515,.84,3.46,.018,.04)
for x in (-2.421,-1.25,-.104,1.014):
    box(brass,x,-.487,1.095,.031,.037,.431)
    box(timber,x,-1.148,1.095,.036,.036,.431)
box(gold,-.7,-.48,1.317,3.514,.036,.035)
box(timber,-.7,-1.157,1.317,3.514,.051,.071)
box(opal,-.7,-.508,1.286,3.459,.03,.027)
for s in (-1,1):
    box(brass,-.701+s*1.733,-.826,1.317,.037,.689,.036)
# Japanese sweets sit on individual leaves inside the lacquer trays.
for m in mochi:soft(m)
pea=soft(paint('Beans','54252c',.38,0,.19))
vein=paint('Bamboo vein','b4bd5a',.54,.02,.13)
bloom=paint('Rice flour','f8e7da',.69,.01,.22)
box(timber,-.726,-.987,.96,3.416,.326,.179)

def sweet(u,y,z,kind):
    # Ribbed nerikiri, a cherry leaf, dusted mochi or azuki. Every
    # blossom is rotated separately to avoid the cut-and-paste rows.
    phase=rng.random()*tau
    points=[(u+q,y+v,z+level) for q,v,level in
            [(-.069,-.047,.01),(-.023,-.069,0),(.042,-.077,.004),
             (.073,-.025,.012),(.061,.034,.005),(.034,.068,.001),(-.069,.075,.012)]]
    for a,q in enumerate(points):h.sheet(leaf,[(u,y,z),q,points[(a+1)%7]],(0,0,1))
    petals=kind in (2,3,5)
    n=(35 if petals else 24) if CLOSE else (15 if petals else 10)
    def ring(radius,level):
        if CLOSE:
            # Pinched radial seams narrow towards the five-lobed crest.
            out=[]
            for i in range(n):
                a=phase+tau*i/n
                pinched=((1+cos(5*(a-phase)))/2)**3 if petals else 0
                r=radius*(1+.025*sin(3*a)-.19*pinched)
                hgt=level+.0011*cos(4*a)-.005*pinched*level/.073
                out.append((u+r*cos(a),y+r*sin(a),z+hgt))
            return out
        return [(u+radius*cos(a)*(1+f),y+radius*sin(a)*(1+f),z+level+f*.014)
                for a in [phase+tau*i/n for i in range(n)]
                for f in [(.14 if petals else .03)*cos(5*a)+.027*sin(a*3)]]
    profile=[(.049,0),(.058,.022),(.049,.054),(.027,.071),(.01,.072)]
    if CLOSE:
        profile=[(.041,0),(.052,.005),(.058,.016),(.059,.029),(.056,.042),
                 (.049,.055),(.038,.065),(.023,.071),(.008,.072)]
    h.loft(mochi[kind],[ring(*p) for p in profile])
    if petals:
        turn(mochi[5] if kind!=5 else foil,u,y,z+.071,[(.014,0),(.014,.009),(.008,.014)],7)
        if CLOSE:
            for j in range(5):
                a=phase+tau*j/5
                turn(foil,u+.01*cos(a),y+.01*sin(a),z+.081,[(.0035,0),(.003,.003),(.001,.004)],7)
    elif kind==1:
        # A salted cherry leaf folded over the rice.
        steps=18 if CLOSE else 6
        path=[(u+.061*cos(a) if CLOSE else u+.057*cos(a),y+.001,z+.028+.05*sin(a))
              for a in [i*pi/steps for i in range(steps+1)]]
        for i,(a,b) in enumerate(zip(path,path[1:])):
            def edge(p,j):return (p[0],p[1]+.037*sin((j+.7)*pi/(steps+1.4)),p[2]-.011)
            h.sheet(sage,[a,b,edge(b,i+1),edge(a,i)],(0,1,.45))
            h.sheet(sage,[a,b,(b[0],y-.031,b[2]-.005),(a[0],y-.031,a[2]-.005)],(0,-1,.45))
            if CLOSE and i%3==1:
                rod(vein,a,edge(b,i+1),.0008,6)
        h.tube(vein,path,.0022,8 if CLOSE else 4)
    else:
        for i in range(5 if kind==0 else 9):
            a=phase+i*2.4
            d=.024 if i%2 else .046
            dz=.066 if i%2 else .051
            bean=[(.009,0),(.011,.012),(.006,.019)]
            if CLOSE: bean=[(.006,0),(.010,.004),(.011,.01),(.009,.016),(.005,.019),(.002,.0195)]
            turn(pea,u+cos(a)*d,y+sin(a)*d,z+dz-.01,bean,5)
        if kind==0:turn(bloom,u,y,z+.072,[(.006,0),(.008,.003)],6)

for i in range(6):
    x=-2.126+i*.559
    for j in range(2):
        y=-.677-j*.271
        z=.891+j*.123
        box(red,x,y,z+.017,.527,.251,.041+j*.16,.014)
        box(black,x,y,z+.038+j*.08,.496,.232,.017)
        z+=.051+j*.08
        for q in (-1,0,1):
            u=x+.154*q
            sweet(u,y,z,(i+2*j)%6)
    box(cream,x,-.463,.934,.199,.013,.093)
    imprint(h,45+i,x,-.454,.934,.194,.089)
h.finish('04 · Stepped lacquer trays of wagashi')

# The tea-making alcove beside the rail. Wicker basket with paper packets.
box(cedar,1.904,-1.565,.466,1.205,.602,.712,.022)
box(timber,1.904,-1.55,.866,1.262,.622,.088)
box(black,2.169,-1.55,.951,.454,.392,.105)
turn(black,2.169,-1.554,1.006,[(.111,0),(.166,.046),(.175,.146),(.119,.233)],12)
turn(brass,2.169,-1.554,1.238,[(.133,0),(.127,.021),(.049,.043)])
rod(ink,(2.169,-1.554,1.279),(2.169,-1.554,1.316),.031,8)
h.tube(black,[(2.169+.169*cos(i*pi/12),-1.55,1.135+.342*sin(i*pi/12)) for i in range(13)],.015,6)
h.tube(black,[(2.04,-1.55,1.12),(1.97,-1.55,1.18),(1.934,-1.55,1.246),(1.905,-1.55,1.26)],.041,8)
for i in range(3):
    turn(cream,1.461+.16*i,-1.514,.912,[(.043,0),(.062,.114)],9)
    turn(glaze,1.461+.16*i,-1.514,.986,[(.059,0),(.06,.012)],9)
turn(reed,-2.005,-1.06,1.347,[(.162,0),(.214,.213)],12)
for i in range(4):
    d=i*.05
    turn(bamboo,-2.005,-1.06,1.372+d,[(.174+.23*d,0),(.174+.23*d,.015)],12)
for i in range(5):
    u=-2.005+.111*cos(tau*i/5)
    v=-1.06+.111*sin(tau*i/5)
    box(cream if i%2 else sage,u,v,1.611,.093,.091,.281)
    box(red,u,v,1.682,.097,.094,.019)
h.finish('05 · Iron kettle and tea-making alcove')

# Outer shell and a half-open lattice door with paper kick panels.
for x in (-2.61,-.18,1.14,2.61):
    box(timber,x,-.102,1.312,.155,.228,2.57)
    box(stone,x,-.101,.194,.176,.249,.217)
    box(black,x,-.101,.329,.17,.236,.053)
for z in (.11,2.106,2.476):
    box(timber,0,-.066,z,5.291,.213,.089)
for i in range(55):
    box(elm if i%3 else cedar,-2.54+i*.094,-.069,2.297,.032,.056,.294)
box(cedar,-1.398,-.126,.311,2.324,.145,.363)
for x in (-2.3,-1.641,-.843,-.456):
    box(timber,x,-.16,1.241,.039,.052,1.86)
for z in (.517,1.854):
    box(cedar,-1.394,-.134,z,2.34,.08,.041)
for x,w,y in ((.315,.821,-.143),(.613,.811,-.283),(2.227,.648,-.142)):
    for d in (-1,1): box(cedar,x+d*w*.5,y,1.102,.05,.073,1.931)
    for z in (.181,.542,1.827,2.053):
        box(timber,x,y,z,w,.084,.041)
    box(elm,x,y,.342,w-.022,.046,.321)
    for k in range(5):
        box(cedar,x+w*(k-2)*.179,y,1.298,.018,.037,1.493)
    box(brass,x+w*.47,y+.044,1.047,.04,.016,.219)
h.finish('06 · Recessed lattice and sliding doors')

# Three short hanging drapes. The mon is drawn with five lobes and a centre.
rod(black,(-2.566,-.031,2.093),(-.195,-.031,2.093),.022)
for i in range(3):
    x=-2.17+.775*i
    drop=(.431,.423,.448)[i]
    box(cloth,x,-.046,2.091-drop*.5,.742,.021,drop)
    for dx in (-.271,0,.271):
        box(cloth,x+dx,-.044,2.082,.121,.064,.093)
    panel(bamboo,x,-.031,2.121-drop,.735,.011)
    if i==1: crest(cream,x,-.023,1.89,.166)
    else:
        for j in (-1,0,1):
            crest(cream,x+j*.163,-.024,1.902,.066)
for i,x in enumerate((-1.712,-.684,.459,1.869)):
    y=-.967 if i<3 else -.67
    rod(black,(x,y,2.456),(x,y,2.112),.009,6)
    turn(lantern,x,y,1.89,[(.087,0),(.143,.063),(.159,.149),(.143,.245),(.087,.312)],12)
    for z in (1.88,2.18):
        turn(timber,x,y,z,[(.091,0),(.091,.028)],12)
    for dz,rad in ((.059,.145),(.149,.16),(.243,.145)):
        turn(bamboo,x,y,1.89+dz,[(rad,0),(rad,.009)],12)
h.finish('07 · Plum blossoms and paper lanterns')
