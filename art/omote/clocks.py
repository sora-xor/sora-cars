"""時計 • Jeweller's cases, mechanical regulators and a repair bench."""
from math import tau, sin, cos
from pathlib import Path
from random import Random
import runpy

u = runpy.run_path(str(Path(__file__).with_name('showcase.py')))
u['signs'].update({
    '時': '.5 9 .5 1 3 1 3 8.4 .5 8.4/.5 4.5 3 4.5/4.3 1.9 9.3 1.9/6.7 0 6.7 4/3.6 4 9.9 4/3.7 5.9 9.9 5.9/8.1 4 8.1 9.6 6.7 9.5/4.6 6.9 5.9 8.3',
    '計': '.8 .8 4 .8/.1 2.4 4.9 2.4/.8 3.9 4 3.9/.8 5.3 4 5.3/.8 9.9 .8 6.9 4 6.9 4 9.9/.8 9.3 4 9.3/4.7 4 10 4/7.2 0 7.2 10',
    '修': '2.6 0 1.6 2.8 0 5/1.6 2.8 1.6 10/3.2 2 3.2 8.4/6.1 .1 5.3 1.6 4 3/5.4 1.4 9.8 1.4/8.6 1.4 7.1 3.4 4.2 4.8/5.3 1.8 7.2 3.4 9.9 4.3/7.3 4.4 6.1 5.4 4.7 5.9/8.6 5.4 6.6 6.9 4.7 7.6/9.6 6.9 7.6 8.5 4.4 9.7',
})
s = u['Case']('時計店')
h = s.h
b,r,p = h.box,h.rod,h.paint
panel,disc,line = s.panel,s.disc,s.line
rng = Random(860306)
ebony,aluminium,cream = s.dark,s.rail,s.paper
brass = p('Brushed brass','d3a661',.26,.65,.14)
gold = p('Gold leaf','f7d281',.19,.63,.29)
pewter = p('Nickel silver','c1c9cb',.24,.69,.17)
bronze = p('Bronze alumite','70513c',.32,.63,.08)
walnut = p('French polished walnut','68351f',.28,.09,.12)
rose = p('Rosewood','40211d',.36,.03,.1)
oak = p('Oak veneer','a86842',.44,.05,.14)
moss = p('Repair felt','3b604b',.86,.02,.1)
wine = p('Velvet','641e2a',.79,.025,.12)
ink = p('Peacock enamel','143839',.25,.14,.13)
satin = p('Porcelain dials','f4e8ce',.36,.1,.53)
blue = p('Blueprint','1e2e42',.58,.03,.07)
umber = p('Leather','553d36',.62,.035,.08)
amber = p('Amber acrylic','ffb358',.31,.06,1.18)
opal = p('Warm acrylic','ffefc8',.23,.06,1.24)
floor = [p('Linoleum tile',c,.46,.04,.085) for c in ('938471','a4937c','9c8c77')]
s.room(floor, bronze, -1.366, 1.12)

# Bronze sign box, with gilded hairlines and a fluted oak bulkhead.
b(rose,0,-.142,2.339,5.27,.064,.321)
for i in range(49):
    b(walnut,(i-24)*.107,-.101,2.337,.079,.035,.309)
for z in (2.206,2.47):
    b(brass,0,-.074,z,5.27,.03,.013)
for x,caption in ((.899,'時計'),(-1.366,'修理')):
    b(brass,x,-.052,2.336,.986,.035,.303,.012)
    b(ink,x,-.036,2.336,.949,.023,.271,.009)
    s.label(opal,x,-.023,2.338,.201,caption,.078,1.92)
    for side in (-1,1):
        disc(gold,x+side*.406,-.022,2.336,.018,10)

# Front display and recessed lighting. The narrow bay is reserved for a
# suspended advertisement with a single featured clock on the pedestal.
for x,w in ((.913,3.343),(-2.259,.578)):
    b(rose,x,-.609,.258,w,1.079,.394)
    b(walnut,x,-.532,.253,w,.982,.304)
    for z in (.136,.375,.436):
        b(brass,x,-.036,z,w,.044,.019)
    b(cream,x,-.563,.435,w,1.054,.03)
    b(bronze,x,-.237,2.063,w,.289,.07,.006)
    r(opal,(x-w*.466,-.242,2.013),(x+w*.466,-.242,2.013),.021,8)
    for side in (-1,1):
        b(cream,x+side*w*.47,-.242,2.04,.046,.068,.102)
for i in range(3):
    x=.913+(i-1)*1.111
    b(rose,x,-.033,.254,1.073,.035,.208,.009)
    b(walnut,x,-.016,.254,1.021,.012,.165)
    for side in (-1,1):
        disc(brass,x+side*.459,-.007,.254,.014,7)
for x in (-.752,2.567):
    b(gold,x,-.061,1.234,.018,.017,1.572)
h.finish('03 • Shop lettering, joinery and footlights')


def dial(x,y,z,a,case,face,hands,minute=8,hour=10,detail=False):
    """Finished face lies at y. The dial and turned bezel step forward from the case."""
    n=36 if detail else 16
    r(case,(x,y-a*.37,z),(x,y-.006,z),a,n)
    disc(gold if case!=pewter else s.edge,x,y-.005,z,.94*a,n)
    disc(ebony,x,y-.004,z,.875*a,n)
    disc(face,x,y-.003,z,.852*a,n)

    def hand(m,f,t,d1,d2,width):
        dx,dz=-a*sin(t*tau),a*cos(t*tau)
        line(m,x+d1*dx,y+f,z+d1*dz,x+d2*dx,z+d2*dz,a*width)

    for i in range(60 if detail else 12):
        if detail and i%5:
            hand(hands,-.001,i/60,.775,.82,.012)
        else:
            quarter = i%(15 if detail else 3)==0
            hand(hands,-.001,i/(60 if detail else 12),.594 if quarter else .655,
                 .822,.082 if quarter else .042)
    if a>.35:
        # Four applied numerals and a little star crest just below twelve.
        for dx,dz,digits in ((0,.476,'12'),(-.461,0,'3'),(0,-.476,'6'),(.46,0,'9')):
            x0,z0=x+dx*a,z+dz*a
            for j,digit in enumerate(digits):
                paths={'1':[(.3,.68),(-.2,1),(-.2,-1)],
                       '2':[(.56,.48),(.45,.85),(.21,1),(-.22,1),(-.53,.71),(-.51,.31),(.54,-1),(-.57,-1)],
                       '3':[(.51,.77),(.2,1),(-.24,1),(-.51,.67),(-.34,.26),(.06,0),(-.33,-.16),(-.56,-.52),(-.38,-.86),(.04,-1),(.49,-.81)],
                       '6':[(-.38,.86),(-.16,1),(.24,.91),(.52,.44),(.56,-.58),(.29,-.92),(-.13,-1),(-.5,-.76),(-.53,-.29),(-.2,.08),(.28,.04),(.53,-.25)]}
                path=paths['6' if digit=='9' else digit]
                u=x0+((len(digits)-1)*.5-j)*.093*a
                step=(-1 if digit=='9' else 1)*a*.059
                for (v,w),(v1,w1) in zip(path,path[1:]):
                    line(hands,u+v*step,y,z0+w*step,u+v1*step,z0+w1*step,.018*a)
        for i in range(8):
            theta=tau*i/8
            line(brass,x,y,z+.28*a,x+.071*a*cos(theta),z+.28*a+.071*a*sin(theta),.016*a)
    else:
        for j in range(6):
            panel(hands,x+(.051*j-.128)*a,y,z+.31*a,.033*a,.043*a)
    hand(hands,.001,(hour+minute/60)/12,-.116,.476,.072)
    hand(hands,.003,minute/60,-.133,.71,.047)
    if detail:
        hand(s.red,.005,rng.random(),-.24,.766,.019)
    disc(brass,x,y+.007,z,.074*a,8)


# Alternating veneers, raised reveals and pin-mounted clocks.
b(rose,.908,-1.212,1.397,3.339,.088,2.169)
for i in range(18):
    b(rng.choice([walnut,oak,oak]),.909+(i-8.5)*.185,-1.162,1.409,.181,.022,2.057)
for x in (-.743,.032,1.829,2.545):
    b(rose,x,-1.107,1.552,.033,.098,1.807)
    b(gold,x,-1.055,1.552,.009,.011,1.807)
for z in (1.078,2.228):
    b(bronze,.908,-1.072,z,3.34,.212,.052)
    b(gold,.908,-.967,z,3.341,.009,.012)
b(bronze,.934,-1.125,1.573,.451,.102,.456)
dial(.934,-.951,1.573,.403,ink,satin,ebony,detail=True)
dial(.288,-.995,1.772,.205,rose,amber,blue,13,2,True)
dial(1.566,-1.012,1.756,.194,pewter,blue,satin,8,10,True)
for x in (.288,1.566):
    b(bronze,x,-1.104,1.754,.164,.112,.203)
    b(rose,x,-1.075,1.306,.371,.173,.302,.012)
    panel(walnut,x,-.987,1.304,.342,.277)
    dial(x,-.968,1.305,.136,brass,satin,ebony)
h.finish('04 • Inlaid clock gallery and station dial')


# Two octagonal regulators. Pendulums have separate suspension, bob
# and adjusting nut. The golden pinstripes follow the raised door frame.
for x,c in ((2.188,rose),(-.361,walnut)):
    b(c,x,-1.049,1.557,.447,.214,.897,.024)
    panel(ebony,x,-.939,1.444,.322,.516)
    for side in (-1,1):
        b(oak,x+.188*side,-.928,1.39,.047,.047,.443,.008)
        b(brass,x+.158*side,-.917,1.39,.011,.015,.417)
        r(c,(x+side*.229,-.962,1.183),(x+side*.229,-.962,1.72),.028,8)
        for z in (1.21,1.688):
            r(brass,(x+side*.229,-.962,z-.029),(x+side*.229,-.962,z+.029),.037,8)
    for z,w in ((1.137,.561),(1.193,.512),(1.699,.528)):
        b(c,x,-1.012,z,w,.288,.041,.011)
        b(brass,x,-.866,z,w,.012,.008)
    r(c,(x,-1.151,1.758),(x,-.862,1.758),.304,8)
    disc(oak,x,-.86,1.758,.284,8)
    dial(x,-.819,1.758,.248,brass,satin,ebony,9,10,True)
    u=x+rng.uniform(-.041,.041)
    r(gold,(x,-.909,1.664),(u,-.909,1.256),.009,6)
    r(brass,(u,-.917,1.343),(u,-.895,1.343),.103,20)
    disc(gold,u,-.892,1.343,.086,20)
    disc(brass,u,-.89,1.343,.022)
    b(brass,u,-.909,1.252,.033,.031,.016,.005)
h.finish('05 • Striking wall clocks and adjustable pendulums')


# Travelling flip clocks, brass carriage clock and twin-bell alarms.
b(walnut,.909,-.894,.645,3.342,.536,.392)
b(cream,.909,-.89,.842,3.351,.562,.021)
b(gold,.909,-.608,.828,3.351,.021,.024)
for i in range(7):
    x=.909+(i-3)*.465
    z=1.012
    if i in (1,5):
        body=blue if i==1 else wine
        b(body,x,-.837,.954,.406,.198,.181,.026)
        b(ebony,x,-.733,.96,.355,.018,.131,.008)
        for k,v in enumerate(('bc','abcdefg','abcdef','bc')):
            q=x+(.106-.071*k)
            panel(cream,q,-.722,.96,.067,.119)
            for seg,loc in zip('abcdefg',[(0,1,1),(-1,1,0),(-1,-1,0),(0,-1,1),(1,-1,0),(1,1,0),(0,0,1)]):
                if seg not in v: continue
                dx,dz,flat=loc
                panel(ebony,q+.02*dx,-.721,.96+dz*(.042 if flat else .021),.044 if flat else .009,.009 if flat else .044)
            panel(body,q,-.72,.96,.067,.003)
        for side in (-1,1):
            b(ebony,x+.121*side,-.837,.859,.054,.139,.017)
    else:
        body=(wine,blue,ink,brass,pewter,blue,rose)[i]
        for side in (-1,1):
            r(brass,(x+side*.058,-.832,.934),(x+side*.106,-.832,.854),.012,6)
            r(body,(x+side*.087,-.83,1.122),(x+side*.104,-.83,1.149),.063,9)
            disc(gold,x+side*.104,-.77,1.13,.011,7)
        dial(x,-.799,z,.139,body,satin,ebony,i+6)
        b(brass,x,-.832,1.159,.02,.029,.034,.006)
        b(ebony,x,-.832,1.182,.048,.041,.021,.006)
    panel(cream,x+.128,-.607,.77,.132,.062)
    for k in range(4):
        panel(ebony,x+.154-k*.016,-.605,.765,.008,.022 if k else .03)
x=-2.258
for z,w,ht in ((.509,.433,.116),(.589,.491,.044),(.644,.377,.066),(1.051,.387,.055),(1.097,.437,.041)):
    b(rose if ht>.052 else brass,x,-.369,z,w,.373,ht,.013)
b(walnut,x,-.391,.849,.336,.233,.356)
for side in (-1,1):
    r(brass,(x+side*.161,-.229,.676),(x+side*.161,-.229,1.024),.023,9)
dial(x,-.241,.853,.139,brass,satin,ebony)
h.finish('06 • Table clocks, twin bells and split-flap displays')


# Alternating heights keep the bracelets distinct on their padded stands.
for j in range(5):
    x=.916+(j-2)*.65
    fabric=wine if j%2 else blue
    b(rose,x,-.352,.495,.599,.376,.091,.018)
    b(gold,x,-.352,.54,.603,.379,.012,.012)
    b(fabric,x,-.352,.552,.592,.374,.02,.017)
    for i in range(4):
        a=x+(i-1.5)*.136
        y=-.383-.059*(1-i%2)
        z=.643+.042*(1-i%2)
        case=brass if (i+j)%3 else pewter
        strap=(umber,ebony,pewter,brass)[(i+j)%4]
        b(fabric,a,y+.008,(z+.562)*.5,.086,.126,z-.562,.024,2)
        b(strap,a,y+.071,z,.032,.016,.132,.006)
        if strap in (pewter,brass):
            for k in (-3,-2,2,3):
                panel(ebony,a,y+.08,z+k*.017,.028,.002)
        r(case,(a,y+.078,z),(a,y+.089,z),.032,12)
        disc(ebony if i%2 else satin,a,y+.09,z,.026)
        for dx,dz in ((-.016,.013),(.012,.008)):
            line(satin if i%2 else ebony,a,y+.091,z,a+dx,z+dz,.003)
        b(case,a-.032,y+.084,z,.009,.011,.014)
        h.bar(cream,(a-.046,-.161,.562),(a+.046,-.161,.562),.047,.024)
        panel(fabric,a,-.136,.566,.052,.008)
h.finish('07 • Bracelet watches in velvet trays')


# Steel-backed repair bench. Drawers, precision screwdrivers and an articulated lamp.
b(rose,-1.714,-2.373,1.465,1.716,.08,1.834)
for j in range(5):
    for i in range(7):
        x,z=-1.708+(i-3)*.227,1.193+j*.158
        b(rng.choice([walnut,oak,walnut]),x,-2.211,z,.221,.262,.151,.006)
        panel(brass,x,-2.078,z,.099,.055)
        panel(cream,x,-2.076,z,.081,.038)
        b(bronze,x,-2.064,z-.033,.071,.031,.022,.007)
for side in (-1,1):
    b(walnut,-1.705+side*.714,-1.991,.444,.107,.757,.782)
b(oak,-1.705,-1.991,.838,1.684,.792,.078)
b(moss,-1.705,-1.99,.887,1.626,.776,.021)
b(ink,-2.115,-1.849,.929,.274,.19,.064,.018)
for i in range(6):
    x=-2.216+.04*i
    r(pewter,(x,-1.848,.96),(x,-1.848,1.079),.006,6)
    r([s.red,brass,blue][i%3],(x,-1.848,1.079),(x,-1.848,1.114),.013,7)
r(ink,(-1.139,-1.873,.9),(-1.139,-1.873,.93),.118,12)
for dx in (-.019,.019):
    h.tube(pewter,[(-1.139+dx,-1.873,.93),(-1.04+dx,-1.873,1.276),(-1.368+dx,-1.873,1.454)],.009)
for x,z in ((-1.04,1.276),(-1.368,1.454)):
    r(ink,(x,-1.907,z),(x,-1.837,z),.041,9)
h.loft(ink,[[(x,y,z) for x,y in h.rect(-1.459,-1.868,.27,.203,.048,2)] for z in (1.314,1.418)])
b(opal,-1.459,-1.868,1.309,.232,.179,.017,.023)
dial(-1.641,-1.722,1.042,.136,brass,satin,ebony)
b(walnut,-1.64,-1.768,.913,.321,.191,.038,.018)
# Wall-mounted task sheets and a low bench stool in the doorway.
for i in range(2):
    x=-2.136+i*.617
    panel(cream,x,-2.329,2.146,.48,.321)
    for j in range(7):
        panel(blue,x+.095,-2.327,2.229-j*.026,.21-rng.uniform(0,.076),.009)
    disc(ink,x-.125,-2.327,2.137,.084,16)
    disc(cream,x-.125,-2.326,2.137,.067,16)
    for j in range(6):
        a=j*tau/6
        line(ink,x-.125,-2.325,2.137,x-.125+.069*sin(a),2.137+.069*cos(a),.006)
    disc(s.red,x,-2.324,2.284,.012,7)
for i in range(4):
    a=tau*(i+.5)/4
    r(bronze,(-1.611+.208*cos(a),-1.354+.208*sin(a),.056),
      (-1.611+.091*cos(a),-1.354+.091*sin(a),.458),.014,7)
r(ebony,(-1.611,-1.354,.443),(-1.611,-1.354,.473),.19,16)
r(wine,(-1.611,-1.354,.47),(-1.611,-1.354,.531),.192,16)
h.finish('08 • Repair bench, task lamp and parts cabinet')
