"""窓口 • Street branch with two reception stations and a clerks' workroom."""
from pathlib import Path
from math import cos, sin, tau
import runpy

u=runpy.run_path(str(Path(__file__).with_name('vestibule.py')))
h=u['fittings']('窓口',1187)
b,r,p=h.box,h.rod,h.paint


def front(*a): u['face'](h,*a)


def turn(*a): u['turn'](h,*a)


green=p('Counter laminate','526e64',.34,.14,.16)
red=p('Cinnabar seal','ba3d28',.54,.04,.21)
ivory=p('Office plastic','c9c3ac',.39,.02,.24)
apple=p('Phosphor green','84ecae',.29,.12,.87)
tube=p('CRT face','1e3631',.19,.28,.17)
leather=p('Persimmon vinyl','a64326',.37,.03,.19)
ink=p('Printed indigo','182d43',.64,.02,.13)
paper=[p('Ledger '+str(i),rgb,.63,.01,.28) for i,rgb in
       enumerate(['afb8ad','e6d8b5','917a64','a4b3b9','767a78','d4bd8f'])]
pearl=p('Clock face','fff7d7',.34,.05,.78)
ocean=p('Blue enamel','335970',.35,.17,.18)
ocean['dye']=True
u['shell'](h,h.wall,green,True)
u['doorway'](h,1.693,1.366)

# Aluminium mullions and the tiled apron below the display window.
for x in (-2.376,-.501,.949):
    b(h.bronze,x,-.104,1.423,.074,.111,2.738)
    b(h.metal,x,-.041,1.423,.053,.017,2.734)
    b(h.wire,x-.018,-.03,1.431,.009,.008,2.691)
for z in (.113,.351,2.735):
    b(h.bronze,-.701,-.097,z,3.423,.114,.073)
b(h.shadow,-.701,-.138,.197,3.388,.152,.266)
for i in range(17):
    b(h.rng.choice(h.wall),-2.296+i*.199,-.043,.211,.193,.05,.213)
for x in (-1.73,0,1.73):
    for y in (-.532,-1.859):
        b(h.bronze,x,y,3.397,1.382,.366,.061)
        for j in (-1,0,1):
            b(h.china,x,y+j*.11,3.36,1.296,.089,.025)
h.finish('03 • Teller windows, spandrel and ceiling lights')

# Ledger wall. Manila folders, ring binders with pasted labels,
# pale steel doors, drawers, locks and label pulls.
b(h.bronze,1.763,-2.185,1.294,1.609,.452,2.468,.016)
for i in range(2):
    x=1.376+i*.787
    for j in range(3):
        z=.256+.342*j
        b(ivory,x,-1.953,z,.764,.093,.329,.012)
        b(h.bronze,x,-1.89,z+.047,.179,.039,.05,.009)
        front(h.shadow,x,-1.866,z+.047,.137,.026)
        front(h.silk,x,-1.9,z-.029,.109,.047)
    for j in range(4):
        z=1.081+j*.343
        b(h.metal,x,-2.038,z,.787,.367,.028)
        for k in range(8):
            w=.071+h.rng.random()*.018
            t=.25+h.rng.random()*.056
            a=x-.316+k*.09
            m=h.rng.choice([*paper,ink,ocean])
            y=-1.986+h.rng.random()*.034
            b(m,a,y,z+.015+t*.5,w,.225,t,.008)
            front(h.silk,a,y+.114,z+.178,w*.64,.098)
            front(h.bronze,a,y+.118,z+.207,w*.6,.007)
            front(h.shadow,a,y+.118,z+.075,.014,.012)
b(h.metal,1.77,-2.098,2.53,1.614,.591,.052)
h.finish('04 • Filing drawers and ledgers')

# Mounted landscape print. The orange sun rises over the lake and
# separate paper layers cast a fine shadow over the mountains.
x=-1.477
b(h.bronze,x,-2.34,1.838,1.89,.132,1.445,.016)
front(h.silk,x,-2.268,1.838,1.831,1.389)
front(h.haze,x,-2.264,1.838,1.718,1.292)
u['disk'](h,red,x-.44,-2.254,2.102,.219,32)
for i,(m,ridge) in enumerate([
    (h.silk,[(0,.364),(.094,.508),(.313,.846),(.427,.856),(.711,.514),(1,.378)]),
    (ocean,[(0,.364),(.109,.537),(.213,.69),(.27,.625),(.281,.671),(.344,.57),(.444,.71),(.508,.655),(.583,.65),(.711,.514),(1,.378)]),
    (ink,[(0,.534),(.192,.362),(.352,.392),(.559,.263),(.783,.447),(1,.5)]),
    (green,[(0,.231),(.241,.224),(.649,.23),(1,.239)])]):
    for (a,c),(d,e) in zip(ridge,ridge[1:]):
        h.sheet(m,[(x+(.5-v)*1.717,-2.246+.005*i,1.193+z*1.29)
                    for v,z in [(a,0),(d,0),(d,e),(a,c)]],(0,1,0))
for i in range(19):
    front(h.silk,x+h.rng.uniform(-.61,.61),-2.221,1.216+h.rng.random()*.223,h.rng.uniform(.092,.327),.005)
# Radial tick marks and three hands on the wall clock.
x,z=.409,2.297
for j,(m,a) in enumerate(((h.bronze,.295),(h.metal,.274),(pearl,.247))):
    u['disk'](h,m,x,-2.355+j*.01,z,a,36)
for i in range(60):
    a=i*tau/60
    def at(r):return (x+r*sin(a),-2.328,z+r*cos(a))
    h.bar(h.shadow,at(.185 if i%5==0 else .213),at(.234),.006,.014 if i%5==0 else .005)
for i,(a,m,length,w) in enumerate(((3.97,h.shadow,.126,.025),(.953,h.shadow,.193,.014),(-1.939,red,.205,.007))):
    y=-2.316+i*.011
    h.bar(m,(x,y,z),(x+sin(a)*length,y,z+cos(a)*length),.009,w)
u['disk'](h,h.metal,x,-2.27,z,.019)
h.finish('05 • Lake print and quartz clock')

# Low banking counter with strips of warm walnut veneer, brushed edging,
# foot rail and two floor anchored stools.
b(h.shadow,-.698,-1.009,.476,3.503,.676,.818)
for i in range(21):
    b(h.rng.choice(h.wood),-2.351+i*.166,-.663,.537,.156,.07,.726,.011)
for z in (.155,.866):
    b(h.metal,-.694,-.647,z,3.492,.102,.051)
b(green,-.702,-1.007,.908,3.584,.817,.077,.038,2)
b(h.metal,-.702,-.598,.897,3.492,.014,.021)
r(h.metal,(-2.323,-.52,.267),(.946,-.52,.267),.018,9)
for j in range(4):
    x=-2.264+j*1.031
    r(h.bronze,(x,-.637,.171),(x,-.52,.267),.016,7)
for i,x in enumerate((.166,-1.582)):
    turn(x,-.366,.048,[(h.shadow,.152,0),(h.metal,.158,.024),(h.bronze,.134,.04),
         (h.bronze,.049,.122),(h.metal,.045,.418),(h.bronze,.111,.479),
         (h.bronze,.196,.481),(leather,.209,.494),(leather,.211,.544),
         (leather,.19,.572)],14)
    b(h.silk,x,-.875,.951,.61,.326,.007)
    for k in range(2):
        b(paper[3],x+.011,-.865,.957+.003*k,.277,.191,.004)
    b(h.bronze,x-.16,-.885,.966,.017,.161,.012)
    # Counter pens and rubber stamps.
    for k in range(2):
        u0=x+.315+k*.124
        turn(u0,-.824,.947,[(h.bronze,.042,0),(red,.047,.014),(h.bronze,.029,.035),
             (h.bronze,.017,.062),(red,.023,.094)],7)
    turn(x-.377,-.799,.947,[(h.shadow,.069,0),(h.metal,.068,.017),(green,.017,.054)],9)
    r(h.bronze,(x-.377,-.799,.989),(x-.327,-.741,1.192),.008,6)
    for side in (-1,1):
        a=x+.263*side
        r(h.bronze,(a,-1.141,2.237),(a,-1.141,3.448),.007,5)
    b(h.bronze,x,-1.139,2.164,.632,.108,.287,.015)
    front(pearl,x,-1.076,2.164,.59,.24)
    front(ocean,x+.166,-1.07,2.164,.197,.23)
    u['digits'](h,i+1,pearl,x+.166,-1.066,2.164,.159)
    u['legend'](h,'窓口',green,x-.109,-1.066,2.164,.132)
h.finish('06 • Service windows, sign boxes and leather stools')

# Back-counter data terminals, indicator lights and multiline telephones.
for x in (-1.133,.613):
    b(ivory,x,-1.176,1.006,.435,.37,.114,.021)
    b(ivory,x,-1.21,1.247,.407,.367,.359,.034,2)
    b(h.shadow,x,-1.017,1.257,.349,.047,.272,.017)
    front(tube,x,-.99,1.257,.323,.247)
    for i in range(8):
        front(apple,x+.089,-.984,1.337-.021*i,.101-i%3*.014,.006)
        front(apple,x-.063,-.984,1.337-.021*i,.045+i%4*.031,.006)
    for i in range(6):
        front(h.shadow,x-.114,-.987,1.011-.009*i,.131,.004)
    b(ivory,x,-.872,.968,.41,.139,.032,.011)
    for i in range(4):
        for j in range(10):
            b(paper[3] if j==0 else paper[1],x-.164+.036*j,-.833-.026*i,.99,.032,.023,.01)
for x in (-2.168,-.579):
    b(ivory,x,-1.23,1.002,.246,.199,.109,.015)
    b(green,x,-1.149,1.017,.19,.078,.055,.013)
    h.tube(h.silk,[(x+.093,-1.114,1.054),(x+.125,-1.126,1.108),
                (x+.094,-1.157,1.136),(x-.098,-1.157,1.136),
                (x-.123,-1.126,1.108),(x-.092,-1.114,1.054)],.029,8)
    h.tube(h.bronze,[(x-.086,-1.123,1.076),(x-.126,-1.098,1.037),(x-.162,-1.123,.968),
                     (x-.178,-1.267,.963),(x-.114,-1.302,1.015)],.009,6)
# A rack of application forms by the door.
for x in (1.179,1.876):
    b(h.bronze,x,-1.519,.691,.032,.092,1.312)
    b(h.shadow,x,-1.519,.067,.069,.432,.04)
for i in range(4):
    z=.388+i*.235
    b(green,1.528,-1.512,z,.686,.114,.145)
    for j in range(3):
        x=1.312+.217*j
        b(paper[(j+2*i)%6],x,-1.54,z+.134,.199,.041,.158)
        front(h.silk,x,-1.517,z+.149,.172,.092)
        front(ocean,x,-1.51,z+.168,.134,.023)
h.finish('07 • Data terminals, telephone sets and forms')
