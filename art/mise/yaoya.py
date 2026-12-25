"""八百屋 • Open produce market and mechanical dial scale."""
from math import sin, cos, tau
from pathlib import Path
import runpy

CLOSE = globals().get('CLOSE',False)
press = runpy.run_path(str(Path(__file__).with_name('paper.py')))
imprint, soft = press['imprint'], press['soft']

Store=runpy.run_path(str(Path(__file__).with_name('merchant.py')))['Store']
h=Store('Yaoya')
h.furnish('八百屋')
h.shop()
b,r,p,rng=h.box,h.rod,h.paint,h.random
red=p('Apple lacquer','ca2813',.3,.02,.35)
red2=p('Jonathan','e33b1e',.28,.02,.35)
orange=p('Mikan','f18d0d',.37,.05,.29)
gold=p('Nashi pear','d7b544',.41,.01,.32)
green=p('Cabbage','83a339',.42,0,.31)
leaf=p('Cabbage leaf','3f7a21',.6,.01,.30)
stem=p('Cut stem','724429',.6,0,.12)
white=p('Daikon','f9ecd2',.63,.01,.22)
fern=p('Onion greens','37612a',.61,0,.21)
scale=p('Seafoam enamel','539982',.26,.1,.22)
slat=p('Blonde cypress','c89556',.59,.03,.15)
for x in (-1.594,1.594):
    b(h.wood,x,-.77,.286,1.89,1.356,.47)
    for j in range(12):
        b(rng.choice(h.meranti),x+.152*(j-5.5),-.089,.305,.15,.031,.438)
    for k in range(3):
        y=-.31-k*.439
        z=.494+.222*k
        b(h.wood,x,y,z-.03,1.918,.45,.09)
        b(h.brown,x,y+.205,z,.94*2,.041,.097)
        if k:
            b(h.wood,x,y+.168,z-.167,1.851,.047,.234)
        for u in (-.625,0,.625):
            cx=x+u
            b(h.black,cx,y,z+.015,.583,.38,.036)
            for s in (-1,1):
                b(slat,cx+s*.296,y,z+.071,.018,.399,.119)
                for d in (-.032,.032):
                    b(slat,cx,y+s*.19,z+.071+d,.579,.019,.047)
            for j in range(4):
                b(h.brown,cx+(.254 if j%2 else -.254),y+(.16 if j>1 else -.16),z+.074,.031,.039,.124)
for i,x in enumerate((-1.84,-1.1,1.21,2.12)):
    b(h.wood,x,-1.925,1.026,.101,.96,1.968)
for z in (.58,1.,1.42,1.84):
    for x in (-1.61,1.61):
        b(h.brown,x,-1.885,z,1.92,.78,.079)
        b(h.white,x,-1.491,z,.019+1.89,.036,.045)
    for j in range(15):
        x=(j-7)*.322
        if abs(x)<.85:continue
        m=rng.choice([h.ink,scale,h.white,gold,green,h.tag])
        hgt=.14+rng.random()*.17
        b(m,x,-1.836,z+.04+hgt/2,.303,.48,hgt,.015)
        b(h.wood,x,-1.594,z+.041+hgt*.51,.303,.008,.006)
        b(h.tag,x,-1.589,z+.041+hgt*.59,.235,.006,.116)
        imprint(h,74+(j+int(z*10))%6,x,-1.584,z+.041+hgt*.59,.232,.113)
h.finish('02 • Stepped packing crates and pantry')

for material in (red,red2,orange,gold,green,white):
    soft(material)
blush=soft(p('Russet','c88831',.42,.02,.22))
lime=soft(p('Outer cabbage leaf','71902d',.47,.01,.23))
vein=p('Midrib','b8c977',.57,.01,.24)
bronze=soft(p('Red gold','ba341d',.35,.02,.29))
zest=soft(p('Navel','f7ab24',.38,.01,.25))
if CLOSE:
    calyx=p('Mikan calyx','68733f',.61,.02,.17)
    vein_tip=p('Pale leaf margin','a6bd69',.55,.01,.2)


def cabbage(x,y,z,size,a,index):
    # Four outer leaves cup the head. Model the rippled edge and the
    # narrower midrib on the same arc so the rib follows the fold.
    tone=leaf if index%2 else lime
    sections=[(.51,.05,.11),(1.01,.57,.64),(1.12,.94,.90),
              (1.08,1.27,.89),(.91,1.52,.64),(.69,1.67,.33)]
    def pt(k,t,lift=0):
        r,h,width=sections[k]
        q=a+width*t
        h+=.04*sin(t*8+a)*k/5-.14*t*t
        r+=.047*cos(t*9+a)+.09*t*t*k/5+lift
        return x+size*r*cos(q),y+size*r*sin(q),z+size*h
    prev=None
    for k in range(len(sections)):
        current=h.ring([pt(k,t) for t in (-1,-.68,-.36,-.08,0,.08,.36,.68,1)])
        if prev:
            for j in range(8):
                m=vein if j in (3,4) and k<5 else vein_tip if k==5 else tone
                h.face(m,[prev[j],prev[j+1],current[j+1],current[j]])
        prev=current
    for s in (-1,1):
        for k in (1,2,3):
            h.sheet(vein_tip,[pt(k,.055*s,.02),pt(k,.1*s,.02),pt(k+1,.65*s,.02)],
                    (cos(a),sin(a),.4))


def fruit(x,y,z,v,size,front):
    apple=v in (0,3)
    m=rng.choice([red,red2,bronze]) if apple else rng.choice([gold,blush]) if v==5 else rng.choice([green,lime]) if v==2 else rng.choice([orange,zest])
    n=(22 if front else 15) if CLOSE else (9 if front else 7)
    a=rng.random()*tau
    def ring(radius,level):
        offset=.065*(level-1)
        if CLOSE:
            out=[]
            for i in range(n):
                t=a+tau*i/n
                # Fluting at the blossom and stalk ends, a slightly
                # slanted axis and the highlight of a lopsided shoulder.
                flute=cos(5*(t-a)) if apple else sin(3*t+a)
                d=radius*(1+.018*flute+.012*cos(2*t+.6*a))
                height=level+radius*(.032*flute-.063*sin(t))
                out.append((x+size*(offset+d*cos(t)),y+size*.96*d*sin(t),z+size*height))
            return out
        return [(x+size*(offset+radius*cos(t)),y+size*.96*radius*sin(t),z+size*(level+.047*cos(3*t)-.067*sin(t)))
                for t in [a+tau*i/n for i in range(n)]]
    profile=[(.51,0),(.95,.68),(1,1.36),(.72,1.89),(.26,1.79)] if apple else [
        (.47,0),(.97,.62),(.94,1.30),(.63,1.66),(.26,1.77)]
    if CLOSE:
        if apple:
            profile=[(.34,.02),(.64,.08),(.84,.34),(.98,.82),(.99,1.3),(.89,1.64),
                     (.69,1.84),(.43,1.89),(.25,1.79),(.096,1.67)]
        elif v==5:
            profile=[(.36,0),(.68,.13),(.93,.48),(.99,.93),(.9,1.34),(.61,1.64),(.26,1.75),(.09,1.67)]
        else:
            profile=[(.29,.01),(.64,.13),(.88,.40),(.995,.81),(.97,1.14),(.78,1.51),(.43,1.73),(.16,1.74)]
        if not front:
            profile.pop(-3)
    elif not front: profile.pop(-1)
    h.loft(m,[ring(radius,level) for radius,level in profile])
    if v==2:
        # Alternating broad leaves folded back along the outside of each head.
        for i in range(4):
            a+=1.63
            if CLOSE:
                cabbage(x,y,z,size,a,i)
                continue
            def pt(q,r,hgt):
                return x+size*r*cos(a+q),y+size*r*sin(a+q),z+size*hgt
            pts=[pt(0,.51,.05),pt(-.89,1.02,.76),pt(-.93,1.1,1.21),
                 pt(-.24,.85,1.59),pt(.38,.95,1.5),pt(.89,1.12,1.02)]
            c=pt(0,1.09,.84)
            for j,q in enumerate(pts):h.sheet(leaf if i%2 else lime,[c,q,pts[(j+1)%6]],(cos(a),sin(a),.22))
            h.sheet(vein,[pts[0],pt(-.07,1.12,.85),pt(0,1.06,1.35),pt(.07,1.12,.85)],(cos(a),sin(a),.1))
    elif front or rng.random()<.53:
        center=z+size*(1.76 if apple else 1.74)
        if CLOSE and (apple or v==5):
            h.tube(stem,[(x+.002,y,center-.011),(x+.003,y,center+.004),
                         (x+.005,y+.002,center+.011),(x+.009,y,center+.019)],.003,7)
        elif CLOSE:
            for i in range(5):
                q=a+tau*i/5
                h.sheet(calyx,[(x+.002,y,center+.003),
                              (x+.002+.008*cos(q-.5),y+.008*sin(q-.5),center+.002),
                              (x+.002+.014*cos(q),y+.014*sin(q),center+.001),
                              (x+.002+.008*cos(q+.5),y+.008*sin(q+.5),center+.002)],(0,0,1))
            r(stem,(x+.002,y,center),(x+.002,y,center+.006),.0035,6)
        elif apple or v==5:
            r(stem,(x,y,center-.003),(x+.009,y,center+.019),.0032,4)
        else:
            r(leaf,(x,y,center-.004),(x,y,center+.005),.009,5)
        if rng.random()<.29:
            h.sheet(leaf,[(x,y,center+.008),(x-.019,y+.015,center+.016),
                          (x-.045,y,center+.009),(x-.017,y-.017,center+.015)],(0,0,1))


def radish(x,y,z):
    # A tapered curved root with pale shoulders and a spray of cut greens.
    n=18 if CLOSE else 7
    h.loft(white,[[(x+u+radius*cos(t),y+q,z+level+radius*sin(t)) for t in (i*tau/n for i in range(n))]
                  for q,level,radius,u in [(.162,.073,.003,.012),(.14,.087,.012,.007),
                    (.081,.108,.023,0),(-.043,.143,.03,0),(-.092,.161,.029,0),(-.11,.17,.019,.001)]])
    for i in range(4):
        a=i*1.57+rng.random()*.7
        tip=x+.033*cos(a),y-.15+.036*sin(a),z+.29+rng.uniform(0,.053)
        q=x,y-.102,z+.16
        r(vein,q,(x+.012*cos(a),y-.13+.012*sin(a),z+.241),.005,4)
        if CLOSE:
            # Saw-toothed daikon leaves with a narrow V fold.
            prev=None
            for k,width in enumerate((.002,.012,.022,.014,.029,.015,.022,.004)):
                t=k/7
                u,v,w=[start+(end-start)*t for start,end in zip(q,tip)]
                row=h.ring([(u-width,v-.008*t,w-.006),(u,v,w),(u+width,v-.008*t,w+.002)])
                if prev:
                    for j in (0,1):
                        h.face(fern if i%2 else leaf,[prev[j],row[j],row[j+1],prev[j+1]])
                prev=row
            continue
        h.sheet(fern if i%2 else leaf,[q,(tip[0]-.025,tip[1],tip[2]-.065),tip,
                    (tip[0]+.021,tip[1],tip[2]-.051)],(0,1,.2))


for side in (-1,1):
    for k in range(3):
        for a in range(3):
            v=(k*3+a+(3 if side==1 else 0))%7
            x=side*1.594+(a-1)*.625
            y,z=-.31-k*.439,.494+.222*k
            if v==4:
                for j in range(8):
                    radish(x+(j-3.5)*.064,y,z)
            else:
                cols,rows,size=(3,2,.087) if v==2 else (5,3,.052)
                for i in range(cols):
                    for j in range(rows):
                        u=x+(.526/cols)*(i-(cols-1)*.5)+rng.uniform(-.006,.006)
                        q=y+(.31/rows)*(j-(rows-1)*.5)+rng.uniform(-.006,.006)
                        hgt=z+.082+(.017 if j==0 else 0)+rng.uniform(-.009,.014)
                        fruit(u,q,hgt,v,size*rng.uniform(.945,1.06),j==rows-1)
            if (k+a)%2==0:
                h.price(x-.104,y+.142,z+.255,('120','250','180','130','80','150','300')[v],.91)
                imprint(h,57+v,x-.104,y+.151,z+.255,.176,.114)
    h.finish('03 • Fresh produce '+str(side))

# Enamelled spring scale on its own cash desk at the back of the aisle.
b(h.wood,0,-1.94,.47,1.21,.72,.91)
b(h.white,0,-1.94,.95,1.26,.773,.073,.019)
b(scale,0,-1.872,1.053,.337,.32,.143,.027)
b(scale,0,-1.894,1.187,.134,.126,.395,.012)
r(scale,(0,-1.86,1.214),(0,-1.69,1.214),.198,24)
r(h.white,(0,-1.689,1.214),(0,-1.673,1.214),.176,24)
for j in range(29):
    a=.49+j*(tau-.98)/28
    r(h.black,(.143*sin(a),-1.665,1.214-.143*cos(a)),(.162*sin(a),-1.665,1.214-.162*cos(a)),.0037,4)
r(red,(0,-1.657,1.214),(.053,-1.657,1.353),.007,5)
b(h.bright,0,-1.896,1.415,.418,.304,.039,.018)
for i in range(12):
    b(rng.choice([h.white,h.tag,scale]),.402,-1.914,1.0+i*.012,.203,.281,.011)
h.finish('04 • Dial scale and folded papers')
