"""The open soba counter at the end of the ryokan. Metres, square at +Y."""
from math import cos, sin, pi, tau, hypot
from pathlib import Path
from random import Random
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']

# Original brush paths, drawn left to right as seen from the square.
SO = [[(.18,.12),(.28,.15),(.77,.08),(.69,.16),(.45,.32),(.19,.48),(.07,.51),
       (.21,.49),(.62,.405),(.93,.385),(.79,.405),(.57,.47),(.43,.57),(.39,.68),
       (.416,.77),(.52,.844),(.663,.88),(.78,.885)]]
BA = [[(.14,.17),(.13,.25),(.08,.54),(.09,.725),(.14,.87),(.24,.65)],
      [(.29,.377),(.46,.365),(.82,.304)],[(.56,.12),(.614,.19),(.62,.53),(.65,.74),
      (.609,.837),(.52,.876),(.397,.85),(.347,.798),(.39,.73),(.53,.70),(.674,.742),(.889,.86)],
      [(.73,.106),(.84,.21)],[(.85,.05),(.96,.15)]]
SAKE = [[(.065,.09),(.185,.161)],[(.03,.329),(.151,.412)],[(.079,.88),(.213,.566)],
        [(.282,.14),(.96,.087)],[(.313,.285),(.302,.9)],[(.317,.31),(.893,.274),(.886,.913)],
        [(.524,.134),(.501,.429),(.468,.5),(.368,.58)],[(.663,.131),(.672,.501),(.84,.488)],
        [(.34,.684),(.86,.643)],[(.317,.886),(.88,.85)]]


def build():
    w = Workshop('蛍')
    rng = Random(1986)
    paint, box, rod, sheet = w.paint, w.box, w.rod, w.sheet
    black = paint('Sumi', '1b161a', .5, .04)
    cedar = [paint('Sugi %d' % i,c,.52,.035) for i,c in enumerate(['693822','8b4a2b','522c21','6b3b29'])]
    cypress = paint('Hinoki', 'd68d50', .3,.06)
    edge = paint('Worn end grain', 'ab6035',.52,.01)
    ash = paint('Ash', '82766a', .81, .02)
    plaster = paint('Tsuchikabe', 'd6ad78', .93,.01)
    bronze = paint('Oil rubbed brass', '9e6635',.36,.66)
    steel = paint('Nickel', 'b7b9b6',.25,.81)
    red = paint('Vermilion lacquer', 'a33019',.25,.12)
    dark = paint('Urushi', '401d1f', .22, .08)
    straw = paint('Bamboo', 'ba7c3e',.63,.03)
    paper = paint('Oil paper', 'ffbc65',.76,.01,1.55)
    bulb = paint('Opal', 'ffe4b0',.32,.04,6.1)
    dye = paint('Aizome', '203458', .91,.015)
    white = paint('Chalk', 'ffeac1', .81, .01, .29)
    china = paint('Porcelain', 'eeece5',.23,.06)
    blue = paint('Gosu', '19344f',.3,.04)
    bottle = [paint('Glass %d'%i, c,.19,.16) for i,c in enumerate(['384b2b','774024','1e473a','51251b'])]
    cherry = paint('Bengara', 'af2918', .8,.01)
    green = paint('Scallions', '667b3e',.72,.01)

    def turn(m,x,y,profile,n=12):
        w.loft(m, [[(x+r*cos(i*tau/n),y+r*sin(i*tau/n),z) for i in range(n)] for z,r in profile])

    def brush(mat, glyph, project, width):
        for line in glyph:
            path = []
            for i, (x,z) in enumerate(line):
                p = line[max(0,i-1)]
                q = line[min(len(line)-1,i+1)]
                a,b = q[1]-p[1],p[0]-q[0]
                rad = width * (.52 if not i else .31 if i == len(line)-1 else 1.)/hypot(a,b)
                path.append([(x+k*a*rad, z+k*b*rad) for k in (-1,1)])
            for a,b in zip(path,path[1:]):
                steps = max(1, int(abs(a[0][0]-b[0][0])*11))
                left = [project(*point) for point in a]
                for t in range(1,steps+1):
                    right = [project(x+(u-x)*t/steps,y+(v-y)*t/steps)
                             for (x,y),(u,v) in zip(a,b)]
                    sheet(mat, [*left,*right[::-1]], (0,1,0))
                    left = right

    # A narrow stone step, a battered copper sill and a deep reveal behind the open hatch.
    for i in range(9):
        box(ash, (i-4)*.572,.474,.074,.564,.917,.133,.009)
    box(cedar[2],0,.402,.222,5.16,.77,.168)
    box(plaster,0,.029,1.59,5.14,.047,2.813)
    for i in range(25):
        box(rng.choice(cedar),(i-12)*.205,.787,.61,.201,.069,.685)
    for z in (.282,.879):
        box(cedar[2],0,.84,z,5.2,.084,.097)
        box(edge,0,.883,z+.043,5.21,.012,.012)
    box(cedar[1],0,.574,.953,5.16,.775,.132)
    box(cypress,0,.588,1.023,5.18,.78,.036,.012)
    box(bronze,0,.982,.98,5.16,.012,.014)
    for x in (-2.50,-1.45,1.45,2.5):
        box(cedar[2],x,.75,1.57,.136,.17,2.87)
        box(edge,x-.052,.84,1.568,.016,.016,2.807)
        box(black,x,.75,.3,.15,.19,.29)
        box(bronze,x,.75,.451,.151,.19,.017)
    for s in (-1,1):
        x=s*1.974
        box(paper,x,.274,1.882,.967,.044,1.693)
        for i in range(-3,4):
            box(cedar[1],x+i*.136,.317,1.895,.026,.04,1.68)
        for i in range(8):
            box(cedar[0],x,.321,1.081+i*.227,.95,.049,.029)
        box(cedar[2],s*2.502,.4,1.78,.097,.724,1.749)
        box(cedar[0],s*1.457,.4,1.78,.071,.724,1.749)
    box(cedar[1],0,.48,2.872,5.18,.932,.235)
    box(cedar[2],0,.954,2.869,5.231,.13,.214)
    for j in range(17):
        box(cedar[j%4],(j-8)*.312,.588,2.997,.103,.973,.106)
    box(edge,0,1.048,2.974,5.24,.066,.06)
    w.finish('01 • Joinery and shōji')

    # The open kitchen. Offset shelves throw real occlusion onto the plaster return.
    for z in (1.421,1.876,2.146):
        box(cedar[0],0,.184,z,2.89,.257,.059)
        box(edge,0,.316,z+.018,2.87,.013,.018)
    for x in (-1.04,-.61,-.18,.25,.68,1.11):
        box(white,x,.084,2.412,.314,.038,.503)
        box(cherry,x,.11,2.24,.083,.015,.065)
        for i in range(3):
            box(black,x+rng.uniform(-.03,.03),.111,2.37+i*.091,rng.uniform(.075,.139),.013,.05)
    for i in range(11):
        x = -.973+i*.191
        z = 1.455
        h = rng.uniform(.272,.379)
        c = rng.choice(bottle)
        turn(c,x,.187,[(z,.058),(z+h*.632,.065),(z+h*.79,.032),(z+h,.027)],8)
        rod(white if i%3 else red,(x,.187,z+.041),(x,.187,z+.15),.066,8)
        for j in range(3):
            box(black if i%3 else white,x-.01+.005*(j%2),.256,z+.069+.029*j,
                .032 if j else .048,.009,.019)
        box(red if i%3 else black,x+.028,.253,z+.073,.016,.009,.019)
        rod(red if i%2 else bronze,(x,.187,z+h-.02),(x,.187,z+h+.013),.031,8)
    for x in (-1.192,-.864,-.516,.623,.976,1.242):
        for i in range(2 if x>0 else 3):
            z=1.91+i*.055
            turn(china,x,.198,[(z,.048),(z+.055,.101),(z+.091,.112)],9)
            rod(blue,(x,.198,z+.07),(x,.198,z+.082),.112,9)
    for i in range(2):
        x=(-1)**i*1.125
        rod(blue,(x,.716,1.043),(x,.716,1.236),.085,9)
        for j in range(10):
            a,b=rng.uniform(-.06,.06),rng.uniform(-.053,.053)
            rod(straw,(x+a,.716+b,1.216),(x+a*1.46,.716+b,1.357+rng.uniform(0,.047)),.005,4)
    for x in (.367,.79):
        box(dark,x,.782,1.062,.393,.29,.039,.028)
        turn(black,x,.764,[(1.08,.072),(1.113,.084),(1.225,.165),(1.239,.16),(1.188,.117)],14)
        rod(red,(x,.764,1.225),(x,.764,1.237),.166,14)
        for j in range(7):
            a=x+rng.uniform(-.078,.078)
            rod(green,(a,.79,1.212),(a+.04,.737,1.26+rng.uniform(0,.049)),.013,4)
    for i in range(3):
        z=1.04+i*.117
        rod(straw,(-.755,.671,z),(-.755,.671,z+.109),.232,16)
        for dz in (.023,.091):
            rod(edge,(-.755,.671,z+dz),(-.755,.671,z+dz+.008),.234,16)
    turn(steel,-.755,.671,[(1.39,.24),(1.413,.24),(1.438,.084)],16)
    box(black,-.755,.671,1.468,.132,.041,.054,.014)
    # Dimpled condiment pot, a stack of saucers and two blue-rimmed tumblers.
    for side in (-1,1):
        x=side*.157
        turn(china,x,.584,[(1.045,.041),(1.052,.048),(1.193,.066),(1.195,.056),(1.127,.049)],11)
        for dz in (1.166,1.182):
            rod(blue,(x,.584,dz),(x,.584,dz+.006),.066,11)
    turn(dark,-.353,.69,[(1.043,.059),(1.073,.083),(1.18,.073),(1.21,.047)])
    turn(red,-.353,.69,[(1.206,.061),(1.222,.059),(1.238,.022),(1.262,.028)])
    for i in range(4):
        z=1.046+.042*i
        turn(china,.079,.845,[(z,.061),(z+.039,.089),(z+.049,.096)],10)
    w.finish('02 • Kitchen and lacquerware')

    # Indigo split curtain. The dye, bottom binding and brushwork follow the folds.
    rod(bronze,(-1.568,.914,2.647),(1.568,.914,2.647),.03)
    for i,glyph in enumerate((SO,BA)):
        x = (1-2*i)*.713
        def cloth(u,v,layer=0):
            f = i*.65+u*tau
            return (x+(.5-u)*1.393+v*v*(1-i*2)*.038,
                    .919+.029*cos(f*3)+.018*sin(f+v*1.4)+v*.041+layer,
                    2.617-.649*v+v*(.027*cos(f*2)+.044*(u-.5)))
        for a,b,mat,offset in [(0,.94,dye,0),(.94,.962,white,0),(.962,1,dye,0)]:
            for j in range(18):
                sheet(mat, [cloth(j/18,a),cloth(j/18,b),cloth((j+1)/18,b),cloth((j+1)/18,a)],(0,1,0))
        for j in range(5):
            u=(j+.5)/5
            box(dye,x+(.5-u)*1.395,.924,2.641,.121,.071,.106,.008)
        # Subdivide long strokes on the cloth so the ink cannot sink behind a fold.
        lines=[]
        for line in glyph:
            pts=[line[0]]
            for (a,b),(c,d) in zip(line,line[1:]):
                n=max(1,int(hypot(c-a,d-b)*10))
                pts.extend((a+(c-a)*k/n,b+(d-b)*k/n) for k in range(1,n+1))
            lines.append(pts)
        brush(white,lines,lambda u,v:cloth(.248+u*.498,.014+.913*v,.008),.057)
    w.finish('03 • 手打ちそば')

    # A red paper chōchin and its pale companion are mounted forward of the sash.
    for s in (-1,1):
        x=s*1.951
        y=.814
        z=1.929+s*.053
        rod(black,(x,y,z+.504),(x,y,2.826),.016)
        w.tube(black,[(x-.168,y,z+.475),(x-.148,y,z+.565),(x,y,z+.631),
                      (x+.148,y,z+.565),(x+.168,y,z+.475)],.013,6)
        def radius(h):
            return .22+.131*(1-min(1.,(h/.46)**4))**.61
        for j in range(11):
            low=j*.084-.462
            hi=low+.084
            c='ff491d' if s<0 else 'ffaf49'
            silk=paint('Paper %d • %d'%(s,j),c,.82,.02,1.15+2.86*(1-((j-5)/5)**2))
            w.loft(
                silk,[[(x+radius(h)*cos(i*tau/18),y+radius(h)*sin(i*tau/18),z+h) for i in range(18)]
                       for h in (low,hi)],False)
        for k in (-1,1):
            rod(black,(x,y,z+.452*k),(x,y,z+.526*k),.206,16)
            rod(bronze,(x,y,z+.486*k),(x,y,z+.497*k),.208,16)
        seam=paint('Bamboo coil %d'%s,'bd2315' if s<0 else 'e87e26',.69,.014,.97)
        for i in range(-9,10):
            a=i*.045
            w.loft(seam,[[(x+(radius(h)+.004)*cos(k*tau/18),y+(radius(h)+.004)*sin(k*tau/18),z+h)
                          for k in range(18)] for h in (a-.004,a+.004)],False)
        if s<0:
            def print_on_paper(u,v):
                h=(.5-v)*.689
                theta=(u-.5)*1.79
                return (x-.368*sin(theta), y+.368*cos(theta), z+h)
            # Each stroke is wrapped around the drum. A single chord across the
            # width of the paper would disappear behind the middle of the lantern.
            brush(black,SAKE,print_on_paper,.058)
        else:
            for glyph,lo in [(SO,.346),(BA,.006)]:
                brush(black,glyph,lambda u,v:(x-.435*(u-.5),y+.364*cos((u-.5)*1.22),z+lo-.35*v),.073)
    for x in (-1.012,.88):
        rod(bronze,(x,.524,2.655),(x,.524,2.886),.019)
        turn(black,x,.524,[(2.481,.212),(2.649,.084),(2.697,.068)])
        rod(bulb,(x,.524,2.452),(x,.524,2.478),.159)
    w.finish('04 • 酒とそば')

    # Two stools, hinoki legs set into dark lacquered seats.
    for x in (-.963,.88):
        for a,b in [(-1,-1),(-1,1),(1,1),(1,-1)]:
            w.bar(cedar[1],(x+a*.162,1.213+b*.14,.018),(x+a*.12,1.213+b*.104,.645),.049)
        box(cedar[2],x,1.213,.245,.35,.284,.054)
        box(black,x,1.213,.644,.441,.37,.088,.051)
        box(red,x,1.213,.713,.443,.366,.072,.049,2)
    w.finish('05 • Stools')
