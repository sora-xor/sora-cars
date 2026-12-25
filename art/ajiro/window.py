"""Showa tea display and dressed cedar returns, facing Blender +Y."""
from math import sin, cos, pi, tau
from pathlib import Path
import runpy

from mathutils import Vector

Smith = runpy.run_path(str(Path(__file__).resolve().parent.parent/'amadare/fittings.py'))['Smith']


def surround(w, cedar, oak, dark, pine, brass):
    """The aperture is 1.612 m with the joint faces cut on radial lines."""
    bark=w.paint('Waxed zelkova','874522',.412,.051,.051)
    ox=w.paint('Oil-rubbed bronze','6b4730',.326,.64,.063)
    n=56

    def arc(a,b,mat):
        def ring(r,y):
            return [(r*cos(t),y,.98+r*sin(t)) for t in (i*tau/n for i in range(n))]
        w.soft(mat,[ring(*a),ring(*b)])

    # Different alloys on the face and the inside of the rebate. The
    # leading edge turns the warm under-light onto the inside of the ring.
    profile=[(.806,-.22),(.806,-.055),(.818,-.038),(.806,-.034),
             (.806,.048),(.822,.068),(.844,.074),(.851,.061),(.883,.061),
             (.89,.084),(.9,.084),(.918,.071),(.929,.039),(.929,-.216)]
    materials=[oak,dark,brass,bark,pine,bark,ox,cedar,ox,brass,bark,oak,dark]
    for a,b,mat in zip(profile,profile[1:],materials):
        arc(a,b,mat)
    # Thin scarf joints between the eight sawn segments of the face.
    for j in range(8):
        angle=(j+.5)*tau/8
        def point(r,y,skew):
            return r*cos(angle+skew),y,.98+r*sin(angle+skew)
        w.sheet(dark,[point(r,.063,v) for r,v in (
            (.851,-.006),(.882,.004),(.882,.009),(.851,-.001))],(0,1,0))
        if j%2==0:
            x,y,z=point(.867,.061,.026)
            w.rod(ox,(x,y,z),(x,y+.009,z),.011,7)


def lattice(w,s,cedar,oak,pine,brass):
    """Interlocking octagons picked out in narrow chamfered strips."""
    x=s*1.143
    for i in range(6):
        z=.218+.304*i
        w.box(cedar,x,-.03,z,.317,.086,.037)
        if i==5:
            break
        centre=z+.152
        # Tip the small pieces at the corners into the longer stiles.
        # No muntins across the sight line in the middle of each cell.
        corners=[(x+a,.019,centre+b) for a,b in (
            (-.136,-.05),(-.05,-.136),(.05,-.136),(.136,-.05),
            (.136,.05),(.05,.136),(-.05,.136),(-.136,.05))]
        for j in (0,2,4,6):
            w.bar(pine,corners[j],corners[j+1],.018,.019)
        if i%2==0:
            for d in (-1,1):
                w.bar(oak,(x-.087*d,.01,centre-.091),(x+.087*d,.01,centre+.091),.016,.023)
            w.rod(brass,(x,.015,centre),(x,.029,centre),.019,6)
    for u in (-.134,.134):
        w.box(oak,x+u,.014,.984,.021,.044,1.577)
        w.box(pine,x+u,.037,.984,.008,.008,1.565)


def lamp(w):
    """An opal pendant, brass canopy, scalloped collar and pull chain."""
    x,y=.34,-.014
    opal=w.paint('Milk glass','ffddae',.395,.035,1.25)
    tint=w.paint('Honey rim','dc813b',.29,.064,.578)
    enamel=w.paint('Baked enamel','3c4c4a',.315,.247,.072)
    w.rod(w.tallow,(x,y,1.527),(x,y,1.763),.007,6)
    w.turn(w.bronze,x,y,[(.015,1.659),(.03,1.673),(.043,1.692),(.046,1.749)],10)
    w.turn(w.nail,x,y,[(.024,1.667),(.035,1.671),(.034,1.68)],10)
    # The flowing profile has a fluted lip. The bottom turns inward to
    # a smaller closed diffuser so the camera sees no dark hole from below.
    profile=[(.004,1.254),(.067,1.255),(.117,1.277),(.149,1.312),(.156,1.356),
             (.136,1.414),(.086,1.456),(.072,1.489)]
    def ring(radius,h):
        out=[]
        for i in range(32):
            a=i*tau/32
            r=radius*(1+.032*cos(8*a))
            out.append((x+r*cos(a),y+r*sin(a),h+.004*sin(a*8)))
        return out
    w.soft(opal,[ring(*v) for v in profile])
    w.sheet(opal,ring(*profile[0]),(0,0,-1))
    w.soft(tint,[ring(.149,1.303),ring(.153,1.316),ring(.155,1.331)])
    w.turn(enamel,x,y,[(.09,1.466),(.09,1.478),(.082,1.492),(.054,1.508),
                       (.046,1.532),(.015,1.545),(.005,1.548)],16)
    w.turn(w.nail,x,y,[(.09,1.462),(.093,1.47),(.092,1.477)],16)
    w.rod(w.bronze,(x,y,1.516),(x+.183,y,1.516),.009,6)
    w.rod(w.nail,(x+.177,y,1.517),(x+.177,y,1.185),.003,4)
    w.turn(w.brown,x+.177,y,[(.005,1.133),(.016,1.15),(.013,1.172),(.005,1.193)],8)
    w.finish('乳白硝子 • Suspended opal shade and brass switch')


def bent(w,mat,curve,n):
    """Sweep a turned hollow profile without closing the kettle spout."""
    path=[Vector(point) for point,_ in curve]
    u=Vector((0,1,0))
    rings=[]
    for i,(_,r) in enumerate(curve):
        axis=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        v=axis.cross(u).normalized()
        u=v.cross(axis).normalized()
        rings.append([path[i]+(cos(a)*u+sin(a)*v)*r for a in (tau*j/n for j in range(n))])
    w.soft(mat,rings)
    return path[-1],rings[-1]


def service(w):
    """A side-handled kyūsu, cups of tea and an iron-red lacquer tray."""
    clay=w.paint('Banko clay','793b25',.251,.098,.084)
    brown=w.paint('Russet glaze','9a4629',.219,.093,.093)
    lip=w.paint('Slip rim','d9955d',.209,.108,.107)
    cobalt=w.paint('Underglaze blue','233c68',.202,.097,.075)
    slip=w.paint('Rice porcelain','efe2bc',.215,.089,.125)
    tea=w.paint('Sencha','83742a',.129,.07,.067)
    lacquer=w.paint('Tame-nuri','722b21',.258,.066,.049)
    black=w.paint('Urushi','312322',.224,.084,.064)
    # Feet, recessed lacquer well and narrow raised return. Keep the
    # back edge inside the existing sill and the foot over its bearings.
    for x in (.132,.814):
        w.box(black,x,.233,.117,.033,.228,.017,.006)
    w.box(black,.473,.233,.136,.958,.284,.031,.044,3)
    w.box(lacquer,.473,.233,.146,.943,.276,.024,.042,3)
    w.box(black,.473,.233,.157,.923,.259,.008,.035,3)
    # Independent neck, shoulder and lid keep the two changes of gloss.
    x,y=.222,.231
    w.turn(clay,x,y,[(.079,.16),(.081,.176),(.098,.183),(.128,.209),
        (.143,.256),(.14,.292),(.118,.333),(.081,.357),(.08,.37)],20)
    w.turn(brown,x,y,[(.086,.36),(.093,.37),(.092,.377),
                      (.073,.384),(.038,.395),(.016,.399)],20)
    w.turn(lip,x,y,[(.093,.369),(.095,.373),(.093,.376)],20)
    w.turn(black,x,y,[(.018,.395),(.018,.408),(.026,.415),(.022,.427),(.003,.429)],12)
    w.rod(black,(x,y,.413),(x,y,.429),.004,6)
    for z,r in ((.255,.143),(.269,.142)):
        w.turn(lip,x,y,[(r-.001,z-.001),(r+.001,z),(r+.001,z+.0025),(r-.002,z+.003)],20)
    # Point the side handle out towards the customer. The hollow grip
    # and the spout each turn into a dark inner lip.
    for profile in [
        [((.326,.232,.224),.055),((.374,.233,.252),.045),((.391,.235,.289),.034),
         ((.406,.244,.342),.024),((.443,.25,.367),.025)],
        [((.165,.322,.275),.038),((.094,.339,.304),.032),
         ((.005,.342,.333),.023),((-.065,.345,.348),.032)]]:
        at,rim=bent(w,clay,profile,10)
        inward=(Vector(profile[-2][0])-at).normalized()*.024
        bore=[at+(p-at)*.71 for p in rim]
        w.soft(lip,[rim,bore])
        w.soft(black,[bore,[p+inward for p in bore]])
        w.sheet(w.inner,[p+inward for p in bore],-inward)
    w.finish('急須 • Side handle, spout and fitted lid')

    for j,(x,y) in enumerate(((.575,.245),(.802,.204))):
        w.turn(black,x,y,[(.058,.16),(.095,.169),(.103,.177),(.098,.182),
                          (.058,.176),(.002,.176)],14)
        # Profile turns down the inside so a narrow white rim survives
        # between the cobalt line and the recessed meniscus of the tea.
        w.turn(slip,x,y,[(.043,.176),(.046,.197),(.069,.214),(.076,.255),
                         (.079,.291),(.071,.293),(.065,.262),(.06,.236)],16)
        w.turn(cobalt,x,y,[(.079,.279),(.08,.285)],16)
        w.turn(cobalt,x,y,[(.071,.225),(.073,.232)],16)
        # Place the indigo brushwork directly on alternating faces of
        # the cup. Follow the slope of the fired wall, including the
        # small change in tangent where the shoulder meets the neck.
        for i in range(8):
            a=(2*i+.5)*tau/16
            def mark(du,dh):
                h=.254+dh
                radius=.076+(.007/.041 if h<.255 else .003/.036)*(h-.255)
                r=radius*cos(pi/16)+.0008
                return (x+r*cos(a)-du*sin(a),y+r*sin(a)+du*cos(a),h)
            for k in range(5):
                b=k*tau/5+.194*j+.09*sin(i*3)
                w.sheet(cobalt,[mark(p*cos(b)-q*sin(b),p*sin(b)+q*cos(b))
                                for p,q in ((.0016,0),(.009,-.004),(.012,.001),(.008,.004))],
                        (cos(a),sin(a),0))
        h=.267-j*.011
        w.turn(tea,x,y,[(.068,h+.003),(.062,h),(.003,h)],16)
    w.finish('湯呑 • Cobalt on rice porcelain and green tea')


def celadon(w):
    """Turned foot, leaf green crackle glaze and a ceramic collar."""
    glaze=w.paint('Celadon','548f87',.199,.097,.113)
    blue=w.paint('Deep glaze','255252',.222,.111,.067)
    edge=w.paint('Ash glaze','91af9b',.205,.124,.084)
    x,y=-.578,.229
    w.turn(blue,x,y,[(.079,.11),(.087,.116),(.084,.133),(.103,.16)],20)
    w.turn(glaze,x,y,[(.102,.158),(.131,.195),(.14,.24),(.133,.281),(.104,.324),
                     (.069,.356),(.05,.387),(.05,.438),(.061,.459)],20)
    w.turn(edge,x,y,[(.056,.446),(.065,.456),(.057,.465),(.043,.463),(.038,.447)],20)
    w.turn(blue,x,y,[(.038,.447),(.032,.417),(.005,.412)],14)
    for h,r in ((.387,.051),(.4,.051),(.325,.106)):
        w.turn(edge,x,y,[(r,h-.003),(r+.001,h),(r-.001,h+.004)],16)
    w.finish('青磁 • Ash-glazed vase with incised shoulder')


def bamboo(w,x,side,oak,pine,cedar):
    """An inset, carved bamboo screen on each of the front sliding doors."""
    blade=w.paint('Wax on maple','855332',.539,.033,.075)
    node=w.paint('Light heartwood','cd9657',.585,.032,.105)
    y=-.095
    for direction in (-1,1):
        w.box(oak,x+direction*.293,y,1.409,.033,.077,.659)
    for z in (1.095,1.726):
        w.box(cedar,x,y,z,.614,.077,.039)
        w.box(pine,x,y+.039,z+.009,.611,.008,.008)
    # Stalks curve as they rise. The cross sections neck down under
    # each node and widen again at the sheath scar.
    def point(u,h,depth=0):
        # The pattern follows the two different cuts of the board.
        # Both outer stiles remain straight and the stalks stay housed
        # in the sill even where the grain changes direction.
        if side<0:
            u=.93*u+.024*sin(12*h)
            h+=.027*sin(tau*h/.628)
        return x+u*side,y+depth,1.097+h
    for i,stem in enumerate((
        [(-.18,0),(-.131,.156),(-.074,.28),(.023,.451),(.069,.628)],
        [(.197,0),(.146,.192),(.097,.372),(.118,.624)])):
        for j,(u,z) in enumerate(stem[:-1]):
            a,b=point(u,z),point(*stem[j+1])
            w.bar(oak,a,b,.022 if i else .029,.044)
            w.box(node,a[0],y+.012,a[2]+.018,.036,.029,.011)
    for root,tip,sprays in [
        ((-.1,.218),(-.264,.369),[(-.263,.245),(-.143,.298),(-.222,.436)]),
        ((-.041,.329),(.207,.45),[(.274,.332),(.132,.287),(.266,.508)]),
        ((.026,.48),(-.128,.536),[(-.248,.458),(-.103,.406),(-.242,.581)]),
        ((.163,.14),(.041,.174),[(.003,.061),(-.072,.201),(.061,.258)])]:
        w.bar(oak,point(*root),point(*tip),.012,.022)
        for j,end in enumerate(sprays):
            if side<0 and j==1 and root[0]<0:
                continue
            start=Vector(point(*tip,.008+j*.002))
            dest=Vector(point(*end,.009))
            normal=Vector((0,1,0))
            width=(dest-start).cross(normal).normalized()*.019
            belly=start.lerp(dest,.393)+Vector((0,0,.009))
            rib=belly+normal*.016
            for sign in (-1,1):
                edge=belly+sign*width
                w.sheet(blade if sign==1 else oak,[start,edge,dest,rib],normal)
                w.sheet(oak,[start,edge,dest,rib],-normal)


def pull(w,x,brass,iron):
    """Age-darkened grip with a worn centre and spun end plates."""
    y=-.039
    collar=w.paint('Pull collar','d29b58',.262,.67,.122)
    for t in (-1,1):
        z=1.144+t*.134
        w.rod(iron,(x,-.086,z),(x,-.061,z),.034,10)
        w.rod(collar,(x,-.062,z),(x,y,z),.022,10)
        w.turn(brass,x,y,[(.018,z-.028),(.022,z-.022),(.022,z+.014),(.018,z+.027)],10)
    w.turn(collar,x,y,[(.016,1.022),(.013,1.061),(.014,1.179),
                        (.017,1.231),(.016,1.279)],10)


def entrance(w,cedar,oak,dark,pine,brass,iron):
    """Inset bronze drainage grille, post shoes and shelter for the projecting lamp."""
    nickel=w.paint('Brushed bronze','87704e',.341,.582,.058)
    tile=w.paint('Mottled slate','81786d',.669,.09,.031)
    w.box(w.tallow,0,.339,.118,1.31,.238,.01,.017)
    for s in (-1,1):
        w.box(nickel,0,.34+s*.116,.124,1.318,.019,.011)
        w.box(nickel,.651*s,.34,.124,.014,.217,.011)
        for dx in (.19,.556):
            w.box(iron,s*dx,.34,.126,.015,.225,.016)
        for row in range(3):
            w.box(tile,s*.952,.529-row*.019,.119,.493,.007,.004)
        x=s*1.389
        w.box(iron,x,.029,.507,.188,.255,.098,.019)
        w.box(nickel,x,.031,.561,.2,.261,.017,.015)
        w.box(nickel,x,.028,.417,.195,.268,.018,.015)
        for dx in (-.046,.046):
            w.rod(brass,(x+dx,.145,.51),(x+dx,.166,.51),.012,6)
        # A chamfered tongue on the projecting post. Narrow beads mark
        # the join between the shoe and the first unweathered wood.
        for sign in (-1,1):
            u=x+sign*.077
            w.box(oak,u,.134,1.442,.031,.047,1.766,.006)
            w.box(pine,u,.16,1.442,.013,.007,1.751)
    for j in range(-4,5):
        w.box(nickel,0,.34+j*.023,.129,1.283,.012,.011)
    w.finish('青銅 • Ribbed grate, post shoes and raised beads')

    x,y,h=-1.347,.314,1.797
    cap=w.paint('Copper salts','536c63',.407,.505,.093)
    # The upturned corners of a pressed copper cap shelter the lettering.
    def corner(a):
        return [(a*u,a*v) for u,v in (
            (-.908,-1),(.908,-1),(1,-.915),(1,.915),(.908,1),(-.908,1),(-1,.915),(-1,-.915))]
    w.loft(cap,[[(x+u,y+v,h+z+.007*cos(2*pi*u)) for u,v in corner(r)]
                for z,r in ((-.021,.177),(-.015,.214),(-.006,.213),(.016,.166),
                            (.07,.054),(.079,.038))])
    w.turn(brass,x,y,[(.041,h+.069),(.047,h+.075),(.033,h+.083),(.024,h+.108),(.007,h+.127)],12)
    for s in (-1,1):
        for u in (-1,1):
            w.rod(brass,(x+s*.143,y+.148*u,1.732),(x+s*.143,y+.148*u,1.792),.017,7)
    w.box(iron,x,.314,.991,.262,.291,.031,.018)
    w.turn(brass,x,.314,[(.006,.916),(.021,.935),(.019,.953),(.038,.971),(.039,.993)],10)
    w.finish('雨蓋 • Spun copper hood and turned boss')
