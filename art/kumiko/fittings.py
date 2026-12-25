"""A gate, an open shoin and a potter's display for the mountain streets.
Dimensions in metres. Blender +Y faces the road, Z points up."""
from pathlib import Path
from math import pi, tau, cos, sin
import runpy

ART = Path(__file__).resolve().parent.parent
Kawara = runpy.run_path(str(ART/'kawara.py'))['Kawara']
Joiner = runpy.run_path(str(ART/'hashira/fittings.py'))['Joiner']


def lantern(w, x, side):
    y,z = .243,1.635
    milk = w.paint('Washi %d'%side,'ffdc9f',.72,.012,1.83)
    lacquer = w.paint('Akai %d'%side,'b32e20',.44,.075,.085)
    w.box(w.iron,x,.143,z+.191,.143,.27,.066)
    w.box(milk,x,y,z,.293,.228,.438,.016,2)
    for s in (-1,1):
        w.box(w.inner,x,y,z+s*.221,.36,.294,.049,.016)
        w.box(w.red,x,y,z+s*.256,.322,.253,.024,.01)
        w.box(w.brass,x,y,z+s*.198,.302,.239,.014)
        for t in (-1,1):
            w.box(w.brown,x+s*.144,y+t*.112,z,.024,.023,.42,.004)
    # A stylised five-petalled blossom, cut into the two visible faces.
    for front in [True,False]:
        def point(u,v):
            if front: return x+u,y+.117,z+v
            return x+side*.149,y+u,z+v
        n = (0,1,0) if front else (side,0,0)
        for i in range(5):
            a = i*tau/5 + pi/2
            w.sheet(lacquer,[point(r*cos(a)-v*sin(a),r*sin(a)+v*cos(a))
                             for r,v in ((.014,0),(.049,-.029),(.091,-.012),
                                         (.078,0),(.091,.012),(.049,.029))],n)
    w.box(w.iron,x,y,z-.294,.086,.099,.081,.026,2)
    w.rod(w.brass,(x,y,z-.328),(x,y,z-.373),.023,8)


def yakuimon():
    w=Joiner('薬医門')
    stone=w.paint('Sawn granite','87786f',.89,.03)
    cap=w.paint('Granite edges','ae9f8e',.68,.044)
    for side in (-1,1):
        x=.944*side
        w.box(stone,x,-.017,.092,.43,.476,.586,.033,2)
        w.box(cap,x,-.017,.394,.446,.496,.063,.023)
        w.box(w.inner,x,-.009,.448,.338,.402,.082,.015)
        w.box(w.cedar,x,-.024,1.372,.264,.294,1.858,.019,2)
        w.box(w.red,x-side*.081,.122,1.302,.023,.018,1.586)
        w.box(w.brown,x,-.409,1.143,.156,.163,2.288,.013)
        for h in (.522,1.97):
            w.box(w.iron,x,-.024,h,.284,.305,.113,.022)
            w.rod(w.brass,(x,.111,h),(x,.154,h),.028,8)
            w.box(w.brown,x,-.257,h,.108,.416,.077)
        # Paired curved knee braces, extruded in the depth direction.
        outline=[(-.061,1.842),(.062,1.842),(.124,1.926),(.136,1.997),(.193,2.056),
                 (.275,2.076),(.328,2.126),(.446,2.153),(.446,2.237),(-.061,2.237)]
        for s in (-1,1):
            loop=outline if s==1 else outline[::-1]
            w.loft(w.cedar,[[(x+s*a,d,z) for a,z in loop] for d in (.081,-.092)])
            w.box(w.brown,x+.247*s,.073,2.145,.22,.162,.099)
            w.box(w.wood,x+.246*s,.157,2.145,.172,.029,.056)
        w.box(w.brown,x,-.114,2.285,.217,.823,.195)
        w.box(w.red,x,.295,2.284,.216,.047,.184)
        w.boss(x,.328,2.292,.07)
        lantern(w,x,side)
    w.box(w.brown,0,-.056,2.234,2.858,.252,.154,.017)
    w.box(w.brass,0,.071,2.187,2.773,.017,.02)
    w.box(w.red,0,.019,2.346,2.927,.297,.089)
    w.finish('01 • Granite shoes, cedar posts and washi gate lights')

    tiles = Kawara(w)
    # A standing-seam under-roof, short rain-courses, stepped ridge
    # and the underside of each individual projecting rafter.
    for side in (-1,1):
        y=-.086+.469*side
        w.bar(w.inner,(0,-.086,2.689),(0,y,2.469),3.019,.118)
        w.box(w.cedar,0,y,2.416,3.069,.062,.132)
        w.box(w.wood,0,y+side*.036,2.384,3.067,.025,.019)
        for s in (-1,1):
            w.bar(w.brown,(1.512*s,-.086,2.677),(1.512*s,y,2.463),.106,.151)
        for j in range(-6,7):
            x=j*.237
            w.bar(w.cedar,(x,-.086,2.588),(x,y,2.358),.078,.076)
            w.box(w.wood,x,y+side*.012,2.341,.066,.042,.049)
            tiles.roll(j,x,(-.086,2.768),(y+.013*side,2.527),.081,n=7 if side>0 else 5)
            if side>0:
                tiles.end(j,x,y+.071,2.517,.099,n=18)
                # A shallow channel between two overlapping rolls.
                if j < 6:
                    for s in (-1,1):
                        lip = x + .1185
                        tiles.strip(tiles.clays[(j+2)%5], [
                            [(lip,k,h),(lip+s*.089,k,h+.029)] if s>0 else
                            [(lip+s*.089,k,h+.029),(lip,k,h)]
                            for k,h in ((-.086,2.761),(y+.027,2.515))])
                        w.sheet(tiles.edge,[(lip+s*u,y+.027,2.515+z) for u,z in
                                ((0,0),(.089,.029),(.089,.01),(0,-.018))],(0,1,0))
        w.rod(w.tile[2],(1.502*side,-.086,2.904),(1.596*side,-.086,2.904),.17,10)
    for i in range(2):
        w.box(w.tile[i],0,-.086,2.818+.083*i,3.052,.223-.031*i,.105,.033)
    w.rod(w.tile[1],(-1.571,-.086,2.969),(1.571,-.086,2.969),.093,8)
    tiles.finish('02 • Glazed kawara and projecting rafter ends')

    # Copper-edged, vermilion household letter box on the left pier.
    enamel=w.paint('Letterbox','ae2920',.324,.47)
    x=-.945
    w.box(enamel,x,.192,1.018,.329,.156,.289,.026,2)
    w.box(w.inner,x,.27,1.068,.243,.017,.051)
    w.box(w.copper,x,.238,1.154,.358,.137,.062,.009)
    w.box(w.brass,x,.28,.979,.162,.019,.041,.004)
    w.rod(w.iron,(x-.109,.255,.971),(x-.109,.289,.971),.017,8)
    w.finish('03 • Red enamel letterbox')


def itabei():
    """One panel of cypress paling over the existing masonry plinth."""
    w = Joiner('板塀')
    w.box(w.inner,0,.075,.877,1.818,.048,.768)
    for i in range(10):
        x=(i-4.5)*.178
        w.box((w.cedar,w.brown,w.cedar,w.red,w.cedar)[i%5],x,.113,.881,.166,.041,.801)
        w.box(w.cedar,x,.067,1.402,.046,.074,.362)
    for s in (-1,1):
        w.box(w.brown,s*.87,.092,1.023,.066,.21,1.184)
        for h in (.623,1.134):
            w.rod(w.brass,(s*.87,.183,h),(s*.87,.21,h),.018,6)
    for h in (.557,1.214,1.574):
        w.box(w.brown,0,.137,h,1.831,.09,.076)
        w.box(w.wood,0,.175,h+.023,1.813,.037,.017)
    w.box(w.tile[0],0,.076,1.642,1.862,.361,.107)
    w.box(w.copper,0,.092,1.695,1.89,.324,.042)
    w.finish('Cypress paling, open vent and copper drip edge')


def fanlight(w, half, y, z, amber):
    """A row of six-pointed hemp leaves over a continuous paper light."""
    w.box(amber,0,y-.047,z,2*half,.054,.256)
    for s in (-1,1):
        w.box(w.brown,0,y+.01,z+s*.143,2*half+.084,.116,.053)
    count=round(half/.151)
    step=2*half/count
    for i in range(count):
        x=-half+step*(i+.5)
        w.box(w.cedar,x-.5*step,y,z,.023,.032,.277)
        # Thin inlaid wood, with a common fore plane to avoid shadow acne.
        for sx,sz in ((-1,-1),(1,-1),(-1,1),(1,1)):
            a,b=x+sx*step*.5,z+sz*.132
            w.sheet(w.brown,[(x-.015,y,z),(x+.015,y,z),(a+.013,y,b),(a-.013,y,b)],(0,1,0))
            w.sheet(w.red,[(x-.011,y+.009,z+sz*.143),(x+.011,y+.009,z+sz*.143),
                           ((x+a)*.5+.011,y+.009,(z+b)*.5),((x+a)*.5-.011,y+.009,(z+b)*.5)],(0,1,0))
        w.box(w.brown,x,y+.007,z,.018,.025,.255)


def shoin():
    w=Joiner('書院')
    pale=w.paint('Warm mulberry paper','ffe0ad',.78,.019,.62)
    dark=w.paint('Shaded panel','b2784f',.69,.019,.29)
    for s in (-1,1):
        w.box(w.cedar,s*1.187,.109,1.164,.156,.205,2.327,.011)
        w.box(w.iron,s*1.187,.11,.121,.173,.228,.175,.013)
        w.box(w.red,s*1.119,.201,1.127,.019,.042,1.798)
        w.box(w.wood,s*1.187,.219,1.889,.087,.025,.071)
    w.box(w.brown,0,.105,.067,2.461,.208,.143,.016)
    w.box(w.brass,0,.181,.139,2.27,.027,.013)
    w.box(w.cedar,0,.106,2.348,2.61,.287,.124,.026)
    w.box(w.wood,0,.221,2.408,2.608,.066,.035)
    fanlight(w,1.114,.119,2.117,pale)
    w.finish('01 • Twin brass tracks and hemp leaf ranma')
    # The two central leaves slide outwards. Keep a continuous view
    # through the open middle of the doorway into the painted interior.
    for i,(lo,hi,y) in enumerate(((-1.12,-.486,.069),(-.935,-.294,.151),
                                  (.466,1.108,.068),(.234,.871,.151))):
        x=(lo+hi)*.5
        for u in (lo,hi):
            w.box(w.cedar,u,y,1.045,.052,.066,1.814)
        for h in (.168,.467,1.434,1.904):
            w.box(w.brown,x,y,h,hi-lo,.062,.047)
        w.box(w.inner,x,y,.327,hi-lo,.034,.242)
        for k in range(5):
            w.box(w.brown,x+(k-2)*.114,y+.019,.318,.099,.027,.214)
        if i%2==0:
            for j in range(6):
                w.box(dark if j in (0,5) else pale,x,y-.01,.6+.237*j,hi-lo-.041,.036,.231)
                w.box(w.inner,x,y+.02,.486+.237*j,hi-lo,.031,.021)
        for k in range(-2,3):
            w.box(w.cedar,x+k*.102,y+.024,1.197,.017,.026,1.411)
        if i%2:
            # Elliptical brass inset pulls and fine waist rail.
            u=hi-.037 if i==1 else lo+.037
            w.box(w.inner,u,y+.041,1.001,.076,.04,.234,.018,2)
            w.box(w.brass,u,y+.063,1.001,.048,.013,.198,.005)
            w.box(w.brown,u,y+.069,1.001,.027,.013,.136,.004)
            w.box(w.wood,x,y+.038,.466,hi-lo,.017,.012)
    w.finish('02 • Open four-leaf door with washi sidelights')


def chatansu():
    """A two-tiered display, in front of a room that stays visible."""
    w=Joiner('茶箪笥')
    ivory=w.paint('Slip','f1dfb8',.22,.054,.048)
    jade=w.paint('Celadon','80a696',.18,.069,.062)
    glaze=w.paint('Cobalt','293152',.22,.045,.05)
    rust=w.paint('Tenmoku','8b4933',.27,.047)
    leaf=w.paint('Leaves','678949',.62,.027,.048)
    amber=w.paint('Paper','ffca86',.75,.012,.94)
    st=w.paint('Branches','583b21',.79,.011)
    def pot(x,y,z,r,h,profile,n):
        # Horizontal sections include the inside face of each bowl.
        rings=[[(x+rr*r*cos(tau*i/n),y+rr*r*sin(tau*i/n),z+hh*h)
                for i in range(n)] for hh,rr,_ in profile]
        prev=w.ring(rings[0])
        for j,row in enumerate(rings[1:]):
            now=w.ring(row)
            w.bridge(profile[j+1][2],prev,now)
            prev=now
        w.face(profile[-1][2],prev)

    w.box(w.inner,0,.132,.068,2.26,.311,.163,.018)
    w.box(w.red,0,.173,.154,2.317,.329,.05,.012)
    w.box(w.brass,0,.323,.117,2.269,.021,.019)
    for s in (-1,1):
        w.box(w.cedar,s*1.091,.143,.926,.094,.256,1.818,.016)
        w.box(w.wood,s*1.064,.268,.947,.018,.021,1.554)
        for j in range(5):
            w.box(w.brown,s*(.957-j*.074),.254,.883,.029,.051,1.43)
        for h in (.393,1.263):
            w.box(w.red,s*.809,.268,h,.412,.047,.042)
    w.box(w.inner,0,.132,1.769,2.312,.319,.097,.013)
    w.box(w.wood,0,.265,1.711,2.272,.063,.03)
    fanlight(w,1.046,.184,1.557,amber)
    w.finish('01 • Lacquer case and openwork transom')

    # Stepped shelf with an asymmetrical end and a central brass joint.
    w.box(w.cedar,-.417,.154,.777,1.273,.302,.052,.013)
    w.box(w.wood,-.421,.295,.781,1.279,.03,.016)
    w.box(w.cedar,.198,.154,1.061,.043,.29,.546)
    w.box(w.cedar,.593,.154,1.101,.835,.303,.045)
    w.box(w.red,.58,.3,1.099,.867,.026,.023)
    w.rod(w.brass,(.199,.293,1.104),(.199,.339,1.104),.024,8)

    for i,(x,z,r,m) in enumerate(((-.679,.179,.154,ivory),(-.304,.179,.139,jade),
                                    (.054,.179,.132,rust),(.41,1.124,.084,ivory),
                                    (.658,1.124,.075,rust),(-.559,.803,.112,jade))):
        height=r*1.13
        pot(x,.159,z,r,height,[(0,.41,m),(.12,.43,glaze),(.32,.754,m),(.83,.97,m),
                                (.94,1,glaze),(1,.933,m),(.81,.85,ivory),(.47,.62,m)],10)
    for i,x in enumerate((-.256,-.041)):
        m=rust if i else glaze
        pot(x,.165,.803,.083,.286,[(0,.93,m),(.095,1,ivory),(.72,1,m),(.793,1,w.brass),
                                     (.944,1,m),(1,.89,w.brass)],10)
    w.finish('02 • Chigai-dana, small tea bowls and caddies')

    # A single blue-green vase and sparse arching flowering branch.
    pot(.47,.178,.179,.178,.492,[(0,.555,jade),(.128,.694,glaze),(.394,1,jade),
                                  (.64,.818,jade),(.823,.289,jade),(.953,.293,glaze),(1,.43,jade)],14)
    flower=w.paint('Camellia','d8382d',.68,.013,.173)
    stem=[(.47,.173,.66),(.462,.16,.782),(.342,.148,.871),(.231,.19,.974)]
    w.tube(st,stem,.011,5)
    for j,(x,y,z) in enumerate(stem[1:]):
        a=.21+j*1.77
        u,v=.136*cos(a),.136*sin(a)
        w.sheet(leaf,[(x,y,z),(x+.5*u-.28*v,y+.027,z+.5*v+.28*u),(x+u,y,z+v),
                      (x+.5*u+.28*v,y+.029,z+.5*v-.28*u)],(0,1,0))
        if not j: continue
        for k in range(6):
            a=k*tau/6+j
            w.sheet(flower,[(x+r*cos(a)-d*sin(a),y+.54*r,z+r*sin(a)+d*cos(a))
                    for r,d in ((0,0),(.045,-.024),(.062,0),(.045,.024))],(0,1,0))
        w.rod(w.brass,(x,y,z),(x,y+.043,z),.015,6)
    w.finish('03 • Flower arrangement in a celadon vase')
