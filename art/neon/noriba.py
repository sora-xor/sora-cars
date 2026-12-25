"""峠のバス停 • The stop on the pass. Metres. Road to +Y, floor at zero.

The timetable, enamel graphics and postal markings are geometry. A hooded
tube illuminates the timetable. Coordinates for the small flat artwork follow
the reader's left-to-right direction, including on the back of the disc.
"""
from math import cos, sin, tau, pi
from pathlib import Path
from random import Random
import runpy

kit = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads'/'coachworks.py'))
h = kit['Workshop']('峠のバス停')
paint, box, rod, bar = h.paint, h.box, h.rod, h.bar
rng = Random(8604)

white = paint('Lacquered ivory', 'fff4d6', .32, .04, .14)
red = paint('Post Office vermilion', 'd62416', .36, .17)
coral = paint('Sunlit enamel', 'ec3821', .31, .13, .06)
ox = paint('Oxide seam', '81211d', .59, .13)
chip = paint('Exposed primer', '75432f', .66, .22)
dark = paint('Slot', '211c23', .78, .02)
navy = paint('Marine blue', '113f63', .34, .17)
blue = paint('Stop lettering', '195582', .35, .08)
cream = paint('Baked cream', 'ddcfae', .53, .14)
paper = paint('Schedule paper', 'fff0c9', .88, .01, .25)
pale = paint('Blue wash', 'b9dad9', .6, .01, .09)
ink = paint('Printed ink', '263343', .64, .03)
glint = paint('Reflected sky', 'b7dfe3', .18, .34, .2)
bulb = paint('White fluorescent', 'fff4c7', .26, .06, 3.04)
steel = paint('Scratched steel', '858d91', .38, .61)
silver = paint('Polished rivets', 'cbcfcd', .26, .67)
old = paint('Blackened cast iron', '2b3236', .61, .52)
bluegreen = paint('Old park green', '225552', .45, .35)
seam = paint('Teal wear', '47847b', .49, .41)
foot = paint('Weathered concrete', '9d9b8b', .84, .01)
sole = paint('Concrete edge', '666762', .8, .05)
oak = [paint('Oak '+str(i), colour, .61, .02)
       for i,colour in enumerate(('a16438','a76839','8b502d','b17644','995634'))]
knot = paint('Grain', '743e23', .7, .01)
ash = paint('Pale sapwood', 'c48b53', .72, .01)
tan = paint('Leather', '8c492a', .54, .01)
honey = paint('Luggage piping', 'cc8b49', .58, .04)
brass = paint('Worn brass', 'c9944b', .35, .57)
canvas = paint('Indigo canvas', '30465d', .82, 0)
canvas2 = paint('Pocket', '4c6882', .79, 0)


def panel(mat,x,y,z,w,height,side=1):
    h.sheet(mat,[(a,y,b) for a,b in h.rect(x,z,w,height)],(0,side,0))


def stroke(mat,x,y,z,path,width,side=1):
    for (a,b),(c,d) in zip(path,path[1:]):
        dx,dz=c-a,d-b
        r=width*.5/(dx*dx+dz*dz)**.5
        h.sheet(mat,[(x-side*u,y,z+v) for u,v in (
            (a+r*(dz-dx),b-r*(dx+dz)),(a-r*(dz+dx),b+r*(dx-dz)),
            (c+r*(dx-dz),d+r*(dx+dz)),(c+r*(dz+dx),d+r*(dz-dx)))], (0,side,0))


def turning(mat,x,y,profile,n=16):
    h.loft(mat,[[(x+r*cos(tau*k/n),y+r*sin(tau*k/n),z) for k in range(n)] for z,r in profile])


def digit(mat,d,x,y,z,size,side=1):
    # A condensed seven-segment numeral. Each stroke is a single flat quad.
    for k in ('012456','25','02346','02356','1235','01356','013456','025','0123456','012356')[d]:
        a,b,l,w=[(0,1,.77,.162),(-.37,.5,.16,1),(.37,.5,.16,1),
                 (0,0,.77,.162),(-.37,-.5,.16,1),(.37,-.5,.16,1),(0,-1,.77,.162)][int(k)]
        panel(mat,x-side*size*a,y,z+b*size,l*size,w*size,side)


def post():
    x=-1.27
    # A socket anchored on a square concrete block.
    box(sole,x,0,.022,.49,.48,.044,.023,2)
    box(foot,x,0,.078,.47,.457,.09,.022,2)
    turning(old,x,0,[(.119,.166),(.152,.166),(.166,.13),(.227,.115)],18)
    turning(ox,x,0,[(.178,.117),(.207,.117),(.222,.103),(.562,.103),(.58,.124)],18)
    turning(red,x,0,[(.222,.105),(.53,.105),(.562,.136),(.58,.136)],18)
    for i in range(4):
        a=pi*(.25+i*.5)
        p,q=x+.146*cos(a),.146*sin(a)
        rod(steel,(p,q,.152),(p,q,.176),.014,6)
    box(ox,x,0,.588,.422,.413,.055,.043,3)
    # Cast shell. A short bevel on each rolled corner catches the wet sky.
    def shell(mat,steps):
        h.loft(mat,[[(u,v,z) for u,v in h.rect(x,0,w,d,r,4)] for z,w,d,r in steps])
    shell(red,[(.59,.46,.444,.044),(.601,.499,.48,.049),(.625,.514,.496,.053),
               (1.324,.514,.496,.053),(1.343,.502,.484,.048)])
    shell(ox,[(1.325,.517,.499,.055),(1.339,.517,.499,.055)])
    shell(coral,[(1.337,.539,.52,.054),(1.35,.542,.523,.056),
                 (1.366,.531,.504,.054),(1.398,.478,.461,.042),(1.404,.451,.436,.029)])
    # Collection door hinges and rubber seal on the street face.
    panel(ox,x,.249,.867,.413,.456)
    box(coral,x,.251,.867,.398,.012,.441)
    for z in [.725,1.011]:
        box(red,x+.192,.265,z,.051,.018,.071)
        rod(ox,(x+.199,.274,z-.042),(x+.199,.274,z+.042),.012)
        rod(silver,(x+.199,.274,z+.033),(x+.199,.274,z+.044),.011)
        for off in [-.016,.016]:
            rod(silver,(x+.175,.273,z+off),(x+.175,.279,z+off),.004,6)
    # A turned brass lock escutcheon and a short lever handle.
    for m,r,a,b in [(ox,.032,.253,.263),(brass,.024,.262,.273),(steel,.012,.272,.283)]:
        rod(m,(x-.154,a,.861),(x-.154,b,.861),r,12)
    panel(dark,x-.154,.284,.861,.004,.013)
    h.tube(silver,[(x-.149,.258,.814),(x-.149,.292,.814),(x-.141,.3,.804),
                   (x-.141,.3,.75),(x-.15,.292,.742),(x-.15,.255,.742)],.007)
    # Brass rain rail, shadowed slot and projecting canopy.
    box(ox,x,.262,1.209,.422,.038,.118,.011)
    panel(dark,x,.282,1.206,.376,.077)
    panel(steel,x,.284,1.223,.35,.027)
    box(silver,x,.291,1.167,.384,.021,.011)
    bar(coral,(x,.237,1.287),(x,.38,1.251),.451,.024)
    box(red,x,.382,1.247,.451,.014,.028)
    for s in [-1,1]:
        box(red,x+s*.216,.308,1.216,.019,.125,.095)
        rod(silver,(x+s*.201,.281,1.206),(x+s*.201,.289,1.206),.006,6)
    # Postal marks on front, rear and sides. Hand-lettered POST below the emblem.
    for side,y in [(1,.258),(-1,-.25)]:
        for z,w,d in [(1.035,.169,.021),(.987,.169,.021),(.934,.025,.09)]:
            panel(white,x,y,z,w,d,side)
        paths=[[(0,0),(0,1),(.55,1),(.7,.86),(.7,.65),(.52,.5),(0,.5)],
               [(1.21,0),(1.06,.17),(1.06,.83),(1.21,1),(1.61,1),(1.76,.83),(1.76,.17),(1.61,0),(1.21,0)],
               [(2.88,.95),(2.36,1),(2.16,.82),(2.16,.64),(2.79,.39),(2.84,.15),(2.65,0),(2.12,.05)],
               [(3.2,1),(4,1)],[(3.6,1),(3.6,0)]]
        for p in paths:
            stroke(white,x,y,.825,[(.049*(u-2),.049*v) for u,v in p],.007,side)
        for z,w,d in [(1.077,.218,.031),(1.014,.218,.031),(.94,.031,.126)]:
            h.sheet(white,[(x+.258*side,u,v) for u,v in h.rect(0,z,w,d)],(side,0,0))
    # An enamel collection slip with two times on the door, a worn rim at the bottom.
    panel(ox,x,.259,.731,.204,.113)
    panel(paper,x,.26,.731,.186,.101)
    panel(ink,x,.261,.759,.156,.011)
    for i,d in enumerate([8,2,5,1,6,4,5]):
        digit(ink,d,x+.066-i*.02-(.018 if i>=3 else 0),.262,.719,.009)
    for i in range(12):
        panel(chip,x+rng.uniform(-.18,.18),.249,.632+rng.random()*.009,rng.uniform(.004,.017),.003)
    h.finish('01 • Pillar postbox and rain hood')


def seat():
    # Two cast end frames with rolled arms, stretcher and splayed feet.
    rod(bluegreen,(-.71,0,.188),(.71,0,.188),.027,10)
    for s in [-1,1]:
        x=.697*s
        for j in [-1,1]:
            box(old,x,.205*j,.014,.128,.114,.028,.016)
            box(bluegreen,x,.205*j,.035,.105,.093,.034,.011)
            for off in (-.038,.038):
                rod(silver,(x+off,.204*j,.046),(x+off,.204*j,.056),.009,6)
            h.tube(bluegreen,[(x,.205*j,.031),(x,.165*j,.126),(x,.142*j,.207),
                              (x,.165*j,.307),(x,.207*j,.384)],.033,8)
            rod(bluegreen,(x,.151*j,.213),(x,0,.186),.023)
        bar(bluegreen,(x,-.226,.376),(x,.245,.393),.067,.045)
        bar(bluegreen,(x,-.214,.314),(x,-.371,.903),.059,.041)
        h.tube(bluegreen,[(x,-.282,.751),(x,-.226,.692),(x,.103,.67),
                          (x,.164,.652),(x,.184,.616),(x,.193,.445)],.019,8)
        bar(oak[4],(x,-.224,.712),(x,.122,.694),.064,.021)
        for a in [0,.09]:
            rod(seam,(x,-.258-a*.27,.49+a),(x,-.281-a*.27,.49+a),.021)
        for y,z in [(0,.189),(.19,.378),(-.203,.372),(-.279,.551)]:
            rod(brass,(x+s*.018,y,z),(x+s*.043,y,z),.013,8)
    h.finish('02 • Cast bench frames')
    # Longitudinal wood grain, shoulder bevels and sun-bleached end grain.
    def plank(y,z,w,angle,i):
        def pos(x,u,v):
            return x,y+u*cos(angle)-v*sin(angle),z+u*sin(angle)+v*cos(angle)
        profile=h.rect(0,0,w,.034,.007,2)
        h.loft(oak[i%5],[[pos(x,u*k,v*k) for u,v in profile] for x,k in
                            [(-.849,.87),(-.843,1),(.843,1),(.849,.87)]])
        for s in [-1,1]:
            for dx in [-.017,.017]:
                rod(steel,pos(s*.697+dx,0,.015),pos(s*.697+dx,0,.0225),.006,6)
            for _ in range(6):
                k=rng.uniform(-w*.4,w*.4)
                l=rng.uniform(.049,.395)
                a=rng.uniform(.042,.442)
                points=[pos(s*x,u,.0175) for x,u in [(a,k),(a+l*.68,k+.0027),(a+l,k+.001),(a+.03,k-.0008)]]
                h.sheet(ash if rng.random()<.45 else knot,points,(0,-sin(angle),cos(angle)))
    for i in range(6):
        plank(-.157+.073*i,.415+i*.003,.065,.04,i)
    for i in range(4):
        plank(-.219-.024*i,.531+.096*i,.087,-1.318,i+3)
    h.finish('03 • Oiled oak slats and fittings')


def bag():
    x,y=-.36,-.024
    # An indigo canvas satchel on the seat, cut in three sections at the
    # shoulders. The softer crown meets the stiffened leather base.
    def wrap(mat,sections):
        h.loft(mat,[[(a,b,z) for a,b in h.rect(x,y,u,v,r,3)] for z,u,v,r in sections])
    wrap(tan,[(.443,.33,.153,.023),(.454,.364,.178,.032),(.484,.364,.178,.032)])
    wrap(canvas,[(.482,.359,.175,.031),(.528,.372,.186,.029),(.647,.355,.157,.028),
                 (.691,.34,.139,.02),(.713,.314,.072,.019)])
    wrap(canvas2,[(.607,.361,.173,.026),(.681,.35,.159,.03),
                  (.709,.336,.122,.023),(.719,.302,.069,.019)])
    for dx in [-.087,.087]:
        box(canvas2,x+dx,.069,.547,.146,.045,.095,.015,2)
        box(tan,x+dx,.073,.581,.15,.046,.041,.015,2)
    for dx in [-.109,.109]:
        box(tan,x+dx,.067,.646,.028,.029,.097,.004)
        box(honey,x+dx,.084,.647,.022,.007,.089)
        box(brass,x+dx,.089,.643,.032,.009,.025)
        box(tan,x+dx,.095,.643,.024,.005,.014)
        bar(tan,(x+dx,.067,.682),(x+dx,-.007,.722),.026,.009)
        box(brass,x+dx,-.032,.722,.023,.031,.009)
        for j in range(7):
            panel(cream,x+dx-.008,.089,.656+j*.005,.001,.0025)
    h.tube(tan,[(x-.107,-.03,.716),(x-.084,-.03,.762),(x-.059,-.03,.773),
                (x+.059,-.03,.773),(x+.084,-.03,.762),(x+.107,-.03,.716)],.012,8)
    # Loose shoulder strap lying on the neighbouring slats.
    h.tube(tan,[(x+.173,-.02,.644),(x+.227,.012,.565),(x+.244,.044,.451),
                (x+.305,.088,.449),(x+.437,.068,.447),(x+.473,-.014,.445),
                (x+.408,-.087,.442),(x+.242,-.084,.443),(x+.146,-.092,.571)],.011)
    h.finish('04 • Canvas holdall')


px=1.225


def standard():
    x,y=px,-.129
    # Galvanised upright and a cast socket over a heavy octagonal foot.
    turning(sole,x,y,[(0,.219),(.032,.219),(.053,.214)],8)
    turning(foot,x,y,[(.045,.218),(.11,.187),(.157,.121)],8)
    turning(navy,x,y,[(.151,.092),(.181,.092),(.208,.074),(.296,.062),(.314,.05)],14)
    turning(cream,x,y,[(.307,.041),(.693,.041),(1.729,.036),(2.563,.036)],14)
    for z,r,mat in [(.353,.043,navy),(.62,.043,blue),(.727,.043,blue),
                    (.962,.046,steel),(1.611,.046,steel),(1.822,.046,steel)]:
        rod(mat,(x,y,z),(x,y,z+.033),r,14)
    # An acorn-shaped finial above the disc.
    turning(navy,x,y,[(2.49,.043),(2.565,.043),(2.58,.056),(2.601,.056),
                      (2.614,.033),(2.626,.031),(2.654,.049),(2.68,.043),
                      (2.701,.018),(2.706,.006)],14)
    rod(brass,(x,y,2.573),(x,y,2.583),.055,14)
    for z in [.974,1.619]:
        box(old,x,y+.05,z,.086,.094,.051)
        bar(steel,(x-.225,-.086,z),(x+.225,-.086,z),.027,.045)
        for s in [-1,1]:
            rod(silver,(x+s*.189,-.11,z),(x+s*.189,-.091,z),.01,6)
    h.tube(old,[(x-.043,-.129,1.477),(x-.064,-.135,1.611),(x-.038,-.134,1.71),
                (x-.036,-.111,1.787),(x-.068,.092,1.812)],.009)
    # Thin, chipped paint where the pole meets the base.
    for _ in range(16):
        z=rng.uniform(.418,.603)
        ang=rng.uniform(-.81,.81)
        rod(chip,(x+.041*sin(ang),y+.041*cos(ang),z),
            (x+.041*sin(ang),y+.041*cos(ang),z+rng.uniform(.004,.024)),.0016,4)
    h.finish('05 • Finial, cast socket and pole')


def disc():
    x,y,z=px,-.13,2.237
    # Edge return rolled over both faces. A narrow brass band remains exposed.
    rod(navy,(x,y-.049,z),(x,y+.049,z),.351,48)
    rod(steel,(x,y-.029,z),(x,y+.029,z),.354,48)
    for s in [-1,1]:
        def plate(mat,offset,r):
            rod(mat,(x,y+s*(offset-.007),z),(x,y+s*offset,z),r,48)
        plate(coral,.055,.345)
        plate(white,.061,.31)
        plate(blue,.066,.295)
        plate(white,.069,.286)
        # Paint the central blue strip within the white rim.
        h.sheet(navy,[(x+s*.286*cos(a),y+s*.07,z+.286*sin(a))
                      for start in [-.381,pi-.381] for a in [start+j*.762/8 for j in range(9)]],(0,s,0))
        for a,b in kit['characters']('バス'):
            stroke(white,x,y+s*.072,z,[(u*.0166,v*.0166) for u,v in (a,b)],.022,s)
        # のりば, below the band.
        no=[[(.59,.88),(.48,.47),(.27,.18),(.12,.24),(.08,.43),(.19,.71),
             (.44,.84),(.67,.84),(.87,.67),(.91,.44),(.79,.19),(.6,.11)]]
        ri=[[(.28,.9),(.21,.66),(.26,.43),(.36,.55)],
            [(.69,.94),(.75,.65),(.69,.34),(.58,.18),(.39,.07)]]
        ba=[[(.17,.83),(.11,.47),(.12,.17),(.22,.32)],[(.36,.63),(.83,.67)],
            [(.64,.86),(.66,.31),(.6,.15),(.42,.13),(.35,.26),(.45,.34),(.64,.33),(.89,.19)],
            [(.77,.95),(.84,.85)],[(.91,1),(.98,.91)]]
        for i,letter in enumerate([no,ri,ba]):
            for path in letter:
                stroke(navy,x,y+s*.071,z-.221,
                       [((i-1)*.105+(u-.5)*.092,v*.092) for u,v in path],.01,s)
        # Red ferrule with white line number, flanked by streamlines.
        rod(coral,(x,y+s*.068,z+.184),(x,y+s*.075,z+.184),.068,24)
        for j,d in enumerate([1,2]):
            digit(white,d,x+s*(.026-j*.046),y+s*.078,z+.184,.035,s)
        for sign in [-1,1]:
            for k in range(3):
                panel(red,x+sign*(.129-k*.007),y+s*.071,z+.16+k*.019,.104-.014*k,.009,s)
            for dz in [-.235,.235]:
                u=x+sign*.229
                rod(silver,(u,y+s*.053,z+dz),(u,y+s*.061,z+dz),.008,6)
        for _ in range(21):
            a=rng.random()*tau
            u=x+.34*cos(a)
            rod(chip,(u,y+s*.054,z+.34*sin(a)),(u,y+s*.056,z+.34*sin(a)),rng.uniform(.0014,.0043),5)
    h.finish('06 • Porcelain roundel and line 12')


def schedule():
    x=px
    box(navy,x,-.008,1.304,.526,.141,.873,.018)
    box(steel,x,.061,1.304,.506,.016,.845)
    panel(old,x,.07,1.304,.484,.818)
    panel(paper,x,.071,1.304,.466,.796)
    for s in [-1,1]:
        # Rebated glass lip with a narrow highlight on its inside edge.
        box(silver,x+s*.244,.078,1.304,.014,.024,.846)
        panel(glint,x+s*.232,.073,1.304,.006,.794)
        box(steel,x,.08,1.304+s*.415,.495,.022,.018)
        for z in [.92,1.304,1.683]:
            rod(old,(x+.244*s,.088,z),(x+.244*s,.094,z),.004,6)
    panel(navy,x,.072,1.644,.451,.097)
    for a,b in kit['characters']('駅前'):
        stroke(white,x,.074,1.645,[(u*.0064,v*.0064) for u,v in (a,b)],.0058)
    # Line diagram with six stops, the current stop picked out in red.
    panel(ink,x,.072,1.56,.352,.003)
    for i in range(6):
        u=x+.176-i*.0704
        rod(red if i==0 else blue,(u,.072,1.56),(u,.075,1.56),.012 if i==0 else .007,8)
        for j in [-1,0,1]:
            panel(ink,u+.011*j,.072,1.539,.007,.009)
    # Left for weekday departures, right for holiday service.
    for dx,m in [(.09,blue),(-.126,red)]:
        panel(m,x+dx,.072,1.5,.186,.032)
        for k in range(3):
            panel(white,x+dx+.021*(k-1),.073,1.5,.016,.016)
    panel(ink,x+.199,.072,1.5,.033,.032)
    for i in range(18):
        z=1.479-i*.0296
        panel(steel,x,.073,z,.435,.0018)
        if i==17:
            break
        if i%2:
            panel(pale,x,.072,z-.0148,.433,.028)
        hr=5+i
        for j,d in enumerate(str(hr)[::-1]):
            digit(ink,int(d),x+.194+j*.012,.074,z-.0148,.008)
        times=([26] if hr in [5,21] else [4,36], [] if hr in [5,21] else [24])
        for col,departures in enumerate(times):
            for trip,minute in enumerate(departures):
                for k,d in enumerate(divmod(minute,10)):
                    digit(ink if not col else ox,d,x+.139-col*.215-.087*trip-k*.012,.074,z-.0148,.008)
    for u in [.218,.179,-.022,-.218]:
        panel(blue,x+u,.073,1.227,.002,.507)
    for i in range(3):
        panel(ink,x+.054,.072,.962-i*.013,.294-i*.061,.004)
    panel(red,x-.169,.072,.944,.077,.025)
    h.finish('07 • Framed timetable')
    # Folded sheet-metal hood on an angled strut. The exposed lens is a tube
    # with ceramic caps, sheltered by a lip that directs the light downward.
    bar(navy,(x,-.158,1.831),(x,.256,1.806),.593,.022)
    box(blue,x,.256,1.79,.595,.021,.054)
    box(steel,x,.26,1.764,.592,.028,.007)
    for s in [-1,1]:
        bar(steel,(x+s*.198,-.029,1.709),(x+s*.198,-.094,1.816),.034,.027)
        box(cream,x+s*.219,.158,1.79,.023,.042,.053)
        h.sheet(blue,[(x+s*.29,y,z) for y,z in [(-.134,1.832),(.254,1.808),
                 (.254,1.767),(.009,1.716),(-.134,1.716)]],(s,0,0))
        h.sheet(navy,[(x+s*.288,y,z) for y,z in [(-.134,1.832),(.254,1.808),
                 (.254,1.767),(.009,1.716),(-.134,1.716)]],(-s,0,0))
    rod(bulb,(x-.213,.158,1.785),(x+.213,.158,1.785),.015,10)
    h.finish('08 • Schedule light')


post()
seat()
bag()
standard()
disc()
schedule()
