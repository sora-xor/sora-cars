"""物干し台  •  Rooms above a shop, 1986. Metres, street toward +Y."""
from math import sin, cos, pi, tau
from pathlib import Path
from random import Random
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads'/'coachworks.py'))['Workshop']
h = Workshop('物干し台')
paint, box, rod, bar = h.paint, h.box, h.rod, h.bar
rng = Random(61905)
sand = paint('Pale cladding', 'c4b39c', .75, .03)
stone = paint('Aggregate', '8d827a', .78, .06)
concrete = paint('Cast concrete', 'b5ada3', .79, .065)
tile = [paint('Fired clay '+str(i),c,.39,.06) for i,c in enumerate(('8f5341','a76853','9d6048','8c5040'))]
seal = paint('Caulking', '3c3435', .77,.02)
rubber = paint('Rubber gasket', '22282c', .66,.06)
al = paint('Bronze extrusion','615347',.32,.55)
bright = paint('Weathered aluminium','bcb7ae',.33,.57)
rail = paint('Enamel baluster','375254',.44,.42)
cap = paint('Top rail','658384',.31,.5)
drain = paint('Vinyl drain','8f8982',.63,.08)
zinc = paint('Zinc coating','797c7a',.39,.47)
cream = paint('Enamel white','d7cfc1',.47,.14)
fan = paint('Fan wheel','4d4e50',.55,.26)
blue = paint('Service sticker','24518c',.43,.04)
felt = paint('Blue shirt','445476',.76,.01)
white = paint('Washed cotton','ebe5d5',.8,.01)
cloth = paint('Indigo towel','bababa',.79,.01)
cloth['dye']=True
gold = paint('Terrycloth','d9a555',.89,.01)
coral = paint('Red stripes','a33b31',.8,.01)
peg = paint('Spring pegs','439d98',.45,.01)
shades = [paint('Curtain '+str(i),rgb,.79,.01,glow) for i,(rgb,glow) in
          enumerate((('ae715a',.22),('efa973',.43),('e09c71',.33),('9f695c',.18)))]
windows = [paint('Reflected skyline '+str(i),rgb,.18,.41,glow) for i,(rgb,glow) in
           enumerate((('354759',.05),('465f72',.07),('2e3746',.05),('42536c',.06)))]
room = paint('Amber glass','f6bd77',.25,.16,.59)
bulb = paint('Pendant shade','fff2c3',.53,.01,1.44)
planter = paint('Red clay','a74f30',.7,.02)
earth = paint('Soil','483a30',.96,0)
green = [paint('Foliage '+str(i),c,.67,.02) for i,c in enumerate(('55703d','79863a','334f34','62813b'))]

# The balcony slab is continuous with the upstand. Exposed aggregate forms
# a darker capillary break just below the chipped, light-catching nosing.
box(sand,0,.004,1.225,5.4,.054,2.45)
box(stone,0,.414,.068,5.305,.816,.136)
box(concrete,0,.423,.119,5.317,.827,.072,.018)
box(cream,0,.831,.148,5.291,.021,.014)
box(seal,0,.823,.061,5.284,.007,.011)
box(concrete,0,.148,2.376,5.392,.303,.148)
box(stone,0,.067,2.292,5.39,.154,.025)
for x in (-2.568,2.568):
    box(stone,x,.085,1.218,.257,.171,2.211)
    for i in range(20):
        box(rng.choice(tile),x,.176,.205+.107*i,.248,.017,.101)
    box(concrete,x,.395,.464,.142,.65,.62)
    box(cream,x,.399,.774,.164,.648,.021)
for x in (-2.29,2.341):
    rod(drain,(x,.192,0),(x,.192,2.45),.052,10)
    for z in (.18,1.08,2.071):
        rod(zinc,(x,.192,z),(x,.192,z+.038),.063)
        box(al,x,.083,z+.021,.069,.127,.026)
        rod(drain,(x,.192,z+.044),(x,.192,z+.119),.057)
for i in range(9):
    x=-2.34+.56*i
    for j in range(rng.randrange(4)):
        depth=rng.uniform(.019,.049)
        box(stone,x+rng.random()*.21,.839,.124-depth/2,.014,.006,depth)
h.finish('01  •  Tile-clad piers, downpipes and slab')

# Bronze double track, one sash ahead of the other. The left hand room
# has drapes drawn to the sides, the other catches the last cool sky.
def sash(cx,w,low,lit):
    top = 2.188
    high = top-low
    mid = (top+low)*.5
    box(rubber,cx,.056,mid,w,.081,high)
    for t in (-1,1):
        x = cx+t*(w-.028)*.5
        box(al,x,.121,mid,.049,.183,high)
        box(bright,x,.212,mid,.018,.009,high-.02)
    for z in (low,top):
        box(al,cx,.144,z,w+.091,.224,.074)
        box(bright,cx,.249,z+.026,w+.098,.036,.02)
    for s in (-1,1):
        x=cx+w*s*.25
        ww=w*.5-.06
        y=.124+.019*s
        box(room if lit else windows[2],x,y,mid,ww,.014,high-.059)
        if lit:
            # Two pairs of pinched pleats, hems pulled away from the lamp.
            def drape(i,k):
                u=i/18
                v=k/9
                opening=.076+.504*sin(v*pi)*(.98-.64*v)
                xx=x+ww*s*(.493-u*(.482-opening))
                return (xx,y+.032+.012*cos(i*pi)+.007*sin(v*2*pi),low+.047+v*(high-.088))
            for i in range(18):
                for k in range(9):
                    h.sheet(shades[(i+s)%4],[drape(i,k),drape(i+1,k),drape(i+1,k+1),drape(i,k+1)],(0,1,0))
            # Pendant viewed through the glass.
            u=x-.31*ww*s
            if s<0:
                box(seal,u,y+.017,top-.251,.011,.009,.452)
                bar(al,(u-.121,y+.02,top-.501),(u+.121,y+.02,top-.501),.012,.046)
                box(bulb,u,y+.016,top-.539,.21,.011,.035)
        else:
            for i,(a,b) in enumerate(((.04,.28),(.28,.53),(.53,.67),(.67,.96))):
                h.sheet(windows[(i+2)%4],[(x+t*ww*.495,y+.01,low+high*v+.025*t)
                    for t,v in [(-1,a),(1,a),(1,b),(-1,b)]],(0,1,0))
            for j in range(10):
                box(zinc,x,y+.025,top-.064-.02*j,ww,.012,.012)
        for t in (-1,1):
            u=x+ww*t*.5
            box(al,u,y+.042,mid,.05,.058,high-.054)
            box(bright,u+t*.017,y+.074,mid,.006,.008,high-.082)
        for z in (low+.062,low+.42*high,top-.071):
            box(al,x,y+.048,z,ww,.053,.053)
            box(bright,x,y+.08,z+.016,ww,.008,.011)
        box(bright,x-.426*ww*s,y+.081,mid,.022,.019,.122)
        box(rubber,x-.426*ww*s,y+.092,mid,.011,.006,.072)
    if not lit:
        box(concrete,cx,.156,low-.073,w+.17,.275,.099)

sash(.811,2.377,.204,True)
sash(-1.347,1.484,.879,False)
h.finish('02  •  Twin-track sashes and pleated curtains')

for z,d in ((.273,.038),(.929,.024),(1.17,.043)):
    box(rail,0,.759,z,5.184,.055,d)
for x in (-2.562,2.562):
    for z in (.908,1.172):
        box(rail,x,.465,z,.058,.621,.039)
    for i in range(7):
        box(rail,x,.217+i*.079,.969,.022,.021,.373)
box(cap,0,.759,1.202,5.215,.066,.027)
for j in range(7):
    x=(j-3)*.853
    box(rail,x,.759,.674,.044,.057,1.042)
    box(zinc,x,.761,.177,.074,.088,.044)
    if j==6:
        continue
    for i in range(1,8):
        box(rail,x+.1066*i,.759,.721,.017,.024,.879)
    if j in (0,4):
        box(cap,x+.4265,.733,.546,.791,.027,.473)
        for i in range(10):
            box(rail,x+.071+.079*i,.749,.546,.051,.014,.456)
h.finish('03  •  Enamel railing and two windbreak panels')

# Floor-mounted condenser unit. The face grille wraps the circular fan.
ux,uy,uz=1.826,.429,.548
for x in (ux-.271,ux+.271):
    box(stone,x,uy,.197,.096,.4,.078,.016)
    box(rubber,x,uy,.246,.074,.333,.021)
box(cream,ux,uy,uz,.842,.322,.585,.029,2)
box(concrete,ux,uy,uz+.291,.855,.331,.031,.024)
u=ux+.086
rod(rubber,(u,.581,uz),(u,.606,uz),.249,20)
for i in range(5):
    a=i*tau/5
    bar(fan,(u,.612,uz),(u+.19*cos(a),.612,uz+.19*sin(a)),.014,.108)
rod(zinc,(u,.61,uz),(u,.638,uz),.054,10)
for i in range(16):
    box(cream,u,.647,uz+(i-7.5)*.032,.534,.021,.01)
for x in [-.269,-.099,.099,.269]:
    box(cream,u+x,.661,uz,.012,.016,.492)
for i in range(14):
    box(fan,ux-.297,.593,uz-.17+.019*i,.113,.01,.008)
box(blue,ux-.292,.596,uz+.196,.139,.012,.056)
for x in [ux-.33,ux-.293,ux-.257]:
    box(cream,x,.605,uz+.196,.025,.008,.029)
for i in range(2):
    z=1.879+.063*i
    x=2.184+.073*i
    h.tube(drain,[(1.954,.411,.62),(x-.058,.475,.62),(x,.475,.69),
                  (x,.475,z-.08),(x-.025,.445,z),(x-.06,.023,z)],.021,7)
for z in (1.088,1.534):
    box(zinc,2.22,.475,z,.166,.054,.038)
h.finish('04  •  Split unit and insulated line set')

# Raised pole brackets and hooked wire clothes hangers.
for x in (-1.552,1.194):
    box(zinc,x,.182,2.213,.077,.213,.144)
    bar(bright,(x,.189,2.27),(x,.642,2.15),.035,.027)
    bar(zinc,(x,.243,2.27),(x,.571,2.285),.036,.025)
    box(al,x,.579,2.182,.029,.025,.23)
    rod(al,(x-.025,.59,2.131),(x+.025,.59,2.131),.052)
rod(bright,(-1.749,.59,2.131),(1.429,.59,2.131),.021,10)
for x in (-1.735,1.415):
    rod(peg,(x-.022,.59,2.131),(x+.022,.59,2.131),.028)
for i,(x,w,L,main,trim) in enumerate(((-1.143,.419,.626,white,coral),(-.592,.535,.767,cloth,white),
                                    (.862,.373,.715,gold,cream))):
    # Towel over the pole with a woven border and uneven hem.
    rows=[(0,main),(.071,main),(.151,main),(.4,main),(.721,main),
          (.87,trim),(.899,main),(.942,trim),(.964,main),(1,main)]
    def fabric(j,v):
        u=j/12-.5
        return (x+u*w*(.911+.083*v)+.04*v*v,
                .625+(.013+.021*v)*sin(j*1.375+.508*v),
                2.127-L*v+.011*sin(u*10)*v)
    for j in range(12):
        for (a,m),(b,n) in zip(rows,rows[1:]):
            surf=[fabric(j,a),fabric(j,b),fabric(j+1,b),fabric(j+1,a)]
            for side in (-1,1):
                h.sheet(m,surf,(0,side,0))
    box(main,x,.59,2.127,w*.926,.076,.057)
    for s in (-1,1):
        u=x+s*w*.34
        bar(peg,(u,.618,2.085),(u,.64,2.196),.021,.019)
        bar(peg,(u,.566,2.085),(u,.554,2.188),.019,.018)
        rod(zinc,(u-.015,.596,2.17),(u+.015,.596,2.17),.012,6)
# Cotton shirt on a wire hanger. Pleats widen just above the hem.
x=.128
h.tube(zinc,[(x,.536,2.11),(x,.534,2.157),(x,.589,2.183),(x,.644,2.154),
             (x,.638,2.099),(x,.601,2.033),(x-.242,.601,1.945),
             (x+.242,.601,1.945),(x,.601,2.033)],.007,6)
for s in (-1,1):
    bar(felt,(x+s*.174,.604,1.87),(x+s*.333,.607,1.676),.093,.177)
    bar(white,(x+s*.294,.607,1.72),(x+s*.312,.607,1.698),.099,.181)
rings=[]
for i,(z,w) in enumerate(((1.293,.248),(1.329,.246),(1.567,.233),(1.887,.244),
                           (1.944,.21),(2.002,.099),(2.032,.088))):
    rings.append([(x+(j/5-1)*w+.017*sin(i),.601+s*(.041+.017*sin(1.48*j+.356*i)),z)
                  for s in (-1,1) for j in (range(11) if s<0 else reversed(range(11)))])
h.loft(felt,rings)
for s in (-1,1):
    bar(white,(x,.668,1.935),(x+s*.109,.668,1.997),.016,.025)
h.finish('05  •  Laundry line, pegs and washing')

for i,(x,r) in enumerate(((-2.098,.167),(-1.69,.138),(-1.335,.122),(-.946,.164),(.939,.143))):
    y=.464
    def ring(hh,rr):
        return [(x+r*rr*cos(j*tau/9),y+r*rr*sin(j*tau/9),.163+hh*r) for j in range(9)]
    h.loft(planter,[ring(.01,.68),ring(1.08,.93),ring(1.13,1.04),ring(1.35,1.04),ring(1.38,.934)])
    h.loft(earth,[ring(1.372,.911),ring(1.394,.884)])
    base=.16+r*1.387
    for j in range(17):
        a=j*2.399
        length=rng.uniform(.18,.51)
        head=(x+length*.45*cos(a),y+length*.42*sin(a),base+length*rng.uniform(.5,1.38))
        rod(green[2],(x,y,base),head,.004,4)
        u,v,w=head
        spread=rng.uniform(.027,.063)
        for t in (-1,1):
            surf=[(u,v,w),(u+.061*cos(a)-t*spread*sin(a),v+.061*sin(a)+t*spread*cos(a),w+.046),
                  (u+.133*cos(a),v+.133*sin(a),w+.014),(u+.063*cos(a),v+.063*sin(a),w+.059)]
            m=rng.choice(green)
            for s in (-1,1):
                h.sheet(m,surf,(0,0,s))
h.finish('06  •  Clay pots and verandah garden')
