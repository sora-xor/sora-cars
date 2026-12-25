"""買物自転車 • A step-through shopping bicycle parked on its twin-leg stand.

Metres. The front wheel is on the left (-X) and the chain case faces the
street (+Y). Each assembly is separately editable before the street bake.
"""
from math import cos, sin, pi, tau, radians
from pathlib import Path
import runpy

import bpy

Workshop = runpy.run_path(str(Path(__file__).parents[1] / 'roads' / 'coachworks.py'))['Workshop']
h = Workshop('買物自転車')
b, r, p, tube = h.box, h.rod, h.paint, h.tube

paint = p('Pearlescent enamel', '9bb7be', .29, .32)
paint['dye'] = True
pin = p('Warm gold pinstriping', 'ceac6e', .36, .29)
cream = p('Cream stripe', 'e7ddbb', .45, .07)
bright = p('Chrome', 'd5dad7', .21, .79)
steel = p('Galvanised steel', '90999a', .37, .68)
alloy = p('Cast aluminium', '8a8881', .52, .57)
dark = p('Blackened steel', '35332f', .48, .36)
basket = p('Grey dipped wire', '797f77', .43, .47)
tyre = p('Tyre rubber', '221f1c', .77, .01)
tread = p('Tread', '302e2d', .87, .01)
wall = p('Gum sidewall', 'c2ab81', .63, .015)
vinyl = p('Saddle vinyl', '482b21', .46, .015)
seam = p('Saddle welt', '754831', .54, .015)
grip = p('Grip rubber', '372821', .63, .015)
lens = p('Fluted glass', 'd2ceae', .21, .22, .09)
ruby = p('Ruby reflector', 'cc2515', .24, .23, .18)
amber = p('Amber reflector', 'e09325', .26, .12, .11)
front, rear, hub = -.53, .53, .33
crank = .106


def finish(label):
    group = bpy.context.collection
    before = set(group.objects)
    h.finish(label)
    ob, = set(group.objects)-before
    mesh = ob.data
    # Keep the joints, cap edges and folded seams sharp, but roll the light
    # over curved profiles. These same normals are retained in the street GLB.
    mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
    mesh.set_sharp_from_angle(angle=radians(53))


def spoke(a, c):
    # Ends are embedded inside the rim and hub flanges.
    u,v = h.axes(a,c)
    offsets = [.00128*(u*cos(t)+v*sin(t)) for t in (0,tau/3,2*tau/3)]
    h.loft(steel, [[(x+d.x,y+d.y,z+d.z) for d in offsets] for x,y,z in (a,c)],False)


def arc(x, radius, a, y=0):
    return x+radius*cos(a), y, hub+radius*sin(a)


def hoop(x, profile, count=36, start=0, end=tau):
    """Turn a rim section around the axle. Loop around a closed arc only
    on the wheels so the rolled ends of the mudguards remain distinct."""
    closed = end-start == tau
    prev = None
    caps = [[],[]]
    for material, radius, y in profile:
        row = h.ring([arc(x, radius, start+(end-start)*i/count, y)
                      for i in range(count+int(not closed))])
        if prev is not None:
            for i in range(count):
                j = (i+1) % len(row)
                h.face(material, [prev[i], prev[j], row[j], row[i]])
        caps[0].append(row[0])
        caps[1].append(row[-1])
        prev = row
    if not closed:
        # The final profile point repeats the first on both cut ends.
        h.face(steel,caps[0][:-1])
        h.face(steel,caps[1][:-1][::-1])


for x in (front, rear):
    # Tyre, tan gum walls, rolled rim lip, brake track and spoke bed.
    hoop(x, [(bright,.289,.009), (bright,.302,.012),
             (tyre,.305,.016), (wall,.313,.018), (tyre,.321,.015),
             (tread,.330,.006), (tread,.330,-.006), (tread,.321,-.015),
             (tyre,.313,-.018), (wall,.305,-.016), (tyre,.302,-.012),
             (steel,.289,-.009), (alloy,.289,.009)])
    r(alloy, (x,-.039,hub), (x,.039,hub), .017, 10)
    r(steel, (x,-.077,hub), (x,.077,hub), .006, 6)
    for s in (-1,1):
        r(bright, (x,s*.026,hub), (x,s*.032,hub), .029, 12)
        r(steel, (x,s*.053,hub), (x,s*.068,hub), .012, 6)
        # Two crossing sets of drawn spokes, alternating hub flanges.
        for k in range(18):
            a = (k + (.5 if s>0 else 0))*tau/18
            t = a + (.8 if k%2 else -.8)
            spoke(arc(x, .025, t, .029*s), arc(x, .291, a))
    t = -1.21
    r(pin, arc(x,.267,t), arc(x,.291,t), .0037, 5)
    r(dark, arc(x,.26,t), arc(x,.267,t), .0042, 5)
    # Amber spoke reflector on a pair of steel clips.
    a = 2.43 if x == front else -.82
    h.bar(amber, arc(x,.231,a-.147), arc(x,.231,a+.147), .009, .014)
    for t in (a-.13,a+.13):
        r(cream, arc(x,.223,t,.005), arc(x,.238,t,.005), .0027, 4)
finish('01 • Gum-wall wheels and crossed spokes')


for x, a, c, count in ((front,-.32,2.349,17), (rear,-.135,3.321,22)):
    hoop(x, [(steel,.341,.022), (bright,.344,.026), (paint,.352,.022),
             (paint,.358,.011), (paint,.358,-.011), (paint,.352,-.022),
             (bright,.344,-.026), (steel,.341,-.022), (alloy,.341,.022)],
         count, a, c)
    for s in (-1,1):
        t = a+.314
        tube(steel, [(x,s*.061,hub), arc(x,.302,t,.041*s),
                    arc(x,.346,t,.024*s)], .0039, 5)
        r(bright,arc(x,.345,t,.026*s),arc(x,.345,t,.03*s),.006,6)
# Flexible splash flap, bolted below the front mudguard.
h.loft(tyre, [[(x+u,y,z) for u,y in h.rect(0,0,.005,w)]
              for x,z,w in ((-.208,.136,.068),(-.209,.185,.074),(-.197,.249,.049))])
r(bright,(-.211,0,.171),(-.204,0,.171),.006,6)
# Ribbed red lens on the end of the rear fender.
r(dark,(.859,0,.442),(.881,0,.451),.034,10)
r(bright,(.88,0,.45),(.887,0,.452),.032,10)
r(ruby,(.886,0,.452),(.897,0,.456),.028,10)
finish('02 • Rolled mudguards and reflector')


# Double curved step-through frame and seat cluster.
for dz, radius in ((0,.020),(.088,.012)):
    tube(paint, [(-.36+dz*.20,0,.717+dz),(-.226,0,.585+dz),
                 (-.153,0,.451+dz),(-.102,0,.367+dz),(-.044,0,.317+dz),
                 (crank+dz*.25,0,.285+dz)], radius, 9)
r(paint, (crank,0,.273), (.236,0,.723), .017, 9)
# The seat tube carries a contrasting transfer and a pair of gold rings.
for height, length, mat in ((.506,.004,pin),(.515,.065,cream),
                            (.567,.006,pin),(.587,.004,pin)):
    x = crank + (height-.273)*.13/.45
    radius = .018 if mat is cream else .0184
    r(mat,(x,0,height),(x+length*.13/.45,0,height+length),radius,9)
r(bright,(.234,0,.719),(.261,0,.81),.013,8)
r(bright,(.231,0,.693),(.237,0,.718),.021,9)
r(steel,(.251,-.028,.707),(.251,.028,.707),.006,6)
for s in (-1,1):
    # Separate chain and seat stays around the rear wheel.
    tube(paint, [(crank,s*.018,.282), (.207,s*.043,.295),
                 (rear,s*.052,hub)], .010, 6)
    tube(paint, [(rear,s*.052,hub), (.387,s*.047,.534),
                 (.288,s*.032,.668), (.226,s*.012,.698)], .008, 6)
    # Leading fork offset and crown just over the front guard.
    tube(paint, [(front,.051*s,hub),(-.481,.048*s,.364),(-.46,.047*s,.403),
                 (-.387,.039*s,.638),(-.374,.033*s,.693),(-.366,0,.711)], .012, 7)
    r(bright,(-.38,s*.036,.673),(-.374,s*.033,.696),.015,7)
    # Fork-mounted brake shoes and caliper.
    r(dark,(-.401,s*.013,.587),(-.383,s*.013,.61),.007,5)
    tube(bright,[(-.395,.019*s,.602),(-.413,.045*s,.657),
                 (-.392,.035*s,.706),(-.391,0,.719)], .006, 5)
    for x in (front,rear):
        r(bright,(x,s*.068,hub),(x,s*.076,hub),.011,6)
r(bright,(-.396,0,.711),(-.347,0,.711),.01,7)
r(paint,(-.369,0,.703),(-.322,0,.858),.024,10)
for q,length,mat in ((0,.012,bright),(.023,.006,pin),(.087,.019,cream),
                     (.111,.004,pin),(.145,.016,bright)):
    r(mat,(-.369+.303*q,0,.703+q),(-.369+.303*(q+length),0,.703+q+length),.026,10)
# A dark coil of brake hose runs down to the rear drum.
tube(tyre,[(-.304,-.019,.871),(-.21,-.019,.598),(-.149,-.019,.444),
           (-.07,-.019,.407),(.113,-.018,.371),(.507,-.047,.327)],.0025,4)
r(alloy,(rear,-.052,hub),(rear,-.032,hub),.046,12)
finish('03 • Step-through frame and fork')


# Stamped, enclosed chain case. Concentric offsets form a rolled rib.
def guard(delta, y):
    return [(x+(rad+delta)*cos(a+i*pi/10), y, z+(rad+delta)*sin(a+i*pi/10))
            for x,z,rad,a in ((crank,.281,.105,pi/2),(rear,hub,.051,-pi/2))
            for i in range(11)]


profiles = [(paint,0,.063), (bright,0,.082), (paint,-.008,.088),
            (paint,-.016,.088), (alloy,-.022,.086), (paint,-.024,.086)]
prev = None
for mat,d,y in profiles:
    row = h.ring(guard(d,y)[::-1])
    if prev is not None:
        h.bridge(mat, prev, row)
    else:
        h.face(mat,row[::-1])
    prev = row
h.face(paint,prev)
r(cream,(.208,.088,.319),(.465,.088,.328),.004,5)
r(pin,(.173,.088,.307),(.433,.088,.317),.0022,4)
r(bright,(crank,-.102,.281),(crank,.102,.281),.018,10)
r(alloy,(crank,-.044,.281),(crank,.064,.281),.028,10)
for s in (-1,1):
    x,z = crank+.125*s,.281-.107*s
    h.bar(bright,(crank,.097*s,.281),(x,s*.097,z),.014,.02)
    r(steel,(x,s*.093,z),(x,.196*s,z),.01,7)
    b(dark,x,.15*s,z,.071,.086,.017,.007)
    for dx in (-.026,.026):
        b(tyre,x+dx,.15*s,z,.021,.092,.024)
        b(amber,x+dx*1.42,.15*s,z,.004,.064,.012)
for i in range(5):
    a = i*tau/5
    x,z = crank+.065*cos(a),.281+.065*sin(a)
    r(bright,(x,.085,z),(x,.09,z),.004,6)
finish('04 • Pressed chain case and rubber block pedals')

# Pressed saddle pan. The raised rear rolls down into a narrow nose.
outline = [(.112,-.013,.822),(.156,-.022,.814),(.21,-.036,.817),
           (.257,-.071,.829),(.293,-.084,.843),(.335,-.078,.853),
           (.355,-.052,.856),(.361,0,.857)]
outline += [(x,-y,z) for x,y,z in reversed(outline[:-1])]
prev = None
for mat,k,dz in ((dark,.87,-.019),(seam,1,-.012),(vinyl,1,.012),
                 (vinyl,.91,.024),(vinyl,.68,.03)):
    row = h.ring([(.248+k*(x-.248),k*y,z+dz) for x,y,z in outline])
    if prev is None:
        h.face(mat,row[::-1])
    else:
        h.bridge(mat,prev,row)
    prev = row
h.face(vinyl,prev)
for s in (-1,1):
    tube(steel,[(.178,s*.012,.807),(.255,s*.012,.777),
                (.315,s*.048,.779),(.315,s*.048,.827)],.005,5)
    tube(dark,[(.316+.015*cos(t),s*.049+.015*sin(t),.781+.048*i/21)
               for i in range(22) for t in [i*tau/7]],.003,4)
    for x,z in ((.281,.839),(.309,.847),(.331,.852)):
        r(bright,(x,.075*s,z),(x,.084*s,z),.0034,5)
# Rack platform with a wire parcel clamp pivoting on the forward crossbar.
rack = [(x,y,.728) for x,y in h.rect(.613,0,.49,.145,.027,3)]
tube(bright,rack,.006,6,True)
for s in (-1,1):
    r(steel,(.366,.031*s,.728),(.854,.031*s,.728),.004,5)
    tube(bright,[(.282,.02*s,.663),(.354,.062*s,.723),(.386,.071*s,.728)],.005,5)
    tube(steel,[(.57,.071*s,.728),(rear,.079*s,hub),
                (.786,.071*s,.728)],.0054,5)
r(bright,(.477,-.084,.741),(.477,.084,.741),.005,6)
tube(bright,[(.477,-.051,.741),(.758,-.051,.741),(.797,-.033,.756),
             (.797,.033,.756),(.758,.051,.741),(.477,.051,.741)],.005,5)
# Horse-shoe lock straddles the leading edge of the rear mudguard.
tube(dark,[(.348,-.048,.548),(.305,-.048,.612),(.292,-.033,.629),
           (.292,.033,.629),(.305,.048,.612),(.348,.048,.548)],.013,7)
r(steel,(.345,-.05,.553),(.345,.05,.553),.006,6)
b(dark,.334,.056,.586,.042,.034,.059,.008)
r(pin,(.334,.072,.589),(.334,.078,.589),.011,8)
b(tyre,.334,.078,.589,.003,.002,.013)
# Centre stand, heel lever and safety return spring.
for s in (-1,1):
    tube(steel,[(rear,s*.081,hub),(.513,s*.103,.231),(.535,s*.118,.019),
                (.516,s*.118,.006),(.478,s*.118,.006)], .006,6)
    r(bright,(rear,s*.071,hub),(rear,s*.088,hub),.014,8)
    r(steel,(.512,s*.103,.245),(.47,s*.07,.322),.005,5)
tube(dark,[(.526,-.116,.123),(.539,-.051,.049),(.539,.051,.049),
           (.526,.116,.123)],.005,5)
tube(steel,[(.533,-.118,.051),(.593,-.125,.044),(.609,-.151,.053)],.006,5)
finish('05 • Sprung saddle, parcel rack, ring lock and stand')


# Swept-back North Road bars and separate cable brake levers.
tube(bright,[(-.323,0,.844),(-.293,0,.948),(-.296,0,.977),(-.349,0,.986)],.014,8)
r(alloy,(-.349,-.015,.986),(-.349,.015,.986),.019,9)
for s in (-1,1):
    tube(bright,[(-.349,0,.986),(-.349,.063*s,.986),(-.338,.124*s,1.013),
                 (-.296,.181*s,1.035),(-.238,.207*s,1.043),
                 (-.081,.252*s,1.038)],.011,7)
    r(grip,(-.195,.22*s,1.043),(-.076,.254*s,1.038),.016,9)
    for i in range(4):
        x,y = -.186+.029*i, .221+.00836*i
        r(tyre,(x,s*y,1.043-.0012*i),(x+.004,s*(y+.0011),1.043-.0012*i),.0167,7)
    r(bright,(-.078,s*.254,1.038),(-.072,s*.256,1.038),.016,8)
    b(alloy,-.223,.205*s,1.029,.026,.047,.035,.005)
    tube(bright,[(-.223,.213*s,1.031),(-.19,.234*s,1.013),
                 (-.112,.263*s,1.007),(-.098,.265*s,1.013)],.005,6)
    tube(tyre,[(-.224,s*.209,1.019),(-.301,s*.207,.991),(-.382,s*.16,.941),
               (-.386,s*.113,.889),(-.323,s*.06,.831),
               (-.328,s*.03,.764),(-.389,s*.023,.698)],.0024,4)
# Domed bell and thumb paddle.
r(dark,(-.267,.199,1.046),(-.267,.199,1.062),.013,7)
h.loft(bright, [[(-.267+rad*cos(t),.199+rad*sin(t),z)
                 for j in range(10) for t in [j*tau/10]]
                for rad,z in ((.026,1.058),(.026,1.072),(.022,1.081),(.012,1.087))])
r(pin,(-.267,.199,1.086),(-.267,.199,1.091),.005,6)
b(tyre,-.234,.178,1.062,.039,.01,.008)
finish('06 • Bell, raised bars and cable brakes')


# Welded wire shopping basket, flared at the top and rolled at the lip.
def perimeter(z):
    k = (z-.801)/.248
    return [(x,y,z) for x,y in h.rect(-.552-.012*k,0,.223+.077*k,
                                        .287+.088*k,.037+.011*k,2)]


base, lip = perimeter(.801), perimeter(1.049)
for i in range(8):
    tube(basket,perimeter(.801+.031*i),.0022 if i else .0036,3 if i else 4,True)
tube(steel,lip,.0054,6,True)
for i in range(len(base)):
    # More vertical wires on the broad straight spans.
    divisions = 7 if i%3 == 0 else 1
    for j in range(divisions):
        def point(ring):
            return tuple(a+(b-a)*j/divisions for a,b in zip(ring[i-1],ring[i]))
        r(basket,point(base),point(lip),.002,3)
for i in range(-4,5):
    x = -.552+.023*i
    r(basket,(x,-.138,.801),(x,.138,.801),.002,4)
for s in (-1,1):
    tube(bright,[(front,.07*s,hub),(-.602,.055*s,.517),(-.643,.05*s,.784),
                 (-.47,.05*s,.791),(-.369,.026*s,.735)],.005,5)
    h.bar(steel,(-.449,.036*s,.879),(-.324,.021*s,.914),.016,.007)
    b(steel,-.43,.036*s,.883,.009,.023,.047,.003)
b(dark,-.547,0,.797,.211,.132,.008,.016)
b(steel,-.641,0,.785,.037,.123,.013,.004)
b(cream,-.712,0,1.019,.006,.123,.045,.002)
b(paint,-.715,0,1.022,.004,.113,.024)
# Bullet lamp below the basket and sidewall dynamo on the fork.
h.bar(dark,(-.646,0,.787),(-.674,0,.736),.02,.009)
for mat,x,rad,d in ((dark,-.641,.024,.025),(bright,-.666,.039,.048),
                    (steel,-.714,.044,.01),(lens,-.724,.037,.006)):
    r(mat,(x,0,.737),(x-d,0,.737),rad,12)
for i in range(-3,4):
    y = i*.009
    v = (.036**2-y*y)**.5
    r(cream,(-.73,y,.737-v),(-.73,y,.737+v),.0014,4)
r(alloy,(-.449,.071,.517),(-.414,.042,.587),.018,8)
r(dark,(-.414,.042,.587),(-.399,.026,.615),.008,7)
r(steel,(-.433,.07,.553),(-.422,.042,.559),.005,6)
tube(tyre,[(-.436,.068,.548),(-.465,.062,.535),(-.55,.057,.573),
           (-.61,.054,.643),(-.65,.052,.765),(-.66,0,.747)],.002,4)
finish('07 • Flared shopping basket, lamp and dynamo')
