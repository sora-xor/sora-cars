"""Upper rooms and curved projecting eaves. Metres, +Y toward the street."""
from math import cos, sin, pi, tau
from pathlib import Path
import runpy

Smith = runpy.run_path(str(Path(__file__).resolve().parent.parent/'amadare/fittings.py'))['Smith']

CARVING = runpy.run_path(str(Path(__file__).resolve().parent/'carving.py'))


def mukuriyane():
    """Projecting copper roof. The back 1.3 m sits in the existing roof."""
    w=Smith('起り屋根')
    lime=w.paint('Shikkui infill','fae6c4',.87,.016,.186)
    paper=w.paint('Transom paper','ffc179',.74,.012,.752)
    aged=w.paint('Unpainted hinoki','995c39',.61,.026,.097)
    plum=w.paint('Oxide','813926',.51,.031,.091)
    copper=[w.paint('Copper %s'%j,c,.43,.492,.066) for j,c in
            enumerate(('465558','4d6362','34484b','597475'))]
    # A shallow arched bargeboard with diminishing spring toward each eave.
    # Sections follow x along the roof. Seams run from the wall to the drip.
    def crown(x):
        t=min(1,abs(x)/2.4)
        return .277+.91*(1-t**1.53)**1.61
    def rib(mat,back,nose,bottom,top,slope=.0):
        def section(x):
            z=crown(x)
            return [(x,y,z+h-y*slope) for y,h in
                    ((back,bottom),(nose,bottom),(nose,top),(back,top))]
        w.loft(mat,[section(j*.15) for j in range(-16,17)])
    rib(w.inner,-1.33,.348,-.177,-.069,.102)
    rib(copper[0],-1.342,.445,-.078,.036,.102)
    rib(w.cedar,.29,.421,-.252,-.061)
    rib(w.wood,.411,.439,-.133,-.089)
    rib(plum,.417,.443,-.238,-.187)
    rib(w.flashing,.432,.464,-.072,-.035)
    rib(w.patina,.427,.468,-.037,-.012)
    # Individual copper sheets with folded joints. Their back edge rises
    # into the existing eave. The underside remains closed from low views.
    for i in range(-8,9):
        x=i*.30
        def surface(v,y,h):
            return (v,y,crown(v)-y*.102+h)
        w.bar(copper[(i+1)%4],surface(x,-1.341,.054),surface(x,.454,.054),.035,.053)
        if i==8: continue
        for a,b in ((x,x+.15),(x+.15,x+.30)):
            w.sheet(copper[(i*3+1)%4],[surface(u,t,.041)
                    for u,t in ((a,-1.33),(b,-1.33),(b,.43),(a,.43))],(0,0,1))
        x+=.15
        w.bar(aged if i%3 else w.cedar,surface(x,-1.138,-.219),surface(x,.278,-.219),.094,.105)
        w.box(w.wood,x,.275,crown(x)-.249,.081,.03,.084)
    w.finish('01 • Swept copper roof with standing seams and cedar rafters')

    # Deep shaded lime wings. A pair of lattice vents leaves the translucent
    # rectangle in the centre, tucked behind a projecting row of lintels.
    for j in range(-14,14):
        a=j*.15
        b=a+.15
        if abs(a+.075)<.6: continue
        points=[(a,-.135,-.019),(b,-.135,-.019),
                (b,-.135,crown(b)-.144),(a,-.135,crown(a)-.144)]
        w.sheet(lime,points,(0,1,0))
    w.box(w.brown,0,-.488,-.046,4.404,1.66,.131)
    w.box(w.cedar,0,.272,-.082,4.451,.226,.18,.014)
    w.box(aged,0,.395,-.03,4.459,.041,.041)
    w.box(w.iron,0,.389,-.134,4.407,.023,.037)
    w.box(paper,0,-.157,.468,1.254,.056,.954)
    for side in (-1,1):
        for dx in (.655,1.164,1.717):
            x=side*dx
            h=crown(dx)-.132
            w.box(w.cedar,x,-.052,h/2,.13,.224,h)
            w.box(w.wood,x,.052,h/2,.025,.048,h)
        # Each end bracket is tenoned into the underside of the rake.
        x=side*1.934
        w.box(w.brown,x,-.423,-.169,.187,1.638,.119,.015)
        w.box(plum,x,.213,-.244,.326,.234,.098)
        w.bar(aged,(x,-.688,-.47),(x,.242,-.214),.161,.108)
        w.box(w.iron,x,.387,-.148,.178,.049,.224)
        w.boss(x,.413,-.151,.065)
        w.bar(w.cedar,(side*.701,.037,.123),(side*1.58,.037,.314),.16,.094)
        w.box(w.brown,side*2.311,.305,.108,.172,.264,.159)
        w.boss(side*2.311,.436,.11,.059)
    w.finish('02 • White plaster wings, twin braces and bronze end plates')

    for i in range(-5,6):
        x=i*.109
        h=crown(x)-.115
        mat=aged if i%2 else w.cedar
        if abs(i)==5:
            w.box(mat,x,-.047,h*.5,.045,.145,h)
        else:
            w.box(mat,x,-.047,.156,.045,.145,.312)
            w.box(mat,x,-.047,(.63+h)*.5,.045,.145,h-.63)
    for z in (.086,.65,.827):
        w.box(w.cedar,0,.011,z,1.369,.131,.061)
    for s in (-1,1):
        w.bar(w.brown,(s*.032,.396,.832),(s*.257,.396,.898),.103,.067)
    w.box(w.cedar,0,.374,.903,.144,.189,.343,.013)
    w.rod(w.patina,(0,-1.34,1.379),(0,.467,1.196),.096,12)
    w.rod(w.bronze,(0,.424,1.201),(0,.499,1.195),.119,12)
    w.boss(0,.504,1.195,.078)
    w.finish('03 • Lattice clerestory, key block and curved ridge roll')
    CARVING['pine'](w)
    CARVING['pendant'](w)
    CARVING['sweep'](w,crown)


def tatekoshi():
    """A narrow oak privacy screen, closed to the hip, slatted above."""
    w=Smith('竪格子')
    luminous=w.paint('Oiled paper','ffb766',.73,.017,.64)
    bark=w.paint('Sun darkened oak','955c3d',.592,.023,.088)
    red=w.paint('Burnt red stain','803a28',.57,.038,.065)
    straw=w.paint('Honey grain','c18858',.6,.03,.101)
    # The slats are clipped against a recessed sliding paper panel. A
    # quarter of the span remains open to preserve the room behind it.
    w.box(luminous,-.078,-.074,1.405,.537,.029,1.176)
    for s in (-1,1):
        x=s*.354
        w.box(w.brown,x,0,1.04,.089,.127,2.08,.009)
        w.box(bark,x-s*.041,.049,1.04,.022,.052,2.02)
        for z in (.052,1.013,2.016):
            w.box(w.bronze,x,-.106,z,.081,.313,.067)
            w.rod(w.nail,(x,.044,z),(x,.077,z),.023,7)
    for z in (.062,.783,1.926,2.034):
        w.box(w.cedar,0,.011,z,.807,.121,.088)
        w.box(straw,0,.068,z+.024,.789,.026,.017)
    for i in range(-4,5):
        x=i*.068
        w.box((w.cedar,bark,red)[i%3],x,.011,1.354,.029 if i%3 else .041,.102,1.104,.005)
        if i%3==0:
            w.box(straw,x-.011,.061,1.359,.009,.019,1.06)
    for z in (1.122,1.573):
        w.box(w.brown,0,-.035,z,.712,.044,.051)
    w.finish('01 • Raked oak battens and illuminated paper slider')

    w.box(w.inner,0,-.038,.422,.711,.046,.716)
    for i in range(-2,3):
        w.box((red,bark,w.cedar)[i%3],i*.127,-.011,.421,.12,.058,.646)
    for s in (-1,1):
        for z in (.203,.627):
            x=s*.291
            w.box(w.tallow,x,.039,z,.127,.047,.081,.009)
            w.rod(w.nail,(x,.057,z),(x,.08,z),.021,8)
    w.box(w.brown,0,.027,.434,.627,.086,.063)
    w.boss(0,.105,.425,.051)
    w.box(w.patina,0,.015,2.092,.851,.196,.043)
    w.box(w.flashing,0,.112,2.087,.856,.027,.023)
    w.finish('02 • Panelled foot, hinge straps and weathering cap')
    CARVING['shutters'](w)


def udegi():
    """A 4.48 m lintel under two service cables, on cleated brackets."""
    w=Smith('腕木')
    rubber=w.paint('Weathered rubber','252225',.57,.16,.013)
    porcelain=w.paint('Glazed porcelain','c6c4ab',.236,.096,.121)
    cedar=w.paint('Aged sapwood','9c6037',.59,.026,.084)
    w.box(w.brown,0,-.023,-.045,4.48,.239,.177,.011)
    w.box(w.cedar,0,.088,-.112,4.49,.082,.094)
    w.box(w.wood,0,.128,-.079,4.5,.03,.023)
    w.box(w.patina,0,-.527,.006,4.523,1.344,.042)
    w.box(w.flashing,0,.141,.026,4.533,.019,.037)
    for i in range(-6,7):
        x=i*.345
        w.box(cedar if i%3 else w.cedar,x,-.49,-.146,.105,1.365,.119)
        w.box(w.wood,x,.194,-.146,.098,.027,.097,.006)
    for s in (-1,1):
        x=s*1.725
        w.box(w.brown,x,-.925,-.346,.181,.336,.626)
        w.box(cedar,x,.091,-.207,.254,.257,.144,.019)
        w.box(w.iron,x,.224,-.187,.227,.042,.155)
        w.boss(x,.25,-.191,.048)
    w.finish('01 • Pigmented rafter ends and counterbraced lintel')
    for i in range(2):
        h=.013-i*.126
        for s in (-1,1):
            x=2.083*s
            w.rod(w.tallow,(x,.048,h),(x,.343,h),.023,7)
            w.rod(porcelain,(x,.241,h),(x,.322,h),.051,8)
            w.rod(w.iron,(x,.277,h),(x,.299,h),.054,8)
        def point(t):
            k=(1-t*t)
            return (2.083*t,.303+.048*k+.021*i,h-(.327+.081*i)*k)
        w.tube(rubber,[point(j/9) for j in range(-9,10)],.014 if i else .019,6)
    w.box(w.tallow,2.081,.163,-.04,.154,.125,.229,.016)
    w.box(w.sheeting,2.081,.23,-.04,.144,.023,.193)
    w.finish('02 • Porcelain spools and two sagging cables')
    CARVING['eave_tiles'](w)
    CARVING['corbels'](w)
