"""洋品店 • La Mer, dressmaking and ready-to-wear."""
from pathlib import Path
from math import cos, sin, tau, pi
import runpy

u = runpy.run_path(str(Path(__file__).with_name('vestibule.py')))
h = u['fittings']('洋品店', 345)
b,r,p = h.box,h.rod,h.paint


def front(*a): u['face'](h,*a)


def turn(*a): u['turn'](h,*a)


rose=p('Lacquered rosewood','5c2525',.27,.17,.11)
velvet=p('Port velvet','711e37',.79,.03,.23)
auburn=p('Garnet silk','ad3448',.47,.01,.25)
marine=p('Wool gabardine','1b394a',.7,.02,.15)
marine['dye']=True
teal=p('Satin facing','3c6b72',.33,.09,.23)
gold=p('Gold buttons','ecb25e',.23,.68,.39)
linen=p('Unbleached linen','e8d4ad',.72,.02,.24)
ecru=p('Pearl silk','fff0cb',.48,.07,.32)
timber=p('Painted beech','bb8e60',.49,.03,.15)
cream=p('Marble plinth','c8b7a0',.32,.12,.15)
charcoal=p('Patent leather','282023',.16,.24,.08)
honey=p('Calfskin','a86536',.36,.04,.16)
drape=p('Scalloped drape','805349',.79,.04,.09)
u['shell'](h,h.wood,rose,True)
u['doorway'](h,1.721,1.272)
# Recessed entrance and window with a low granite sill.
for x in (1.005,-2.374):
    b(h.bronze,x,-.086,1.451,.091,.124,2.757)
    b(gold,x,-.011,1.427,.027,.041,2.727)
b(charcoal,-.68,-.638,.133,3.279,1.196,.157,.019)
b(cream,-.68,-.629,.242,3.326,1.23,.11,.024)
b(h.metal,-.68,-.022,.224,3.272,.048,.021)
b(rose,-.68,-.083,2.597,3.302,.119,.363)
for z in (2.436,2.757):b(h.wire,-.68,-.014,z,3.262,.018,.014)
u['legend'](h,'ＬＡ',h.silk,-.088,-.008,2.594,.19)
u['legend'](h,'ＭＥＲ',h.silk,-.898,-.008,2.594,.19)
for x in (1.739,0,-1.739):
    u['light'](h,x,-1.858)
    u['light'](h,x,-.414)
# Two banks of linen folds break up the walnut backdrop. Each fold has a
# slightly lower hem and a varying bottom radius compared to the next one.
for j in range(18):
    x=-2.46+.145*j
    z=.153+.028*cos(j*1.16)
    h.loft(drape, [[(x+.085*cos(t),-2.189+r0*sin(t),w)
                for t in (tau*k/9 for k in range(9))]
                for r0,w in ((.162,z),(.144,.682),(.112,2.18),(.101,3.13))])
h.finish('03 • Rosewood fascia, linen drapes, stone sill')

# A pair of adjustable dress forms. Different loft rings control the fold
# amplitude and angle where the skirt gathers at the belt.
def form(x,y,z,turning,coat):
    def pt(a,d,e):
        return (x+a*cos(turning)-d*sin(turning),y+d*cos(turning)+a*sin(turning),z+e)

    def body(m,sections,n=16,folds=0):
        rings=[]
        for level,dx,dy,a,c,pleat in sections:
            row=[]
            for k in range(n):
                t=k*tau/n
                w=1+pleat*(sin(t*folds+level*.65)+.31*cos(t*folds*.5))
                row.append(pt(a+cos(t)*dx*w,c+sin(t)*dy*w,level))
            rings.append(row)
        h.loft(m,rings)

    def facing(m,points):
        h.sheet(m,[pt(*q) for q in points],(-sin(turning),cos(turning),0))

    # Limed timber calves and a small heel. Each pump has a gold buckle.
    for s in (-1,1):
        a,d=s*.09,s*.074
        body(timber,[(.073,.034,.039,a,d,0),(.146,.027,.032,a,d,0),
             (.321,.048,.063,a*.94,d*.81,0),(.447,.043,.047,a*.87,d*.722,0),
             (.507,.051,.052,a*.87,d*.707,0),(.717,.069,.078,a*.833,d*.5,0)],12)
        shoe=charcoal if coat else rose
        body(shoe,[(.008,.048,.099,a,d+.112,0),(.025,.055,.123,a,d+.098,0),
             (.053,.05,.136,a,d+.086,0),(.084,.041,.106,a,d+.055,0),
             (.104,.036,.057,a,d,0)],13)
        h.rod(shoe,pt(a,d-.022,.006),pt(a,d-.022,.062),.011,6)
        h.rod(gold,pt(a-.021,d+.13,.076),pt(a+.021,d+.13,.076),.006,6)
    body(linen,[(.884,.121,.082,0,0,0),(1.014,.126,.087,0,0,0),
         (1.257,.161,.112,0,.015,0),(1.333,.156,.106,0,.012,0),
         (1.424,.161,.082,0,0,0),(1.475,.066,.057,0,0,0),
         (1.57,.051,.049,0,0,0)])
    turn(x,y,z,[(gold,.065,1.555),(rose,.067,1.576),(rose,.044,1.598),
                (gold,.042,1.625),(gold,.026,1.639)],12)
    if coat:
        # High-waisted pencil skirt and a boxy double breasted jacket.
        body(marine,[(.429,.171,.129,0,0,.023),(.53,.162,.111,0,.003,.016),
             (.86,.176,.139,0,-.006,.015),(1.084,.129,.098,0,0,0)],28,6)
        body(marine,[(.743,.204,.144,0,0,.026),(.907,.18,.143,0,0,.019),
             (1.058,.153,.117,0,.009,.01),(1.208,.188,.14,0,.01,.009),
             (1.335,.19,.136,0,.015,.005),(1.436,.228,.112,0,.002,0),
             (1.467,.161,.092,0,0,0),(1.495,.072,.073,0,0,0)],24,6)
        facing(ecru,[(-.078,.088,1.478),(.078,.088,1.478),
                     (.054,.166,1.32),(0,.159,1.148),(-.056,.166,1.32)])
        for s in (-1,1):
            # Sleeves taper in three directions and meet a satin cuff.
            body(marine,[(.861,.046,.057,.269*s,.071,0),
                 (1.136,.057,.061,.245*s,-.027,.043),
                 (1.398,.075,.106,.208*s,.003,.018),
                 (1.441,.039,.086,.198*s,0,0)],14,4)
            body(teal,[(.842,.047,.057,.27*s,.078,0),
                 (.906,.05,.059,.265*s,.053,0)],12)
            body(ecru,[(.826,.042,.047,.27*s,.078,0),
                 (.856,.044,.053,.271*s,.078,0)],12)
            facing(teal,[(s*.065,.099,1.493),(s*.159,.091,1.398),
                         (s*.109,.134,1.373),(s*.144,.137,1.359),
                         (s*.093,.165,1.273),(-s*.016,.155,1.081),
                         (s*.038,.176,1.321)])
            h.tube(ecru,[pt(s*.071,.101,1.481),pt(s*.041,.176,1.315),
                         pt(0,.164,1.173)],.007,5)
            for i in range(3):
                u0=.052*s
                r(gold,pt(u0,.109,.91+.099*i),pt(u0,.15,.91+.099*i),.015,10)
            h.bar(teal,pt(.087*s,.133,.956),pt(.171*s,.084,.974),.016,.03)
    else:
        body(ecru,[(.279,.283,.264,0,0,.116),(.317,.283,.257,0,0,.113),
             (.585,.23,.221,0,0,.102),(.89,.188,.139,0,-.006,.074),
             (1.059,.126,.095,0,0,.046)],56,14)
        # Narrow contrast stripe on the ripple of the lower hem.
        body(auburn,[(.302,.288,.262,0,0,.114),(.314,.288,.262,0,0,.114)],56,14)
        body(auburn,[(1.021,.136,.106,0,0,.006),(1.252,.178,.149,0,.006,.054),
             (1.357,.171,.135,0,.014,.035),(1.44,.186,.095,0,0,.015),
             (1.49,.068,.058,0,0,0)],32,7)
        body(velvet,[(1.005,.145,.116,0,0,0),(1.085,.157,.121,0,0,0)],26)
        for s in (-1,1):
            body(auburn,[(1.13,.052,.061,s*.247,.017,0),
                 (1.288,.087,.11,s*.233,.007,.04),(1.396,.094,.119,s*.186,0,.048),
                 (1.447,.057,.08,s*.173,0,0)],23,6)
            body(velvet,[(1.115,.052,.061,s*.251,.017,0),
                 (1.162,.063,.078,s*.247,.015,0)],14)
            facing(ecru,[(0,.163,1.374),(.063*s,.088,1.493),(.132*s,.087,1.422),
                       (.085*s,.16,1.367),(.048*s,.175,1.311)])
            facing(velvet,[(0,.134,1.066),(.112*s,.143,1.104),
                          (.094*s,.14,1.007),(0,.132,1.033)])
            h.tube(velvet,[pt(0,.136,1.041),pt(.065*s,.175,.953),
                           pt(.089*s,.184,.819)],.019,5)
        r(gold,pt(0,.111,1.044),pt(0,.16,1.044),.024,10)


for i,(x,y,z,a) in enumerate(((-1.552,-.832,.366,.257),(-.453,-.584,.522,-.291))):
    turn(x,y,.297,[(rose,.378,0),(rose,.378,z-.329),(gold,.371,z-.32),
         (cream,.369,z-.297)],22)
    form(x,y,z,a,i==1)
    h.finish('04 • Gathered silk and sash' if i==0 else '05 • Double-breasted wool suit')

# Lacquer display stand, bags, buckles and handles.
def bag(x,y,z,m):
    h.loft(m,[[(u0,v0,z+height) for u0,v0 in h.rect(x,y,w,d,.031,2)]
              for w,d,height in ((.326,.126,0),(.36,.152,.08),(.304,.083,.254))])
    b(h.metal,x,y,z+.254,.331,.094,.018,.019)
    b(gold,x,y+.062,z+.178,.06,.024,.041,.008)
    for s in (-1,1):
        h.tube(m,[(x+dx,y+.03*s,z+dz) for dx,dz in
               ((-.09,.257),(-.083,.352),(-.046,.394),(.045,.394),(.08,.359),(.09,.257))],.01,7)
        r(gold,(x+s*.094,y+.04,z+.236),(x+s*.094,y+.055,z+.274),.011,6)


for x,z,m in ((.411,.593,honey),(.737,.995,charcoal),(-1.018,.297,rose)):
    if z>.5:
        b(rose,x,-.447,.149+z*.5,.361,.398,z-.296,.019)
        b(h.wire,x,-.447,z-.009,.371,.406,.022,.017)
    bag(x,-.445 if z>.5 else -.321,z,m)
h.finish('06 • Leather goods')

# Summer stock on individual hooked hangers. Colours follow the rail
# from light linens to deep ink. Brass spotlight heads pick out the ends.
b(rose,1.753,-2.278,1.357,1.618,.257,2.559)
for x in (1.008,2.498):
    r(h.metal,(x,-1.772,.049),(x,-1.772,2.388),.021)
r(h.metal,(1.008,-1.772,2.127),(2.498,-1.772,2.127),.021)
for i in range(11):
    x=1.118+i*.126
    m=[linen,honey,linen,linen,teal,marine,auburn,velvet,rose,marine,charcoal][i]
    h.tube(gold,[(x,-1.772,1.987),(x,-1.763,2.069),(x,-1.817,2.134),
                 (x,-1.787,2.167),(x,-1.743,2.161),(x,-1.738,2.111)],.006,5)
    for s in (-1,1):
        h.bar(timber,(x,-1.772,2.013),(x+.082*s,-1.772+s*.22,1.881),.021,.037)
    hem=.731+h.rng.random()*.31
    rings=[]
    for z,dx,dy in ((hem,.083,.251),(1.551,.063,.148),(1.865,.047,.224),(1.978,.025,.061)):
        rings.append([(x+cos(t)*dx+.092*sin(t),-1.772+sin(t)*dy,z+.019*sin(4*t))
                      for t in (k*tau/12 for k in range(12))])
    h.loft(m,rings)
    front(ecru,x+.079,-1.502,hem+.171,.049,.072)
for x in (1.24,2.12):
    r(h.bronze,(x,-1.336,3.423),(x,-1.336,2.697),.012)
    turn(x,-1.336,2.497,[(h.china,.091,0),(h.bronze,.102,.02),
        (h.bronze,.102,.213),(gold,.044,.239)],12)
h.finish('07 • Garment rail and spotlights')
