"""Route 12 • timber waiting room with ceramic kawara roof.

Metres, street to +Y, footing Z=0. The stop and timetable stand independently
to the right of the entrance as seen by an approaching passenger.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import runpy
from mathutils import Vector

kit = runpy.run_path(str(Path(__file__).with_name('coachworks.py')))
h = kit['Workshop']('12 • Waiting room')
box, bar, rod, paint, sheet = h.box, h.bar, h.rod, h.paint, h.sheet
rng = Random(1986)

ash = paint('Cedar heartwood', '7e4531', .79, 0)
rust = paint('Aged heartwood', '69382c', .75, 0)
sugar = paint('Old varnish', 'b07142', .57, 0)
gold = paint('Sun bleached ends', 'd69a60', .69, 0)
teak = paint('Polished seat slats', 'b56633', .44, 0)
root = paint('Weathered base', '543333', .86, 0)
knot = paint('Growth rings', '773b21', .66, .01)
shadow = paint('Scorched reveal', '3b2830', .84, 0)
plaster = paint('Limewash', 'e4c298', .9, 0)
rice = paint('Frosted amber lights', 'ffc373', .51, .1, .52)
rice_dim = paint('Frosted secondary lights', 'eaaa67', .54, .1, .32)
roof = paint('Slate blue glaze', '424c5b', .44, .24)
tile = paint('Wet ceramic rolls', '606a79', .39, .19)
tile_old = paint('Worn rolls', '515969', .51, .17)
tile_edge = paint('Pale eave trim', '91969b', .46, .24)
brass = paint('Old brass', 'c29354', .38, .51)
copper = paint('Weathered copper', '8f583e', .53, .49)
patina = paint('Verdigris', '4c7873', .56, .32)
zinc = paint('Zinc', '96999b', .4, .58)
iron = paint('Wrought iron', '3d3941', .51, .41)
stone = paint('Aggregate footing', '928781', .85, .05)
granite = paint('Granite plinth', '69666c', .83, 0)
slabs = [paint('Flagstone '+str(i), c, .75, .03)
         for i,c in enumerate(['827772','897e79','93867d','988884'])]
cream = paint('Old ivory', 'fff3d8', .47, .08, .13)
lamp = paint('Opal globe', 'ffe1a0', .25, .08, 3.86)
bulb = paint('Timetable backlight', 'ffdd96', .38, .04, 1.53)
blue = paint('Marine enamel', '164860', .38, .24)
red = paint('Vermilion enamel', 'ca2825', .34, .26)
signal = paint('Stop roundel', 'fb3a19', .36, .24, .35)
ink = paint('Lettering', '282e43', .64, .06)
auburn = paint('Stoneware', '914838', .64, .07)
clay = paint('Terracotta', 'ce6950', .73, .07)
greens = [paint('Foliage '+str(i), c, .81, 0)
          for i,c in enumerate(['365941','507235','90893d','899443','698441'])]
flowers = [paint('Bloom '+str(i), c, .87, .0) for i,c in enumerate(['ffa23e','ffd66e','dc5347'])]

mid = .302
end = 1.492


def front(m,y,points):
    sheet(m,[(x,y,z) for x,z in points],(0,1,0))


def footings():
    box(granite,mid,0,.071,3.532,1.945,.142,.062)
    for j in range(4):
        for i in range(7):
            x = mid+(i-3)*.501
            y = (j-1.5)*.477
            box(rng.choice(slabs),x,y,.151,.49,.466,.04)
    for x in [-.888,.51,1.492]:
        box(plaster,x,.969,.105,.244,.021,.047)
    for s in [-1,1]:
        x = mid+s*end
        for y in [-.681,.635]:
            box(stone,x,y,.279,.249,.262,.217,.024)
            box(granite,x,y,.381,.236,.248,.047,.016)
            box(iron,x,y,.418,.181,.179,.055)
            box(ash,x,y,1.412,.148,.148,2.006)
            # The outer corners of each post wear down to a lighter sapwood.
            for dx in [-.067,.067]:
                box(sugar,x+dx,y+.076,1.406,.012,.009,1.963)
            for z in [.485,.73,1.925]:
                box(root,x,y,z,.158,.157,.052,.016)
                rod(brass,(x,y+.077,z),(x,y+.093,z),.017,6)
        box(rust,x,0,2.207,.145,1.934,.162)
        box(sugar,x,.956,2.205,.147,.044,.168)
        box(gold,x,.986,2.205,.084,.033,.092)
        for y in [-.681,.635]:
            box(ash,x,y,2.101,.253,.218,.072)
            box(sugar,x,y,2.049,.196,.206,.038)
            box(rust,x,y,2.254,.389,.188,.105)
            bar(rust,(x,y,1.696),(x,y*.24,2.213),.074,.093)
            bar(ash,(x,y,1.897),(x-s*.502,y,2.307),.083,.102)
            bar(sugar,(x,y+.047,1.931),(x-s*.488,y+.047,2.322),.017,.028)
        # Half-height solid end wall with a small cedar sill.
        for i in range(7):
            box(rng.choice([rust,ash]),x,-.51+i*.163,.636,.065,.156,.812)
        for z in [.271,.826,1.074]:
            box(sugar if z>1 else root,x,-.023,z,.142,1.323,.083,.016)
        for y in [-.401,.001,.403]:
            box(rust,x,y,1.51,.051,.042,.844)
    for y in [-.681,.635]:
        box(ash,mid,y,2.284,3.656,.137,.159)
        box(gold,mid,y+.071,2.24,3.662,.019,.019)
        box(shadow,mid,y-.005,2.365,3.691,.154,.029)
    # Timber boarding below the two mortised rear windows.
    box(root,mid,-.734,.696,2.956,.039,.959)
    for j in range(18):
        x = mid+(j-8.5)*.156
        box(rng.choice([ash,sugar,rust]),x,-.69,.677,.15,.057,.912)
    for z in [.261,1.132]:
        box(root,mid,-.653,z,2.897,.112,.109)
    for i in range(10):
        x = mid+(i-4.5)*.282
        box(rice_dim if i%4==2 else rice,x,-.691,1.693,.254,.032,1.022)
    for i in range(11):
        x = mid+(i-5)*.282
        box(ash,x,-.684,1.689,.044,.113,1.065)
    for z in [1.48,1.817,2.166]:
        box(ash,mid,-.684,z,2.874,.103,.036)
    box(sugar,mid,-.677,1.148,2.94,.206,.059,.018)


def benches():
    for x in [mid-1.068,mid,mid+1.068]:
        box(root,x,-.252,.338,.134,.328,.334)
        box(ash,x,-.273,.532,.159,.569,.082)
        bar(rust,(x,-.454,.493),(x,-.579,1.075),.108,.077)
        box(iron,x,-.095,.355,.154,.051,.182)
        rod(zinc,(x,-.076,.369),(x,-.053,.369),.024)
    for i in range(5):
        y = -.442+.107*i
        box(teak if i%2 else sugar,mid,y,.604,2.691,.098,.069,.026)
        for x in [mid-1.068,mid,mid+1.068]:
            rod(brass,(x,y,.637),(x,y,.644),.011,6)
        for _ in range(6):
            x = mid+rng.uniform(-1.026,1.026)
            yy = y+rng.uniform(-.027,.027)
            length = rng.uniform(.061,.288)
            sheet(knot,[(x-length,yy,.639),(x,yy+.009,.639),(x+length,yy-.003,.639),
                        (x,yy-.005,.639)],(0,0,1))
    for i in range(3):
        y,z = -.465-.028*i,.751+i*.143
        box(teak if i!=1 else sugar,mid,y,z,2.695,.084,.13,.018)
        for x in [mid-1.068,mid,mid+1.068]:
            rod(brass,(x,y+.032,z),(x,y+.052,z),.015,6)
        for _ in range(7):
            x = mid+rng.uniform(-1.114,1.114)
            u = z+rng.uniform(-.034,.034)
            front(knot,y+.043,[(x-.201,u-.004),(x,u+.007),(x+.17,u+.006),(x,u-.007)])
    for x in [mid-1.21,mid+1.21]:
        box(root,x,-.056,.717,.071,.077,.271)
        box(gold,x,-.269,.857,.091,.485,.066,.019)


def rafters():
    for k in range(15):
        x = mid+(k-7)*.253
        for s in [-1,1]:
            bar(ash,(x,s*1.013,2.298),(x,0,2.742),.088,.086)
            box(gold,x,s*1.013,2.292,.083,.034,.082)
    for x in [mid-1.685,mid+1.685]:
        sheet(plaster,[(x,-.959,2.297),(x,.959,2.297),(x,0,2.735)],
              (x-mid,0,0))
        box(ash,x,0,2.376,.189,1.988,.076)
        box(rust,x,0,2.568,.192,.114,.412)
        for s in [-1,1]:
            bar(rust,(x,0,2.679),(x,s*.521,2.373),.179,.081)
    for s in [-1,1]:
        bar(root,(mid-1.904,s*1.013,2.335),(mid+1.904,s*1.013,2.335),.091,.133)
        box(sugar,mid,s*1.051,2.282,3.789,.031,.024)
        for x in [mid-1.799,mid+1.799]:
            bar(rust,(x,s*1.021,2.297),(x,0,2.754),.128,.158)
            bar(plaster,(x,s*1.021,2.346),(x,0,2.792),.139,.032)


def kawara():
    # Rows of concave pans and tapered cover tiles. A slight camber lifts
    # the eaves towards both gables. Each row laps over the one below it.
    pitch = .206
    def point(x, y, z):
        return mid+x, y, 2.826-.442*abs(y)+z+.049*(abs(x)/1.916)**5
    for s in [-1,1]:
        for j in range(18):
            x0 = (j-9)*pitch
            a,b = x0,x0+pitch
            sheet(shadow,[point(u,s*y,-.042) for u,y in
                          [(a,0),(a,1.039),(b,1.039),(b,0)]],(0,0,-1))
            for row in range(5):
                upper,lower = row*.202,.226+row*.202
                for i in range(2):
                    u = x0+i*pitch/2
                    v = u+pitch/2
                    dz,dw = (.02,0) if not i else (0,.02)
                    m = rng.choice([roof,roof,tile_old])
                    sheet(m,[point(x,s*y,z) for x,y,z in
                             [(u,upper,dz-.015),(v,upper,dw-.015),
                              (v,lower,dw+.006),(u,lower,dz+.006)]],(0,s*.442,1))
                    sheet(tile_edge if row==4 else tile_old,
                          [point(x,s*lower,z) for x,z in
                           [(u,dz+.006),(v,dw+.006),(v,dw-.021),(u,dz-.021)]],(0,s,0))
        for j in range(-9,10):
            x = j*pitch
            for row in range(5):
                y = .012+row*.202
                for i in range(4):
                    a,b = i*pi/4,(i+1)*pi/4
                    sheet(tile if row%2 else tile_old,
                          [point(x+r*cos(t),s*v,.006+r*sin(t)) for t,v,r in
                           [(a,y,.047),(b,y,.047),(b,y+.234,.062),(a,y+.234,.062)]],
                          (cos((a+b)*.5),s*.33,sin((a+b)*.5)))
            # Round ceramic end pieces with raised bosses and inset centres.
            _,_,z = point(x,1.021,.013)
            rod(tile,(mid+x,s*1.011,z),(mid+x,s*1.06,z),.064,10)
            rod(roof,(mid+x,s*1.058,z),(mid+x,s*1.064,z),.044,8)
            rod(tile_edge,(mid+x,s*1.062,z),(mid+x,s*1.07,z),.025,6)
    box(roof,mid,0,2.865,3.801,.211,.119,.033)
    box(tile_edge,mid,0,2.93,3.781,.216,.025,.02)
    for j in range(-8,9):
        z = 2.954+.054*(abs(j/8)**5)
        rod(tile,(mid+j*.221-.108,0,z),(mid+j*.221+.108,0,z),.107,10)
    for s in [-1,1]:
        x = mid+s*1.866
        box(roof,x,0,2.929,.123,.267,.269,.035)
        for r,m in [(.119,tile),(.084,roof),(.05,tile_edge)]:
            rod(m,(x,0,2.977),(x+s*(.103-.262*r),0,2.977),r,10)
        rod(roof,(x,0,3.007),(x+s*.068,0,3.159),.053)
    # Hand-bent copper water pipe around the far corner.
    rod(patina,(mid-1.867,-.949,2.245),(mid+1.856,-.949,2.245),.044,8)
    x = mid+end+.126
    h.tube(copper,[(x,-.949,2.24),(x,-.949,2.096),(x,-.791,1.94),
                   (x,-.791,.338),(x,-.903,.203)],.041,8)
    for z in [.473,1.273,1.857]:
        box(iron,x-.053,-.775,z,.131,.063,.035)
        rod(patina,(x,-.791,z-.028),(x,-.791,z+.028),.054)


def roundel():
    # A removable cast foot, striped steel pole and two-sided enamel disc.
    x,y = -2.006,.496
    rod(granite,(x,y,0),(x,y,.142),.228,12)
    rod(stone,(x,y,.142),(x,y,.192),.179,12)
    rod(iron,(x,y,.19),(x,y,.284),.108,10)
    rod(blue,(x,y,.24),(x,y,2.04),.051,10)
    for z in [.399,.627,1.939]:
        rod(cream,(x,y,z),(x,y,z+.108),.054,10)
    for z in [.282,.32,.836,1.694]:
        rod(zinc,(x,y,z),(x,y,z+.043),.061,10)
    rod(iron,(x,y-.05,2.196),(x,y+.055,2.196),.277,32)
    for s in [-1,1]:
        for r,d,c in [(.271,.058,zinc),(.259,.064,signal),(.206,.071,cream)]:
            rod(c,(x,y+s*.049,2.196),(x,y+s*d,2.196),r,24)
        for (a,b),(u,v) in kit['characters']('バス'):
            bar(blue,(x-s*a*.014,y+s*.077,2.196+b*.017),
                (x-s*u*.014,y+s*.077,2.196+v*.017),.011,.026)
    # Folded backing sheet with a small downlight and replaceable timetable.
    box(iron,x,.53,1.228,.524,.091,.979,.026)
    box(blue,x,.581,1.228,.49,.024,.951)
    box(cream,x,.598,1.228,.443,.017,.898)
    box(red,x,.612,1.573,.421,.014,.174)
    for (a,b),(u,v) in kit['characters']('駅前'):
        bar(cream,(x-a*.012,.626,1.573+b*.013),
            (x-u*.012,.626,1.573+v*.013),.009,.013)
    for i in range(10):
        z = .869+.061*i
        box(blue if i!=5 else red,x+.164,.614,z,.064,.023,.05)
        box(zinc,x,.617,z-.026,.412,.014,.006)
        for j in range(rng.randint(2,6)):
            u = x+.095-j*.051
            front(ink if j%4 else red,.621,
                  [(u-.014,z-.011),(u+.014,z-.011),(u+.014,z+.011),(u-.014,z+.011)])
    for dx in [-.225,.225]:
        for z in [.784,1.676]:
            rod(zinc,(x+dx,.591,z),(x+dx,.628,z),.012,6)
    box(blue,x,.606,1.719,.553,.228,.071,.026)
    box(bulb,x,.677,1.676,.407,.053,.027,.01)


def fixtures():
    # Bell-shaped reflector suspended from the centre ridge purlin.
    for x in [mid-.985,mid+.985]:
        rod(iron,(x,.061,2.202),(x,.061,2.779),.018)
        rod(brass,(x,.061,2.171),(x,.061,2.258),.053)
        def rings(seq):
            return [[(x+r*cos(t),.061+r*sin(t),z-.171) for t in (i*pi/16 for i in range(32))]
                    for z,r in seq]
        h.loft(patina,rings([(2.285,.171),(2.316,.174),(2.365,.06),(2.389,.045)]))
        h.loft(lamp,rings([(2.111,.031),(2.137,.078),(2.211,.103),(2.276,.084),(2.296,.055)]))
        rod(brass,(x,.061,2.113),(x,.061,2.126),.178,24)
    # Printed departure notices under the middle purlin and an old brass
    # bell. The conductor sounds it by hand at the last service of the day.
    x=mid
    for s in [-1,1]:
        rod(iron,(x+s*.296,.665,1.98),(x+s*.296,.665,2.271),.012,6)
    box(ash,x,.66,2.055,.898,.068,.249,.01)
    box(blue,x,.701,2.055,.852,.02,.209)
    for (a,b),(u,v) in kit['characters']('駅前'):
        bar(cream,(x+.084-a*.021,.718,2.055+b*.018),
            (x+.084-u*.021,.718,2.055+v*.018),.011,.018)
    x-=.305
    for dx,pattern in [(-.053,'abdeg'),(.054,'bc')]:
        for token in pattern:
            a,b,w,d = {'a':(0,.064,.068,.018),'b':(.034,.033,.018,.068),
                       'c':(.034,-.033,.018,.068),'d':(0,-.064,.068,.018),
                       'e':(-.034,-.033,.018,.068),'g':(0,0,.068,.018)}[token]
            box(cream,x+dx-a,.715,2.055+b,w,.01,d)
    x = mid+end-.135
    h.tube(brass,[(x+.116,.691,1.857),(x,.69,1.857),(x-.054,.69,1.785)],.017)
    h.loft(brass,[[(x-.054+r*cos(t),.69+r*sin(t),z) for t in (j*pi/8 for j in range(16))]
                   for z,r in [(1.661,.094),(1.703,.067),(1.778,.044),(1.798,.011)]])
    rod(iron,(x-.054,.69,1.633),(x-.054,.69,1.689),.021)
    h.tube(sugar,[(x-.054,.69,1.638),(x-.048,.713,1.461),(x-.019,.734,1.394)],.012)


def planting():
    # Hand-shaped terracotta trough. Folded leaves bend towards the kerb.
    x,y = mid+end-.318,.626
    h.loft(auburn,[[(u,v,z) for u,v in h.rect(x,y,w,d,.051,2)]
                    for z,w,d in [(.169,.482,.339),(.439,.546,.4)]])
    box(clay,x,y,.427,.582,.433,.068,.05,2)
    box(root,x,y,.465,.519,.353,.033,.029)
    for k in range(7):
        p = Vector((x+rng.uniform(-.222,.222),y+rng.uniform(-.111,.13),.474))
        for j in range(6):
            a = j*tau/6 + rng.uniform(-.15,.15)
            r = rng.uniform(.135,.232)
            hgt = rng.uniform(.106,.285)
            q = Vector((cos(a),sin(a),0))
            u = Vector((-sin(a),cos(a),0))
            v = Vector((0,0,1))
            tint = rng.choice(greens)
            tip = p+q*r+v*.44*hgt
            hinge = p+q*.458*r+v*hgt
            for s in [-1,1]:
                edge = hinge+u*.037*s-v*.022
                for tri in [[p,hinge,edge],[edge,hinge,tip]]:
                    for n in [v,-v]:
                        sheet(tint,tri,n)
        top = p+Vector((rng.uniform(-.05,.05),rng.uniform(-.047,.037),rng.uniform(.23,.435)))
        rod(greens[0],p,top,.007,5)
        petal = rng.choice(flowers)
        for i in range(6):
            t = i*pi/3
            v = Vector((cos(t),-.32*sin(t),sin(t)))
            u = Vector((-sin(t),0,cos(t)))
            a = top+v*.039+Vector((0,.017,0))
            sheet(petal,[top,a-u*.028,top+v*.068,a+u*.028],(0,1,.3))
        rod(gold,top,top+Vector((0,.021,.007)),.021)


for build,label in [
    (footings,'Cedar posts, flagstones & rear lights'),
    (benches,'Bench & iron fittings'),
    (rafters,'Timber gables'),
    (kawara,'Kawara pans, ridge & rainwater goods'),
    (roundel,'Roundel & timetable'),
    (fixtures,'Pendants, departure board & bell'),
    (planting,'Flower trough'),
]:
    build()
    h.finish(label)
