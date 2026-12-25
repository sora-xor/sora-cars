"""Kanda evening editions, 1986. A station-square kiosk in deep enamel.

The long counter faces +Y, with magazine racks on both returns, a four-sided
valance and a clock visible from either direction along the station approach.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import runpy


kit = runpy.run_path(str(Path(__file__).with_name('coachworks.py')))
h = kit['Workshop']('Kanda • Evening editions')
box, rod, bar, paint = h.box, h.rod, h.bar, h.paint
rng = Random(21173)

teal = paint('Enamel','12605d',.34,.27)
deep = paint('Weathered verdigris','134247',.42,.31)
jade = paint('Bright mouldings','21847a',.32,.19)
shadow = paint('Inside corners','182932',.8,.04)
ink = paint('Ink','1f2739',.65,.01)
brass = paint('Old brass','cd9143',.32,.53)
bronze = paint('Edges','8b5a34',.53,.31)
tin = paint('Tin','909399',.47,.43)
chrome = paint('Chrome','eceae0',.22,.61)
white = paint('Station lettering','fff9e4',.45,.07,.39)
gold = paint('Station gold','ffb847',.4,.2,.32)
red = paint('Mail red','d53225',.42,.12,.12)
oak = paint('Oak','995735',.61,.08)
wood = paint('Pale ash','d89b58',.66,.02)
cedar = paint('Cedar veneer','5d342d',.75,.02)
paper = paint('Newsprint','e4d5af',.84,0,.13)
grey = paint('Folded edges','968874',.71,.02)
cool = paint('Sun-faded paper','adb9b4',.76,0,.07)
cream = paint('Vitreous enamel','f5ddb3',.4,.07,.18)
amber = paint('Station lamps','ffcb82',.22,.06,2.68)
tubes = paint('Counter lights','ffdfad',.27,.06,1.46)
dial = paint('Clock diffuser','fff3c7',.28,.08,1.18)
glass = paint('Wired glass','536c73',.37,.21,.05)
blue = paint('Old tint','3d5163',.39,.12)
slate = paint('Bluestone','586067',.82,.03)
paving = paint('Paving flags','88847e',.73,.01)
colour = [paint('Magazine cover '+str(j+1),c,.44,.05,.16)
          for j,c in enumerate(['d3432a','53aad3','eb9926','f1e8d8','b92343','519860',
                                '7a5c8c','284978','fa7458','299ca2','fece56'])]


def face(m,y,x,z,w,d):
    h.sheet(m,[(x+u,y,z+v) for u,v in h.rect(0,0,w,d)],(0,1,0))


def side(m,s,t,x,z,w,d):
    h.sheet(m,[(s*t,x+u,z+v) for u,v in h.rect(0,0,w,d)],(s,0,0))


def casework():
    box(slate,0,-.196,.078,5.427,3.302,.156,.071)
    for i in range(9):
        for j in range(2):
            box(paving,(i-4)*.596,1.228-j*.429,.168,.589,.417,.038,.012)
    box(deep,0,-.494,.502,5.196,2.48,.774,.157,3)
    box(brass,0,-.494,.279,5.216,2.508,.042,.164,3)
    box(teal,0,-1.583,1.682,4.963,.263,1.767)
    for s in [-1,1]:
        box(cream,s*1.65,.755,.572,1.514,.034,.411)
        for j in range(11):
            box(jade,s*(1.053+.124*j),.776,.576,.087,.017,.389)
        # Glazed advertisement frames, shelf, and shutter guides on the
        # two narrow elevations visible to approaching passengers.
        box(teal,s*2.485,-.483,1.71,.226,2.416,1.866)
        box(bronze,s*2.614,-.502,1.856,.036,1.842,1.284)
        box(blue,s*2.644,-.502,1.849,.041,1.769,1.231)
        for i in range(3):
            y=-1.081+.588*i
            side(colour[(i+2*s+6)%len(colour)],s,2.67,y,1.932,.538,.95)
            side(white,s,2.678,y,2.319,.488,.142)
            side(shadow,s,2.682,y,2.312,.407,.062)
            side(cream,s,2.68,y,1.98,.365,.364)
            side(oak,s,2.683,y,2.049,.173,.201)
            for j in range(4):
                side(white,s,2.681,y,1.543+.063*j,.281+rng.random()*.18,.024)
        box(chrome,s*2.677,-.509,1.902,.033,1.772,.027)
        for y in [-1.613,.568]:
            box(deep,s*2.477,y,1.424,.224,.212,2.349,.033,2)
            box(jade,s*2.539,y,1.41,.144,.241,2.401,.031)
            for z in [.264,2.325]:
                box(brass,s*2.502,y,z,.264,.265,.091,.042,2)
        for x in [2.302,.974]:
            box(iron,s*x,.671,1.749,.127,.147,1.732)
            box(jade,s*x,.754,1.733,.108,.059,1.712)
            box(brass,s*x,.792,1.738,.03,.032,1.723)
    # Ticket counter backed by fluted enamel and a brass skirting band.
    box(teal,0,.774,.565,1.852,.112,.724)
    for i in range(17):
        box(deep,(i-8)*.103,.841,.558,.066,.025,.601)
    box(brass,0,.874,.329,1.746,.036,.033)
    box(cedar,0,.754,.939,5.206,.504,.125,.073,2)
    box(oak,0,.767,1.019,5.222,.578,.057,.086,2)
    box(brass,0,1.053,1.012,4.99,.033,.048)
    box(oak,0,.893,2.478,4.783,.316,.182,.034)
    for y in [.864,1.029]:
        box(bronze,0,y,2.496,4.814,.071,.107)
    for i in range(3):
        box(tin,0,.829,2.313+i*.047,4.524,.086,.032)
    # Recessed sliding leaves with an open service window.
    box(glass,1.599,.716,2.036,1.21,.063,.529)
    for x in [1.022,1.588,2.204]:
        box(brass,x,.766,2.036,.044,.038,.568)
    box(brass,1.603,.762,1.758,1.211,.04,.048)
    for i in range(3):
        x=1.256+.292*i
        h.sheet(cool,[(x+a,.772,z) for a,z in
                       [(-.062,1.862),(.021,1.862),(.213,2.223),(.138,2.223)]],(0,1,0))


def canopy():
    # The copper-edged roof steps down towards a roll-front. Each chamfered
    # pan follows the same corner radius as its bright inset perimeter.
    for z,w,d,height,rad,m in [
        (2.565,6.217,3.814,.112,.324,deep),
        (2.635,6.292,3.891,.068,.368,chrome),
        (2.732,6.241,3.847,.142,.337,amber),
        (2.856,6.357,3.972,.126,.399,teal),
        (2.947,6.418,4.041,.068,.418,brass),
        (3.014,6.378,4.003,.077,.415,deep),
        (3.069,6.301,3.919,.055,.423,chrome),
    ]:
        box(m,0,.077,z,w,d,height,rad,5)
    h.loft(teal,[[(x,y,z) for x,y in h.rect(0,.077,w,d,r,4)] for z,w,d,r in
                 [(3.09,6.254,3.93,.438),(3.172,6.012,3.592,.451),
                  (3.279,5.577,3.066,.428),(3.309,5.166,2.716,.391)]])
    for j in range(-6,7):
        x=.395*j
        h.tube(jade,[(x,-1.89,3.076),(x,-1.714,3.174),(x,-1.456,3.283),
                     (x,-1.28,3.307),(x,1.438,3.309),(x,1.61,3.286),
                     (x,1.873,3.171),(x,2.019,3.09)],.028,6)
    for x in [-2.7,-2.286,-1.903,-1.528,-1.17,1.17,1.528,1.903,2.286,2.7]:
        box(chrome,x,2.017,2.76,.042,.066,.246)
    for s in [-1,1]:
        for i in range(7):
            box(brass,s*3.151,-1.339+i*.471,2.759,.078,.06,.261)
        box(iron,s*2.723,-.535,2.473,.417,1.778,.076,.035)
        box(tubes,s*2.729,-.529,2.431,.232,1.69,.027)
    for x in [-1.829,0,1.829]:
        box(iron,x,1.537,2.483,1.422,.371,.068,.071,2)
        box(tubes,x,1.544,2.446,1.339,.295,.038,.08,2)
        for i in range(5):
            box(tin,x+(i-2)*.28,1.545,2.427,.019,.312,.028)
    # Hand-painted 新聞 and slender illuminated newspaper masthead.
    box(ink,0,2.11,2.836,2.161,.233,.558,.111,3)
    box(brass,0,2.223,2.836,2.059,.043,.494,.019)
    box(deep,0,2.25,2.836,2.022,.023,.445)
    def stroke(paths,m,scale,centre,weight):
        for path in paths:
            for (a,b),(c,d) in zip(path,path[1:]):
                bar(m,(centre-a*scale,2.271,2.836+b*scale),
                    (centre-c*scale,2.271,2.836+d*scale),.015,weight)
    stroke([[(-5,3.6),(.5,3.6)],[(-2.3,5),(-2.3,3.6)],
            [(-4,3.6),(-3.3,1.1)],[(-1.1,3.6),(-1.8,1.1)],
            [(-5,1.1),(.5,1.1)],[(-5,-.8),(.3,-.8)],[(-2.3,1.1),(-2.3,-5)],
            [(-2.4,-.9),(-4.8,-4)],[(-2.2,-.94),(.2,-3.1)],
            [(5,4.6),(1.6,4),(1.6,-1.6),(.5,-4.7)],[(1.6,.9),(5,.9)],[(4,.8),(4,-5)]],
           white,.032,.777,.026)
    stroke([[(-5,-5),(-5,4.7),(-1.2,4.7),(-1.2,1.4),(-5,1.4)],
            [(-5,3),(-1.2,3)],[(1.2,1.4),(1.2,4.7),(5,4.7),(5,-5),(4,-5)],
            [(1.2,3),(5,3)],[(1.2,1.4),(5,1.4)],[(-3.3,.3),(3.3,.3)],
            [(-2.3,.3),(-2.3,-3.6)],[(2.3,.3),(2.3,-4.9)],
            [(-2.3,-.9),(2.3,-.9)],[(-2.3,-2.1),(2.3,-2.1)],[(-3.4,-3.8),(3.3,-3.3)]],
           white,.032,.372,.025)
    for i,paths in enumerate([
        [[(-3,-4),(-3,4),(3,-4),(3,4)]],
        [[(3,4),(-3,4),(-3,-4),(3,-4)],[(-3,0),(2,0)]],
        [[(-3,4),(-2,-4),(0,0),(2,-4),(3,4)]],
        [[(3,4),(-2,4),(-3,3),(-3,1),(3,-1),(3,-3),(2,-4),(-3,-4)]],
    ]):
        stroke(paths,gold,.026,-.081-i*.251,.043)
    for z in [2.671,3.001]:
        face(brass,2.267,-.456,z,1.009,.018)


def timepiece():
    # The dial is legible in both directions along the platform. Each
    # return has its own correctly handed hour and minute hands.
    x,y,z=-2.31,1.157,3.929
    box(ink,x,y,3.339,.607,.677,.202,.078,2)
    box(brass,x,y,3.411,.551,.594,.091,.064,2)
    for dy in [-.289,.289]:
        bar(iron,(x,y+dy,3.383),(x,y+dy,3.612),.107,.108)
    rod(teal,(x-.201,y,z),(x+.201,y,z),.631,48)
    for s in [-1,1]:
        for r,a,b,m in [(.646,.134,.194,chrome),(.617,.19,.229,brass),
                        (.573,.22,.241,ink),(.526,.238,.251,dial)]:
            rod(m,(x+s*a,y,z),(x+s*b,y,z),r,48)
        def mark(a,b,t,u,w,m):
            rod(m,(x+s*u,y+s*a*sin(t),z+a*cos(t)),
                  (x+s*u,y+s*b*sin(t),z+b*cos(t)),w,5)
        for i in range(60):
            strong=i%5==0
            mark(.381 if strong else .462,.492,i*tau/60,.253,.019 if strong else .007,ink)
        mark(-.063,.302,8.167*tau/12,.279,.034,ink)
        mark(-.078,.429,10*tau/60,.294,.023,ink)
        mark(-.106,.413,34*tau/60,.313,.01,red)
        rod(brass,(x+s*.248,y,z),(x+s*.339,y,z),.046,12)
    rod(teal,(x,y,z+.602),(x,y,z+.728),.067,16)
    rod(brass,(x,y,z+.69),(x,y,z+.732),.098,16)


def stock():
    # Deep rotating sections for the tobacco boxes on the back wall.
    box(cedar,0,-1.399,1.712,4.769,.196,1.548)
    for z in [1.098,1.289,1.486,1.677,1.868,2.058,2.249]:
        box(wood,-.681,-1.197,z,3.181,.342,.039)
        box(brass,-.681,-1.029,z+.022,3.184,.022,.018)
    for j in range(6):
        for k in range(17):
            x = -2.15+.18*k
            z = 1.192+.192*j
            m = rng.choice([cream,gold,blue,red,deep,white,teal])
            box(m,x,-1.164,z,.159,.183,.148)
            face(ink if m in (cream,white,gold) else cream,-1.069,x,z+.022,.13,.049)
            face(brass,-1.068,x,z-.02,.039,.029)
    # Lockers, illuminated till digits and a radio behind the partition.
    for x in [1.309,1.962]:
        box(oak,x,-1.204,1.649,.608,.467,1.199)
        box(wood,x,-.962,1.649,.562,.018,1.132)
        for z in [1.241,1.513,1.785,2.057]:
            box(cedar,x,-.94,z,.502,.023,.224)
            box(brass,x,-.913,z,.124,.047,.027)
    box(cedar,0,-.472,2.439,4.804,1.819,.128)
    for x in [-1.639,0,1.639]:
        box(white,x,-.475,2.356,1.212,.261,.052)
        box(tubes,x,-.473,2.32,1.066,.218,.032)
    box(ink,-.602,.597,1.162,.526,.421,.229,.032,2)
    box(tin,-.602,.549,1.34,.462,.273,.228,.046)
    box(ink,-.602,.695,1.38,.386,.037,.104)
    for i in range(4):
        face(amber,.721,-.511-i*.063,1.375,.039,.066)
    box(tin,-.602,.827,1.092,.445,.038,.044)
    box(teal,.61,.694,1.133,.391,.302,.165,.033)
    box(cream,.61,.862,1.217,.279,.025,.191)
    for k in range(4):
        face(red if k==3 else deep,.879,.61,1.164+k*.037,.214-.021*k,.019)
    # Angled display trays of wrapped sweets. The lowest bay is used
    # for caramel tins. Small metal tags sit on the ledges.
    for i in range(3):
        y=.811-i*.143
        z=1.121+i*.203
        box(wood,1.623,y,z,1.177,.294,.054)
        box(cedar,1.623,y+.149,z+.022,1.186,.044,.099)
        for a in range(9):
            x=1.105+.131*a
            box(rng.choice(colour),x,y+.031,z+.114,.112,.142,.124)
            face(white,y+.107,x,z+.131,.093,.024)
        for x in [1.158,1.614,2.081]:
            face(paper,y+.174,x,z+.027,.112,.051)
            face(ink,y+.177,x,z+.027,.058,.019)
    # Framed warm-lit notice over the second counter.
    box(iron,-1.632,.677,1.991,1.167,.079,.422)
    box(amber,-1.632,.727,1.991,1.086,.031,.368)
    for i in range(5):
        x=-2.03+.199*i
        face(red if not i else blue,.75,x,2.102,.152,.046)
        for k in range(3):
            face(ink,.75,x,2.005-.059*k,.138-.019*k,.024)


def papers():
    # Broad tied stacks with a turned top fold, masthead, several
    # short columns and a muted rectangular picture on each front page.
    def bundle(x,y,z,w,d,height):
        box(grey,x,y,z+height/2,w,d,height,.011)
        for j in range(4):
            dz=z+(j+.5)*height/4
            box(paper if j!=2 else cool,x+rng.uniform(-.012,.012),y,dz,
                w+.018,d+.016,height*.219,.014)
        def print_block(m,u,v,a,b):
            h.sheet(m,[(x+q,y+t,z+height+.001) for q,t in h.rect(u,v,a,b)],(0,0,1))
        box(paper,x,y,z+height-.003,w,d,.007)
        print_block(ink,0,-d*.35,w*.863,d*.131)
        print_block(cool,-w*.294,d*.049,w*.283,d*.528)
        for k in range(5):
            print_block(grey,w*(-.078+.117*k),d*.088,w*.075,d*.588)
        for s in [-1,1]:
            x0=x+s*.246*w
            box(bronze,x0,y,z+height+.005,.014,d+.038,.009)
            box(bronze,x0,y+.5*d+.016,z+height*.5,.014,.012,height+.013)
    for i,x in enumerate([-1.313,-1.911]):
        bundle(x,.814,1.05,.521,.392,.204)
        bundle(x,.808,1.258,.513,.409,.258 if i else .17)
    # Wood display rack in front of the kiosk, loaded unevenly.
    for s in [-1,1]:
        box(iron,s*.519,1.376,.418,.062,.334,.485)
    box(oak,0,1.41,.624,1.296,.583,.091,.018)
    box(wood,0,1.707,.653,1.264,.039,.08)
    for i,x in enumerate([-.414,0,.416]):
        bundle(x,1.415,.674,.351,.452,.144+.062*i)
    box(teal,0,1.549,.443,1.139,.094,.269)
    face(cream,1.601,0,.46,1.026,.168)
    for k in range(6):
        face(ink,1.608,-.382+.151*k,.467,.111,.084)


def racks():
    # Repeated bays of individual magazines raked away from the street.
    # Vary cover, masthead, spine and the position of the illustrated area.
    def rack(origin, direction, count):
        x,y = origin
        u,v = direction
        def local(a,b,z):
            return x+a*u-b*v,y+a*v+b*u,z
        def rail(mat,a,b,z,w,d,hgt):
            box(mat,*local(a,b,z),w if u else d,d if u else w,hgt)
        width = count*.271
        for s in [-1,1]:
            a=s*width*.5
            # Front racks rest on the raised paving flags and side racks
            # on the pavement below the plinth. The feet meet both planes.
            base = .187 if u else 0
            rail(iron,a,0,base+.041,.088,.554,.082)
            bar(iron,local(a,.251,base+.064),local(a,-.187,1.469),.033,.052)
            bar(iron,local(a,-.243,base+.064),local(a,-.187,1.469),.031,.049)
        for row in range(4):
            b=.196-.124*row
            z=.245+.294*row
            rail(deep,0,b,z,width+.049,.226,.059)
            rail(brass,0,b+.075,z+.073,width+.046,.017,.029)
            for j in range(count):
                a=(j+.5-count/2)*.271
                height=.292+.067*rng.random()
                bottom=local(a,b+.038,z+.042)
                top=local(a,b-.086,z+height)
                bar(paper,bottom,top,.244,.049)
                def cover(m,offset,dx,dz,w,d):
                    points = [local(a+q,b+.068+offset-.124*(k-.042)/(height-.042),z+k)
                              for q,k in h.rect(dx,dz,w,d)]
                    h.sheet(m,points,(-v,u,.39))
                tint=rng.choice(colour)
                contrast=ink if tint in (colour[3],colour[-1]) else white
                cover(tint,0,0,height*.5+.022,.244,height-.038)
                cover(contrast,.003,0,height-.052,.212,.035)
                cover(rng.choice(colour),.005,.017,height-.173,.132,.128)
                cover(contrast,.007,-.068,height-.149,.046,.117)
                cover(white,.008,.082,.093,.027,.033)
        rail(chrome,0,-.187,1.485,width+.066,.055,.044)
    for s in [-1,1]:
        rack((s*1.663,1.365),(1,0),6)
        rack((s*3.004,-.393),(0,-s),5)


iron = paint('Powder-coated steel','393d43',.5,.31)
for build,label in [
    (casework,'Enamel casework & service window'),
    (canopy,'Roll-edge canopy & illuminated frieze'),
    (timepiece,'Two-sided station clock'),
    (stock,'Tobacco shelves, confectionery & till'),
    (papers,'Newspaper bundles & trestle'),
    (racks,'Magazine racks & illustrated jackets'),
]:
    build()
    h.finish(label)
