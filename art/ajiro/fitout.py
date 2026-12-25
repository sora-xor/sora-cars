"""A street-level joinery shop. All pieces face +Y with Z up, dimensions in metres."""
from math import cos, sin, pi, tau, hypot, sqrt
from pathlib import Path
import runpy

ART = Path(__file__).resolve().parent.parent
Workshop = runpy.run_path(str(ART / 'roads/coachworks.py'))['Workshop']
WINDOW = runpy.run_path(str(ART/'ajiro/window.py'))
INTERIOR = runpy.run_path(str(ART/'ajiro/interior.py'))
KANJI = runpy.run_path(str(ART / 'senroku/cabinet.py'))['GLASS']


def woods(w):
    cedar = w.paint('柾目 • stain', 'fff2d9', .48, .04)
    cedar['dye'] = True
    return (cedar, w.paint('Lacquer', '482218', .39, .07),
            w.paint('Rebate', '2d1917', .56, .04), w.paint('檜', 'bc8051', .57, .04),
            w.paint('Bronze', 'b48b55', .33, .64), w.paint('鉄', '382f32', .53, .54))


def sign(w, oak, iron, brass):
    """Small three-sided washi light over the doorpost. Follow Senroku's lettering."""
    x,y,z = -1.347,.314,1.389
    milk = w.paint('Washi', 'ffe1ac', .68, .01, 1.32)
    red = w.paint('Seal', 'bc3822', .62, .02, .22)
    ink = w.paint('Lampblack','312223',.7,.01)
    w.box(milk,x,y,z,.286,.316,.724,.021)
    for i in (-1,1):
        w.box(oak,x,.118,z+i*.294,.15,.35,.07)
        w.box(iron,x,y,z+i*.382,.361,.381,.055,.026,2)
        w.box(brass,x,y,z+i*.345,.316,.343,.013,.012,2)
        for j in (-1,1):
            w.box(oak,x+i*.144,y+j*.154,z,.026,.026,.694,.005)
    # Orient the two sides independently. A driver reads the name in either direction.
    for side in (-1,0,1):
        def project(u,v):
            if side:
                return x+side*.146,y+side*u,z-v
            return x-u,y+.161,z-v
        out = (side, 0 if side else 1, 0)
        for letter,centre in [('旅',-.163),('館',.103)]:
            for stroke in KANJI[letter]:
                for (a,b),(c,d) in zip(stroke, stroke[1:]):
                    length = hypot(c-a,d-b)
                    du,dv = (c-a)/length,(d-b)/length
                    radius = .0095 if abs(dv)>.55 else .0079
                    w.sheet(ink,[project(u*.00226+radius*(du*i-dv*j),centre+v*.00226+radius*(dv*i+du*j))
                               for u,v,i,j in ((a,b,-.6,-1),(c,d,.63,-1),(c,d,.63,1),(a,b,-.6,1))],out)
        w.sheet(red,[project(u,v) for u,v in ((.041,.234),(.099,.234),(.099,.296),(.041,.296))],out)
    w.finish('旅館 • lacquer and paper projecting light')


def hikido():
    w = WINDOW['Smith']('引き戸')
    cedar,oak,dark,pine,brass,iron = woods(w)
    screen = [w.paint('透け紙 '+str(i),'ffca86',.84,.01,glow)
              for i,glow in enumerate((.46,.69,.88,1.05,.97,.82,.67,.49))]
    slate = [w.paint('御影石 '+str(i),colour,.69,.05)
             for i,colour in enumerate(('6e6964','807a6e','5c5857','898375'))]
    # Two shallow steps in the half-metre entrance recess. The joint
    # pattern breaks at each riser and a bronze shoe sits over the nose.
    w.box(slate[2],0,.018,.044,2.941,.92,.128,.045,2)
    for j in range(5):
        w.box(slate[(j+1)%4],(j-2)*.6,.355,.048,.596,.443,.142,.013)
        w.box(slate[j%4],(j-2)*.589,-.143,.138,.583,.607,.127,.01)
    for y in (-.245,-.16,-.034,.113):
        w.box(brass if y<0 else dark,0,y,.21,2.79,.018,.022)
    for s in (-1,1):
        x=s*1.389
        w.box(slate[0],x,.027,.173,.253,.381,.31,.022)
        w.box(slate[3],x,.026,.347,.266,.406,.061,.015)
        w.box(cedar,x,.021,1.504,.172,.234,2.311,.01)
        w.box(pine,x-s*.043,.146,1.517,.016,.022,2.224)
        for z in (.438,2.376):
            w.box(iron,x,.019,z,.187,.259,.129,.008)
            for u in (-.041,.041):
                w.rod(brass,(x+u,.14,z),(x+u,.157,z),.015,7)
    w.box(cedar,0,.002,2.684,3.038,.29,.135,.024)
    w.box(pine,0,.145,2.692,3.037,.026,.023,.009)
    w.box(dark,0,-.182,2.59,2.77,.311,.066)
    w.finish('Coursed granite, bronze runners and iron-bound posts')

    # The inner leaves slide behind the outer ones. Recessing both sets
    # keeps the original hanging noren free and the painted hall in view.
    for s in (-1,1):
        for rear in (True,False):
            x=s*(1.018 if rear else .946)
            y=-.263 if rear else -.126
            wood = oak if rear else cedar
            w.box(dark,x,y, .384,.734,.065,.372)
            for i in (-1,1):
                w.box(wood,x+.348*i,y,1.382,.056,.078,2.346,.006)
            for z,h in ((.252,.081),(.535,.063),(1.077,.047),(2.472,.086)):
                w.box(wood,x,y,z,.668,.082,h)
            if rear:
                continue
            for j in range(8):
                z = .569+.234*j
                w.box(screen[j],x,y-.06,z+.117,.658,.014,.234)
                if z<1.095 or z>1.727:
                    w.box(oak,x,y+.003,z,.65,.045,.024)
            for i in range(-4,5):
                for bottom,top in ((.558,1.099),(1.721,2.456)):
                    w.box(wood if i%2 else oak,x+.067*i,y+.012,(bottom+top)/2,
                          .025 if i%2 else .017,.053,top-bottom)
            WINDOW['bamboo'](w,x,s,oak,pine,cedar)
            for i in range(-3,4):
                w.box(wood,x+.09*i,y+.037,.39,.082,.018,.193)
            w.box(pine,x,y+.04,.517,.653,.018,.015)
            u=x-s*.348
            w.box(iron,u,y+.044,1.144,.055,.019,.388,.006)
            WINDOW['pull'](w,u,brass,iron)
            # Lozenge tracery in the waist panels.
            for j in range(4):
                cx=x+(j-1.5)*.145
                for k in (-1,1):
                    w.bar(pine,(cx-k*.07,y+.042,.612),(cx+k*.07,y+.042,.782),.014,.014)
                    w.bar(pine,(cx-k*.07,y+.042,.782),(cx+k*.07,y+.042,.952),.014,.014)
    w.finish('Sliding shoji, bronze pulls and pine tracery')
    sign(w,oak,iron,brass)
    WINDOW['entrance'](w,cedar,oak,dark,pine,brass,iron)
    INTERIOR['foyer'](w)


def sudare():
    w = Workshop('簾')
    cedar,oak,dark,pine,brass,iron = woods(w)
    reed = [w.paint('晒し葦 '+str(i),colour,.71,.02,.27)
            for i,colour in enumerate(('bc915b','a47a4d','c69e6a','ae774d','b78352'))]
    w.box(cedar,0,-.016,.008,2.419,.138,.082)
    w.box(pine,0,.059,.032,2.41,.016,.013)
    for s in (-1,1):
        w.box(iron,s*.994,-.086,.004,.058,.395,.131)
        w.box(brass,s*.994,.073,-.018,.069,.092,.05)
    # Each reed has a lit upper face, a darker underside and an actual
    # interstice. The blind eases forward as it winds onto the roller.
    def drift(x,z):
        return .074-.051*z+.012*sin(-pi*z)+.011*(1.-(x/1.17)**2)
    for j in range(36):
        z=-j*.021-.033
        def node(x,t,h):
            # Eleven millimetres of belly below the centre stay, and
            # progressively more sag towards the weight of the roller.
            offset=(.012+.003*sin(j*1.134))*(1.-(x/1.17)**2)*min(.33,-z)
            return (x,drift(x,z)+h+.0018*sin(j*4.511),z+t-offset)
        for k,(a,b) in enumerate(((0,.009),(-.009,0))):
            mat=reed[(j*11+j//4)%5] if k==0 else oak
            l,r=-1.17+.003*sin(j*3.172),1.17+.003*cos(j*2.31)
            for x0,x1 in ((l,-.413),(-.413,.413),(.413,r)):
                w.sheet(mat,[node(x,t,h) for x,t,h in
                    [(x0,a,.005 if k==0 else -.002),(x1,a,.005 if k==0 else -.002),
                     (x1,b,.005 if k else -.002),(x0,b,.005 if k else -.002)]],(0,1,0))
    for i in range(-4,5):
        x=i*.276
        for j in range(3):
            start=.004-j*.26
            stop=start-.26
            w.bar(dark,(x,drift(x,start)+.005,start),(x,drift(x,stop)+.005,stop),.016,.012)
            h=start-.121-.021*(i%2)
            w.box(pine,x,drift(x,h)+.013,h,.022,.008,.009)
    w.finish('Split bamboo on nine woven tapes')
    w.rod(reed[0],(-1.181,.128,-.795),(1.181,.128,-.795),.068,10)
    for s in (-1,1):
        x=s*1.18
        w.rod(oak,(x,.128,-.795),(x+s*.041,.128,-.795),.046,8)
        w.rod(brass,(x,.128,-.795),(x+s*.012,.128,-.795),.063,10)
        x=s*.897
        w.rod(iron,(x-.03,.128,-.795),(x+.03,.128,-.795),.073,10)
        w.bar(cedar,(x,.114,.014),(x,.198,-.793),.056,.012)
        w.bar(pine,(x,.124,.014),(x,.208,-.793),.009,.008)
        w.box(brass,x,.189,-.528,.072,.015,.041)
        w.box(oak,x,.196,-.528,.046,.008,.019)
    w.tube(pine,[(1.088,.112,.03),(1.093,.182,-.566),(1.112,.216,-.895),
                 (1.085,.22,-.966),(1.04,.218,-.958),(1.028,.203,-.867),(1.043,.119,.029)],.007,5)
    w.rod(oak,(1.07,.22,-.991),(1.07,.22,-.939),.022,7)
    w.finish('Roll, age-darkened leather and pull cord')


def marumado():
    w = WINDOW['Smith']('丸窓')
    cedar,oak,dark,pine,brass,iron = woods(w)
    paper = w.paint('和紙','ffbf78',.81,.02,.72)
    # A hand-fitted annulus with a deep inner lining, a brass inlay and a
    # narrow reveal down to the paper. The middle is a real open aperture.
    WINDOW['surround'](w,cedar,oak,dark,pine,brass)
    # Cut each stile back to the radius. Leave a broad lit perimeter
    # without closing off the room behind the circular opening.
    for s in (-1,1):
        for j in range(12):
            a,b = .11*j,.11*(j+1)
            def edge(x):
                return sqrt(max(0,.86**2-x**2))
            low,high = edge(a),edge(b)
            for k in (-1,1):
                w.sheet(paper,[(s*x,-.129,.98+k*z) for x,z in
                      ((a,low),(b,high),(b,.94),(a,.94))],(0,1,0))
                if j<8:
                    w.box(oak,s*b,-.056,.98+k*(.94+high)/2,.026,.077,.94-high)
        w.box(cedar,s*1.315,-.091,.98,.079,.358,1.96)
        w.box(pine,s*1.315,.089,.98,.02,.011,1.9)
        w.box(dark,s*.989,-.047,.98,.039,.106,1.9)
        WINDOW['lattice'](w,s,cedar,oak,pine,brass)
        for z in (.105,1.85):
            w.box(iron,s*1.314,.024,z,.094,.152,.106)
            w.rod(brass,(s*1.314,.09,z),(s*1.314,.114,z),.019,7)
    w.box(oak,0,-.081,1.926,2.72,.369,.101)
    w.box(cedar,0,-.052,.003,2.751,.483,.141)
    w.box(pine,0,.197,.012,2.748,.026,.029)
    w.box(dark,0,.129,.091,2.533,.502,.039,.012)
    # The extended shelf is supported from below by two rebated blocks.
    for s in (-1,1):
        w.box(oak,s*.981,.247,.03,.127,.224,.087,.014)
        w.bar(cedar,(s*.981,.158,-.033),(s*.981,.329,.067),.083,.044)
        w.box(brass,s*.981,.352,.049,.106,.034,.049,.006)
    w.finish('Brass inlay and deep circular reveal')

    # An asymmetric flower arrangement on the lacquered shelf. A separate
    # stoneware foot, flared lip and darker interior catch the light.
    INTERIOR['cabinet'](w)
    WINDOW['lamp'](w)
    WINDOW['service'](w)
    WINDOW['celadon'](w)
    nandina(w)


def nandina(w):
    """Three sprays, with curved wood and a raised spine on each blade."""
    import bpy
    from mathutils import Vector
    twig = w.paint('枝','62412a',.64,.02)
    leaves = [w.paint('常緑','305438',.32,.02,.075),
              w.paint('若葉','658035',.39,.01,.098),
              w.paint('深緑','26422c',.31,.02,.069)]
    vein = w.paint('中肋','94a15c',.45,.01,.074)
    fruit = [w.paint('南天','d63821',.24,.035,.17),
             w.paint('紅','a61818',.21,.029,.145),
             w.paint('朱','e65826',.27,.02,.14)]

    def shoot(path,radius,sides):
        # Hide the open ends in the neck and under the fruit.
        a,b=w.axes(path[0],path[-1])
        w.loft(twig,[[p+radius*(1-.55*k/(len(path)-1))*(a*cos(t)+b*sin(t))
                      for t in (tau*j/sides for j in range(sides))]
                     for k,p in enumerate(path)],False)

    def blade(root,delta,i):
        # Leave the two sides on different planes. Twist the tip toward
        # the street and curl back the margins to catch the window light.
        front=Vector((0,1,0))
        across=front.cross(delta).normalized()
        normal=delta.cross(across).normalized()
        tip=root+delta
        width=.016+.009*abs(cos(i*1.4))
        blade=leaves[i%3]
        prev=None
        spine=[]
        start=w.ring([root])[0]
        for t,scale in ((.19,.57),(.41,1.),(.64,.83),(.86,.4)):
            centre=root+delta*t+normal*(.013*sin(pi*t))+across*(.009*sin(pi*t)*cos(i))
            tangent=across+.45*sin(i+t*2)*normal
            row=w.ring([centre+scale*(width*s*tangent-.007*abs(s)*normal) for s in (-1,0,1)])
            for j in (0,1):
                if prev: w.face(blade,[prev[j],row[j],row[j+1],prev[j+1]])
                else: w.face(blade,[start,row[j],row[j+1]])
            spine.append(centre+.00065*normal)
            prev=row
        end=w.ring([tip])[0]
        for j in (0,1): w.face(blade,[prev[j],end,prev[j+1]])
        w.sheet(vein,[root,spine[0]+.0016*across,spine[1]+.001*across,
                      spine[2],spine[1]-.001*across,spine[0]-.0016*across],normal)

    def berry(p,r,ink):
        # Latitude rings share vertices through both poles. Stagger the
        # azimuth by half a step so highlights roll over the whole fruit.
        pole=w.ring([p-Vector((0,0,r))])[0]
        prev=None
        for k in range(1,5):
            h=-r*cos(k*pi/5)
            radius=r*sin(k*pi/5)
            ring=w.ring([p+Vector((radius*cos(t),radius*sin(t),h))
                         for t in (tau*(j+.5*(k%2))/8 for j in range(8))])
            if prev: w.bridge(ink,prev,ring)
            else:
                for j in range(8): w.face(ink,[pole,ring[j],ring[j-1]])
            prev=ring
        pole=w.ring([p+Vector((0,0,r))])[0]
        for j in range(8): w.face(ink,[prev[j-1],prev[j],pole])

    for i,(x,y,z,bow) in enumerate([(-.64,.087,1.263,.061),
                                    (-.329,.148,1.092,-.068),(-.114,.085,.817,-.048)]):
        base=Vector((-.578,.229,.398))
        crown=Vector((x,y+.075,z))
        path=[base.lerp(crown,t)+Vector((bow*sin(pi*t),-.03*sin(pi*t),0))
              for t in (0,.25,.5,.75,1.)]
        shoot(path,.007,4)
        for j in range(5):
            s=1 if (j+i)%2 else -1
            root=path[1+j//2].lerp(path[2+j//2],(.32,.85,.14,.68,.49)[j])
            angle=.17+.62*sin(3*i+j*1.4)
            length=.108+.036*abs(sin(7*i+j))
            blade(root,Vector((s*length*cos(angle),.043*cos(i+j*.8),length*sin(angle))),i*5+j)
        # Two shorter, paired leaflets branch off the joint below each
        # cluster. Keep them on the vase side of the aperture.
        branch=path[3].lerp(crown,.644)
        for s in (-1,1):
            node=branch+Vector((s*.046,.018,.034+.019*cos(i*2+s)))
            shoot([branch,node],.0031,3)
            blade(node,Vector((s*.086,.018,.04+.026*sin(i+s))),i+1)
            blade(node,Vector((s*.06,.039,-.059)),i+2)
        for j,(dx,dy,dz) in enumerate([(-.034,.008,.034),(.014,.042,.068),(.043,-.015,.019),(-.021,.016,.073)]):
            centre=crown+Vector((dx,dy,dz))
            shoot([crown,centre],.003,3)
            berry(centre,.017+.004*cos(4*i+j),fruit[(j+2*i)%3])
    w.finish('南天 • Berries and foliage')
    for poly in bpy.context.collection.objects[-1].data.polygons:
        poly.use_smooth=True
