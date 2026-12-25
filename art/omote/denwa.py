"""公衆電話 • Glazed folding booth, green coin and card set, two suspended directories.
The sill is seated on the game's concrete pad. No glass or floor in the bake.
"""
from pathlib import Path
from math import sin, cos, tau, pi
import runpy

kit = runpy.run_path(str(Path(__file__).with_name('showcase.py')))
s = kit['Case']('公衆電話')
h = s.h
b, r, p = h.box, h.rod, h.paint
panel, disc = s.panel, s.disc
alloy = p('Satin aluminium','bec2bf',.31,.58,.16)
steel = p('Nickel trim','e5e6e0',.19,.71,.21)
grey = p('Oxidised metal','787f80',.47,.46,.12)
seal = p('Window gasket','232824',.64,.02,.035)
ink = p('Black enamel','111b1d',.42,.22,.065)
cap = p('Fir green roof','17694b',.33,.33,.24)
band = p('Pressed edge','399671',.28,.31,.25)
green = p('Jade green housing','37a659',.33,.09,.38)
hand = p('Bakelite green','076435',.25,.04,.24)
rim = p('Rolled lip','65c972',.25,.15,.38)
cherry = p('Vermilion','d3291d',.28,.08,.36)
pearl = p('Ivory keys','eadfc8',.28,.04,.47)
milk = p('White enamel','ffffea',.4,.09,.91)
tube = p('White tubes','ecfff8',.14,.04,3.17)
honey = p('Directory yellow','ffc82e',.55,.05,.35)
leaf = p('Paper stock','dbca95',.91,0,.26)
blue = p('Indigo print','243960',.43,.08,.21)

# Four corner extrusions, separate glazing beads, flashing and drilled plates.
for x in (-.425,.425):
    for y in (-.025,-.875):
        b(alloy,x,y,1.211,.05,.05,1.95,.005,2)
        b(grey,x,y,.178,.05,.05,.116,.003)
        for d in (-1,1):
            b(steel,x+.017*d,y,1.204,.003,.0498,1.921)
        b(steel,x+.022*(1 if x>0 else -1),y,1.19,.005,.009,1.911)
    for y in (-.052,-.848):
        b(seal,x,y,1.19,.025,.013,1.948)
    for z,ht,m in ((.173,.106,alloy),(.141,.008,grey),(.212,.012,steel),
                   (.227,.009,seal),(1.01,.024,alloy),(2.154,.011,seal),(2.171,.028,alloy)):
        b(m,x,-.45,z,.042 if m==alloy else .045,.809,ht)
    # A fine applied red stripe on the glass, broken by the posts.
    b(cherry,x,-.45,1.566,.012,.789,.012)
    b(steel,x,-.45,1.548,.012,.789,.004)
    for y in (-.104,-.795):
        r(grey,(x-.023,y,.178),(x+.023,y,.178),.007,7)
    b(seal,.398 if x>0 else -.398,-.878,1.189,.013,.026,1.93)
for z,ht,m in ((.173,.106,alloy),(.21,.013,steel),(.225,.008,seal),
               (1.01,.038,alloy),(1.566,.012,cherry),(1.548,.004,steel),
               (2.154,.011,seal),(2.171,.027,alloy)):
    b(m,0,-.878,z,.803,.014 if z in (1.566,1.548) else .038,ht)
h.finish('01 • Corner profiles, base flashing and glazing seals')

# Two leaves with their own studs and stiles meet over a rubber finger guard.
for side in (-1,1):
    x = side*.2
    for u in (.017,.382):
        b(alloy,u*side,-.03,1.168,.031,.037,2.004,.003)
        b(steel,u*side,-.01,1.177,.006,.004,1.97)
        b(seal,(u+(.016 if u<.1 else -.016))*side,-.03,1.191,.009,.022,1.927)
    for z,ht,m in ((.188,.072,alloy),(.219,.009,steel),(.226,.007,seal),
                   (1.566,.012,cherry),(1.548,.004,steel),(2.147,.024,alloy)):
        b(m,x,-.029,z,.336,.008 if z>1.5 and z<1.6 else .031,ht)
    for z in (.283,1.123,2.048):
        panel(grey,side*.016,-.009,z,.029,.057)
        for dz in (-.016,.016):
            disc(steel,side*.019,-.008,z+dz,.004,6)
    panel(pearl,x,-.023,1.354,.086,.067)
    for dz in (-.014,.014):
        s.line(cherry,x+side*.028,-.022,1.354+dz,x-side*.021,1.354,.009)
    # Door edge pivots and top retainer.
    r(grey,(.386*side,-.047,.12),(.386*side,-.047,.18),.012,8)
    b(steel,.371*side,-.034,2.139,.052,.047,.029)
for z in (.284,1.124,2.047):
    r(steel,(0,-.012,z-.036),(0,-.012,z+.036),.011,8)
b(seal,0,-.035,1.156,.009,.021,1.999)
b(grey,0,-.037,.135,.826,.069,.03,.004)
for y in (-.026,-.051):
    b(steel,0,y,.151,.795,.007,.005)
# Horizontal push bar fixed to just one leaf.
for u in (.061,.337):
    b(grey,u,-.022,1.129,.045,.032,.058,.004)
    r(steel,(u,-.046,1.13),(u,.017,1.13),.009,8)
r(cherry,(.045,.016,1.13),(.352,.016,1.13),.013,10)
b(alloy,0,-.03,2.172,.826,.052,.026)
h.finish('02 • Folding door, finger guard and push bar')

# Crown flares out over the glass. Rainwater runs from the folded edge.
h.loft(cap,[[(x,y,z) for x,y in h.rect(0,-.45,w,w,.041,3)]
            for w,z in ((.928,2.185),(.951,2.202),(.951,2.304),
                        (.929,2.329),(.861,2.344),(.514,2.35))])
b(band,0,-.45,2.306,.96,.96,.013,.041,3)
b(seal,0,-.45,2.187,.913,.913,.009,.024)
b(alloy,0,-.45,2.18,.802,.81,.015)
b(grey,0,-.442,2.157,.668,.195,.038,.014)
for y in (-.487,-.397):
    r(tube,(-.302,y,2.114),(.302,y,2.114),.017,10)
    for side in (-1,1):
        b(pearl,side*.301,y,2.13,.036,.048,.067,.009)
        r(alloy,(side*.277,y,2.114),(side*.291,y,2.114),.018,8)
for j in range(11):
    b(ink,(j-5)*.042,-.767,2.171,.022,.065,.005)
# Opal letters and a separate handset symbol on each approach.
kit['signs'].update({
    '公':'3 0 2 2.3 .3 4.7/6.2 .1 7.7 2.8 9.7 4.7/4.6 3.9 2 8.9 8.5 8.3/6.2 5.9 9.3 9.8',
    '衆':'5 0 3 1.1/1 1.1 9 1.1 9 3.6 1 3.6 1 1.1/3.6 1.1 3.6 3.6/6.4 1.1 6.4 3.6/4.4 4 2 6.5 .3 7/3 5.7 2.7 7.6 .8 9.5/5 4.5 5 10/6.3 4.1 7.4 7.1 9.7 9.4/9 4.6 7 6.4',
    '電':'1.1 .5 8.7 .5/.4 4 .4 1.9 9.6 1.9 9.6 4/5 .6 5 8.5 5.6 9.4 9.1 9.4 9.7 8.1/1.4 3 4 3/6 3 8.7 3/1.4 4.1 4 4.1/6 4.1 8.7 4.1/1.5 8.4 1.5 5.2 8.4 5.2 8.4 7.9 1.5 7.9/1.5 6.4 8.4 6.4',
    '話':'1 .7 4 .7/.2 2.3 4.3 2.3/.9 3.9 4 3.9/.9 5.3 4 5.3/1 10 1 6.8 3.8 6.8 3.8 9.5 1 9.5/9.4 .3 4.9 1.4/4.4 3.5 10 3.5/7.2 1 7.2 6/5.3 10 5.3 6 9.2 6 9.2 9.6 5.3 9.6',
})
s.label(milk,-.043,.027,2.251,.078,'公衆電話',.080,1.48)
for j in range(4):
    def symbol(u,v):
        x,y = u+(.242 if j==0 else 0),.477
        return ((x,-y,-x,y)[j],(y,x,-y,-x)[j]-.45,2.251+v)
    outline = [(-.043,.029),(-.03,.038),(-.016,.012),(-.022,.003),
              (-.01,-.009),(.006,-.017),(.017,-.007),(.04,-.023),
              (.031,-.037),(.015,-.038),(-.01,-.028),(-.03,-.011),(-.044,.014)]
    # Separate convex strips keep the telephone mark legible obliquely.
    for f in ((0,1,2,3,12),(3,4,10,11,12),(4,5,9,10),(5,6,7,8,9)):
        h.sheet(milk,[symbol(*outline[k]) for k in f],[(0,1,0),(-1,0,0),(0,-1,0),(1,0,0)][j])
h.finish('03 • Rain cap, public telephone lettering and fluorescent tubes')

# A pair of steel consoles takes the weight of the phone and the two
# directories. The tall conduit carries the line up to the ceiling.
for x in (-.251,.251):
    b(grey,x,-.846,.616,.026,.032,.992)
    b(steel,x,-.827,.679,.018,.008,.861)
    h.bar(grey,(x,-.844,.721),(x,-.591,.954),.023,.035)
    b(alloy,x,-.68,.952,.038,.366,.028)
r(grey,(-.283,-.846,1.001),(-.283,-.846,2.18),.012,7)
for z in (1.109,1.788,2.083):
    b(alloy,-.283,-.848,z,.037,.042,.016)
b(grey,.011,-.66,.976,.689,.401,.034,.024,2)
b(alloy,.011,-.656,.994,.685,.402,.014,.022,2)
b(steel,.011,-.458,.985,.626,.009,.022)
r(steel,(-.196,-.693,.927),(.219,-.693,.927),.011,9)
for x in (-.187,.21):
    b(grey,x,-.69,.94,.022,.041,.06)
for x,colour in ((-.102,honey),(.108,blue)):
    for dx in (-.05,.05):
        h.tube(steel,[(x+dx,-.707,.88),(x+dx,-.715,.925),
                      (x+dx,-.704,.945),(x+dx,-.678,.945),
                      (x+dx,-.673,.887)],.004,6)
    b(leaf,x,-.692,.747,.163,.065,.248)
    for side in (-1,1):
        b(colour,x,-.692+side*.034,.751,.17,.005,.258)
    b(ink,x,-.692,.874,.179,.075,.027,.006)
    panel(pearl,x,-.654,.791,.142,.062)
    panel(colour,x,-.653,.798,.096,.021)
    for i in range(3):
        panel(pearl,x+.002,-.654,.712-.012*i,.096+.016*i,.006)
    for i in range(4):
        b(pearl,x+.082,-.711+.013*i,.747,.002,.004,.209)
h.finish('04 • Braced writing shelf, service conduit and hanging directories')


# Green card and coin telephone. An inset lower case carries the cash box
# and coin return. The keypad and hook switch sit on the upper moulding.
x = -.035
b(seal,x,-.711,1.012,.283,.231,.022,.009)
b(hand,x,-.704,1.131,.314,.246,.223,.024,2)
b(green,x,-.709,1.241,.351,.286,.115,.022,2)
b(green,x,-.697,1.403,.351,.26,.282,.025,3)
b(rim,x,-.694,1.544,.314,.227,.009,.018,2)
for d in (-1,1):
    for i in range(9):
        b(hand,x+d*.176,-.733+i*.011,1.461,.003,.005,.055)
# Cash box, lock cylinder, emergency call and change tray.
b(green,x,-.578,1.107,.286,.015,.144,.006)
panel(ink,x-.039,-.568,1.115,.138,.078)
b(grey,x-.039,-.548,1.074,.134,.054,.012)
for u in (-.062,.062):
    b(steel,x-.039+u,-.546,1.091,.008,.051,.033)
b(alloy,x-.039,-.52,1.086,.132,.008,.029)
disc(steel,x+.089,-.569,1.113,.021)
disc(grey,x+.089,-.568,1.113,.015)
panel(ink,x+.089,-.567,1.113,.005,.019)
disc(steel,x-.119,-.563,1.238,.03)
r(cherry,(x-.119,-.562,1.238),(x-.119,-.544,1.238),.02,12)
# Coin slot and card transport under the narrow amount display.
panel(steel,x+.018,-.565,1.464,.183,.094)
panel(ink,x+.018,-.564,1.479,.153,.044)
for i in range(3):
    panel(green,x+.018-.016*i,-.563,1.479,.007,.014)
panel(ink,x+.018,-.563,1.435,.13,.01)
b(grey,x+.018,-.555,1.425,.139,.027,.008)
panel(steel,x-.119,-.565,1.451,.056,.131)
panel(ink,x-.119,-.564,1.465,.009,.068)
disc(honey,x-.119,-.563,1.405,.011)
panel(ink,x-.119,-.562,1.405,.006,.004)
b(hand,x+.005,-.556,1.321,.154,.029,.177,.009)
# Moulded number keys with printed seven-segment numerals.
segments = ((0,.009,.009,.002),(-.005,.005,.002,.008),(-.005,-.005,.002,.008),
            (0,-.009,.009,.002),(.005,-.005,.002,.008),(.005,.005,.002,.008),(0,0,.009,.002))
for i,bars in enumerate(('12','01643','01623','5612','05623','056243','012','0123456','015623','','012345','')):
    u,z=x+.048-(i%3)*.043,1.379-(i//3)*.039
    b(pearl if bars else grey,u,-.531,z,.036,.022,.029,.003)
    for k in bars:
        dx,dz,w,ht=segments[int(k)]
        panel(ink,u+dx,-.519,z+dz,w,ht)
# Instruction decal, correction button and hook switch.
panel(milk,x-.117,-.565,1.339,.052,.069)
for i in range(4):
    panel(cherry if i==0 else ink,x-.117,-.564,1.36-i*.013,.038,.006)
disc(honey,x-.117,-.564,1.284,.014)
b(steel,.119,-.559,1.439,.071,.06,.031,.011)
b(hand,.11,-.557,1.238,.063,.053,.087,.01)
h.finish('05 • Coin slot, magnetic card transport and dial pad')

# Receiver and separate transmitter bells. The armoured lead hangs in a
# catenary under the writing shelf, ending at a gland beneath the handset.
h.tube(hand,[(.111,y,z) for y,z in [(-.506,1.207),(-.482,1.226),(-.468,1.262),
                                   (-.463,1.38),(-.475,1.428),(-.502,1.454)]],.024,10)
for z in (1.208,1.46):
    r(hand,(.111,-.546,z),(.111,-.48,z),.047,16)
    r(green,(.111,-.549,z),(.111,-.539,z),.048,16)
    disc(hand,.111,-.479,z,.038)
    disc(rim,.111,-.478,z,.008,8)
    for j in range(8):
        a=j*tau/8
        disc(ink,.111+.021*cos(a),-.478,z+.021*sin(a),.002,5)
# Flexible metal cord. Bend it around the lip before the free loop.
h.tube(grey,[(.12,-.496,1.179),(.12,-.477,1.123),(.134,-.419,1.048),
             (.166,-.405,.958)],.006,7)
points=[]
for j in range(54):
    t=j/53
    a=t*22*tau
    points.append((.166+.146*t+.005*cos(a),-.405+.005*sin(a),.958-.072*t-.247*sin(pi*t)))
points.extend([(.318,-.443,.916),(.318,-.497,.93),(.305,-.586,.947),(.292,-.599,.961)])
h.tube(ink,points,.006,7)
r(hand,(.119,-.5,1.18),(.119,-.483,1.138),.011,8)
r(steel,(.292,-.599,.947),(.292,-.599,.967),.014,8)
h.finish('06 • Cradled receiver, transmitter and flexible lead')

