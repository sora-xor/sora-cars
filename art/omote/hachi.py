"""鉢植え • Shopkeepers' pavement plants, modelled in metres from ground level."""
from math import cos, sin, tau, pi
import bpy
from pathlib import Path
from random import Random
import runpy

from mathutils import Vector

Workshop = runpy.run_path(str(Path(__file__).parents[1] / 'roads/coachworks.py'))['Workshop']
UP = Vector((0, 0, 1))


def radial(angle):
    return Vector((cos(angle), sin(angle), 0))


def palette(w, name, shades, roughness=.61):
    return [w.paint(name+' '+str(i), c, roughness, .012) for i,c in enumerate(shades.split())]


def polish(w, label, threshold=1.09):
    w.finish(label)
    mesh = bpy.context.collection.objects[-1].data
    mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
    mesh.set_sharp_from_angle(angle=threshold)


def vessel(w, sections, count=20, oval=False):
    """Wheel-thrown or oblong section. Travel from the foot up and back inside."""
    previous = None
    for z, radius, mat in sections:
        if oval:
            loop = [(x,y,z) for x,y in w.rect(0,0,2*radius,1.4*radius,.021,2)]
        else:
            loop = [(radius*cos(a),radius*sin(a),z) for a in (j*tau/count for j in range(count))]
        now = w.ring(loop)
        if previous is None:
            w.face(mat,now[::-1])
        else:
            w.bridge(mat,previous,now)
        previous = now
    w.face(mat,now)


def shoot(w, mat, route, sides=5, bark=()):
    """Swept branch with tapered sections and occasional exposed bark ridges."""
    points = [Vector(p) for p,_ in route]
    u,_ = w.axes(*points[:2])
    last = None
    for i, (point,(_,radius)) in enumerate(zip(points,route)):
        tangent = (points[min(i+1,len(points)-1)] - points[max(0,i-1)]).normalized()
        v = tangent.cross(u).normalized()
        u = v.cross(tangent)
        ring = w.ring([point + (u*cos(t) + v*sin(t))*radius for t in (k*tau/sides for k in range(sides))])
        if last is not None:
            if bark:
                for k in range(sides):
                    w.face(bark[(k+i//3)%len(bark)], [last[k-1],last[k],ring[k],ring[k-1]])
            else:
                w.bridge(mat,last,ring)
        last = ring
    w.face(mat,ring)


def moss(w, rng, z, radius, oval=False):
    """Gravel, moss cushions and exposed gaps in the soil."""
    greens = palette(w,'Moss','343a20 57632c 6c783e 727139 55582c')
    stone = palette(w,'Grit','94826c 5d4e3c aa9673 757158')
    for i in range(27):
        a = i*2.39996
        d = radius*rng.uniform(.22,.87)
        x,y = d*cos(a),d*sin(a)*(.68 if oval else 1)
        size = rng.uniform(.011,.027) if i<12 else rng.uniform(.004,.011)
        m = rng.choice(greens if i<12 else stone)
        rim = w.ring([(x+cos(b)*size,y+sin(b)*size*.74,z-.001)
                      for b in (a+k*tau/5 for k in range(5))])
        height = size*rng.uniform(.31,.59)
        if i<12:
            crown = w.ring([(x+.74*cos(b)*size,y+.48*sin(b)*size,z+height*.81)
                            for b in (a+k*tau/5 for k in range(5))])
            w.bridge(m,rim,crown)
            rim = crown
        peak, = w.ring([(x+.22*size,y-.11*size,z+height)])
        for k in range(5):
            w.face(m,[rim[k-1],rim[k],peak])


def azalea(w):
    rng = Random(1964)
    clay, firing, edge, stain = palette(w,'Tokoname stoneware','965035 803d29 b77551 5c3f2b',.71)
    soil = w.paint('Potting soil','37291d',.94,.01)
    vessel(w,[(0,.093,stain),(.012,.098,stain),(.016,.111,firing),(.024,.117,clay),
              (.065,.135,firing),(.146,.154,clay),(.154,.153,firing),(.156,.161,edge),
              (.178,.162,clay),(.183,.158,edge),(.183,.144,clay),(.175,.141,firing),
              (.154,.14,stain),(.158,.13,soil)])
    # Calcium deposits and flaked clay under the rim.
    for i in range(27):
        a = rng.uniform(0,tau)
        width = rng.uniform(.006,.041)
        h = rng.uniform(.002,.014)
        w.sheet(rng.choice((edge,firing,stain)),
                [radial(a-width)*.1544+UP*.145,radial(a+width)*.1544+UP*.145,
                 radial(a+width*.21)*(.1544-h*.233)+UP*(.145-h*.57),
                 radial(a-width*.35)*(.1544-h*.233)+UP*(.145-h)],radial(a))
    moss(w,rng,.158,.128)
    polish(w,'01 • Salt-stained red clay and moss')

    wood = palette(w,'Azalea bark','533625 725038 947157 482b20')
    leaves = palette(w,'Satsuki','283921 344727 415634 576934 6e763f 8b813e aa6130 89462c',.45)
    underside = palette(w,'Satsuki undersides','44513a 596138 786742 8b5234')
    trunk = Vector((.005,-.01,.218))
    shoot(w,wood[0],[((-.005,0,.145),.026),((.001,-.003,.191),.021),(trunk,.015)],7,wood)
    sprays = []
    for i in range(7):
        a = i*2.3999
        out = radial(a)
        start = trunk-UP*(.009*(i%3))
        bend = start+radial(a+.35)*rng.uniform(.03,.068)+UP*.081
        head = start+out*rng.uniform(.088,.129)+UP*rng.uniform(.138,.235)
        if i==6:
            head = Vector((.009,.01,.507))
        shoot(w,wood[i%3],[(start,.011),(bend,.008),(head,.004)],5)
        for j in range(3):
            off = a+(j-1)*1.236+rng.uniform(-.36,.36)
            root = bend.lerp(head,rng.uniform(.03,.52)) if j!=1 else head
            elbow = root+radial(off)*.044+UP*rng.uniform(.043,.094)
            apex = elbow+radial(off-.46)*.028+UP*rng.uniform(.018,.059)
            shoot(w,wood[1],[(root,.0046),(elbow,.0026),(apex,.0013)],4)
            sprays.append((apex,off))
            for k in (-1,1):
                angle = off+k*rng.uniform(.65,1.93)
                end = elbow+radial(angle)*rng.uniform(.035,.063)+UP*rng.uniform(.002,.082)
                shoot(w,wood[2],[(elbow,.0023),(end,.0008)],3)
                if rng.random()<.88:
                    sprays.append((end,angle))
    polish(w,'02 • Forked wood and bare twigs')
    # Only this season's last leaves remain. Each whorl has a few larger
    # ochre leaves by the knot and a cup of upright new growth at the tip.
    for point,angle in sprays:
        for j in range(rng.randrange(4,8)):
            a = angle+j*2.4+rng.uniform(-.25,.25)
            length = rng.uniform(.037,.061)-.003*j
            base = point-UP*(.004 if not j else 0)
            axis = radial(a)*length+UP*length*(rng.uniform(-.48,.08)+.197*j)
            spine = base+axis*.56+UP*.007
            left = radial(a+pi/2)*length*rng.uniform(.17,.28)
            wing = spine-UP*.004
            pts = (base,wing-left,spine,wing+left,base+axis)
            ids = w.ring(pts)
            tone = rng.randrange(3,8) if j==0 else rng.randrange(1,6)
            for ix,tri in enumerate(((0,1,2),(0,2,3),(1,4,2),(2,4,3))):
                w.face(leaves[tone-(ix%2)], [ids[n] for n in tri])
            # A separate underside for the game's single-sided foliage.
            w.sheet(underside[tone//2],[pts[k]-UP*.0005 for k in (0,3,4,1)],(0,0,-1))
    w.finish('03 • Autumn satsuki')


def aspidistra(w):
    rng = Random(1982)
    glaze = palette(w,'Porcelain','58766f 80a195 71968b a1b4a2 345353',.23)
    rim = w.paint('Iron brown edge','69432c',.3,.02)
    soil = w.paint('Soil','31261b',.97,.01)
    # The foot and lip are circular. Narrow flutes in the glazed body
    # reflect alternate strips of sky and window light.
    n = 36
    last = None
    for z,rad,dip,mat in [(0,.092,0,rim),(.013,.096,0,glaze[4]),(.022,.101,0,glaze[1]),
                          (.031,.104,.005,glaze[0]),(.216,.147,.008,glaze[2]),
                          (.242,.144,.002,glaze[1]),(.246,.149,0,glaze[4]),
                          (.26,.154,0,glaze[0]),(.267,.151,0,rim),(.268,.134,0,glaze[3]),
                          (.229,.125,0,glaze[4]),(.232,.118,0,soil)]:
        loop = w.ring([radial(i*tau/n)*(rad-dip*(i%2))+UP*z for i in range(n)])
        if last is not None:
            if z==.216:
                for i in range(n):
                    w.face(glaze[1 if i%2 else 2],[last[i-1],last[i],loop[i],loop[i-1]])
            else:
                w.bridge(mat,last,loop)
        else:
            w.face(mat,loop[::-1])
        last = loop
    w.face(soil,last)
    moss(w,rng,.232,.113)
    polish(w,'01 • Fluted celadon and old soil')

    green = palette(w,'Aspidistra','17332a 264737 345637 42683a 59793e 73904f',.32)
    vein = palette(w,'Leaf rib','617a3f 7c934a 9b9e60',.39)
    dry = w.paint('Dry tips','976e3a',.7,.01)
    for i in range(20):
        a = i*2.39996+rng.uniform(-.24,.24)
        out = radial(a)
        right = radial(a+pi/2)
        age = (i+.5)/20
        foot = out*(.01+.061*age)+UP*.225
        height = rng.uniform(.61,.718)-age*.21
        reach = .055+.154*age+rng.uniform(-.018,.012)
        width = rng.uniform(.032,.054)
        lean = rng.uniform(-.045,.045)
        arch = rng.uniform(.06,.16)+.473*age**1.4
        twist = rng.uniform(-.86,.86)
        def path(t):
            return foot+out*(reach*(.43*t+.57*t*t))+right*(lean*t*t)+UP*height*(t-arch*t**4)
        stem = rng.uniform(.13,.28)
        shoot(w,green[1],[(foot,.0045),(path(stem),.0032)],4)
        base = rng.randint(1,3)
        rib = rng.choice(vein)
        front = back = None
        for j in range(9):
            t = j/8
            c = path(stem+t*(1-stem))
            tangent = (path(stem+t*(1-stem)+.01)-path(stem+t*(1-stem)-.01)).normalized()
            normal = tangent.cross(right).normalized()
            lateral = normal.cross(tangent)
            roll = twist*(t-.35)+.091*sin(t*11+a)
            side = lateral*cos(roll)+normal*sin(roll)
            up = tangent.cross(side)
            half = .0015+width*sin(pi*t)**.78*(1.09-.24*t)
            ridge = .00047+.00138*(1-t)
            points = [c+side*(s*half*(1+.06*sin(19*t+i+s)))-up*(half*(.21+.08*sin(12*t+s)))
                      for s in (-1,1)]
            points = (points[0],c-side*ridge,c+side*ridge,points[1])
            # A hairline space between the two faces keeps their highlights
            # distinct in Cycles and preserves the midrib from underneath.
            top = w.ring(points)
            bottom = w.ring([v-up*.00048 for v in points])
            if front is not None:
                scorched = i in (16,19) and j==8
                for k,m in enumerate((green[base+(j>4)],rib,green[base+1+(j>6)])):
                    w.face(dry if scorched else m,[front[k],top[k],top[k+1],front[k+1]])
                    m = rib if k==1 else green[base+(k==2)]
                    w.face(dry if scorched else m,[back[k],back[k+1],bottom[k+1],bottom[k]])
            front,back = top,bottom
    polish(w,'02 • Arching cast iron leaves and cream midribs')


def bonsai(w):
    rng = Random(1953)
    clay, lip, edge, stain = palette(w,'Patinated stoneware','485552 72817a 626c63 373f3c',.45)
    soil = w.paint('Black earth','2b2119',.95,.01)
    for side in (-1,1):
        for end in (-1,1):
            w.box(stain,.115*side,.075*end,.012,.044,.041,.024,.008)
    vessel(w,[(.021,.134,stain),(.029,.151,edge),(.041,.15,clay),(.073,.159,clay),
              (.077,.16,stain),(.082,.172,lip),(.093,.172,edge),(.098,.168,lip),
              (.098,.156,edge),(.088,.151,stain),(.082,.143,soil)],oval=True)
    moss(w,rng,.082,.141,True)
    polish(w,'01 • Moss and oblong training pot')

    bark = palette(w,'Pine bark','40332b 675143 584136 41332b 694c3b 52443a 43322a')
    scar = w.paint('Cut heartwood','b88b61',.8,.015)
    root = Vector((-.049,0,.105))
    for i in range(7):
        a = i*tau/7
        d = .059 if i!=3 else .037
        shoot(w,bark[0],[(root,.021),(root+radial(a)*d*.62-UP*.011,.013),
                         (root+radial(a+.19)*d*1.43-UP*.03,.004)],4,bark)
    # Irregularly tapering trunk, with the old leader pruned and a new
    # apex rising on the leeward side. Branch sites are trunk ring indices.
    path = [root-UP*.034,root,(-.043,.001,.156),(-.068,-.015,.199),(-.063,-.01,.239),
            (-.032,.013,.273),(.041,.011,.312),(.071,.005,.344),(.079,-.008,.381),
            (.068,-.016,.423),(.051,-.012,.459),(.07,.008,.505),(.117,.011,.546)]
    radii = [.042,.036,.025,.023,.024,.022,.019,.018,.015,.014,.011,.008,.005]
    curve = [(path[0],radii[0])]
    for i in range(1,len(path)-1):
        for k in (-1,1):
            pos = Vector(path[i]).lerp(Vector(path[i+k]),.175)
            curve.append((pos,radii[i]*.825+radii[i+k]*.175))
    curve.append((path[-1],radii[-1]))
    shoot(w,bark[1],curve,8,bark)
    shoot(w,scar,[(path[5],.012),((-.047,.048,.302),.008)],6,bark)
    shoot(w,scar,[(path[8],.008),((.108,-.009,.391),.005)],5,bark)
    # Conical sprays collect on short offshoots along each trained branch.
    branches = [
        (4,(-.12,.026,.245),(-.208,.033,.212),.069),
        (5,(-.01,-.076,.288),(.036,-.16,.253),.066),
        (7,(.168,.033,.311),(.223,.039,.297),.084),
        (8,(.023,.086,.365),(-.019,.151,.344),.068),
        (9,(.154,-.048,.409),(.201,-.08,.411),.062),
        (10,(-.017,.017,.436),(-.095,.061,.401),.076),
        (11,(.102,.025,.506),(.17,.058,.497),.054),
        (12,(.123,.01,.552),(.098,.021,.566),.069)]
    tips = []
    for parent,elbow,tip,size in branches:
        base,joint,end = Vector(path[parent]),Vector(elbow),Vector(tip)
        shoot(w,bark[2],[(base,.011),(joint,.007),(end,.004)],5,bark)
        direction = (end-joint).normalized()
        side = UP.cross(direction).normalized()
        for i in range(4):
            a = joint.lerp(end,(i+1)*.25)
            off = side*((-1)**i)*size*rng.uniform(.32,.74)
            b = a+off*.59+UP*.012
            c = a+off+UP*rng.uniform(.024,.05)
            shoot(w,bark[1],[(a,.004),(b,.0031),(c,.0014)],3)
            tips.append((c,size*rng.uniform(.81,1.05)))
    polish(w,'02 • Exposed roots, wind-bent pine and pruning scars')

    needles = palette(w,'Black pine','132c24 1c3829 284935 31563b 486639 577341 6d7d45',.47)
    for c,size in tips:
        # Splayed fans and fine spears use different elevations and lengths
        # to break the outline of each cloud of paired needles.
        a = rng.uniform(0,tau)
        for j in range(25):
            angle = a+j*2.39996
            offset = radial(angle)
            side = radial(angle+pi/2)
            lift = rng.uniform(.07,.69) if j<16 else rng.uniform(.65,.99)
            d = (1-lift**2)**.5
            v = (offset*d+UP*lift)*size*rng.uniform(.66,1.13)
            width = size*(.275 if j<11 else .056)
            tip = c+v
            tone = rng.randint(1,3) if j<16 else rng.randint(3,5)
            mid = c+v*.68+UP*.005
            if j<11:
                ids = w.ring((c,mid-side*width,tip,mid+side*width))
                w.face(needles[tone], [ids[0],ids[1],ids[2]])
                w.face(needles[tone+1], [ids[0],ids[2],ids[3]])
                w.face(needles[tone-1], ids[::-1])
            else:
                ids = w.ring((c-side*width,c+side*width,tip))
                w.face(needles[tone],[ids[0],ids[2],ids[1]])
                w.face(needles[tone-1],ids)
    w.finish('03 • Wind-trained sprays of black pine')


def build(name):
    maker = {'azalea':azalea, 'aspidistra':aspidistra, 'bonsai':bonsai}[name]
    maker(Workshop('鉢植え • '+name))
