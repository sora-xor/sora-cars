"""Yoimachi. Fronts face Blender +Y. Origins in metres."""
from math import cos,sin,tau,pi,hypot,exp
from pathlib import Path
import json,runpy

HERE=Path(__file__).resolve().parent
Smith=runpy.run_path(str(HERE.parent/'amadare/fittings.py'))['Smith']


def blade(title,word):
    """Rolled enamel sign, raised channel letters on both faces."""
    w=Smith(title)
    light=w.paint('Warm diffuser','ffe6b5',.34,.029,.877)
    ink=w.paint('Ink','291f22',.52,.038,.018)
    red=w.paint('Bengara letters','b62316',.36,.107,.212)
    green=w.paint('Petrol blue','264c57',.34,.26,.126)
    trim=w.paint('Bright aluminium','b7b2a4',.31,.62,.123)
    accent=red if word=='寿司' else green
    # Depth follows the projecting casing. The narrow returns catch the
    # morning sun even when the painted face turns edge-on to the road.
    def shell(m,a,b,width,height,r):
        hoop=w.rect(0,.584,width,height,r,4)
        w.loft(m,[[(x,y,z) for x,z in hoop] for y in (b,a)])
    shell(w.tallow,-.046,.046,.706,1.245,.076)
    shell(accent,-.072,.072,.689,1.232,.072)
    shell(trim,-.081,.081,.681,1.222,.066)
    shell(ink,-.087,.087,.641,1.187,.049)
    shell(light,-.091,.091,.619,1.164,.039)
    for s in (-1,1):
        for h in (.157,.969):
            # Back-to-back hanger lugs meet the two cheek plates.
            w.box(w.tallow,s*.347,0,h,.016,.081,.062)
            w.rod(trim,(s*.346,0,h),(s*.363,0,h),.016,8)
        for i in range(4):
            w.box(w.tallow,s*.354,0,.48+.041*i,.008,.055,.014)
        for u in (-1,1):
            for h in (.067,1.102):
                x=.328*u
                w.rod(w.tallow,(x,s*.079,h),(x,s*.086,h),.009,6)
        w.rod(w.iron,(s*.236,0,1.183),(s*.236,0,1.309),.018,8)
        w.rod(trim,(s*.236,0,1.194),(s*.236,0,1.241),.029,8)
    # A deeper wall shoe lets the sign clear the timber pier without
    # lowering the case into the pavement. +X always goes into the wall.
    w.box(w.iron,.211,0,1.291,1.224,.056,.053,.008)
    w.box(w.iron,.804,0,1.256,.036,.126,.256)
    for h in (1.17,1.348):
        w.rod(trim,(.773,0,h),(.79,0,h),.018,6)
    w.rod(w.iron,(.536,0,1.268),(.793,0,1.163),.016,7)
    w.finish('01 • Vented cabinet, aluminium channels and overhead lugs')

    atlas=json.loads((HERE/'letters.json').read_text())
    for side in (-1,1):
        # Typeface outlines are clockwise in XY. Mirroring X puts the
        # first stroke on the viewer's left. Turn the other face around.
        for ch,centre in zip(word,(.827,.341)):
            for contour in atlas[ch]:
                w.loft(accent if word=='寿司' else ink,[
                    [(-side*x*.000493,side*y,centre+z*.00047) for x,z in reversed(contour)]
                    for y in (.091,.107)])
        for h in (.066,1.102):
            w.box(accent,0,side*.094,h,.486,.004,.016)
            w.box(accent,0,side*.094,h+(.026 if h<.5 else -.026),.485,.005,.006)
        for s in (-1,1):
            w.box(accent,s*.273,side*.094,.584,.008,.005,1.054)
            w.box(accent,s*.272,side*.098,.575,.042,.005,.042)
    w.finish('02 • Raised lettering, twin rules and registration marks')


def sushikan():
    blade('寿司','寿司')


def yukanban():
    blade('喫茶','喫茶')


def yumakado():
    """A 2.96 metre bank of paper lamps below a carved cedar transom."""
    w=Smith('湯門')
    red=w.paint('Bengara lacquer','982d21',.45,.073,.105)
    ink=w.paint('Black lacquer','251e26',.29,.084,.018)
    gold=w.paint('Aged gilt','da9845',.38,.53,.16)
    flare=w.paint('Amber washi','ff521c',.74,.016,1.34)
    milk=w.paint('Cream washi','ffce7e',.74,.016,1.28)
    band=w.paint('Vermilion stencil','a62619',.83,.013,.304)
    bronze=w.paint('Bell bronze','a96037',.36,.54,.13)
    # Three tenons bury in the existing cedar eave. The stepped corners
    # describe a deep shoulder even seen at a very shallow driving angle.
    w.box(w.brown,0,-.042,-.042,2.856,.269,.115,.009)
    w.box(w.tallow,0,.105,-.026,2.91,.065,.049)
    w.box(gold,0,.136,-.021,2.943,.017,.012)
    w.box(w.cedar,0,.051,-.103,2.749,.195,.087,.012)
    for side in (-1,1):
        x=side*1.287
        w.box(w.brown,x,-.18,-.048,.176,.749,.113,.014)
        w.box(w.ash,x,.206,-.051,.162,.034,.093)
        w.box(w.tallow,x,.165,-.05,.181,.041,.121)
        w.box(w.iron,x,-.242,-.116,.221,.434,.074,.01)
        w.bar(w.cedar,(x,-.327,-.127),(x,.014,-.268),.141,.081)
        w.box(red,x,.041,-.14,.36,.226,.079,.013)
        w.box(w.brown,x,.022,-.207,.259,.133,.095,.011)
        w.boss(x,.095,-.219,.049)
        for u in (-1,1):
            w.rod(w.nail,(x+.041*u,.212,-.051),(x+.041*u,.229,-.051),.014,7)
    w.box(w.inner,0,-.187,-.021,.123,.752,.082)
    w.finish('01 • Lodged transom, cantilevers and pegged end grain')

    # Layered carved fans. A darker pierced recess is visible behind
    # the flutes, with a worn gilt thread along each curved arris.
    for i in range(4):
        x=(i-1.5)*.658
        edge=[(-.339,-.082),(-.272,-.139),(-.146,-.155),
              (-.083,-.192),(0,-.219),(.083,-.192),(.146,-.155),
              (.272,-.139),(.339,-.082),(.315,-.061),(-.315,-.061)]
        w.loft(red,[[(x+u,y,h) for u,h in edge] for y in (.169,.115)])
        for j in range(-5,6):
            u=j*.049
            w.sheet(w.cedar if j%2 else gold,
                  [(x+v,.172,h) for v,h in ((u*.24-.008,-.172+.012*abs(j)),
                   (u*.24+.008,-.172+.012*abs(j)),(u+.018,-.086),(u-.018,-.086))],(0,1,0))
        w.rod(ink,(x,.167,-.162),(x,.182,-.162),.048,12)
        w.boss(x,.184,-.162,.044)
    w.box(w.nail,0,.178,-.078,2.61,.017,.012)
    w.finish('02 • Scalloped folding fans and flower nails')

    for k in (-1,0,1):
        x,y,z=k*.79,.072,-.449
        w.rod(w.bronze,(x,y,-.235),(x,y,-.12),.015,7)
        w.rod(w.nail,(x,y,-.225),(x,y,-.181),.024,8)
        profile=[(.083,-.196),(.115,-.183),(.14,-.157),(.156,-.121),
                 (.162,-.065),(.162,.065),(.156,.121),(.14,.157),(.115,.183),(.083,.196)]
        w.turn(flare if k else milk,x,y,[(r,z+h) for r,h in profile],18)
        for s in (-1,1):
            h=z+s*.209
            w.rod(ink,(x,y,h-.026),(x,y,h+.026),.093,14)
            w.turn(gold,x,y,[(.094,h-.005),(.095,h+.006)],14)
            for dt,mat in ((0,ink),(.021,band if not k else gold)):
                dz=s*(.137-dt)
                r=.15+dt*.42
                w.turn(mat,x,y,[(r+s*.004,z+dz-.006),(r-s*.004,z+dz+.006)],18)
        w.turn(ink,x,y,[(.035,z-.263),(.061,z-.237),(.065,z-.223)],10)
        w.turn(bronze,x,y,[(.006,z-.303),(.022,z-.291),(.022,z-.275),(.013,z-.255)],10)
        # The mon follows the bulge of the paper on both approach faces.
        for direction in (0,pi*.56,-pi*.56):
            def mark(mat,points):
                def pt(u,v):
                    t=direction+u/.163
                    radius=.166-max(0,abs(v)-.065)*.09
                    return (x+radius*sin(t),y+radius*cos(t),z+v)
                w.sheet(mat,[pt(*p) for p in points],(sin(direction),cos(direction),0))
            for j in range(18):
                a,b=tau*j/18,tau*(j+1)/18
                mark(ink,[(r*cos(t),r*sin(t)) for t,r in
                         ((a,.081),(a,.09),(b,.09),(b,.081))])
            for j in range(5):
                t=pi*.5+tau*j/5
                mark(ink if k else band,[(r*cos(t+d),r*sin(t+d)) for d,r in
                            ((-.31,.016),(-.485,.053),(-.21,.07),(0,.062),
                             (.21,.07),(.485,.053),(.31,.016))])
    w.finish('03 • Lacquer caps, washi, pigment crests and plumb weights')


def aonami():
    """Split indigo cotton with rope ties and a resisted wave border."""
    w=Smith('青波')
    dye=w.paint('Aizome cotton','213754',.86,.023,.146)
    dark=w.paint('Folded binding','152132',.86,.023,.079)
    linen=w.paint('Resisted flax','ffe2ac',.86,.023,.278)
    saffron=w.paint('Safflower','d27b42',.86,.023,.201)
    worn=w.paint('Worn cotton','7f9fac',.86,.023,.219)
    # Split into three independent falls. Each is attached to its own
    # pair of tabs, with the longer centre drop stitched on the bias.
    for j in (-1,0,1):
        centre=j*.794
        def pt(u,t,d=0):
            x=centre+.392*u
            ripple=.033*sin(u*8.23+j*.84)+.017*sin(u*17+t*.91)
            y=.043+.036*t+.045*sin(pi*t)+ripple*(.41+.53*t)+d
            hem=.641+.063*(not j)-.072*u*u
            return x+.008*t*sin(5*u+.9*j),y,-.061-hem*t
        def patch(m,p,d):
            w.sheet(m,[pt(u,t,d) for u,t in p],(0,1,0))
        for i in range(18):
            a,b=i/9-1,(i+1)/9-1
            for lo,hi,mat in ((0,.115,dark),(.115,.531,dye),(.531,.897,dye),
                             (.897,.919,linen),(.919,.959,dye),(.959,.981,saffron),(.981,1,dark)):
                patch(mat,[(a,lo),(b,lo),(b,hi),(a,hi)],0)
        def fan(cx,cy,size):
            for radius,colour in ((1,linen),(.7,worn),(.4,linen)):
                def arc(t,r):
                    return (cx+r*size*cos(t),cy-r*size*.561*sin(t))
                for i in range(10):
                    a,b=i*pi/10,(i+1)*pi/10
                    patch(colour,[arc(a,radius),arc(b,radius),arc(b,radius-.153),
                              arc(a,radius-.153)],.016)
        fan(-.485,.774,.406)
        fan(.485,.774,.406)
        fan(0,.496,.435)
        for side in (-1,1):
            x=centre+side*.295
            w.box(w.brown,x,-.024,-.023,.039,.148,.054)
            w.rod(w.ash,(x,.053,-.139),(x,.053,.015),.019,6)
            w.rod(w.brass,(x,.053,-.123),(x,.053,-.086),.023,6)
    w.finish('01 • Three scallops of indigo cotton, resist printing and ties')
    w.rod(w.brown,(-1.245,.013,-.031),(1.245,.013,-.031),.028,10)
    for side in (-1,1):
        w.rod(w.nail,(side*1.187,.013,-.031),(side*1.259,.013,-.031),.033,10)
    w.finish('02 • Bronze caps on the bamboo rod')
