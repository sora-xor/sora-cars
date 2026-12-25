"""東光書店 • A four-bay bookshop with front-window folios and a speciality counter."""
from pathlib import Path
from math import cos, sin, tau
import runpy

u = runpy.run_path(str(Path(__file__).with_name('vestibule.py')))
h = u['fittings']('書店', 611022)
b, r, p = h.box, h.rod, h.paint
pick, rand = h.rng.choice, h.rng.uniform


def front(*args): u['face'](h,*args)


# A set of painted shop and shelf legends, read through the glass, from +Y.
u['letters'].update({
    '東':'0 2 10 2/5 0 5 10/1.4 6.3 1.4 3.2 8.6 3.2 8.6 6.3 1.4 6.3/1.4 4.7 8.6 4.7/4 6.3 2.3 8 .2 9/6 6.3 7.7 8 9.8 9',
    '光':'5 0 5 4.5/.3 4.5 9.7 4.5/1.3 1 3 3.4/8.8 1 7 3.4/3.7 4.5 3 7.5 .4 9.5/6 4.5 6 9 9.2 9 9.5 7',
    '書':'1.4 1.4 8.3 1.4 8.3 3.9 1.4 3.9/.2 2.7 9.8 2.7/5 0 5 5.3/.1 5.3 9.9 5.3/1.6 10 1.6 6.5 8.4 6.5 8.4 10/1.6 7.95 8.4 7.95/1.6 9.45 8.4 9.45',
    '店':'5 0 5.8 1.8/.3 9.4 1 8 1.5 5.5 1.5 1.8 9.7 1.8/5.7 2.3 5.7 6/5.7 4 9.4 4/3.1 10 3.1 6 8.7 6 8.7 10/3.1 9.2 8.7 9.2',
    '文':'4 .2 5.4 2.4/.3 2.6 9.7 2.6/2.6 2.6 4 5.7 6.5 8.1 9.8 9.5/7.5 2.6 6.1 5.7 3.5 8.1 .3 9.5',
    '本':'.2 2.7 9.8 2.7/5.1 .1 5.1 10/4.5 2.7 3.3 5 .3 8/5.6 2.7 7 5 9.7 8/2.6 7.7 7.5 7.7',
    '新':'2.3 0 2.8 1.5/.5 1.5 5.1 1.5/1.3 2 2 3.7/4.3 2 3.6 3.7/.1 3.8 5.3 3.8/2.8 3.9 2.8 10/.3 5.6 5 5.6/2.8 5.6 .1 8.6/2.8 6 4.8 7.9/9.6 .7 6 1.6 6 6.3 5.6 8.5 4.8 10/6 4.4 9.9 4.4/8 4.4 8 10',
    '刊':'.4 1.4 5.6 1.4/.1 4.8 6.1 4.8/3 1.4 3 10/6.6 1.5 6.6 7.1/9 .3 9 9.5 7.1 9.5',
    '自':'4.7 .1 3.6 1.9/1.5 10 1.5 1.9 8.5 1.9 8.5 10/1.5 4.2 8.5 4.2/1.5 6.6 8.5 6.6/1.5 9.3 8.5 9.3',
    '動':'4.8 .7 .4 1.5/2.6 1.1 2.6 9/.1 2.6 5.1 2.6/.7 3.6 4.5 3.6 4.5 6.5 .7 6.5 .7 3.6/.7 5 4.5 5/.3 7.7 4.9 7.7/.1 9.6 4.9 8.9/5.1 3.1 9.6 3.1 9 9.6 7.4 9.6/7 .2 6.6 5.1 6 8 4.8 10',
    '車':'.6 1.5 9.4 1.5/5 0 5 10/1.6 3 8.4 3 8.4 6.6 1.6 6.6 1.6 3/1.6 4.8 8.4 4.8/.1 8 9.9 8',
    '画':'.3 1 9.7 1/5 1 5 7/7.3 2.5 7.3 7 2.7 7 2.7 2.5 7.3 2.5/2.7 4.7 7.3 4.7/.8 2.8 .8 9.1 9.2 9.1 9.2 2.8',
    '集':'3.1 0 .2 3.7/1.9 1.7 1.9 6/2 1.5 9.3 1.5/2 2.9 8.7 2.9/2 4.2 8.7 4.2/2 5.5 9.6 5.5/5.1 0 5.9 1.5 5.9 5.5/.2 7.1 9.8 7.1/5 5.5 5 10/4.2 7 2.6 8.6 .1 9.6/5.8 7 7.4 8.6 9.9 9.6',
})

def legend(*args): u['legend'](h,*args)


red=p('Vermilion lacquer','a9251a',.3,.13,.24)
ink=p('Blue black ink','183146',.54,.01,.09)
green=p('Enamel fascia','163e41',.32,.21,.15)
maple=p('Clear maple','c29566',.43,.02,.14)
oak=p('Fumed oak','77442b',.39,.01,.14)
ecru=p('Paper block','f2dfb8',.81,.01,.26)
flame=p('Backlit vermilion','fc4826',.21,.03,.89)
milk=p('Backlit letter','fff4cb',.36,.03,1.16)
coatings=[p('Paper jacket '+str(i),colour,.53,.01,.24) for i,colour in enumerate(
    ['a52e23','bba17a','ede0c1','edddc9','d08440','788780','163857','ece6d7',
     'e1be79','952b3a','3e617c','295959','665b5c','ddbea2','355184','ece2bc'])]
u['shell'](h,h.wall,green,True)
u['doorway'](h,1.721,1.272)
for x in (1.005,-2.374):
    b(h.bronze,x,-.086,1.451,.091,.124,2.757)
    b(h.metal,x,-.011,1.427,.027,.041,2.727)
b(h.bronze,-.68,-.114,.171,3.305,.195,.231)
for i in range(16):
    b(pick(h.wood),-2.206+i*.203,-.014,.165,.197,.032,.207)
b(h.metal,-.68,-.111,.291,3.29,.222,.018)
b(green,-.68,-.082,2.597,3.302,.119,.363)
for z in (2.436,2.757):
    b(h.wire,-.68,-.014,z,3.262,.018,.014)
legend('東光書店',milk,-.864,-.009,2.598,.223)
# Sun rising out of the binding of an open book.
u['disk'](h,flame,.097,-.012,2.635,.081,22)
for k in (-1,1):
    for dz,tone in ((0,milk),(-.042,h.wire)):
        h.sheet(tone,[(.097+k*x,-.008,2.502+z+dz) for x,z in
            ((.006,.02),(.139,.072),(.139,.101),(.006,.05))],(0,1,0))
    for z in (2.571,2.625):
        b(h.metal,-.68+k*1.313,-.013,z,.397,.021,.008)
# Twin lamps above each aisle, with extruded reflector housings.
for x in (-1.753,0,1.753):
    for y in (-.481,-1.749):
        b(h.bronze,x,y,3.39,1.402,.273,.076,.018)
        b(ecru,x,y,3.348,1.343,.237,.017)
        for offset in (-.067,.067):
            r(h.china,(x-.603,y+offset,3.312),(x+.603,y+offset,3.312),.021,8)
        for side in (-1,1):
            b(h.silk,x+.62*side,y,3.323,.055,.211,.053,.009)
h.finish('03 • Enamel fascia, open book and aisle lights')


def spines(left, width, z, y, height):
    # Short runs of cloth-bound volumes, individual paper jackets and
    # mismatched obi. Only the fore-edges and exposed ends need geometry.
    cursor=left
    while (remaining:=left+width-cursor)>.026:
        count=pick((1,1,1,2,3,4,5))
        colour=pick(coatings)
        bright=sum(colour.diffuse_color[:3])>1.07
        foil=ink if bright else h.wire
        band=pick((red,green,ink)) if bright else pick((ecru,coatings[8]))
        thick=rand(.027,.058)
        tall=height*rand(.75,1)
        for _ in range(count):
            w=min(left+width-cursor,thick)
            if w<.026:return
            # Each spine is slightly forward or set back from its neighbours.
            face=y+rand(-.034,.016)
            x=cursor+w*.5
            a, c = cursor+.001, cursor+w-.001
            h.sheet(colour,[(a,face,z),(c,face,z),(c,face,z+tall),(a,face,z+tall)],(0,1,0))
            for side,edge in ((-1,a),(1,c)):
                h.sheet(colour,[(edge,face,z),(edge,face-.184,z),
                        (edge,face-.184,z+tall),(edge,face,z+tall)],(side,0,0))
            h.sheet(ecru,[(a,face-.005,z+tall),(c,face-.005,z+tall),
                    (c,face-.182,z+tall),(a,face-.182,z+tall)],(0,0,1))
            front(band,x,face+.002,z+.192*tall,w-.002,.18*tall)
            front(foil,x,face+.002,z+.672*tall,w*.255,.423*tall)
            if count==1:
                front(foil,x,face+.002,z+.934*tall,w*.71,.011)
                front(foil,x,face+.002,z+.061*tall,w*.511,.008)
            cursor+=w


# Deep shelves and drawers with brass card pulls. Books get progressively
# smaller toward the top of the case. Wood returns frame the different bays.
b(h.wood[0],0,-2.346,1.439,4.976,.095,2.768)
for i in range(5):
    x=(i-2)*1.211
    b(oak,x,-2.191,1.341,.063,.397,2.581)
    b(maple,x,-1.993,1.447,.045,.017,2.370)
for i,category in enumerate(('文集','旅行','自動車','画集')):
    x=(i-1.5)*1.211
    b(h.wood[0],x,-2.166,.242,1.157,.407,.381)
    for side in (-1,1):
        c=x+.284*side
        b(pick(h.wood),c,-1.955,.245,.559,.056,.329)
        b(h.metal,c,-1.921,.291,.148,.027,.054)
        front(ecru,c,-1.906,.296,.096,.025)
        b(h.bronze,c,-1.901,.272,.137,.032,.011)
    rail=.43
    for pitch in (.405,.384,.349,.338,.318,.297):
        b(oak,x,-2.166,rail,1.16,.392,.047)
        front(maple,x,-1.968,rail,1.149,.018)
        spines(x-.568,1.136,rail+.024,-2.011,pitch-.066)
        rail+=pitch
    b(oak,x,-2.16,rail,1.161,.412,.064)
    b(green,x,-2.204,rail+.144,1.195,.319,.213)
    b(h.silk,x,-2.026,rail+.144,.674,.041,.171)
    legend(category,ink,x,-2.001,rail+.144,.109)
    for dx in (-.399,.399):
        b(h.metal,x+dx,-2.034,rail+.144,.021,.042,.208)
b(h.metal,0,-2.164,2.789,4.925,.463,.032)
h.finish('04 • Speciality shelves and card drawers')


# The till can be seen through the entrance beside a stack of wrapped books.
b(h.wood[0],1.051,-1.551,.514,.993,.566,.922,.021)
for i in range(8):
    b(pick(h.wood),.645+.116*i,-1.252,.532,.111,.039,.845)
b(maple,1.051,-1.541,.999,1.043,.608,.053,.023)
b(h.metal,1.051,-1.253,.872,.978,.038,.024)
b(h.shadow,1.204,-1.539,1.06,.419,.412,.068,.022)
b(h.silk,1.204,-1.532,1.136,.404,.375,.106,.029)
b(h.bronze,1.204,-1.337,1.122,.365,.03,.016)
b(h.silk,1.204,-1.418,1.227,.382,.154,.112,.024)
b(h.haze,1.204,-1.337,1.234,.325,.033,.063,.008)
u['digits'](h,2400,milk,1.22,-1.318,1.232,.039)
for j in range(5):
    for i in range(8):
        b(red if i==7 else ink if i<3 else h.haze,1.061+.04*i,-1.521-.036*j,1.197,.033,.031,.025)
for j in range(5):
    b(pick(coatings),.791+rand(-.022,.022),-1.498,1.041+j*.031,.248,.316,.031)
    front(ecru,.791,-1.338,1.041+j*.031,.207,.019)
h.finish('05 • Cash register and collection counter')


# A staggered second row of stock visible over the six display copies.
for col in range(3):
    x=.39-col*1.06
    b(h.wood[0],x,-.784,.471,1.051,.584,.846)
    for side in (-1,1):
        b(oak,x+.513*side,-.341,.59,.02,.36,.628)
    b(oak,x,-.534,.916,1.057,.761,.056,.01)
    b(maple,x,-.169,.913,1.044,.036,.039)
    for i in range(2):
        c=x+(i-.5)*.524
        b(oak,c,-.37,.365,.502,.293,.188)
        b(h.metal,c,-.224,.39,.157,.024,.016)
        b(maple,c,-.347,.461,.503,.278,.02)
        spines(c-.242,.484,.472,-.227,.335)
    b(oak,x,-.809,1.135,1.045,.454,.383)
    for j in range(4):
        c=x+(j-1.5)*.238
        for k in range(h.rng.randint(3,7)):
            jacket=pick(coatings)
            z=1.34+.029*k
            x0=c+rand(-.013,.013)
            b(jacket,x0,-.772,z,.206,.267,.029)
            front(ecru,x0,-.637,z,.193,.02)
            if k%4==1:front(h.wire,x0-.029,-.634,z,.049,.029)
    b(h.metal,x,-.575,1.291,1.04,.035,.013)
h.finish('06 • New releases, paperbacks and stacked stock')


# The print planes sit at y = -.271 on these cloth boards. The small
# shoulders of each binding and its colour-matched rear cover remain visible.
for i,x in enumerate((.655,.125,-.405,-.935,-1.465,-1.995)):
    jacket=(ink,red,green,h.wood[2],ink,h.bronze)[i]
    b(ecru,x,-.308,1.184,.394,.049,.397)
    b(jacket,x+.198,-.309,1.184,.022,.072,.411,.009,2)
    for y in (-.338,-.278):
        b(jacket,x,y,1.184,.407,.009,.411,.003)
    # Angled easel, lip with gold nosing, and a numbered card.
    b(h.metal,x,-.341,.958,.322,.178,.035,.018)
    h.bar(h.metal,(x,-.339,1.254),(x,-.509,.946),.021,.012)
    b(oak,x,-.277,.975,.323,.149,.019)
    b(h.wire,x,-.224,.981,.33,.024,.016)
    b(h.wood[0],x,-.206,.862,.379,.11,.096)
    front(ecru,x,-.149,.863,.356,.077)
    front(red,x+.092,-.145,.863,.123,.067)
    u['digits'](h,i+1,milk,x+.092,-.141,.863,.049)
    u['digits'](h,(2400,1800,2500,2000,2300,3600)[i],ink,x-.066,-.144,.863,.043)
h.finish('07 • Collector folios, brass stands and price cards')


# Painted cards held by spring clips and twin wires in the window head.
for x,label in ((.075,'自動車'),(-1.415,'新刊画集')):
    for side in (-1,1):
        c=x+side*.292
        r(h.metal,(c,-.215,2.111),(c,-.215,2.411),.003,5)
        b(h.bronze,c,-.215,2.396,.058,.168,.049,.008)
        b(h.metal,c,-.221,2.112,.051,.031,.064,.007)
    b(red,x,-.227,1.993,.817,.019,.245,.005)
    for dz in (-.109,.109):
        front(h.wire,x,-.215,1.993+dz,.784,.007)
    legend(label,h.silk,x,-.211,1.996,.131)
h.finish('08 • Suspended subject cards')
