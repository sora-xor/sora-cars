"""Suzune. A timber noodle cart for the late shift, 1986.

Placed on its two wagon wheels, with the counter towards Blender +Y.
The folding awning and four seats fit a 3.40 by 2.20 metre patch.
"""
from math import sin, cos, tau, pi
from pathlib import Path
from random import Random
import runpy

from mathutils import Vector

kit = runpy.run_path(str(Path(__file__).with_name('machiya.py')),
                     init_globals={'CART_KIT': True, 'PREFIX': 'Suzune / '})
Assembly, finish = kit['Assembly'], kit['finish']
brush, lantern, fabric = kit['brush'], kit['lantern'], kit['fabric']

rng = Random(198612)
ink = finish('Carbon black', '23181b')
soot = finish('Griddle', '42373a', .47, .24)
iron = finish('Hinges', '504c48', .36, .53)
steel = finish('Brushed aluminium', 'a2acb3', .29, .68)
bright = finish('Polished steel', 'd6dcd4', .216, .69)
brass = finish('Brass trim', 'f4b44f', .317, .51)
copper = finish('Copper kettle', 'b6643b', .33, .572)
cedar = finish('Scorched cedar', '663826')
redwood = finish('Carved trays', '843624')
maple = finish('Oiled maple', 'cb8144', .37)
straw = finish('Bamboo', 'eac68b')
timber = (cedar,redwood,finish('Dark oak', '8c4c2e'),finish('Weathered cedar','793e25'))
cloth = finish('Vermilion curtain', 'c91b15', .89, 0, .29)
red = finish('Red lacquer', 'ac241c', .32)
duck = finish('Ochre canvas', 'c97929', .91)
duck['dye'] = 1
duck_edge = finish('Sunlit canvas', 'eaad57', .83)
ivory = finish('Cotton', 'ffecb8', .86, 0, .68)
silk = finish('Onion paper', 'ff9e35', .57, 0, 3.34)
band = finish('Bamboo wire', 'a3441a', .43)
hot = finish('Fluorescent tubes', 'ffebbe', .34, 0, 4.16)
coal = finish('Burners', 'ff7322', .56, .13, 3.02)
blue = finish('Blue enamel', '154367', .251, .21)
china = finish('Porcelain', 'efeacf', .24)
stock = finish('Broth', 'b36e28', .09, .2)
soy = finish('Soy sauce', '44251a', .182)
herb = finish('Greens', '529640')


def wheels():
    part = Assembly('01 · Wheels with hardwood spokes')
    cy,cz = -.212,.386
    part.tube(iron,(-1.34,cy,cz),(1.34,cy,cz),.059)
    for s in (-1,1):
        x = 1.252*s

        def rim(offset,depth,r,w,m):
            rings = []
            for dx, radius in [(-depth,r-w),(-depth,r),(depth,r),(depth,r-w),(-depth,r-w)]:
                rings.append([(x+offset+dx, cy+radius*cos(tau*i/20),cz+radius*sin(tau*i/20)) for i in range(20)])
            part.loft(m,rings,False)

        rim(0,.052,.386,.039,ink)
        rim(0,.044,.349,.031,maple)
        rim(s*.043,.006,.339,.013,steel)
        for i in range(12):
            a = tau*i/12
            part.tube(cedar,(x,cy,cz),(x,cy+.322*cos(a),cz+.322*sin(a)),.018,5)
        part.tube(maple,(x-.075,cy,cz),(x+.075,cy,cz),.09,10)
        part.tube(brass,(x+.074*s,cy,cz),(x+.09*s,cy,cz),.064)
        part.tube(iron,(x+.09*s,cy,cz),(x+.117*s,cy,cz),.039,6)
    part.build()


def carpentry():
    part = Assembly('02 · Sliding storage, hinged panels and shafts')
    b = part.box
    b(cedar,0,-.205,.691,2.313,.942,.496)
    b(ink,0,-.224,.464,2.333,.991,.11)
    for x in (-.99,.99):
        for y in (-.6,.214):
            b(iron,x,y,.25,.076,.073,.496)
            b(ink,x,y,.027,.094,.115,.054)
            b(brass,x,y,.321,.081,.082,.057)
        # Retracted towing handles on the back.
        b(maple,x,-.816,.793,.077,.511,.068)
        b(cedar,x,-.959,.793,.088,.175,.083)
        b(brass,x,-.841,.793,.089,.042,.092)
    for i in range(15):
        b(rng.choice(timber),i*.147-1.029,.281,.699,.139,.041,.367)
    for x in (-1.129,-.384,.384,1.129):
        b(maple,x,.313,.709,.066,.081,.421)
        part.beam(cedar,(x,.283,.623),(x,.552,.92),.059,.074)
    for z in (.527,.895):
        b(cedar,0,.311,z,2.331,.071,.064)
    for i in range(3):
        x = (i-1)*.746
        b(redwood,x,-.681,.71,.719,.054,.38)
        for h in (.546,.827):
            b(maple,x,-.724,h,.698,.037,.042)
        b(iron,x,-.759,.736,.061,.045,.134)
        part.tube(brass,(x,-.752,.743),(x,-.792,.743),.041)
    # Separate timber leaves of the serving counter.
    b(soot,0,-.112,.936,2.72,1.192,.091)
    b(steel,0,-.192,.994,2.614,1.063,.056)
    for j in range(3):
        b(maple,0,.327+.124*j,.991,2.669,.122,.09)
    b(straw,0,.647,.982,2.655,.024,.064)
    b(cedar,0,.359,.448,2.38,.07,.073)
    for s in (-1,1):
        for y in (-.653,.193):
            x = 1.205*s
            b(rng.choice(timber),x,y,1.678,.078,.082,1.438)
            for z in (1.126,2.135):
                b(iron,x,y,z,.089,.095,.053)
                part.tube(brass,(x+.044*s,y,z),(x+.052*s,y,z),.015,6)
            part.beam(maple,(x,y,1.826),(x,.72 if y>0 else -.952,2.26),.05,.061)
        b(cedar,1.205*s,-.156,2.273,.091,1.815,.13)
        part.beam(cedar,(1.205*s,.2,1.917),(.746*s,.2,2.27),.056,.069)
    for y in (-.661,.189):
        b(maple,0,y,2.266,2.814,.084,.091)
    part.build()


def ramen_sign():
    # The strokes in the split curtain are
    # individual pieces of dyed fabric. Read them from the customer side.
    return [
        [[(.234,.221),(.718,.18)],[(.157,.417),(.789,.366),(.727,.527),(.58,.683),(.349,.8)]],
        [[(.116,.539),(.374,.491),(.87,.45)]],
        [[(.746,.179),(.627,.406),(.499,.589),(.205,.795)],
         [(.216,.348),(.46,.493),(.742,.727)]],
        [[(.163,.209),(.413,.375)],[(.208,.796),(.478,.667),(.702,.49),(.865,.238)]],
    ]


NOODLES = [
    ([(-.804,-.061),(-.371,-.073),(0,-.064),(.406,-.073),(.804,-.061)],.099),
    ([(-.7,-.06),(-.505,-.439),(-.285,-.562),(0,-.628),(.285,-.562),(.505,-.439),(.7,-.06)],.121),
    ([(-.338,-.769),(0,-.74),(.338,-.769)],.097),
]
for i in (-1,0,1):
    NOODLES.append(([(.337*i+.019,.106),(.337*i+.072,.26),(.337*i-.038,.489),(.337*i,.733)],.101))


def canopy():
    part = Assembly('03 · Canvas awning, valance and folded corners')
    b = part.box
    b(cedar,0,-.159,2.574,3.217,.112,.119)
    for x in (-1.503,-1.2,0,1.2,1.503):
        for y in (-.992,.822):
            part.beam(maple,(x,-.158,2.611),(x,y,2.215),.064,.069)
    for s in (-1,1):
        y = -.992 if s < 0 else .822
        b(cedar,0,y,2.271,3.188,.092,.091)
        for i in range(8):
            x = -1.64+.41*i
            def p(u,v):
                z = 2.736-.384*v-.052*sin(pi*v)-.013*sin(pi*u)
                return x+.41*u,-.158+(y+.158)*v,z
            for j in range(6):
                a,d = j/6,(j+1)/6
                for k in (0,.5):
                    pts = [p(k,a),p(k+.5,a),p(k+.5,d),p(k,d)]
                    part.sheet(duck,pts,(0,0,1))
                    part.sheet(duck,[(a,b,c-.009) for a,b,c in pts],(0,0,-1))
                stripe = [p(.0,a),p(.041,a),p(.041,d),p(.0,d)]
                part.sheet(duck_edge,[(q,v,z+.003) for q,v,z in stripe],(0,0,1))
            # Scalloped edge to the hem.
            for j in range(6):
                def edge(q,hem):
                    return x+.41*q,y+.053*s,2.328+hem-.044*sin(q*pi)
                a,d = j/6,(j+1)/6
                for m,lo,hi in ((duck,-.051,.076),(ivory,-.069,-.051)):
                    pts = [edge(a,lo),edge(d,lo),edge(d,hi),edge(a,hi)]
                    part.sheet(m,pts,(0,s,0))
                    part.sheet(m,[(p,v-s*.008,z) for p,v,z in pts],(0,-s,0))
    for s in (-1,1):
        x = s*1.584
        # Gable with a blue lacquer panel and large circular enamel badge.
        pts = [(x,-.991,2.304),(x,-.155,2.697),(x,.82,2.304)]
        part.sheet(blue,pts,(s,0,0))
        part.sheet(duck_edge,[(a-s*.008,b,c) for a,b,c in pts],(-s,0,0))
        part.tube(ivory,(x,-.164,2.466),(x+.025*s,-.164,2.466),.141,16)
        part.tube(red,(x+.025*s,-.164,2.466),(x+.039*s,-.164,2.466),.105,16)
    part.build()

    part = Assembly('04 · Noren, painted paper and tube lights')
    part.tube(cedar,(-1.618,.792,2.242),(1.618,.792,2.242),.035)
    for i, paths in enumerate(ramen_sign()):
        x = .864-.576*i
        for s in (-1,1):
            part.box(cloth,x+s*.184,.793,2.209,.066,.076,.101)
        fabric_point = fabric(part,x,.801,2.213,.556,.526,cloth,ivory,-.31+i*.21)
        for path in paths:
            brush(part,ivory,path,.091,lambda u,v: fabric_point(u,v,.022))
    for s in (-1,1):
        part.box(cedar,s*1.385,.375,2.293,.07,.849,.081)
        lantern(part,1.385*s,.594,1.692,.202,2.319,silk,band,NOODLES,ink,brass)
    for y,z in [(-.338,2.406),(.387,2.284)]:
        part.box(iron,0,y,z,1.989,.111,.071)
        part.tube(hot,(-.938,y,z-.066),(.938,y,z-.066),.031,8)
    part.build()


def kitchen():
    part = Assembly('05 · Cooking line and steam baskets')
    for x,r,h in [(-.643,.225,.401),(-.186,.201,.302)]:
        part.box(soot,x,-.298,1.113,r*1.968,.413,.186)
        part.lathe(coal,x,-.298,1.206,[(0,r*.69),(.04,r*.724)],12,False)
        part.lathe(steel,x,-.298,1.246,[(0,r*.844),(.034,r),(h,r),(h+.02,r*1.016)],16)
        for s in (-1,1):
            part.box(iron,x,-.298+s*r*1.14,1.181+h,.152,.077,.041)
        part.lathe(bright,x,-.298,1.267+h,[(0,r*1.019),(.02,r),(.047,r*.57)],16)
        part.lathe(ink,x,-.298,1.314+h,[(0,.024),(.044,.047)])
    # Ladle and mesh strainer hanging under the rear crosspiece.
    for x in (-.822,-.52):
        part.tube(bright,(x,-.618,1.663),(x,-.618,2.244),.012)
        part.tube(maple,(x,-.618,2.012),(x,-.618,2.205),.022)
        part.lathe(steel,x,-.618,1.614,[(0,.027),(.043,.074),(.063,.081),(.061,.074),(.013,.024)],10)
    # Rice steamers. Separate split-bamboo bands, chimney and lid handle.
    x,y = .28,-.35
    part.lathe(copper,x,y,1.022,[(0,.144),(.173,.212)])
    for i in range(3):
        z = 1.191+.126*i
        part.lathe(maple,x,y,z,[(0,.213),(.126,.217)])
        for h in (.019,.092):
            part.lathe(straw,x,y,z+h,[(0,.22),(.024,.22)],12,False)
    part.lathe(straw,x,y,1.572,[(0,.216),(.041,.201)])
    part.box(maple,x,y,1.633,.117,.034,.046)
    for i in (-1,1):
        x = .746+.144*i
        part.lathe(soy,x,-.514,1.025,[(0,.061),(.196,.061),(.253,.025),(.319,.025)],8)
        part.lathe(ivory,x,-.514,1.072,[(0,.063),(.113,.063)],8,False)
        part.lathe(red,x,-.514,1.333,[(0,.032),(.055,.032)],8)
    part.build()


def counter():
    part = Assembly('06 · Bowls, broth, condiments and chopsticks')
    def bowl(x,y,z):
        part.lathe(china,x,y,z,[(0,.065),(.029,.069),(.135,.144),(.152,.141),(.15,.133),(.044,.061)],12)
        part.lathe(blue,x,y,z+.115,[(0,.132),(.009,.139)],12,False)
    for i in range(4):
        bowl(.938,-.114,1.023+i*.056)
    for x in (-.427,.41):
        part.box(redwood,x,.451,1.046,.46,.341,.021)
        bowl(x,.451,1.057)
        part.lathe(stock,x,.451,1.175,[(0,.121),(.01,.121)])
        part.lathe(china,x+.041,.441,1.181,[(0,.044),(.015,.041)])
        part.lathe(silk,x+.041,.441,1.196,[(0,.021),(.006,.019)])
        for j in range(10):
            part.box(herb,x+rng.uniform(-.085,0),.451+rng.uniform(-.064,.07),1.188,.018,.016,.008)
        for y in (.436,.454):
            part.tube(straw,(x-.176,y,1.223),(x+.164,y-.064,1.215),.0061,5)
    for x in (-1.045,1.045):
        part.lathe(blue,x,.428,1.036,[(0,.064),(.189,.082)])
        part.lathe(china,x,.428,1.201,[(0,.084),(.014,.084)],12,False)
        for i in range(9):
            a = tau*i/9
            part.tube(straw,(x+.03*cos(a),.428+.03*sin(a),1.227),
                      (x+.071*cos(a),.428+.071*sin(a),rng.uniform(1.341,1.443)),.011,5)
        for j,m in enumerate((soy,red)):
            cx = x-((.171+.126*j) if x>0 else -(.171+.126*j))
            part.lathe(m,cx,.414,1.036,[(0,.05),(.102,.054),(.143,.029)])
            part.lathe(brass,cx,.414,1.178,[(0,.032),(.029,.03)])
    part.build()


def seats():
    for i,x in enumerate((-.963,-.317,.31,.962)):
        y = (.885,.861,.902,.863)[i]
        part = Assembly('07 · Round stool '+str(i+1))
        part.lathe(cedar,x,y,.548,[(0,.151),(.034,.173)])
        part.lathe(red,x,y,.582,[(0,.18),(.046,.177),(.061,.148)],14)
        part.lathe(brass,x,y,.577,[(0,.178),(.011,.18)],14,False)
        for j in range(4):
            a = j*pi*.5+pi*.25
            def at(angle, z):
                r = .166-.094*z
                return x+r*cos(angle),y+r*sin(angle),z
            lo,hi = at(a,0),at(a,.57)
            part.tube(iron,(lo[0],lo[1],.005),hi,.019,6)
            part.tube(ink,lo,(lo[0],lo[1],.041),.022,6)
            part.tube(steel,at(a,.196),at(a+pi*.5,.196),.011,6)
        part.build()


wheels()
carpentry()
canopy()
kitchen()
counter()
seats()
