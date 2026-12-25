"""A draper. Two suspended kimono, silk bolts, obi and the merchant's chests."""
from math import sin, cos, pi, tau
from pathlib import Path
import runpy

h = runpy.run_path(str(Path(__file__).with_name('craft.py')))['Craft']('呉服屋')
h.stocks(1966)
b, bar, rod = h.box, h.bar, h.rod
p = h.paint
lacquer = p('Black lacquer', '282028', .27,.09,.05)
persimmon = p('Red silk','a42b20',.51,.03,.27)
madder = p('Deep madder','792139',.55,.05,.24)
cinnabar = p('Vermilion edging','cf4526',.56,.02,.34)
silk = p('Ivory silk','f8ddba',.52,.06,.51)
grey = p('Crane feathers','c7ad90',.44,.11,.4)
gold = p('Gold thread','e6b04f',.32,.49,.58)
azurite = p('Indigo silk','1e385d',.58,.04,.34)
indigo = p('Indigo shadow','1b2441',.57,.03,.27)
water = p('Seaside blue','47808e',.48,.08,.34)
foam = p('Pale celadon','a9d6ba',.56,.06,.43)
sakura = p('Pale plum','f29189',.51,.09,.39)
willow = p('Bamboo leaf','748050',.48,.05,.28)
charcoal = p('Sumi on silk','302533',.64,.04,.13)
sand = p('Sand wall','ac8f6b',.87,.01,.19)
cloth = [azurite,water,persimmon,sakura,silk,madder,willow,indigo,foam]
h.shell([-.665,.665],panes=0)
for s in (-1,1):
    x = s*1.64
    h.case(x,lacquer,[.801*s])
    b(sand,x,-1.166,1.271,1.75,.06,1.712)
    b(h.pine,x,-1.114,1.854,1.793,.052,.046)
    b(h.wood,x,-1.109,.549,1.771,.061,.249)
    for i in range(12):
        b(h.rng.choice(h.palin),x+(i-5.5)*.142,-1.124,1.261,.022,.019,1.621)
    for u in (-.77,.77):
        b(lacquer,x+u,-.734,1.202,.038,.05,1.548)
        b(lacquer,x+u,-.734,.461,.087,.478,.084)
        b(gold,x+u,-.734,.533,.046,.061,.073)
        b(gold,x+u,-.734,1.943,.049,.059,.028)
    rod(lacquer,(x-.825,-.715,1.962),(x+.825,-.715,1.962),.023,9)
    for side in (-1,1):
        rod(h.brass,(x+side*.797,-.715,1.962),(x+side*.833,-.715,1.962),.032,8)
h.finish('02 • Suspended display rails, illuminated showcases and feet')


def kimono(x,blue):
    # A silk panel is 36 cm wide. Map weave, piped edges, gold bands, crests
    # and embroidery to the same fold profile to keep the designs on the silk.
    ground, dark, lining = (azurite,indigo,water) if blue else (persimmon,madder,cinnabar)
    def seam(u,v,layer=0):
        fold = (.018*cos(32*u+v*.9)+.007*sin(52*u-v*.8))*(1.07-.57*v)
        return (x+u,-.663+fold+.032*(1-v/1.46)**2+layer,.516+v-u*u*.023)
    def patch(m,pts,y):
        h.sheet(m,[seam(u,v,y) for u,v in pts],(0,1,0))
    def strip(m,u0,u1,lo,hi,y=.008,n=15):
        for i in range(n):
            a = u0+(u1-u0)*i/n
            c = u0+(u1-u0)*(i+1)/n
            patch(m,[(a,lo(a)),(a,hi(a)),(c,hi(c)),(c,lo(c))],y)
    def petal(m,u,v,r,count,angle):
        for k in range(count):
            t = tau*k/count + angle
            patch(m,[(u+r*(cos(t)*j-sin(t)*l),v+r*(sin(t)*j+cos(t)*l))
                     for j,l in ((.14,0),(.56,.25),(1,.12),(1,-.12),(.56,-.25))],.019)
        patch(gold,[(u+r*.18*sin(t),v+r*.18*cos(t)) for t in [k*tau/6 for k in range(6)]],.026)
    def crane(u,v,s,side):
        # Inlaid trailing feathers and a bent neck ending in a red crown.
        for tone,pts in (
            (grey,[(-.2,.03),(-.79,.62),(-.1,.33),(.13,.084)]),
            (silk,[(-.63,-.11),(-.35,.1),(.21,.121),(.42,.012),(-.11,-.188)]),
            (silk,[(-.193,.02),(.19,.511),(.739,.83),(.481,.457),(.277,.173),(.11,.056)]),
            (charcoal,[(.356,.58),(.739,.83),(.581,.612),(.456,.512)]),
            (silk,[(.21,.096),(.492,.231),(.678,.41),(.588,.211),(.269,.036)]),
            (silk,[(.59,.31),(.622,.421),(.77,.428),(.809,.341)]),
            (cinnabar,[(.646,.411),(.692,.488),(.763,.48),(.784,.422)]),
            (gold,[(.76,.412),(1.017,.367),(.78,.343)]),
            (charcoal,[(-.473,-.095),(-.842,-.189),(-.624,-.055),(-.434,-.017)])):
            patch(tone,[(u+a*s*side,v+b*s) for a,b in pts],.016)
    def wave(u,v,r):
        for j in range(3):
            t1 = r*(1-j*.292)
            for k in range(7):
                patch(foam if j!=1 else gold,
                      [(u+t*cos(angle),v+t*sin(angle)) for t,angle in
                       ((t1,pi*k/7),(t1,pi*(k+1)/7),
                        (t1-.006,pi*(k+1)/7),(t1-.006,pi*k/7))],.016)
    # Back, collar, centre seam and attached sleeves. Raised silk braid joins
    # the rounded lower sleeve corners and the seam at the wrist.
    for a,c,n,hem in ((-.709,-.351,14,.568),(-.351,.351,26,0),(.351,.709,14,.568)):
        def bottom(u):
            return hem+(.032*max(0,(abs(u)-.655)/.054)**2 if hem else .009*sin(26*u))
        for j in range(5):
            strip(ground,a,c,lambda u:bottom(u)+(1.46-bottom(u))*j/5,
                  lambda u:bottom(u)+(1.46-bottom(u))*(j+1)/5,0,n)
        strip(dark,a,c,bottom,lambda u:bottom(u)+.023,.006,n)
        strip(gold,a,c,lambda u:bottom(u)+.023,lambda u:bottom(u)+.037,.007,n)
        strip(lining,a,c,lambda u:1.423,lambda u:1.459,.008,n)
        h.tube(lining,[seam(a+(c-a)*i/n,bottom(a+(c-a)*i/n)) for i in range(n+1)],.009,4)
        h.tube(ground,[seam(a+(c-a)*i/n,1.46) for i in range(n+1)],.018,5)
    for u in (-.702,-.35,0,.35,.702):
        v0 = .612 if abs(u)>.6 else 0
        strip(dark,u-.006,u+.006,lambda t:v0,lambda t:1.455,.006,1)
    for side in (-1,1):
        patch(silk,[(0,1.31),(.159*side,1.452),(.124*side,1.49),(0,1.377)],.012)
        patch(lining,[(0,1.277),(.196*side,1.447),(.157*side,1.46),(0,1.326)],.022)
    petal(silk,0,1.16,.046,6,0)
    if blue:
        # Seigaiha wave repeats and scattered plum blossoms.
        for row in range(3):
            for j in range(5-row%2):
                wave((j-2+row%2*.5)*.134,.072+row*.071,.062)
        for side in (-1,1):
            for j in range(3):
                wave((.403+j*.119)*side,.646,.052)
            for u,v,r in [(.57,.864,.089),(.426,.990,.039),(.489,1.075,.06),
                          (.616,1.127,.035),(.514,1.261,.046)]:
                petal(h.rng.choice([silk,sakura,foam]),u*side,v,r,5,u)
        for j in range(20):
            v=.31+j*.038
            u=.167*cos(v*6.82)+h.rng.uniform(-.099,.099)
            petal(h.rng.choice([silk,sakura,foam]),u,v,h.rng.uniform(.021,.069),5,j)
    else:
        # Gold river courses rise from the skirt onto one long sleeve.
        for a,c,dz in ((-.336,.336,.227),(.362,.688,.824),(-.68,-.36,1.03)):
            for j in range(6):
                def ribbon(u):
                    return dz+j*.028+.081*sin(10*u+j*.261)+u*.273
                strip(gold if j!=3 else silk,a,c,ribbon,lambda u:ribbon(u)+.009,.011,20)
        for u,v,s,side in ((.134,.506,.151,1),(-.104,.716,.194,-1),
                           (.087,.952,.147,1),(-.531,1.168,.156,-1),(.522,.8,.164,1)):
            crane(u,v,s,side)
        for u,v in ((-.201,.187),(.207,.424),(-.575,.657),(.508,1.287),(-.189,.899)):
            for j in range(5):
                petal(sakura if j%2 else silk,u+.111*sin(j*2.3),v+j*.029,.026+(j%3)*.009,5,v)
    # A small lacquer shelf with coiled brocade held by a paper band.
    b(lacquer,x,-.312,.458,1.425,.359,.076,.013)
    for j in range(3):
        u = x+(j-1)*.422
        tone = cloth[j+3*int(blue)]
        b(tone,u,-.311,.562,.366,.311,.136,.052,3)
        b(silk,u,-.311,.562,.081,.316,.14)
        b(gold,u,-.311,.562,.015,.325,.142)
        for k in (-1,1):
            h.mark(gold,u+k*.109,-.149,.564,.047,5)


kimono(1.64,False)
h.finish('03 • Vermilion silk with cranes and gold thread')
kimono(-1.64,True)
h.finish('04 • Indigo silk with plum and wave embroidery')

# A merchant's chest built around the stacked bolts of silk and cotton.
b(h.wood,0,-2.342,1.268,4.837,.118,2.366)
for i in range(7):
    b(h.rail,(i-3)*.776,-2.079,1.24,.04,.489,2.267)
for z in (.103,.353,.615,.881,1.223,1.571,1.93,2.281):
    b(h.pine,0,-2.084,z,4.705,.491,.036)
    b(h.wood,0,-1.835,z,4.688,.021,.023)
for i in range(6):
    x = (i-2.5)*.776
    for z in (.232,.483,.749):
        b(h.rng.choice(h.palin),x,-1.905,z,.725,.057,.213)
        b(h.sumi,x,-1.868,z,.121,.022,.083)
        h.tube(h.brass,[(x-.049,-1.853,z),(x-.052,-1.829,z-.053),
                        (x+.052,-1.829,z-.053),(x+.049,-1.853,z)],.008,4)
    for j,z in enumerate((.901,1.243,1.591,1.95)):
        if (i+j)%3==0:
            for k in range(4):
                u = x+(k-1.5)*.175
                color = h.rng.choice(cloth)
                rod(color,(u,-2.228,z+.106),(u,-1.865,z+.106),.083,8)
                rod(silk,(u,-1.868,z+.106),(u,-1.857,z+.106),.049,6)
                rod(h.wood,(u,-1.858,z+.106),(u,-1.854,z+.106),.018,5)
        else:
            for k in range(3):
                u = x+.019*h.rng.uniform(-1,1)
                b(h.rng.choice(cloth),u,-2.053,z+.043+k*.092,.643,.353,.084,.023 if i in (2,3) else 0)
                b(h.paper,u+.089,-2.053,z+.043+k*.092,.099,.362,.088)
                b(h.red,u+.071,-1.868,z+.039+k*.092,.022,.011,.027)
h.finish('05 • Rolls, folded silk and paulownia drawers')

# Sliding entrance and raised floor for laying out a length of cloth.
b(h.rail,0,-1.293,.168,1.469,.989,.211)
for i in range(4):
    b(h.bamboo,(i-1.5)*.348,-1.293,.286,.339,.971,.035)
b(h.pine,0,-.798,.288,1.462,.071,.053)
b(h.brass,0,-.251,.075,1.371,.042,.043)
h.slider(.397,-.261,.413,2.117,3,None,.327)
h.pendant(-.111,-1.158,2.126,.174)
h.finish('06 • Fitting room entrance')
