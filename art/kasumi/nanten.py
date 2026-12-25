"""南天 • A hand-thrown drip-glaze jar of heavenly bamboo beside the doorway."""
from math import tau, sin, cos
from mathutils import Vector
from random import Random
import runpy
from pathlib import Path

Workshop=runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads/coachworks.py'))['Workshop']
up=Vector((0,0,1))
def compass(a):return Vector((cos(a),sin(a),0))

def build(group):
    h=Workshop('南天')
    rand=Random(4651)
    uniform=rand.uniform
    def paint(label,c,r,kind,glow=0):
        m=h.paint(label,c,r,.018,glow)
        m['hana']=kind
        return m
    foot=paint('Unglazed stoneware','743e29',.82,3)
    edge=paint('Burnt rim','432720',.34,1)
    clay=paint('Celadon','476764',.229,1)
    drip=paint('Overglaze','749089',.24,1)
    dirt=[paint('Loam',c,.9,3) for c in ['281d14','4b3021','694e3b']]
    bark=paint('Cane','695037',.73,1)
    stem=paint('Petioles','999141',.59,4)
    fruitstem=paint('Raceme','af6e3d',.56,4)
    leaves=[paint('Lanceolate leaf',c,.41,4,.095) for c in ['345420','415f2d','426c32','557a31','68863b','8d4927','bb572c','922e1d']]
    red=[paint('Berries',c,.29,5,.065) for c in ['bd2516','a51517','de3b21']]
    # A slight wobble left by the wheel and a second, uneven glaze around the lip.
    n=32
    prev=None
    for z,r,m in [(0,.121,foot),(.009,.128,foot),(.028,.126,foot),(.051,.144,edge),(.117,.174,clay),
                  (.187,.19,clay),(.209,.192,clay),(.214,.195,edge),(.222,.195,drip),(.228,.191,clay),
                  (.255,.191,clay),(.268,.189,drip),(.276,.19,edge),(.286,.2,drip),(.302,.2,clay),
                  (.313,.195,drip),(.314,.176,drip),(.304,.171,edge),(.24,.172,foot),(.238,.001,dirt[0])]:
        pts=[]
        for i in range(n):
            a=i*tau/n
            run=.021*(.5+.5*sin(5*a))**3*(.55+.45*sin(7*a)) if z==.255 else 0
            pts.append(compass(a)*(r+.0008*sin(3*a)+.0005*cos(7*a))+up*(z+z*.004*sin(a*3)-run))
        ids=h.ring(pts)
        if prev: h.bridge(m,prev,ids)
        prev=ids
    h.finish('01 • Glaze and turned foot')
    for f in group.objects[-1].data.polygons:f.use_smooth=True
    h.rod(dirt[0],(0,0,.239),(0,0,.261),.172,22)
    def bud(m,q,r,n=5):
        h.loft(m,[[q+compass(i*tau/n+a)*r*s+up*z*r for i in range(n)]
                  for s,z,a in [(.53,-.79,0),(1,0,.21),(.56,.82,0)]])
    for j in range(48):
        bud(rand.choice(dirt),compass(j*2.4)*uniform(.055,.14)+up*.261,uniform(.007,.018),4)
    h.finish('02 • Topsoil')
    def leaflet(p,a,s,tilt,colour):
        turn=compass(a)
        left=compass(a+tau/4)
        bend=uniform(-.14,.14)
        length=s*uniform(.062,.097)
        def pt(u,v):
            return p+length*(turn*u+left*(v+bend*u*u)+up*(u*tilt+.63*u*(1-u)+abs(v)*.34))
        root,tip=pt(0,0),pt(1,0)
        spine=pt(.45,0)
        for side in [-1,1]:
            middle=pt(.43,.172*side)
            h.sheet(colour,[root,pt(.175,.101*side),middle,spine],up)
            h.sheet(colour,[spine,middle,pt(.713,.116*side),tip],up)
    for i in range(6):
        a=i*2.4
        root=compass(a)*.034+up*.244
        height=[.83,.66,.48,.68,.4,.555][i]
        top=root+up*height+compass(a)*uniform(.067,.139)
        middle=root.lerp(top,.47)-compass(a)*.023
        h.tube(bark,[root,middle,top],.0057,6)
        for j in range(7):
            p=middle.lerp(top,(j-.86)*.135)
            b=j*2.4+a
            width=uniform(.12,.207)
            end=p+compass(b)*width+up*uniform(-.034,.125)
            h.rod(stem,p,end,.0019,4)
            m=rand.choice(leaves[:5] if j<5 or i%3 else leaves[4:])
            for pair in range(3):
                for side in (-1,1):
                    angle=b+side*uniform(.73,1.21)
                    start=p.lerp(end,.22+.232*pair+.04*side)
                    leaflet(start,angle,uniform(.8,1.26),uniform(-.7,.35),m)
            leaflet(end,b,1.19,uniform(-.67,.34),m)
        if i in (0,1,3,5):
            for j in range(5):
                start=top-up*(.018*j)
                end=start+compass(j*2.4+a)*.063+up*uniform(-.043,.032)
                h.rod(fruitstem,start,end,.0016,4)
                for k in range(5):
                    q=end+compass(k*2.4)*uniform(.013,.029)+up*uniform(-.026,.021)
                    h.rod(fruitstem,end,q,.00095,3)
                    bud(rand.choice(red),q,.0115,6)
    h.finish('03 • Six canes and red fruit')
