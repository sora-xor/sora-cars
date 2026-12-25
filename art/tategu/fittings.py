"""Mountain-town doors, fittings and garden screens. +Y faces the street, Z is up."""
from math import sin, cos, pi, tau
from pathlib import Path
import runpy

Joiner = runpy.run_path(str(Path(__file__).resolve().parents[1]/'hashira/fittings.py'))['Joiner']


def yukimi():
    """Two snow-viewing shoji. Sliding leaves run on two tracks."""
    w = Joiner('雪見障子')
    edge = w.paint('Quarter sawn edge','bf7842',.55,.043,.09)
    mahogany = w.paint('Keyaki','984920',.41,.075,.106)
    wash = w.paint('Oiled washi','ffd192',.92,.005,1.07)
    ochre = w.paint('Double paper','efac69',.9,.01,.78)
    # The 2.4 m-wide opening is measured to the centre of its sill posts.
    # Leave the middle free. The room remains visible as the camera rounds it.
    for s in (-1,1):
        w.box(w.cedar,1.2*s,.056,.95,.113,.147,2.002,.01)
        w.box(edge,1.156*s,.13,.966,.018,.012,1.84)
    w.box(w.cedar,0,.054,1.886,2.41,.142,.099)
    w.box(mahogany,0,.126,1.913,2.524,.076,.051,.009)
    w.box(w.cedar,0,.082,.011,2.536,.229,.112,.012)
    w.box(w.copper,0,.195,.051,2.526,.052,.042)
    for d in (.049,.117):
        w.box(w.brass,0,d,.07,2.35,.018,.017)
    w.finish('01 • Keyaki lintel, jambs and twin runners')

    for s in (-1,1):
        # Offset the windows independently to avoid matching edges
        # at glancing angles. Light shines through the upper half.
        a,b,d = (-1.147,-.222,.053) if s<0 else (.516,1.147,.122)
        width,mid=b-a,(a+b)*.5
        low=1.034 if s<0 else 1.254
        for x in (a,b):
            w.box(w.brown,x,d,.953,.057,.061,1.784)
            w.box(edge,x+.019*s,d+.029,.961,.013,.012,1.73)
        w.box(w.cedar,mid,d,.184,width,.049,.234)
        w.box(w.inner,mid,d+.025,.18,width-.073,.008,.135)
        w.box(mahogany,mid,d+.03,.18,width-.129,.012,.093)
        # An open pane below the raised blind and a narrow wooden sash.
        for z in (.301,low,1.816):
            w.box(w.cedar,mid,d,z,width,.057,.046)
        w.box(edge,mid,d+.031,low-.018,width,.019,.021)
        for row in range(4):
            bottom=low+(1.816-low)*row/4
            top=low+(1.816-low)*(row+1)/4
            if row:
                w.box(mahogany,mid,d+.018,bottom,width,.025,.025)
            # Small colour differences where overlapping translucent sheets meet.
            m=wash if row in (1,2) or row==0 and s==1 else ochre
            w.sheet(m,[(x,d-.011,h) for x,h in ((a,top),(b,top),(b,bottom),(a,bottom))],(0,1,0))
        for j in range(1,4):
            x=a+width*j/4
            w.box(w.brown,x,d+.006,(low+1.82)*.5,.018,.055,1.82-low)
        x=b if s<0 else a
        w.box(w.iron,x,d+.033,.829,.048,.017,.201,.007)
        w.box(w.brass,x,d+.045,.83,.028,.011,.147)
        w.box(w.inner,x,d+.053,.83,.017,.009,.107)
        w.finish(('02' if s<0 else '03')+' • Sliding panel, lifted paper screen and brass pull')


def tsuridoro():
    """Six-sided hanging light, at an origin on the underside of the soffit."""
    w = Joiner('吊灯籠')
    gold = w.paint('Hammered brass','dfa34d',.306,.73,.177)
    aged = w.paint('Cast bronze','725134',.394,.66,.041)
    pewter = w.paint('Green bronze','52665d',.376,.54)
    washi = w.paint('Washi','ffe5ab',.79,.01,2.51)
    shade = w.paint('Outer rim','ffb85b',.81,.02,1.48)

    def crown(m,rings,n=6):
        w.loft(m, [[(r*cos(i*tau/n),r*sin(i*tau/n),z) for i in range(n)] for z,r in rings])
    # Flared roof with a bronze collar and a hollow pierced bail.
    crown(aged,[(-.055,.057),(-.018,.087),(.041,.087)],10)
    w.rod(w.iron,(0,0,-.154),(0,0,-.047),.015,7)
    w.tube(gold,[(.052*cos(i*tau/10),0,-.154+.055*sin(i*tau/10)) for i in range(10)],.011,5,True)
    crown(pewter,[(-.341,.294),(-.309,.323),(-.275,.229),(-.236,.141),(-.187,.064)])
    crown(gold,[(-.343,.299),(-.323,.324)])
    crown(aged,[(-.217,.048),(-.206,.077),(-.184,.066),(-.168,.031)])
    crown(aged,[(-.374,.218),(-.355,.248),(-.331,.256)])
    for i in range(6):
        a=i*tau/6
        w.bar(gold,(.297*cos(a),.297*sin(a),-.314),(.349*cos(a),.349*sin(a),-.272),.022,.033)
        w.bar(aged,(.313*cos(a),.313*sin(a),-.279),(.123*cos(a),.123*sin(a),-.217),.018,.026)
    w.finish('01 • Pagoda cap with turned-up corners and suspension ring')

    for i in range(6):
        a=i*tau/6
        def p(u,z,d=.187):
            return d*cos(a+pi/6)-u*sin(a+pi/6),d*sin(a+pi/6)+u*cos(a+pi/6),z
        w.bar(aged,p(-.11,-.703),p(-.11,-.332),.032,.032)
        for lo,hi,m in ((-.692,-.622,shade),(-.622,-.426,washi),(-.426,-.346,shade)):
            w.sheet(m,[p(u,z,.18) for u,z in ((-.109,lo),(.109,lo),(.109,hi),(-.109,hi))],
                    (cos(a+pi/6),sin(a+pi/6),0))
        for h in (-.622,-.426):
            w.bar(aged,p(-.112,h),p(.112,h),.022,.018)
        # Lozenges sit clear of the luminous core and cast small silhouettes.
        for s in (-1,1):
            w.bar(gold,p(0,-.357,.193),p(.064*s,-.425,.193),.013,.015)
            w.bar(gold,p(0,-.688,.193),p(.064*s,-.623,.193),.013,.015)
    crown(aged,[(-.731,.181),(-.703,.243),(-.676,.244)])
    crown(gold,[(-.711,.237),(-.698,.253)])
    crown(pewter,[(-.762,.093),(-.728,.185)])
    crown(gold,[(-.844,.019),(-.794,.068),(-.753,.053)],8)
    w.finish('02 • Hexagonal paper chamber, cast grille and bronze finial')


def hijiki():
    """Cantilever beneath a balcony. Origin at the top of the wall post."""
    w = Joiner('肘木')
    warm = w.paint('Heartwood','a65c38',.53,.023,.083)
    gold = w.paint('Gilt relief','d39248',.329,.54,.103)
    # Shoulder let into the end of a vertical post.
    w.box(w.brown,0,.082,-.409,.206,.188,.82,.019)
    w.box(w.cedar,0,.543,-.064,.243,1.147,.16,.018)
    w.box(w.inner,0,.581,-.155,.211,1.11,.047,.013)
    w.box(w.wood,0,1.119,-.081,.195,.036,.111,.014)
    w.box(w.brown,0,.767,-.208,.434,.193,.124,.018)
    w.box(w.cedar,0,.767,-.157,.552,.219,.104,.008)
    w.box(w.red,0,.418,-.247,.212,.847,.157,.012)
    w.box(w.wood,0,.853,-.248,.163,.031,.104)
    w.box(w.iron,0,.206,-.693,.249,.239,.107,.018)
    w.box(w.brown,0,.178,-.561,.267,.326,.16,.013)
    w.box(w.copper,0,.079,-.775,.233,.233,.088,.027)
    w.boss(0,.332,-.567,.068)
    w.finish('01 • Joined corbel and chamfered crosshead')

    # Curved brace carved on both cheeks. Open space under the curl gives
    # this bracket a distinct profile when seen along the street.
    outline=[(.154,-.629),(.274,-.611),(.313,-.528),(.388,-.461),(.463,-.461),
             (.571,-.486),(.698,-.458),(.796,-.377),(.703,-.406),(.632,-.388),
             (.615,-.346),(.679,-.31),(.727,-.326),(.801,-.313),(.825,-.246),(.124,-.236)]
    w.loft(w.cedar,[[(x,y,h) for y,h in outline] for x in (-.084,.084)])
    for s in (-1,1):
        for m,r,start,end,n,off in ((warm,.077,-.67,3.45,8,.086),(gold,.048,-.41,3.41,7,.107)):
            w.tube(m,[(s*off,.511+r*cos(start+(end-start)*i/n),-.384+r*sin(start+(end-start)*i/n))
                      for i in range(n+1)],.018,5)
        w.rod(w.iron,(.078*s,.504,-.39),(.118*s,.504,-.39),.023,8)
        w.rod(w.brass,(.097*s,.414,-.248),(.119*s,.414,-.248),.029,8)
    w.finish('02 • Cedar wave ornament and hammered fasteners')


def sodegaki():
    """Low bamboo wing fence. Double-sided reed weave with a curved coping."""
    w=Joiner('袖垣')
    stock = w.paint('Aged bamboo','a77a42',.58,.03,.141)
    joint = w.paint('Bamboo nodes','815937',.64,.01,.069)
    cord = w.paint('Palm fibre','322527',.88,.007)
    slats = [w.paint('Reed %d'%i,c,.71,.01,.089) for i,c in
             enumerate(('bb904f','cf985b','ddab6e','a26e3d','af804d'))]
    def top(y):
        return 1.73-.655*(1-cos(pi*(y-.134)/.863))*.5
    for y in (.134,.997):
        h=top(y)+.105
        w.rod(w.brown,(0,y,-.069),(0,y,h),.076,9)
        w.rod(w.copper,(0,y,h-.05),(0,y,h+.013),.088,9)
        for z in (.185,.833,top(y)-.018):
            w.rod(cord,(0,y,z-.038),(0,y,z+.038),.084,9)
    w.box(w.brown,0,.556,.136,.147,.956,.203,.017)
    w.tube(stock,[(0,.134+.863*i/14,top(.134+.863*i/14)) for i in range(15)],.05,7)
    for i in range(18):
        y=.226+.0398*i
        w.box(slats[(i*7+i//3)%5],.007*sin(15*i),y,(top(y)+.191)/2,.031,.039,top(y)-.191)
    w.finish('01 • Split bamboo beneath a curved cap')
    for x in (-.041,.041):
        for h in (.359,.811):
            w.rod(stock,(x,.142,h),(x,.99,h),.029,6)
            for y in (.344,.567,.786):
                w.rod(joint,(x,y-.049,h),(x,y-.025,h),.035,6)
                for s in (-1,1):
                    w.bar(cord,(1.7*x,y-.035*s,h-.045),(1.7*x,y+.035*s,h+.045),.018,.015)
    w.finish('02 • Nodal crossbars and black palm knots')


def genkan():
    """A low shoe chest, an andon and a camellia arrangement inside the entry."""
    w=Joiner('玄関')
    paper=w.paint('Handmade paper','ffe2a8',.81,.011,2.16)
    linen=w.paint('Orange binding','ec9954',.81,.017,1.29)
    pine=w.paint('Amber wood','c27947',.48,.028,.215)
    jade=w.paint('Celadon','6ea69a',.235,.063,.129)
    glaze=w.paint('Cobalt glaze','224161',.185,.04,.07)
    leaf=w.paint('Camellia leaf','375535',.32,.019,.109)
    bud=w.paint('Late bloom','e94743',.882,.013,.254)
    pink=w.paint('Pale camellia','ffafa3',.781,.014,.317)
    # This pair lives in the open gap of the two sliding leaves. It sits
    # on the raised granite step, behind the runners with clear foot room.
    x=-.418
    # Each of these members fits tightly between rails. Omit the
    # two buried end faces that would coincide with the adjacent wood.
    def between(m,y,z,width,depth,h,offset=0):
        w.loft(m,[[(x+offset+u,y+v,t) for u,v in w.rect(0,0,width,depth)]
                  for t in (z-h/2,z+h/2)],caps=False)
    for z in (.234,.711):
        w.box(pine,x,-.311,z,.311,.249,.051,.016)
    between(w.brown,-.31,.472,.291,.224,.436)
    for h in (.382,.585):
        w.box(w.cedar,x,-.188,h,.261,.029,.185,.008)
        for i in range(5):
            w.box(w.wood,x+.044*(i-2),-.172,h,.021,.017,.138)
        w.box(w.iron,x,-.159,h,.099,.018,.031)
        w.rod(w.brass,(x,-.164,h),(x,-.139,h),.014,7)
    for z in (.767,1.248):
        w.box(w.inner,x,-.313,z,.263,.241,.066,.012)
        w.box(w.red,x,-.314,z+.024,.272,.25,.018)
    for i in (-1,1):
        for j in (-1,1):
            between(w.brown,-.313+j*.105,1.009,.027,.029,.435,i*.114)
    for lo,hi,m in ((.79,.86,linen),(.86,1.15,paper),(1.15,1.218,linen)):
        between(m,-.313,(lo+hi)/2,.221,.197,hi-lo)
    for h in (.86,1.15):
        w.box(w.brown,x,-.312,h,.241,.222,.011)
    w.finish('01 • Getabako and paper andon')

    from mathutils import Vector
    import bpy

    # A hollow mouth and a single continuous profile keep the reflections
    # running across the shoulder and the contrasting slip. The foot and
    # the dark interior sit behind the lip as seen from the road.
    x=.425
    base=Vector((x,-.309,.715))
    n=14
    profile=[(.211,.087,None),(.244,.091,glaze),(.414,.124,glaze),
             (.526,.129,glaze),(.592,.118,glaze),(.650,.077,jade),
             (.711,.056,jade),(.746,.071,jade),(.759,.07,w.brass),
             (.761,.055,w.brass),(.701,.046,w.inner)]
    last=None
    for z,r,mat in profile:
        ring=w.ring((x+r*cos(i*tau/n),-.309+r*sin(i*tau/n),z) for i in range(n))
        if last is not None:
            w.bridge(mat,last,ring)
        last=ring
    w.face(w.inner,last)
    w.finish('02 • Cobalt stoneware and celadon shoulder')
    for face in bpy.context.collection.objects[-1].data.polygons:
        face.use_smooth=len(face.vertices)==4

    # The branches leave the neck together. Each leaf folds over a
    # raised vein so the two halves take different colours in lamplight.
    greens=[leaf,w.paint('Glossy blade','486333',.278,.02,.124),
            w.paint('Spring growth','758240',.363,.02,.156)]
    stems=w.paint('Tea wood','584127',.67,.021,.095)
    pollen=w.paint('Pollen','ffd367',.61,.006,.507)
    hearts=[w.paint('Shell pink','ffbea7',.76,.01,.342),
            w.paint('Vermilion','ff6351',.815,.01,.354)]
    for j in range(6):
        a=j*2.4
        tip=Vector((x+.148*cos(a)-.044,-.309+.101*sin(a),1.52-j*.099))
        mid=base.lerp(tip,.43)+Vector((.028*sin(a),.019*cos(a),.018))
        w.tube(stems,[base,mid,tip],.0058,3)
        for k in range(3):
            root=mid.lerp(tip,(.88,.49,.16)[k])
            s=(-1)**(j+k)
            reach=Vector((s*(.087+.021*sin(a+k)),.045*cos(a+2*k),.033+.047*cos(3*j+k)))
            wing=Vector((-.012*reach.z/.06,.019*sin(a+k),.025*s))
            ridge=root+.47*reach+Vector((0,.012,.014))
            for side in (-1,1):
                edge=ridge+side*wing-Vector((0,.014,.007))
                points=[root,edge,root+reach,ridge]
                for normal in [(0,1,0),(0,-1,0)]:
                    w.sheet(greens[(j+k+(side>0))%3],points,normal)
        # Broad cupped outer petals roll out at the lip. The shorter
        # ones close over the stamens. Turn each head towards a different
        # patch of sky, and leave the second shoot in bud.
        axis=Vector((.67*sin(a+1),1,.19+.44*cos(a))).normalized()
        u=Vector((axis.y,-axis.x,0)).normalized()
        v=u.cross(axis)
        colour=int(j%3!=0)
        scale=(.84,.45,1.,.91,.79,.87)[j]
        for row in range(1 if j==1 else 2):
            m=hearts[colour] if row else (bud if colour else pink)
            for i in range(5):
                t=i*tau/5+.4*a+row*.71
                along=scale*(u*cos(t)+v*sin(t))
                across=scale*(v*cos(t)-u*sin(t))
                reach=.047 if row else .064
                rim=tip+(.044+.004*sin(i+j)+row*.016)*axis+reach*along
                centre=tip+(.013+row*.014)*axis+.036*along
                w.sheet(m,[tip,centre-.024*across,rim-.016*across,
                           rim+.009*along-.005*axis,rim+.018*across,centre+.027*across],axis)
        w.rod(pollen,tip,tip+axis*(.055 if j!=1 else .035),.011*scale,4)
    w.finish('03 • Winter camellias')
