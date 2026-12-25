"""Public telephone and drinks alcove. Street side +Y, ground Z=0.

The glazed doors have clear openings and brushed reflections around the perimeter
so the handset, cord, venetian strip lights and individual cans remain visible.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import runpy


kit = runpy.run_path(str(Path(__file__).with_name('coachworks.py')))
h = kit['Workshop']('Telephone alcove')
box, bar, rod, paint = h.box, h.bar, h.rod, h.paint
rng = Random(198619)

cream = paint('Ivory enamel','fff4d8',.39,.13)
white = paint('Lettering','fffbe7',.49,.06,.32)
opal = paint('Opaline light','fff6d8',.28,.09,1.8)
cold = paint('Cold row','c6eafa',.34,.06,1.04)
warm = paint('Hot row','ffca89',.34,.06,1.06)
blue = paint('Ocean blue','0d457d',.38,.18)
darkblue = paint('Midnight','132f59',.42,.12)
azure = paint('Glacier','17a9d7',.44,.1,.24)
red = paint('Vermilion','d52229',.31,.21)
scarlet = paint('Hot red','ec291e',.28,.09,1.17)
rust = paint('Oxide','79212a',.44,.17)
tea = paint('Tea','427c52',.51,.07)
leaf = paint('Canopy','2d6151',.73,0)
lime = paint('Telephone shell','5eb843',.37,.11,.18)
grass = paint('Receiver','409842',.41,.05,.14)
sun = paint('Yellow','ffb32c',.49,.11,.16)
latte = paint('Toffee','9d542e',.47,.08)
sugar = paint('Bronze','c6884d',.34,.42)
steel = paint('Stainless','9ba3a5',.34,.64)
chrome = paint('Brightwork','d7dad8',.22,.68)
iron = paint('Hinges','383f47',.44,.29)
rubber = paint('Washers','1a202d',.72,.05)
coolgrey = paint('Granite','88878a',.79,.03)
cement = paint('Concrete','afaba1',.86,0)
water = paint('Frosted panes','68889a',.28,.21)
glint = paint('Sky reflections','abcdd9',.21,.32,.18)
orange = paint('Crate','ce6321',.52,.04)
teal = paint('Tin','21828a',.58,.18)


def front(m,y,x,z,w,d):
    h.sheet(m,[(x+u,y,z+v) for u,v in h.rect(0,0,w,d)],(0,1,0))


def pill(m,x,y,z,w,d,depth,r):
    ring = h.rect(x,z,w,d,r,2)
    h.loft(m,[[(u,k,v) for u,v in ring[::-1]] for k in (y-depth*.5,y+depth*.5)])


def receivers(x,y,z,scale,mat,side=1,flat=False):
    # One moulded handle, out-turned necks, recessed mouth and earpieces.
    def point(u,v,k):
        if flat:
            return x+scale*u, y+scale*k*side, z+scale*v
        return x+scale*k, y+scale*v, z+scale*u
    h.tube(mat,[point(s,v,0) for s,v in [(-.108,-.026),(-.081,.006),
           (-.061,.016),(.064,.016),(.085,.007),(.106,-.026)]],.019*scale,8)
    for s in [-1,1]:
        rod(mat,point(s*.106,-.036,0),point(s*.106,-.002,0),.035*scale,10)
        if not flat:
            rod(rubber,point(s*.106,-.039,0),point(s*.106,-.032,0),.028*scale,10)


def booth():
    x=1.667
    box(coolgrey,x,-.088,.059,1.413,1.491,.118,.066)
    box(steel,x,-.091,.133,1.339,1.418,.032,.034)
    box(rubber,x,-.051,.154,1.216,1.263,.019)
    for k in range(13):
        box(iron,x,-.601+.092*k,.165,1.139,.029,.007)
    for s in [-1,1]:
        for y in [-.738,.568]:
            box(iron,x+s*.618,y,1.174,.095,.101,2.096)
            box(steel,x+s*.618,y,1.174,.081,.109,2.087)
            box(chrome,x+s*.671,y,1.181,.016,.074,2.096)
        # Lower frosted panels meet a stainless handrail. A narrow strip of
        # clear glass over the opaque section frames the scene behind it.
        box(water,x+s*.614,-.085,.57,.037,1.236,.748)
        box(glint,x+s*.642,-.085,.863,.023,1.224,.029)
        box(glint,x+s*.642,-.085,.803,.023,1.224,.058)
        for z in [.217,.987,2.078]:
            box(steel,x+s*.615,-.086,z,.082,1.369,.069)
        for dy in [-.04,.055]:
            h.sheet(glint,[(x+s*.633,y+dy,z) for y,z in
                          [(.053,1.343),(.092,1.39),(.294,1.91),(.239,1.927)]],(s,0,0))
    box(water,x,-.75,1.175,1.252,.049,1.926)
    box(iron,x,-.706,1.173,.054,.057,1.933)
    for k in range(5):
        box(glint,x,-.718,1.768+.061*k,1.106,.019,.024)
    box(chrome,x,-.712,.986,1.262,.067,.066)
    # An accordion leaf folded inside the booth, with an orange pull.
    for edge in [(2.277,.568,2.024,.243),(2.024,.243,1.934,.576)]:
        u,v,a,b = edge
        for z in [.226,.988,2.075]:
            bar(steel,(u,v,z),(a,b,z),.051,.048)
        bar(steel,(a,b,.212),(a,b,2.116),.059,.059)
        h.sheet(water,[(u,v,.239),(a,b,.239),(a,b,.977),(u,v,.977)],(-.13,1,0))
        h.sheet(water,[(a,b,.239),(u,v,.239),(u,v,.977),(a,b,.977)],(.13,-1,0))
    h.tube(orange,[(1.934,.58,1.046),(1.929,.646,1.073),
                   (1.929,.646,1.396),(1.934,.58,1.423)],.024)
    # Pressed cap, luminous frieze, red handset emblem on four approaches.
    box(iron,x,-.087,2.128,1.401,1.451,.07,.088,3)
    box(opal,x,-.087,2.26,1.382,1.433,.216,.08,3)
    box(blue,x,-.087,2.411,1.421,1.476,.119,.098,3)
    box(steel,x,-.087,2.482,1.392,1.452,.039,.096,3)
    box(blue,x,-.087,2.516,1.289,1.346,.044,.193,3)
    for s in [-1,1]:
        receivers(x,-.087+s*.723,2.26,1.71,red,s,True)
        for dx in [-.436,.436]:
            box(blue,x+dx,-.087+s*.724,2.26,.255,.026,.064)
        rod(blue,(x+s*.679,-.087,2.265),(x+s*.699,-.087,2.265),.087,18)
        for dy in [-.388,.388]:
            box(red,x+s*.698,-.087+dy,2.26,.029,.329,.035)
    box(opal,x,-.086,2.073,.944,.583,.06,.04)
    # Aluminium clip frame with emergency information on the back wall.
    box(steel,x-.326,-.683,1.684,.391,.047,.512)
    box(cream,x-.326,-.655,1.684,.358,.019,.469)
    box(red,x-.326,-.637,1.87,.324,.017,.062)
    for i in range(7):
        width=.16+.145*rng.random()
        front(blue,-.64,x-.182-width/2,1.786-i*.044,width,.015)


def payphone():
    x=1.588
    box(iron,x-.037,-.57,.571,.153,.132,.877)
    box(latte,x-.037,-.422,.975,1.067,.572,.071,.031)
    box(sugar,x-.037,-.126,.982,1.06,.037,.047)
    # Directory, worn paper edges and a retaining strap.
    box(leaf,x+.336,-.379,1.021,.276,.336,.017,.014)
    box(cream,x+.336,-.379,1.067,.269,.331,.083,.012)
    box(leaf,x+.336,-.379,1.112,.278,.336,.013,.01)
    box(sun,x+.336,-.299,1.121,.163,.086,.009)
    box(iron,x+.336,-.414,1.129,.03,.329,.013)
    # Sculpted green cabinet with inset keypad, card and coin slots.
    box(tea,x,-.417,1.063,.357,.308,.102,.036,2)
    box(lime,x,-.41,1.275,.376,.338,.401,.034,3)
    box(grass,x,-.405,1.496,.362,.307,.087,.029,3)
    box(iron,x-.072,-.238,1.326,.169,.018,.234)
    box(steel,x-.072,-.225,1.324,.148,.014,.211)
    for i in range(3):
        for j in range(4):
            box(rubber if j!=3 else blue,x-.12+.048*i,-.208,1.396-.049*j,.039,.027,.035,.005)
            box(white,x-.12+.048*i,-.193,1.397-.049*j,.008,.005,.014)
    box(rubber,x-.071,-.224,1.466,.163,.021,.033)
    box(azure,x-.079,-.21,1.466,.093,.011,.018)
    box(iron,x-.039,-.233,1.134,.148,.023,.052)
    box(steel,x-.039,-.216,1.14,.129,.022,.032)
    box(steel,x-.078,-.38,1.545,.117,.159,.035,.018)
    box(rubber,x-.078,-.379,1.565,.013,.117,.009)
    for z in [1.21,1.409]:
        box(tea,x+.109,-.216,z,.119,.077,.082,.013)
    receivers(x+.107,-.136,1.315,1.16,grass)
    # The helical strain relief hangs in a U, ending beside the coin return.
    lead=[]
    for i in range(93):
        f=i/92
        lead.append((x+.164-.104*f+.009*cos(i*pi/3),-.114+.009*sin(i*pi/3),
                     1.116+.076*(1-f)-.232*sin(f*pi)))
    lead[0]=(x+.12,-.143,1.197)
    lead[-1]=(x+.06,-.243,1.118)
    h.tube(iron,lead,.0046,4)


def cans(x,y,z,hot):
    labels = [latte,sun,cream,leaf,red,rust] if hot else [blue,azure,red,lime,sun,tea]
    for i in range(9):
        u=x+(i-4)*.108
        r=.039 if i%3 else .044
        high=.137 if i%3 else .115
        m=labels[(i+round(z*47))%len(labels)]
        rod(chrome,(u,y,z),(u,y,z+high),r,10)
        rod(m,(u,y,z+.009),(u,y,z+high-.008),r+.001,10)
        tint=white if m!=cream else red
        h.sheet(tint,[(u+dx,y+r+.003,z+dz) for dx,dz in
                     [(-.029,.072),(.029,.049),(.029,.074),(-.029,.097)]],(0,1,0))
        front(sugar if hot else darkblue,y+r+.004,u,z+.033,.036,.012)
        # Individual selection buttons below each sample.
        front(rubber,y+.087,u,z-.046,.082,.034)
        front(scarlet if hot else azure,y+.089,u,z-.046,.056,.018)


def panel(x,hot):
    tint = red if hot else blue
    low = rust if hot else darkblue
    edge = sun if hot else azure
    for dx in [-.493,.493]:
        for y in [-.58,.112]:
            box(coolgrey,x+dx,y,.057,.192,.229,.114,.01)
            rod(steel,(x+dx,y,.112),(x+dx,y,.209),.059)
    box(low,x,-.227,.236,1.147,.751,.164,.044)
    box(tint,x,-.356,1.064,1.232,.578,1.757,.047,3)
    box(tint,x,.066,.628,1.233,.323,.93,.04)
    box(tint,x,.072,1.849,1.227,.337,.199,.039)
    box(steel,x,.095,1.964,1.197,.283,.042,.03)
    for s in [-1,1]:
        box(tint,x+.574*s,.073,1.41,.079,.314,.72,.027)
        box(chrome,x+.531*s,.218,1.424,.019,.023,.756)
        box(edge,x+s*.62,-.269,.656,.014,.621,.077)
        box(cream,x+s*.62,-.269,.704,.014,.621,.022)
        box(steel,x+s*.606,.212,.873,.024,.041,1.328)
        box(steel,x+s*.616,.093,1.368,.023,.087,.169)
    box(iron,x,.228,1.005,1.141,.074,.228)
    box(low,x,.266,1.006,1.113,.022,.197)
    # Two rows of physical cans against a glowing diffuser, with a raised
    # aluminium lip, split highlight streaks and colour-coded price buttons.
    for j in range(2):
        z=1.188+j*.322
        heat = hot and j==0
        box(warm if heat else cold,x,-.053,z+.073,1.052,.024,.295)
        box(chrome,x,.082,z-.025,1.069,.314,.041)
        box(iron,x,.212,z-.045,1.065,.032,.083)
        front(warm if heat else cold,.231,x,z-.045,1.056,.07)
        box(opal,x,.144,z+.208,1.054,.069,.042)
        cans(x,.152,z,heat)
        for u in [-.307,-.27,.38]:
            h.sheet(glint,[(x+u+dx,.246,z+dz) for dx,dz in
                           [(0,.133),(.014,.133),(.062,.203),(.048,.203)]],(0,1,0))
    # Back-lit brand board, crescent and comet ribbons.
    pill(cream,x,.251,1.853,1.127,.153,.021,.033)
    pill(tint,x,.267,1.853,1.066,.108,.013,.024)
    for s in [-1,1]:
        front(cream,.279,x+s*.314,1.865,.335,.023)
        front(edge,.28,x+s*.363,1.831,.224,.016)
    if hot:
        box(white,x,.279,1.836,.112,.013,.044)
        front(cream,.289,x,1.813,.153,.014)
        for k in [-1,0,1]:
            bar(sun,(x+k*.031,.291,1.867),(x+.016+k*.031,.291,1.897),.007,.012)
    else:
        for i in range(6):
            a=i*pi/3
            bar(white,(x,.282,1.853),(x+.067*cos(a),.282,1.853+.051*sin(a)),.008,.014)
    for s in [-1,1]:
        for i in range(2):
            box(steel,x+s*.523,.257,.326+i*.147,.034,.036,.063)
    box(iron,x-.273,.274,.968,.37,.042,.268)
    box(steel,x-.273,.302,.968,.343,.026,.251)
    rod(rubber,(x-.357,.31,.976),(x-.357,.331,.976),.079,14)
    rod(chrome,(x-.357,.33,.976),(x-.357,.349,.976),.057,14)
    front(rubber,.351,x-.357,.978,.014,.091)
    front(rubber,.32,x-.195,1.027,.107,.077)
    front(scarlet,.324,x-.202,1.023,.066,.033)
    box(edge,x-.182,.336,.922,.092,.051,.051,.018)
    box(rubber,x+.193,.287,.987,.368,.035,.11)
    front(warm if hot else cold,.311,x+.197,.987,.305,.037)
    # Return flap, lower fan louvres, painted side stripe and coin cup.
    pill(low,x+.121,.243,.601,.726,.247,.067,.039)
    pill(rubber,x+.121,.282,.604,.682,.195,.019,.044)
    box(iron,x+.121,.302,.649,.609,.028,.089)
    box(steel,x+.121,.312,.506,.633,.073,.042)
    box(iron,x-.39,.258,.595,.213,.046,.183)
    box(chrome,x-.39,.294,.524,.226,.098,.044)
    front(rubber,.283,x-.39,.609,.162,.083)
    for j in range(5):
        front(low,.252,x,.244+.031*j,1.001,.018)
    front(cream,.255,x,.769,1.181,.056)
    front(edge,.255,x,.721,1.178,.021)


def recycling():
    x=-1.994
    box(iron,x,-.214,.082,.588,.565,.164,.067,2)
    box(teal,x,-.214,.45,.544,.542,.727,.073,2)
    box(chrome,x,-.214,.757,.573,.569,.059,.052)
    box(cream,x,-.214,.854,.596,.593,.168,.082,2)
    for s in [-1,1]:
        rod(iron,(x+s*.131,-.214,.936),(x+s*.131,-.214,.954),.102,12)
        rod(rubber,(x+s*.131,-.214,.953),(x+s*.131,-.214,.957),.081,12)
    front(white,.066,x,.523,.337,.198)
    for dx in [-.075,.075]:
        front(blue if dx<0 else red,.074,x+dx,.524,.084,.129)
        front(cream,.076,x+dx,.53,.058,.042)
    # Ceramic plant pot in front of the machine seam.
    xpot,ypot = -.343,.605
    h.loft(latte,[[(xpot+r*cos(a),ypot+r*sin(a),z) for a in (i*pi/8 for i in range(16))]
                  for z,r in [(0,.127),(.217,.186),(.269,.194)]])
    rod(sugar,(xpot,ypot,.229),(xpot,ypot,.261),.202,16)
    rod(rubber,(xpot,ypot,.262),(xpot,ypot,.277),.169,16)
    for i in range(22):
        a = i*2.39996
        r = .129+.099*rng.random()
        z = .35+.142*rng.random()
        tint = rng.choice([leaf,grass,tea])
        def point(u,v,h):
            return (xpot+u*cos(a)-v*sin(a),ypot+u*sin(a)+v*cos(a),h)
        for s in [-1,1]:
            for points in [[point(.027,0,.269),point(.54*r,0,z),point(.52*r,s*.028,z-.013)],
                           [point(.54*r,0,z),point(r,0,z-.082),point(.52*r,s*.028,z-.013)]]:
                for n in [-1,1]:
                    h.sheet(tint,points,(0,0,n))
        if i%3==1:
            top=point(r*.65,0,z+.084)
            rod(leaf,point(.039,0,.265),top,.006,5)
            rod(sun if i%2 else red,top,point(.68*r,0,z+.128),.038,7)
    # Returnable bottles in a low perforated crate.
    box(orange,x,.439,.089,.57,.441,.169,.026)
    for y in [.339,.535]:
        for i in range(4):
            u=x+(i-1.5)*.118
            high=.297+.045*rng.random()
            rod(leaf if i%2 else latte,(u,y,.143),(u,y,high-.054),.048)
            rod(leaf if i%2 else latte,(u,y,high-.067),(u,y,high),.023)
            rod(sugar,(u,y,high-.009),(u,y,high+.011),.026)
    for s in [-1,1]:
        box(orange,x,.439+s*.202,.235,.562,.034,.049)
        box(orange,x+s*.267,.439,.235,.034,.419,.051)
        for i in range(5):
            box(orange,x+(i-2)*.124,.439+s*.203,.152,.032,.036,.167)


for build,label in [
    (booth,'Accordion door, frieze & frosted glass'),
    (payphone,'Public telephone, receiver & directory'),
    (lambda:panel(.278,False),'Chilled cans & illuminated selectors'),
    (lambda:panel(-1.007,True),'Coffee dispenser & coin box'),
    (recycling,'Recycling bin & return bottles'),
]:
    build()
    h.finish(label)
