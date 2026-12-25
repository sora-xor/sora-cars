"""Movable furnishings for mountain galleries. +Y to the street, Z up."""
from math import cos, sin, tau
from pathlib import Path
from random import Random
import runpy

from mathutils import Vector

Smith = runpy.run_path(str(Path(__file__).resolve().parent.parent/'amadare/fittings.py'))['Smith']


def bonbori():
    """A corded washi standard. Turned spindle, ribbed silk trim and silk tassels."""
    w = Smith('雪洞')
    lacquer = w.paint('Persimmon lacquer','913d1e',.27,.056,.045)
    paper = w.paint('Eggshell mulberry paper','ffcd87',.76,.01,1.32)
    braid = w.paint('Woven red silk','b92014',.68,.011,.27)
    thread = w.paint('Gilt trim','eba442',.32,.57,.32)
    # Feet are divided at the half lap and thinner underneath.
    for side in (-1,1):
        w.box(w.inner,.156*side,0,.021,.051,.105,.042,.008)
        w.box(w.inner,0,.156*side,.021,.105,.051,.042,.008)
        w.box(lacquer,.114*side,0,.056,.136,.091,.038,.006)
    w.box(lacquer,0,0,.056,.091,.364,.038,.006)
    w.turn(w.brown,0,0,[(.131,.074),(.134,.084),(.123,.101),(.078,.11),(.064,.134),
                        (.054,.211),(.033,.275),(.024,.941),(.029,1.007)],16)
    w.turn(w.nail,0,0,[(.038,.262),(.039,.272),(.035,.286),(.033,.299)])
    w.turn(w.bronze,0,0,[(.033,.964),(.034,.976),(.062,1.032),(.144,1.053),(.146,1.073)],16)
    w.turn(w.nail,0,0,[(.144,1.044),(.153,1.05),(.149,1.057)],16)
    for i in range(6):
        a = i*tau/6
        # Legs flare into six curved wooden braces.
        w.tube(lacquer,[(r*cos(a),r*sin(a),z) for r,z in [
            (.021,.838),(.038,.903),(.074,.973),(.124,1.017),(.125,1.057)]],.009,5)
    w.finish('01 • Half lap, flared braces and spun brass cup')

    # The support frame is outside the translucent paper. Narrow shading
    # from each concealed hoop is resolved in the game using local height.
    profile = [(.141,1.066),(.19,1.097),(.227,1.139),(.252,1.229),
               (.266,1.377),(.26,1.479),(.239,1.603),(.211,1.655),(.133,1.704)]
    w.turn(paper,0,0,profile,24)
    for i in range(8):
        a = (i+.5)*tau/8
        w.tube(lacquer,[((r+.003)*cos(a),(r+.003)*sin(a),z) for r,z in profile],.007,5)
    w.turn(braid,0,0,[(.187,1.09),(.216,1.122),(.226,1.131)],24)
    w.turn(braid,0,0,[(.226,1.637),(.214,1.658),(.184,1.676)],24)
    for r,z in [(.224,1.125),(.224,1.644)]:
        w.turn(thread,0,0,[(r,z),(r,z+.005)],24)
    w.turn(w.bronze,0,0,[(.152,1.691),(.158,1.702),(.131,1.718),(.056,1.724),
                         (.025,1.745),(.006,1.765)],16)
    w.turn(w.nail,0,0,[(.155,1.699),(.163,1.705),(.154,1.71)],16)
    w.finish('02 • Silk, eight ribs and turned finial')

    for side in (-1,1):
        x = .121*side
        w.tube(w.nail,[(x,0,1.042),(x*1.24,.022,1.024),(x*1.19,.031,.981)],.004,5)
        w.turn(braid,x*1.19,.031,[(.025,.857),(.016,.945),(.009,.973),(.014,.979),(.007,.991)],8)
        w.turn(thread,x*1.19,.031,[(.012,.961),(.012,.97)],8)
    w.finish('03 • Braided silk pendants')


def momijibachi():
    """A trained maple in a blue-glazed stoneware basin."""
    w = Smith('紅葉鉢')
    glaze = w.paint('Cobalt and rice ash','315969',.235,.086)
    lip = w.paint('Celadon edge','849372',.179,.12)
    bark = w.paint('Silver bark','715144',.84,.001)
    branch = w.paint('New growth','733f29',.78,.001)
    moss = w.paint('Moss','414326',.84,.008)
    for x in (-.182,.182):
        for y in (-.14,.14):
            w.bar(w.brown,(x,y,.014),(x*.89,y*.88,.792),.034,.034)
            w.box(w.bronze,x,y,.021,.038,.038,.042)
        for z in (.145,.667):
            w.box(w.cedar,x*(1-.139*z),0,z,.021,.282,.032)
    for y in (-.13,.13):
        w.box(w.cedar,0,y,.655,.339,.029,.045)
        w.box(w.brown,0,y,.225,.342,.029,.03)
    w.box(w.brown,0,0,.751,.374,.317,.041,.01)
    w.box(w.wood,0,0,.772,.42,.342,.013,.014)
    w.box(w.cedar,0,0,.79,.436,.356,.027,.014)
    w.finish('01 • Tapered display stand with brass shoes')

    def oval(mat,profile):
        w.soft(mat,[[(r*cos(i*tau/20),.731*r*sin(i*tau/20),z) for i in range(20)] for r,z in profile])
    oval(w.brown,[(.141,.8),(.16,.807),(.152,.838)])
    oval(glaze,[(.148,.83),(.18,.847),(.204,.891),(.211,.94),(.218,.952)])
    oval(lip,[(.216,.951),(.23,.958),(.229,.97),(.213,.974),(.205,.966),(.2,.946)])
    rng = Random(1986)
    # The moss climbs the exposed root collar. Break up the silhouette
    # with an uneven cushion of moss and individual grit and aggregate.
    def soil(x,y):
        return .995-.042*((x/.202)**2+(y/.148)**2) + .005*sin(73*x+66*y)+.004*cos(63*x-22*y)
    crust = [moss]+[w.paint('Cushion %d'%i,c,.87,.01) for i,c in enumerate(
        ('38321f','62672a','4b501e','665238','38321f'))]
    grit = [w.paint('Aggregate %d'%i,c,.72,.02) for i,c in enumerate(
        ('644b35','94816d','413831','bab28d','565045','a7874c'))]
    def mound(x,y,r,h,mat,sides,base):
        points = []
        for i in range(sides):
            a=i*tau/sides
            radius=r*rng.uniform(.78,1.22)
            points.append((x+radius*cos(a),y+.76*radius*sin(a),base-r*.45))
        peak=(x+.24*r,y-.12*r,base+h)
        for i,q in enumerate(points):
            w.sheet(mat,[points[i-1],q,peak],(0,0,1))
    rings = []
    for r in (.21,.165,.125,.082,.04,.013):
        ring = []
        for j in range(20):
            a=j*tau/20
            x,y=r*cos(a),.716*r*sin(a)
            ring.append((x,y,soil(x,y)))
        rings.append(ring)
    w.materials.extend(crust)
    w.soft(moss,rings)
    for i in range(len(w.ids)-100,len(w.ids)):
        w.ids[i]=w.materials.index(rng.choice(crust))
    for i in range(116):
        a = i*2.399963
        r = rng.uniform(.056,.182)
        x,y = r*cos(a),r*.705*sin(a)
        mossy = sin(x*44+y*31) > .15
        size = rng.uniform(.008,.027) if mossy else rng.uniform(.004,.013)
        mound(x,y,size,size*rng.uniform(.41,.82),rng.choice(crust if mossy else grit),5 if mossy else 4,soil(x,y))
    w.finish('02 • Thrown basin, rolled lip and moss')

    # Continuous grain on the helical ridges of the ageing trunk.
    ridges=[bark]+[w.paint('Bark %d'%i,c,.78,.001) for i,c in enumerate(
        ('59392a','8d7860','5c4333','73543b','4a3425'))]
    def limb(points,radii,sides,mat,fluted=False):
        if fluted and bark not in w.materials:
            w.materials.extend(ridges)
        path = list(map(Vector,points))
        u=Vector((1,0,0))
        sections=[]
        for j,(p,r) in enumerate(zip(path,radii)):
            axis=(path[min(len(path)-1,j+1)]-path[max(0,j-1)]).normalized()
            if abs(axis.dot(u))>.966:
                u=axis.orthogonal().normalized()
            v=axis.cross(u).normalized()
            u=v.cross(axis).normalized()
            ring=[]
            for i in range(sides):
                a=i*tau/sides+.089*j
                radius=r*(1+.099*cos(i*2.6+.42*j)+.061*sin(4.62*i+.18*j))
                ring.append(p+(cos(a)*u+sin(a)*v)*radius)
            sections.append(ring)
        first=len(w.ids)
        w.soft(mat,sections)
        if fluted:
            tone=rng.choices(ridges,k=sides)
            for i in range(first,len(w.ids)):
                w.ids[i]=w.materials.index(tone[(i-first)%sides] if rng.random()>.16 else rng.choice(ridges))

    trunk=[(.004,0,.977),(-.016,0,1.031),(-.025,.011,1.09),(.027,.037,1.17),
           (.058,.017,1.245),(.013,0,1.304),(-.053,-.019,1.349),(-.086,.014,1.427),
           (-.058,.026,1.526),(-.006,.017,1.626)]
    # Chaikin's corner cut also interpolates the taper through each bend.
    knots=[Vector((*pt,r)) for pt,r in zip(trunk,[.061,.047,.041,.037,.032,.026,.023,.016,.012,.006])]
    for _ in range(2):
        knots=[knots[0]]+[a.lerp(b,k) for a,b in zip(knots,knots[1:]) for k in (.25,.75)]+[knots[-1]]
    limb([v[:3] for v in knots],[v.w for v in knots],11,bark,True)
    for i in range(7):
        a=i*tau/7+.26
        reach=rng.uniform(.084,.169)
        pts=[]
        for q,h in [(0,1.048),(.31,1.019),(.58,1.005),(.79,.989),(1,.966)]:
            x,y=reach*q*cos(a+q*.39)-.012,reach*q*.78*sin(a+q*.36)
            pts.append((x,y,max(soil(x,y)-.006,h-.011*q)))
        limb(pts,[.022,.019,.012,.008,.002],5,bark,True)
    w.finish('03 • Spiral bark, root flare and taper')

    tips = [(2,-.238,.028,1.208),(3,.23,-.052,1.203),(4,.122,.139,1.343),
            (4,.26,.008,1.382),(5,-.045,-.153,1.391),(6,-.243,-.103,1.347),
            (6,-.204,.137,1.411),(7,-.235,.022,1.54),(7,.164,-.066,1.514),
            (8,-.113,-.111,1.615),(8,-.126,.139,1.579),(9,.034,.042,1.676)]
    sprays=[]
    for j,x,y,z in tips:
        a,b = Vector(trunk[j]),Vector((x,y,z))
        bend=Vector((rng.uniform(-.034,.027),rng.uniform(-.031,.036),rng.uniform(-.042,.012)))
        path=[a,a.lerp(b,.21)+.55*bend,a.lerp(b,.52)+bend,a.lerp(b,.78)+.83*bend,b]
        limb(path,[.013,.01,.008,.006,.004],5,branch)
        for spoke in range(4):
            angle=spoke*2.32+j*.76+rng.uniform(-.31,.31)
            start=path[-1 if spoke>0 else -2]
            u=Vector((cos(angle),sin(angle),rng.uniform(-.15,.72)))
            end=start+u*rng.uniform(.063,.104)
            mid=start.lerp(end,.51)+Vector((-.012,.003,-.011))
            limb([start,mid,end],[.004,.0029,.0011],3,branch)
            sprays.append((j,mid,end,angle))
    w.finish('04 • Swept boughs and forked shoots')

    # Thin leaf blades on opposing stems roll down from a lit central
    # vein. Keep each leaf's two sides smooth with independent normals.
    leaves=[w.paint('Leaf %d'%i,c,.77,.016) for i,c in enumerate(
        ['3d6920','4f7124','728126','53621b','7d982d','887923','56461d','9b4620'])]
    for j,mid,end,angle in sprays:
        for k in range(3):
            base=mid if k==0 else end
            t=angle+[-1.88,.71,-.79][k]+rng.uniform(-.4,.4)
            scale=rng.uniform(.053,.094)
            f=Vector((cos(t),sin(t),rng.uniform(-.93,.47)))*scale
            r=Vector((-sin(t),cos(t),rng.uniform(-.56,.58)))*scale
            lift=Vector((0,0,scale*rng.uniform(.17,.37)))
            ridge=base+.29*f+.48*lift
            rim=[base]+[base+f*v+r*q+lift*(v*.59-1.14*q*q-.58*v*v) for v,q in [
                (.236,-.58),(.207,-.229),(.717,-.495),(.362,-.116),(1,0),
                (.362,.116),(.717,.495),(.207,.229),(.236,.58)]]
            mat=leaves[rng.randrange(4 if j<5 else 6)] if rng.random()>.08 else leaves[7]
            for flip in (False,True):
                ids=w.ring([ridge]+rim)
                for i in range(len(rim)):
                    tri=[ids[0],ids[1+(i-1)%len(rim)],ids[1+i]]
                    w.smooth.add(len(w.faces))
                    w.face(mat,tri[::-1] if flip else tri)
    w.finish('05 • Twisted, opposite palmate leaves')
