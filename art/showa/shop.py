"""喫茶あかね • Akane coffee house and residence, 1986.

Origin at the sill, with the street along +Y. The lettering and painted
glass are drawn here as geometry so the small signs need no font atlas.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import runpy

from mathutils import Vector

kit = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/machiya.py'),
                     init_globals={'CART_KIT': True, 'PREFIX': 'Akane • '})
Assembly, finish = kit['Assembly'], kit['finish']
rng = Random(863)
grout = finish('Buff mortar', '765953')
clay = [finish('Fired brick %d' % i, c, .57) for i,c in enumerate(('a75536','90452e','b76746','a85038'))]
stucco = finish('Aged stucco', 'b69875', .78)
ivory = finish('Glazed ivory', 'e3cea9', .37)
charcoal = finish('Slate', '34353b')
bronze = finish('Sash bronze', '553326', .28, .55)
walnut = finish('Walnut', '512620', .39, .05, .14)
oak = finish('Varnish', 'ba6a34', .28, .07, .21)
ebony = finish('Ebonized wood', '251e20', .4)
velour = finish('Buttoned velour', '9b3023', .71, 0, .16)
zinc = finish('Storm pipe', '909186', .49, .54)
brass = finish('Polished rail', 'e4ad5b', .24, .73, .14)
copper = finish('Weathered copper','33635c', .42,.36)
red = finish('Acrylic red','942023', .46, .03, .27)
canvas = finish('Canvas', 'bd2e36', .74, 0, .19)
canvas['dye'] = True
piping = finish('Gold braid','ffe3a2', .62, .02, .42)
pearl = finish('Painted glass', 'fff3c9', .27, 0, 1.25)
shade = finish('Milk glass', 'ffd992', .27, 0, 3.45)
amber = finish('Amber bead', 'ff963b', .22, .06, 1.78)
glaze = finish('Leadlight green', '69b594', .28, .14, .77)
ruby = finish('Leadlight wine', 'c62926', .29, .11, .73)
warm = finish('Smoke and light','ed9855', .43,.01,.63)
sky = finish('Window reflection','394343', .22,.47)
cobalt = finish('Enamel saucer','3b7775',.27,.07,.35)
leaf = finish('Broad leaves','306039', .5)
lime = finish('Young leaves','709039', .5)


def upper():
    a = Assembly('01  Office • parapet and vented tile wall')
    a.box(grout,0,-4.89,1.7,6.84,6.12,3.4)
    a.box(stucco,0,-4.04,5.13,6.84,7.82,3.94)
    a.box(charcoal,0,-4,7.123,6.9,8,.11)
    for z, height, m in ((6.74,.28,copper),(6.94,.15,ivory),(7.065,.088,bronze)):
        a.box(m,0,-.018,z,6.88,.35,height)
    for x in (-3.15,0,3.15):
        a.box(grout,x,-.03,5.32,.56,.24,2.63)
        for k in range(18):
            a.box(clay[rng.randrange(4)],x,.096,4.084+k*.145,.53,.047,.132)
        for s in (-1,1):
            a.box(ivory,x+s*.262,.104,5.28,.049,.114,2.63)
    for s in (-1,1):
        a.box(stucco,3.29*s,-.86,1.7,.26,1.92,3.4)
        for i in range(4):
            y = -1.3 - i*1.81
            a.box(bronze,s*3.412,y,5.21,.066,1.32,1.62)
            a.box(sky,s*3.443,y,5.24,.013,1.22,1.45)
            a.box(zinc,s*3.435,y,5.24,.03,.055,1.47)
        for z in (3.12,4.09,6.51):
            a.box(copper,s*3.407,-3.97,z,.066,7.95,.09)
    a.build()

    a = Assembly('02  •  Butterfly blinds, hanging rails and downpipes')
    for s in (-1,1):
        x = s * 1.57
        a.box(ebony,x,-.063,5.265,2.588,.111,2.324)
        for j in range(4):
            u = x + (j-1.5)*.634
            a.box(sky if s>0 else warm,u,-.007,5.29,.58,.048,2.15)
            a.box(bronze,u,.021,5.98,.59,.071,.046)
            a.box(glaze if s>0 else amber,u,.012,6.15,.47,.039,.195)
            # Venetian blinds stop at different levels on the two floors.
            for k in range([8,7,11,14][j] if s < 0 else [4,4,5,5][j]):
                a.box(ivory if s<0 else zinc,u,.055,5.876-k*.074,.575,.055,.04)
            a.box(ivory,u+.26,.056,5.06,.012,.028,1.79)
        a.box(ivory,x,.084,6.404,2.65,.379,.137)
        a.box(ebony,x,.101,4.146,2.705,.44,.173)
        a.box(copper,x,.301,4.21,2.701,.076,.135)
        for z in (4.27,4.87):
            a.tube(bronze,(x-1.33,.322,z),(x+1.33,.322,z),.029)
        a.tube(brass,(x-1.33,.322,4.91),(x+1.33,.322,4.91),.019)
        for j in range(16):
            a.box(bronze,x+1.31-j*.174,.322,4.57,.027,.027,.605)
        a.tube(zinc,(s*3.376,.197,.04),(s*3.376,.197,6.78),.056)
        for j in range(7):
            x = s * 3.376
            a.tube(bronze,(x,.197,.182+j),(x,.197,.256+j),.063)
    a.build()


def paint(part, mat, lines, scale, offset, side=0, weight=.73):
    """Tapered brush paths. The point grid reads from top left."""
    def point(p):
        x,y,z = offset
        u,v = p * scale / 10
        return (x,y+u*side,z-v) if side else (x-u,y,z-v)
    for line in lines:
        points = [Vector(p) for p in line]
        left = []
        for i,p in enumerate(points):
            tangent = (points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
            normal = Vector((tangent.y,-tangent.x))*weight*(.33 if i in (0,len(points)-1) else .55)
            end = [point(p-normal),point(p+normal)]
            if i:
                part.sheet(mat, [left[0],left[1],end[1],end[0]], (side,0,0) if side else (0,1,0))
            left = end


AKANE = [
    [[(1,2.95),(3.7,2.89),(8,2.05)],[(4.5,.38),(3.6,3.13),(3.57,5.6),(4.3,8.67)],
     [(6.66,3.28),(5.85,5.57),(4.45,7.25),(2.5,8.52),(1.38,8.43),(.98,7.19),(1.67,5.92),
      (3.57,4.84),(5.96,4.32),(7.65,4.49),(8.83,5.32),(9.11,6.71),(8.52,7.99),(7.24,8.84),(5.91,9.23)]],
    [[(.32,3.96),(3.65,3.36),(5.09,3.46),(5.76,4.34),(5.6,6.23),(4.92,8.19),(4.29,8.78),(2.87,7.96)],
     [(3.91,.51),(3.01,4.01),(.8,8.58)],[(7.03,2.16),(8.39,3.68),(9.37,5.72)]],
    [[(.48,3.37),(3.34,2.66),(.28,7.81)],[(3.13,.37),(2.69,5.12),(2.9,9.5)],
     [(1.26,6.39),(3.9,3.51),(5.62,2.32),(6.83,2.01),(7.83,2.45),(8.26,4.03),(8.21,6.81),
      (7.63,8.25),(6.55,8.87),(5.12,8.59),(4.88,7.68),(5.72,6.92),(7.15,6.77),(8.74,7.45),(9.66,8.54)]]
]
KISSA = [
    [[(.52,6.41),(.52,1.78),(2.07,1.78),(2.07,6.31)],[(.36,5.74),(2.41,5.74)],
     [(2.67,1.64),(5.59,1.41)],[(4.1,.3),(4.15,5.25)],[(2.85,3.18),(5.51,2.9)],[(2.71,4.98),(5.61,4.4)],
     [(5.94,1.12),(9.28,.89),(9,4.61),(8.68,5.13),(7.48,4.8)],[(7.28,1.15),(6.99,3.25),(5.88,5.01)],
     [(2.34,6.66),(9.34,6.21)],[(5.97,5.06),(5.21,7.68),(3.86,8.87),(2.27,9.49)],[(5.41,6.48),(7.11,8.32),(9.62,9.22)]],
    [[(.69,1.76),(9.2,1.42)],[(2.82,.28),(3.38,2.88)],[(7.02,.19),(6.53,2.69)],
     [(5.11,2.28),(3.36,4.01),(.31,5.52)],[(5,2.59),(6.72,3.91),(9.7,5.11)],
     [(1.81,6.08),(8.24,5.72)],[(5.08,4.42),(4.87,9.76)],[(3.3,7.12),(1.16,9.01)],[(6.54,6.91),(8.92,8.83)]]
]


def fascia():
    a = Assembly('03  •  Painted signboard and two-sided enamel lightbox')
    a.box(ebony,0,-.31,3.52,6.72,1.16,1.04)
    a.box(copper,0,.24,3.51,6.5,.168,.81)
    for z in (3.067,3.949):
        a.box(brass,0,.299,z,6.685,.103,.065)
    for side in (-1,1):
        for z in (3.43,3.58):
            a.box(brass,side*1.98,.346,z,1.185,.044,.026)
    for i, letter in enumerate(AKANE):
        paint(a,pearl,letter,.75,(1.223-.85*i,.365,3.879),weight=.88)
    # A projecting sign is visible far down the street, from both directions.
    for z in (3.17,5.43):
        a.box(bronze,2.96,.739,z,.13,1.13,.096)
    a.box(ebony,2.96,.89,4.22,.248,.793,2.44)
    for side in (-1,1):
        u = 2.96 + side*.132
        a.box(pearl,u,.89,4.554,.028,.713,1.65)
        a.box(red,u,.89,3.39,.028,.713,.63)
        for i, letter in enumerate(KISSA):
            paint(a,walnut,letter,.617,(u+side*.019,.89-side*.309,5.241-.704*i),side,.65)
        # Porcelain cup with a rising trace of steam.
        paint(a,pearl,[[(1,8.34),(8,8.34)],[(2,4),(2.62,6.71),(3.51,7.41),(5.41,7.41),(6.31,6.71),(7,4),(1.67,4)],
                  [(6.77,4.51),(8.33,4.43),(8.86,5.51),(8.15,6.37),(6.52,6.47)],
                  [(4.48,3.19),(4.86,2.17),(4.21,1.41),(4.63,.43)]],
              .569,(u+side*.019,.89-side*.284,3.67),side,.67)
    a.box(red,2.96,1.292,4.22,.212,.014,2.33)
    a.build()


def awning():
    a = Assembly('04  •  Scalloped retractable awning')
    for i in range(14):
        x = -3.08+i*.44
        arc = []
        for j in range(6):
            t = (j/5)*pi/2
            arc.append((.25+.92*sin(t),2.34+.712*cos(t)))
        for (y,z),(v,h) in zip(arc,arc[1:]):
            # The two edges are the cream selvedge. The shadow face
            # underneath keeps the canvas opaque from a low camera.
            for x0,x1,mat in [(x,x+.414,canvas),(x+.414,x+.44,piping)]:
                a.sheet(mat,[(x0,y,z),(x1,y,z),(x1,v,h),(x0,v,h)],(0,1,1))
            a.sheet(red,[(x,y,z),(x+.44,y,z),(x+.44,v,h),(x,v,h)],(0,-1,-1))
        for j in range(8):
            x0,x1 = x+j*.055,x+(j+1)*.055
            z0,z1 = [2.23-.094*sin(pi*t/8) for t in (j,j+1)]
            for mat,z,h,k,l in [(canvas,2.34,2.34,z0,z1),(piping,z0,z1,z0-.026,z1-.026)]:
                a.sheet(mat,[(x0,1.17,z),(x1,1.17,h),(x1,1.17,l),(x0,1.17,k)],(0,1,0))
    for s in (-1,1):
        x = s*3.077
        a.sheet(red,[(x,y,z) for y,z in arc]+[(x,.25,2.34)],(s,0,0))
        a.tube(bronze,(x,.15,2.11),(x,1.155,2.33),.022)
        a.tube(bronze,(x,.15,2.85),(x,1.155,2.33),.022)
    a.tube(brass,(-3.08,1.14,2.317),(3.08,1.14,2.317),.027)
    a.build()


def shopfront():
    a = Assembly('05  •  Bronze storefront, fanlights and tiled apron')
    a.box(walnut,0,-.83,2.743,6.48,2.23,.6)
    a.box(ebony,0,-.84,.031,6.6,2.66,.062)
    a.box(ivory,0,.308,.052,6.6,.368,.03)
    for x in (-3.19,3.19):
        a.box(grout,x,-.818,1.48,.32,2.064,2.96)
        for j in range(18):
            a.box(clay[rng.randrange(4)],x,.23,.095+j*.159,.32,.068,.14)
        for s in (-1,1):
            a.box(copper,x+.15*s,.269,1.468,.043,.087,2.89)
        a.tube(bronze,(x,.195,1.93),(x,.38,1.93),.054)
        a.lathe(shade,x,.38,1.93,[(-.18,.079),(-.14,.106),(.14,.106),(.18,.079)],12)
        for v in (-.16,.16):
            a.lathe(brass,x,.38,1.93+v,[(-.02,.13),(.023,.12)],10)
    for x in (-3.049,-1.13,.055,1.974,3.011):
        a.box(bronze,x,-.08,1.263,.107,.22,2.448)
        a.box(brass,x,.044,1.27,.024,.064,2.381)
    for x in (-2.093,1.012):
        a.box(ebony,x,-.074,.363,1.87,.28,.598)
        for j in range(9):
            u = x-.818+.205*j
            a.box(walnut,u,.079,.356,.189,.056,.495)
            a.box(bronze,u,.015,2.186,.035,.055,.476)
            # Leaded transom of amber lozenges with a band of green glass.
            for dz in (-.13,.13):
                z = 2.201+dz
                a.box(glaze if dz<0 else warm,u+.092,-.036,z,.176,.026,.222)
                a.sheet(ruby if j%3==1 else amber,
                        [(u,.004,z),(u+.09,.004,z+.115),(u+.18,.004,z),(u+.09,.004,z-.115)],(0,1,0))
        a.box(oak,x,.04,.661,1.903,.25,.073)
        a.box(brass,x,.168,.651,1.877,.018,.031)
        a.box(bronze,x,.006,1.937,1.881,.087,.098)
        a.box(bronze,x,.006,2.199,1.881,.087,.033)
        a.box(bronze,x,.006,1.289,.059,.087,1.35)
        for v in (-.449,.449):
            a.box(zinc,x+v,.059,1.831,.831,.018,.021)
    # Recessed doorway, panelled kickplate and a tall pull handle.
    a.box(ivory,-.53,-.26,.087,1.126,1.217,.08)
    a.box(walnut,-.53,-.679,.428,1.115,.081,.593)
    a.box(brass,-.53,-.607,.237,1.072,.025,.129)
    a.box(amber,-.53,-.673,2.285,1.095,.035,.246)
    for s in (-1,1):
        x = -.53+.494*s
        a.box(oak,x,-.676,1.349,.101,.098,1.617)
        for z in (1.105,1.675):
            a.box(brass,x,-.573,z,.031,.123,.061)
        a.tube(brass,(x,-.523,1.086),(x,-.523,1.697),.024)
    for z in (.75,2.085):
        a.box(oak,-.53,-.68,z,1.096,.095,.147)
    for i in range(8):
        a.box(bronze,-.967+i*.125,-.68,1.731,.025,.049,.599)
    a.box(bronze,-.53,-.669,1.443,1.066,.049,.042)
    a.build()


def interior():
    a = Assembly('06  •  Back bar, pendant shades and turned stools')
    a.box(warm,0,-1.809,1.229,6.464,.091,2.429)
    for j in range(20):
        a.box(oak,j*.317-3.015,-1.748,1.286,.024,.041,2.326)
    a.box(ebony,0,-1.354,.573,6.39,.482,1.03)
    a.box(oak,0,-1.309,1.083,6.38,.686,.076)
    a.box(walnut,0,-1.682,1.62,6.28,.276,.059)
    a.box(brass,0,-1.527,1.612,6.28,.061,.029)
    for j in range(20):
        x = -2.85+j*.289
        h = 1.677 if j%4 else 1.144
        r = rng.uniform(.031,.071)
        a.lathe(rng.choice([glaze,ruby,cobalt,bronze,ivory]),x,-1.627,h,
                [(0,r),(.161,r),(.189,r*.5),(.236,r*.5)],7)
        a.tube(brass,(x,-1.627,h+.236),(x,-1.627,h+.273),r*.57,6)
    for j in range(5):
        x=-2.75+j*1.16
        a.tube(ebony,(x,-.643,2.461),(x,-.643,1.911),.016,6)
        a.lathe(copper,x,-.643,1.837,[(-.024,.223),(.021,.215),(.113,.078),(.174,.037)])
        a.lathe(shade,x,-.643,1.812,[(-.106,.052),(-.063,.108),(-.013,.121),(.012,.151)])
        if j==2: continue
        # Chrome swivel base, foot ring and upholstered seat.
        a.lathe(bronze,x,-.785,.068,[(0,.22),(.048,.18),(.075,.041),(.58,.041)],10)
        a.lathe(brass,x,-.785,.345,[(0,.138),(.028,.138)],10,False)
        a.lathe(velour,x,-.785,.693,[(-.057,.151),(-.025,.22),(.063,.22),(.101,.188)],10)
        a.tube(bronze,(x,-.576,.667),(x,-.576,1.04),.025)
        a.box(velour,x,-.565,.995,.421,.093,.175)
    for x in (-1.675,1.457):
        a.lathe(brass,x,-.394,.717,[(0,.045),(.227,.045),(.25,.238)])
        a.lathe(walnut,x,-.394,.952,[(0,.318),(.042,.318)])
        for u in (-.158,.158):
            a.lathe(pearl,x+u,-.394,1,[(0,.105),(.017,.104),(.021,.051),(.105,.071)],8)
            a.tube(ebony,(x+u,-.394,1.104),(x+u,-.394,1.108),.058)
    a.build()


def case():
    a = Assembly('07  •  Brass cabinet of wax food samples')
    x = 2.476
    a.box(ebony,x,-.077,1.076,.951,.614,2.052)
    a.box(warm,x,.236,1.241,.856,.035,1.62)
    for s in (-1,1):
        a.box(bronze,x+.432*s,.402,1.15,.049,.417,1.912)
        a.box(brass,x+.432*s,.594,1.15,.03,.066,1.904)
    for j in range(4):
        z=.466+j*.393
        a.box(walnut,x,.388,z,.903,.419,.052)
        a.box(brass,x,.595,z,.911,.041,.026)
        a.box(shade,x,.369,z+.335,.854,.049,.026)
        for s in (-1,1):
            u = x + s*.198
            a.box(pearl,u,.559,z+.049,.148,.015,.047)
            a.box(ebony,u,.569,z+.057,.104,.006,.009)
            a.lathe(ivory,u,.386,z+.03,[(0,.069),(.04,.146),(.052,.145)],10)
            if j==3:
                a.lathe(glaze if s<0 else amber,u,.386,z+.082,
                        [(0,.056),(.027,.039),(.171,.069)],8)
                a.lathe(pearl,u,.386,z+.246,[(0,.068),(.039,.056),(.061,.016)],8)
                a.tube(ruby,(u,.386,z+.296),(u,.386,z+.321),.022)
            elif j==2:
                for k in range(3):
                    a.box(oak if k!=1 else velour,u,.395,z+.104+k*.03,.17,.18,.03)
            elif j==1:
                a.lathe(amber,u,.393,z+.08,[(0,.093),(.047,.119),(.09,.025)],9)
                a.box(ruby,u,.473,z+.146,.109,.021,.02)
            else:
                a.lathe(cobalt,u,.386,z+.08,[(0,.072),(.112,.103)],8)
                a.tube(ebony,(u,.386,z+.19),(u,.386,z+.196),.088)
    a.box(copper,x,.383,1.989,.928,.452,.128)
    a.build()


def doorstep():
    a = Assembly('08  •  Chalkboard menu and potted foliage')
    for x in (-2.921,-1.289):
        a.lathe(clay[1],x,.317,.069,[(0,.145),(.282,.197),(.295,.231),(.372,.231)],12)
        a.tube(ebony,(x,.317,.435),(x,.317,.448),.208,12)
        for j in range(19):
            angle, r = tau*j/19, rng.uniform(.119,.27)
            reach = .55 + (.282-r)*2.6 + rng.random()*.15
            start = Vector((x,.317,.43))
            middle = Vector((x+cos(angle)*r*.616,.317+sin(angle)*r*.616,reach))
            tip = Vector((x+cos(angle)*r,.317+sin(angle)*r,reach-.06))
            wing = Vector((-sin(angle),cos(angle),0))*.068
            m = lime if j%4==0 else leaf
            for normal in ((0,0,1),(0,0,-1)):
                for side in (-1,1):
                    q = middle + wing*side - Vector((0,0,.061))
                    a.sheet(m,[start,q,middle],normal)
                    a.sheet(m,[middle,q,tip],normal)
    a.box(copper,.37,.37,.543,.508,.04,.708)
    for s in (-1,1):
        x=.37+s*.251
        for v in (-1,1):
            a.beam(oak,(x,.346,.975),(x,.346+v*.19,.065),.041,.054)
    for z in (.216,.904):
        a.box(oak,.37,.392,z,.508,.069,.038)
    for j in range(7):
        a.box(piping,.416,.402,.391+.058*j,.141+.06*(j%3),.008,.011)
        a.box(piping,.206,.402,.391+.058*j,.065,.008,.011)
    a.build()


upper()
fascia()
awning()
shopfront()
interior()
case()
doorstep()
