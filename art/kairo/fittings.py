"""Kairō. Wood, glazed earthenware, linen and stone. Metres, +Y to the street."""
from math import sin, cos, tau, pi
from pathlib import Path
import runpy

ART = Path(__file__).resolve().parent.parent
Kawara = runpy.run_path(str(ART/'kawara.py'))['Kawara']
Joiner = runpy.run_path(str(ART/'hashira/fittings.py'))['Joiner']


def along(w, m, x0, x1, profile):
    """A moulding along X. Positive winding in the YZ plane."""
    w.loft(m,[[(x,y,z) for y,z in profile] for x in (x0,x1)])


def kouran():
    """One 2.16 metre bay centred on a joint in the gallery floor."""
    w = Joiner('高欄')
    honey=w.paint('Maple sheen','be733f',.41,.057,.16)
    burnished=w.paint('Rubbed bronze','a98861',.34,.58,.051)
    shoulder=w.paint('Recess','4e291f',.71,.02)
    # The handrail has a chamfered top and the narrow rebate beneath
    # it stays dark even when the setting sun catches its full length.
    w.box(w.brown,0,0,.125,2.16,.107,.074)
    w.box(w.cedar,0,0,.159,2.16,.129,.036)
    w.box(w.inner,0,.007,.902,2.16,.105,.061)
    along(w,w.cedar,-1.08,1.08, [(-.077,.927),(.077,.927),(.089,.981),
                                (.063,1.016),(-.063,1.016),(-.089,.981)])
    along(w,burnished,-1.08,1.08, [(-.089,.992),(.089,.992),(.085,1.004),
                                    (.052,1.031),(-.052,1.031),(-.088,1.002)])
    w.box(honey,0,.084,.974,2.16,.016,.015)
    for s in (-1,1):
        # Spaced in pairs: a narrow arris and a broader return with a
        # single warm side looking back to the paper doors.
        for i,x in enumerate((.154,.267,.446,.558,.737,.848,1.022)):
            r=.021 if i%2 else .027
            w.box(w.cedar if i%2 else w.brown,s*x,0,.536,r*2,.056,.739)
            u=x+r+.001
            w.sheet(honey,[(s*u,y,z) for y,z in ((.028,.177),(-.028,.177),
                               (-.028,.872),(.028,.872))],(s,0,0))
        w.box(shoulder,.535*s,.033,.757,.951,.042,.033)
    w.finish('01 • Paired balusters and chamfered grip')

    # Each main post is pegged through a cantilever. A bronze rain cap
    # picks up the skylight from both directions along the road.
    w.box(w.cedar,0,0,.518,.128,.137,1.145,.008)
    for h in (.217,.836):
        w.box(w.iron,0,.003,h,.151,.163,.075,.009)
        w.rod(burnished,(0,.079,h),(0,.092,h),.019,6)
    w.box(w.brown,0,0,1.065,.183,.18,.046,.009)
    w.loft(w.copper,[[(x,y,z) for x,y in w.rect(0,0,d,d)] for d,z in
                     ((.196,1.081),(.199,1.103),(.12,1.132),(.028,1.151))])
    w.box(burnished,0,.003,1.09,.205,.211,.012)
    w.box(w.cedar,0,-.131,-.207,.19,.647,.137,.016)
    w.box(w.inner,0,.194,-.203,.179,.025,.123)
    w.box(w.wood,0,.212,-.203,.145,.016,.091)
    w.box(w.brown,0,-.144,-.291,.12,.477,.059)
    w.box(w.red,0,.109,-.076,.167,.064,.156,.012)
    w.rod(burnished,(0,.12,-.071),(0,.162,-.071),.027,7)
    w.box(w.brown,0,.081,-.065,2.16,.064,.149)
    w.box(burnished,0,.116,-.139,2.16,.021,.027)
    w.box(honey,0,.117,-.004,2.16,.017,.026)
    w.finish('02 • Bronze rain cap, strap and projecting tenon')


def nokigawara():
    """A 2.52 m repeat, following the pitch of the upper pent roof."""
    w=Joiner('軒瓦')
    lead=w.paint('Weathered lead','70645e',.46,.36,.046)
    tiles = Kawara(w)
    # The valleys run between glazed rolls. Keep their edges thin enough
    # to see sky between the tile stops from an approaching car.
    for i in range(9):
        x=(i-4)*.28
        m=tiles.clays[i%5]
        tiles.roll(i,x,(-.362,.254),(.049,.073),.076)
        tiles.end(i,x,.101,.064,.089,n=13)
        for s in (-1,1):
            w.sheet(w.tile[2],[(x+s*u,d,z) for u,d,z in
                    ((.033,-.32,.219),(.14,-.32,.213),(.14,.042,.059),(.033,.042,.068))],(0,.39,.92))
            w.sheet(m,[(x+s*u,.042,z) for u,z in
                    ((.033,.068),(.14,.059),(.14,.032),(.033,.038))],(0,1,0))
    tiles.finish('01 • Rolled tile stops and sloping pans')

    # Run a copper gutter under the valleys and end the fascia with
    # visible warm rafter tips emerging from the broad soffit shadow.
    along(w,w.copper,-1.26,1.26,[(-.026,-.074),(.022,-.074),(.055,-.047),(.062,-.002),(-.026,-.002)])
    w.box(lead,0,.063,-.006,2.52,.016,.017)
    w.box(w.inner,0,.008,-.119,2.52,.059,.078)
    for k in range(-2,3):
        x=k*.492
        w.box(w.cedar,x,-.091,-.161,.106,.25,.135)
        w.box(w.wood,x,.042,-.16,.091,.027,.111)
        if k%2:
            w.box(w.iron,x,.039,-.062,.049,.06,.114)
    w.finish('02 • Copper gutter, wrought clips and exposed end grain')


def himaku():
    """A striped sun cloth stretched over a bamboo batten, anchored at its head."""
    w=Joiner('日幕')
    flax=w.paint('Bleached linen','e8cf9e',.94,.006,.327)
    wool=w.paint('Flax stripe','b68c67',.89,.01,.23)
    hem=w.paint('Overstitched hem','82604a',.81,.01,.128)
    edge=w.paint('Indigo selvedge','423d4f',.85,.01,.093)
    # A soft trough at the centre of every fold and the slight pull of
    # the lower batten. Leave narrow slits between the two panels.
    def point(x,t):
        a=.016*sin(x*17+.34*t)+.021*cos(10*x-.3*t)
        return x,.038+.13*t+a*(.36+.64*sin(pi*t))+.035*sin(pi*t), -t-.026*(1-x*x)*t
    for s in (-1,1):
        grid=[.014,.037,.06,.14,.23,.34,.45,.56,.67,.78,.89,.95,.978,1]
        rows=[.019,.067,.19,.244,.398,.45,.609,.661,.822,.876,.937,.967,1]
        for i in range(len(grid)-1):
            l,r=grid[i]*s,grid[i+1]*s
            for j,(a,c) in enumerate(zip(rows,rows[1:])):
                m=hem if i in (0,12) or j==11 else edge if i in (1,11) else wool if j in (2,4,6,8,10) else flax
                w.sheet(m,[point(l,a),point(l,c),point(r,c),point(r,a)],(0,1,0))
    w.finish('01 • Two woven linen drops and indigo binding')
    w.rod(w.brown,(-1.058,.043,0),(1.058,.043,0),.036,8)
    for s in (-1,1):
        w.box(w.brown,.87*s,-.061,.019,.047,.256,.068)
        w.rod(w.brass,(.991*s,.043,0),(1.062*s,.043,0),.041,7)
        for u in (.174,.49,.845):
            x=s*u
            w.box(wool,x,.044,-.022,.069,.091,.116,.004)
        w.rod(w.wood,(.018*s,.168,-1.02),(.995*s,.162,-.994),.026,7)
        w.rod(w.iron,(.924*s,.162,-.996),(.952*s,.162,-.996),.031,7)
    w.finish('02 • Brass ferrules, hanging loops and bamboo stretchers')


def ishidoro():
    """Stone entrance lantern above the existing plinth."""
    w=Joiner('石灯籠')
    granite=w.paint('Weathered tuff','8b7b71',.834,.021)
    stone=w.paint('Cut granite','bda995',.916,.013,.061)
    soot=w.paint('Dark stone','534a4b',.827,.014)
    silk=w.paint('Luminous silk','ffd192',.74,.011,2.08)
    warm=w.paint('Gold leaf','b18b61',.428,.522,.381)
    # Square in plan with clipped corners. The concave underside and
    # curled, stepped roof give the cap a shadow line at eye height.
    def section(mat,levels):
        w.loft(mat,[[(x,y,h) for x,y in w.rect(0,0,d,d,r)] for h,d,r in levels])
    section(granite,[(1.202,.644,.06),(1.268,.743,.059),(1.308,.759,.05)])
    section(soot,[(1.308,.698,.043),(1.351,.618,.037)])
    section(stone,[(1.351,.618,.037),(1.381,.653,.049)])
    section(soot,[(1.837,.599,.049),(1.882,.67,.062),(1.918,.782,.062)])
    section(granite,[(1.915,.837,.045),(1.965,.864,.046),(2.004,.743,.045),
                     (2.087,.431,.045),(2.164,.293,.045)])
    section(stone,[(2.139,.29,.043),(2.173,.34,.039),(2.198,.322,.039)])
    for k in range(4):
        a=k*pi/2
        for s in (-1,1):
            x,y=.386*cos(a)-s*.197*sin(a),.386*sin(a)+s*.197*cos(a)
            w.rod(granite,(x,y,1.914),(x,y,1.966),.04,7)
    profile=[(.084,2.19),(.084,2.219),(.138,2.264),(.128,2.314),(.065,2.374),(.017,2.447)]
    w.loft(granite,[[(r*cos(i*tau/10),r*sin(i*tau/10),h) for i in range(10)] for r,h in profile])
    w.finish('01 • Stone cap, lotus bud and carved base')
    w.box(silk,0,0,1.601,.488,.488,.465)
    for s in (-1,1):
        for t in (-1,1):
            x,y=s*.247,t*.247
            w.box(w.brown,x,y,1.604,.079,.079,.472,.009)
            for h in (1.433,1.794):
                w.box(w.iron,x,y,h,.097,.097,.041,.013)
            w.box(w.red,x,y,1.613,.089,.089,.251,.011)
    for i in range(4):
        a=i*tau/4
        def p(u,z,d=.262):
            return d*cos(a)-u*sin(a),d*sin(a)+u*cos(a),z
        for h in (1.424,1.785):
            w.bar(w.brown,p(-.243,h),p(.243,h),.039,.03)
        for u in (-.163,.163):
            w.bar(w.brown,p(u,1.397),p(u,1.803),.019,.019)
        # Cast bronze blossom with a small opening at each petal.
        for j in range(6):
            angle=j*tau/6
            def coord(u,v,d=.262):
                return p(u*cos(angle)-v*sin(angle),1.607+u*sin(angle)+v*cos(angle),d)
            loop=[(.027,0),(.086,-.035),(.134,-.029),(.158,0),(.134,.029),(.086,.035)]
            w.sheet(w.iron,[coord(u,v) for u,v in loop],(cos(a),sin(a),0))
            w.sheet(warm,[coord(u,v,.267) for u,v in ((.058,0),(.125,-.011),(.145,0),(.125,.011))],(cos(a),sin(a),0))
        w.rod(w.iron,p(0,1.607,.241),p(0,1.607,.277),.036,8)
    w.finish('02 • Paper chamber and bronze flower grilles')
