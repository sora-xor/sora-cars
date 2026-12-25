"""Nanokamachi lacquer workshop. Street-facing plaster storehouse.

The two heavy fire-shutter leaves open against the plaster at each window.
Run in a Blender collection. +Y faces the street. The threshold is at Z = 0.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import runpy

kit = runpy.run_path(str(Path(__file__).with_name('machiya.py')),
                     init_globals={'CART_KIT': True, 'PREFIX': 'Lacquer workshop / '})
Assembly, finish = kit['Assembly'], kit['finish']
lantern, fabric = kit['lantern'], kit['fabric']

stone = finish('Paving', '9c947e')
slate = finish('Foundation stone', '69686b')
white = finish('Earthen plaster', 'ede4cf', .83)
seam = finish('Fresh lime', 'fff4dc', .75)
putty = finish('Lime in shade', 'b3a892', .86)
ink = finish('Charcoal', '1e1c24')
iron = finish('Hammered iron', '343537', .349, .54)
steel = finish('Capped hinge', '727477', .29, .63)
gold = finish('Gilt', 'e7b247', .34, .46)
tile = finish('Carbon-fired clay', '383f4e', .453, .11)
cap = finish('Glazed end tile', '566170', .33, .24)
slip = finish('Weathered clay', '4c5362', .385, .144)
tiles = [tile,slip,finish('Bluish grey', '434c60'),finish('Glazed blue', '4e6170', .334, .21)]
cedar = finish('Smoked timber', '48312e')
walnut = finish('Cherry', '713831')
maple = finish('Maple', 'ac6238')
pale = finish('Timber end', 'c38c5b')
timber = [maple,walnut,cedar,finish('Oiled beam', '89422b')]
fabric_blue = finish('Dyed noren', '163562')
fabric_blue['dye'] = 1
cotton = finish('Undyed edge', 'ffefce')
screen = finish('Washi', 'ffd796', .6, 0, 1.08)
lit = finish('Rear work lights', 'ffbe66', .55, 0, 1.392)
lamp = finish('Shade', 'ffb03b', .59, 0, 3.34)
lining = finish('Bamboo wire', '9a4526')
vermilion = finish('Akabeko lacquer', 'e62418', .271, .07, .274)
ochre = finish('Dark red', 'b81b19', .246)
lacquer = finish('Black urushi', '2b2024', .186, .09)
rng = Random(9801)


def diamond_wall(part, length, height, offset, side=None):
    # Raised beads of plaster trace the diagonal joints between square tiles.
    half = length*.5
    pitch = .52
    if side is None:
        point = lambda x,h,d: (x,-.068+d,h+offset)
        outward = (0,1,0)
    else:
        point = lambda x,h,d: ((3.515+d)*side,x-4.313,h+offset)
        outward = (side,0,0)
    part.sheet(tile,[point(-half,0,0),point(-half,height,0),
                    point(half,height,0),point(half,0,0)],outward)
    for sign in (-1,1):
        # Clip the straight segments against the top and bottom cornice.
        for j in range(-16,17):
            start = j*pitch
            a,b = max(0,-half-start),min(height,half-start)
            if b<a+.042:
                continue
            def edge(h,k,d):
                return point(sign*(start+h+k),h,d)
            for k in (-1,1):
                part.sheet(white,[edge(a,0,.025),edge(a,k*.031,.002),
                                  edge(b,k*.031,.002),edge(b,0,.025)],outward)


def walls():
    part = Assembly('01 · Fireproof walls with diamond joints')
    b = part.box
    b(slate,0,-4.256,.161,7.147,8.57,.322)
    b(putty,0,-5.,1.608,7.,7.,2.632)
    b(white,0,-4.32,4.721,7.,8.391,3.781)
    for s in (-1,1):
        b(white,3.418*s,-.837,1.572,.164,1.408,2.528)
        b(putty,3.499*s,-4.317,.344,.16,8.501,.131)
        diamond_wall(part,8.44,2.653,.391,s)
        b(ink,3.519*s,-4.328,3.11,.184,8.542,.146)
        b(white,3.522*s,-4.308,3.236,.133,8.523,.147)
        for y in (-.159,-8.478):
            b(white,3.502*s,y,3.442,.171,.144,6.111)
            b(slate,3.517*s,y,.578,.19,.178,.53)
        for y in (-2.21,-6.39):
            b(putty,3.517*s,y,5.034,.109,1.553,1.794)
            b(slate,3.58*s,y,5.056,.04,1.394,1.629)
            b(ink,3.615*s,y,5.03,.085,1.187,1.378)
            b(lit,3.662*s,y,5.064,.024,.949,1.184)
            for i in range(5):
                b(iron,3.68*s,y+(i-2)*.194,5.061,.041,.068,1.219)
            for z in (4.447,5.06,5.654):
                b(iron,3.69*s,y,z,.048,1.079,.062)
            for z in (4.174,5.931):
                b(white,3.58*s,y,z,.283,1.783,.163)
                b(slate,3.628*s,y,z+.117,.301,1.803,.082)
    for z,colour,height in [(3.55,white,.23),(3.722,tile,.134),(6.12,putty,.272),(6.291,white,.137)]:
        b(colour,0,-.079,z,7.055,.219,height)
    diamond_wall(part,6.978,.42,5.994)
    for y,sign in [(-.112,1),(-8.531,-1)]:
        part.sheet(white,[(-3.49,y,6.339),(3.49,y,6.339),(0,y,8.561)],(0,sign,0))
    for j in range(11):
        b(rng.choice((slate,stone)),(j-5)*.652,.228,.084,.642,.521,.168)
    b(stone,0,.49,.146,2.183,.679,.292)
    b(maple,0,.148,.309,2.037,.385,.117)
    part.build()


def shutters():
    part = Assembly('02 · Stepped fire shutters and pintles')
    b = part.box
    for s in (-1,1):
        x = s*1.702
        # Three rebates continue into the mating edges of each open shutter.
        for i,(colour,w,h) in enumerate(((slate,1.804,2.09),(white,1.686,1.931),
                                         (putty,1.542,1.811),(ink,1.402,1.684))):
            b(colour,x,-.077+i*.053,4.85,w,.125,h)
        b(lit if s<0 else screen,x,.157,4.85,1.281,.052,1.546)
        for j in range(-3,4):
            b(ink,x+.182*j,.219,4.843,.056,.066,1.567)
        for z in (4.1,4.58,5.11,5.61):
            b(cedar,x,.204,z,1.33,.081,.047)
        for z in (3.874,5.842):
            b(white,x,.034,z,1.957,.393,.131)
            b(tile,x,.036,z+.099,2.068,.464,.076)
        for k in (-1,1):
            dx = x+k*1.219
            for i,(colour,w,h) in enumerate(((iron,.788,1.976),(tile,.691,1.83),
                                              (cap,.609,1.713),(ink,.528,1.558))):
                b(colour,dx,.019+.067*i,4.85,w,.156-.018*i,h)
            edge = dx-.369*k
            for z in (4.269,5.406):
                b(iron,dx,.301,z,.804,.082,.113)
                part.tube(steel,(edge,.311,z-.12),(edge,.311,z+.122),.061)
                for a in (-1,1):
                    part.tube(iron,(edge,.311,z+.1*a),(edge,.311,z+.159*a),.074)
                for u in (-.169,.187):
                    part.tube(gold,(dx+u,.334,z),(dx+u,.368,z),.027,6)
            b(iron,dx+k*.178,.293,4.75,.123,.082,.281)
            part.tube(steel,(dx+k*.178,.307,4.751),(dx+k*.178,.373,4.751),.053)
            b(steel,dx+k*.178,.396,4.723,.026,.089,.132)
    part.build()


def roofing():
    part = Assembly('03 · Glazed tile roof and high ridgeline')
    b = part.box
    width = 3.821
    for sign in (-1,1):
        def p(t,y,h=0):
            return (width*t*sign,y,8.576-2.302*t+.326*t*t+h)
        for j in range(22):
            y = .421-j*.419
            for k in range(6):
                u,v = k/6,(k+1)/6
                part.sheet(rng.choice(tiles),[p(u,y),p(u,y-.419),p(v,y-.419,.031),p(v,y,.031)],(0,0,1))
                part.sheet(ink,[p(v,y),p(v,y,.031),p(v,y-.419,.031),p(v,y-.419)],(sign,0,0))
            for k in range(2):
                part.tube(cap,p(k/2,y,.031),p((k+1)/2,y,.031),.064,6,False)
            part.tube(tile,p(.988,y,.031),p(1.006,y,.031),.081,8)
        for y in (.441,-8.828):
            for j in range(2):
                a,c = j/2,(j+1)/2
                part.beam(white,p(a,y,-.192),p(c,y,-.192),.254,.316)
                part.beam(ink,p(a,y,-.023),p(c,y,-.023),.318,.174)
                part.tube(cap,p(a,y,.086),p(c,y,.086),.103,10,False)
        part.sheet(putty,[p(0,.437,-.092),p(0,-8.82,-.092),
                           p(1,-8.82,-.092),p(1,.437,-.092)],(0,0,-1))
        for y in (.511,-8.824):
            part.tube(tile,(3.777*sign,y-.13,6.648),(3.777*sign,y+.152,6.648),.118,12)
            if y > 0:
                part.tube(white,(3.777*sign,.652,6.648),(3.777*sign,.684,6.648),.073,10)
        b(cedar,3.624*sign,-4.19,6.42,.396,9.276,.184)
    for z,w,h in [(8.54,.585,.143),(8.648,.493,.091),(8.729,.621,.096)]:
        b(tile,0,-4.213,z,w,9.467,h)
    part.tube(cap,(0,-8.927,8.817),(0,.559,8.817),.132,12)
    # Large circular family crest of rice grains surrounding the spindle.
    for m,r,y0,y1 in [(white,.632,-.137,.107),(tile,.561,.105,.149),(white,.524,.148,.192),
                      (ink,.456,.19,.228),(gold,.419,.225,.249),(tile,.386,.248,.265)]:
        part.tube(m,(0,y0,7.148),(0,y1,7.148),r,24)
    part.tube(cotton,(0,.264,7.148),(0,.286,7.148),.086,10)
    for i in range(8):
        a = i*tau/8
        u,v = cos(a),sin(a)
        part.sheet(cotton,[(u*h+v*d,.291,7.148+v*h-u*d) for h,d in
                          [(.114,0),(.171,.074),(.267,.073),(.348,0),(.267,-.073),(.171,-.074)]],(0,1,0))
    for m,r,y0,y1 in [(tile,.279,.4,.737),(slip,.212,.731,.766),(ink,.169,.765,.8),(white,.101,.799,.808)]:
        part.tube(m,(0,y0,8.673),(0,y1,8.673),r,14)
    part.build()


def eaves():
    part = Assembly('04 · Timber awning and tide of roof tiles')
    b = part.box
    for i in range(26):
        x = -3.716+7.432*i/26
        def edge(y):
            return 3.426-.402*y+.109*(x/3.71)**4
        for j in range(4):
            a,d = -.294+.326*j,-.294+.326*(j+1)
            part.sheet(rng.choice(tiles),[(x,a,edge(a)),(x+.291,a,edge(a)),(x+.291,d,edge(d)+.021),(x,d,edge(d)+.021)],(0,0,1))
        part.tube(cap,(x,-.294,edge(-.294)),(x,1.01,edge(1.01)),.048,8,False)
        part.tube(tile,(x,.996,edge(1.01)),(x,1.068,edge(1.01)),.081,10)
        part.tube(slip,(x,1.067,edge(1.01)),(x,1.086,edge(1.01)),.046,8)
        part.beam(cedar,(x,-.129,edge(-.129)-.17),(x,.963,edge(.963)-.169),.082,.17)
    b(maple,0,.845,2.934,7.591,.136,.17)
    b(cedar,0,-.013,2.775,7.093,.479,.382)
    for x in (-3.38,-1.037,1.037,3.38):
        part.beam(walnut,(x,.022,2.337),(x,.764,2.872),.162,.171)
        b(maple,x,.492,2.751,.192,.807,.137)
    part.build()


def furnishings():
    part = Assembly('05 · Mortised counter and lacquer cabinets')
    b = part.box
    for x in (-3.358,-1.041,1.041,3.358):
        b(walnut,x,-.082,1.485,.209,.227,2.51)
        b(slate,x,-.011,.391,.281,.295,.392)
        b(gold,x,-.018,.614,.251,.283,.065)
    b(cedar,0,-.812,.305,6.722,1.431,.116)
    for s in (-1,1):
        x = 2.199*s
        b(cedar,x,-.146,.582,2.139,.792,.616)
        for i in range(10):
            b(rng.choice(timber),x-.942+.209*i,.277,.586,.188,.061,.611)
        b(maple,x,-.062,.927,2.308,.859,.143)
        b(pale,x,.355,.939,2.231,.029,.052)
        b(lit,x,-1.392,1.851,2.208,.135,1.604)
        for i in range(-3,4):
            b(cedar,x+i*.277,-1.264,1.846,.071,.079,1.577)
        for z in (1.119,1.686,2.166,2.547):
            b(cedar,x,-1.162,z,2.201,.453,.057)
        for j in range(4):
            u = x-.778+.529*j
            part.lathe(lacquer,u,-.352,1,[(0,.111),(.22,.113),(.259,.143),(.278,.083)])
            part.lathe(gold,u,-.352,1.209,[(0,.118),(.023,.118)],12,False)
            for z in (1.714,2.194):
                part.lathe(ochre if j%2 else lacquer,u,-1.073,z,
                           [(0,.097),(.052,.093),(.208,.179),(.222,.17)],10)
                part.lathe(gold,u,-1.073,z+.208,[(0,.181),(.016,.178)],10,False)
    # Backlit inner door.
    b(screen,0,-.421,1.551,1.995,.117,2.263)
    for i in range(-6,7):
        b(walnut,i*.147,-.339,1.557,.046,.072,2.273)
    for z in (.437,.886,1.694,2.328):
        b(maple,0,-.322,z,2.009,.086,.072)
    for s in (-1,1):
        b(ink,.061*s,-.253,1.357,.08,.064,.235)
        b(gold,.054*s,-.206,1.357,.037,.043,.144)
    part.build()


def ox():
    # Red papier-mâché bobblehead, displayed on a low black lacquer stand.
    part = Assembly('06 · Akabeko')
    b = part.box
    centre = -2.12
    b(lacquer,centre,.063,1.069,1.507,.508,.144)
    b(gold,centre,.326,1.066,1.437,.019,.025)
    for side in (-1,1):
        for x in (centre-.351,centre+.311):
            b(ochre,x,side*.119+.083,1.309,.124,.104,.308)
            b(ink,x,side*.119+.083,1.174,.137,.131,.072)
    # X-normal cross sections from rump to nodding head.
    def profile(m,shape):
        part.loft(m,[[(centre+x,.083+w*cos(tau*i/10),z+h*sin(tau*i/10)) for i in range(10)]
                     for x,z,w,h in shape],True,True)
    profile(vermilion,[(-.562,1.584,.104,.142),(-.48,1.574,.189,.221),(-.338,1.586,.217,.256),
                       (.216,1.598,.221,.261),(.383,1.602,.214,.266),(.491,1.629,.149,.209)])
    profile(vermilion,[(.479,1.68,.117,.168),(.562,1.673,.208,.209),
                       (.641,1.646,.201,.206),(.776,1.588,.171,.132),(.854,1.565,.122,.088)])
    profile(lacquer,[(.386,1.62,.214,.251),(.453,1.62,.191,.234)])
    part.lathe(gold,centre+.433,.09,1.281,[(0,.043),(.074,.084),(.121,.059)])
    for s in (-1,1):
        part.tube(ink,(centre+.509,.083+.11*s,1.822),(centre+.438,.083+.168*s,1.945),.034,6)
        part.tube(vermilion,(centre+.552,.083+.168*s,1.789),(centre+.573,.083+.267*s,1.821),.047)
        def feature(m,x,z,r,y,thickness=.013):
            part.tube(m,(centre+x,.083+y*s,z),(centre+x,.083+(y+thickness)*s,z),r,12)
        feature(cotton,.654,1.716,.052,.183)
        feature(ink,.663,1.722,.031,.197)
        feature(lacquer,.787,1.614,.023,.163)
        for x,r in [(-.323,.113),(-.053,.073),(.187,.088)]:
            feature(cotton,x,1.591,r,.221)
            feature(ink,x,1.591,r*.72,.236)
    part.build()


def textiles():
    part = Assembly('07 · Indigo valance and rice-flower crest')
    part.tube(cedar,(-1.156,.18,2.565),(1.156,.18,2.565),.04)
    for i in range(3):
        x = .634*(i-1)
        for s in (-1,1):
            part.box(fabric_blue,x+s*.197,.184,2.511,.084,.084,.145)
        point = fabric(part,x,.209,2.536,.626,.861,fabric_blue,cotton,pi*i+.158)
        for k in range(8):
            a = tau*k/8
            part.sheet(cotton,[point(.5+h*cos(a)-d*sin(a),.394+.71*(h*sin(a)+d*cos(a)),.014)
                               for h,d in [(.043,0),(.158,-.047),(.251,0),(.158,.047)]],(0,1,0))
    # 匠, hand brushed in six strokes around the lamp.
    lines = [[(-.671,.65),(-.334,.664),(.081,.674),(.38,.671),(.629,.691)],
             [(.387,.465),(.172,.39),(-.161,.319),(-.305,.318)],
             [(-.278,.348),(-.237,.042),(-.268,-.223),(-.424,-.46)],
             [(-.215,.038),(.061,.049),(.296,.066),(.514,.075)],
             [(.195,.049),(.188,-.242),(.183,-.517)],
             [(-.608,.669),(-.638,.36),(-.621,.044),(-.647,-.39),(-.64,-.661),
              (-.306,-.645),(.036,-.625),(.365,-.617),(.637,-.605)]]
    for s in (-1,1):
        part.box(iron,3.187*s,.305,2.646,.078,.786,.081)
        lantern(part,3.187*s,.653,1.933,.237,2.662,lamp,lining,[(v,.122) for v in lines],ink,gold)
    part.build()


walls()
shutters()
roofing()
eaves()
furnishings()
ox()
textiles()
