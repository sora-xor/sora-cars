"""Aluminium sliding entry, reed glass, ceramic step, porch fixture and summer greenery."""
from math import cos,sin,pi,tau
from random import Random
from pathlib import Path
import runpy
Workshop=runpy.run_path(str(Path(__file__).parent.parent/'roads/coachworks.py'))['Workshop']
w=Workshop('玄関')
p,b,r=w.paint,w.box,w.rod
rng=Random(6107)
alu=p('Anodised bronze','6e5138',.33,.53)
edge=p('Worn sash','c3a578',.31,.61,.11)
dark=p('Rubber','18181c',.69,.015)
chrome=p('Steel','999997',.31,.68)
glass=p('Wired privacy glass','caaa80',.26,.13,.65)
reed=p('Reeded amber glass','967856',.39,.15,.58)
wood=p('Cedar','774c32',.61,.05)
soot=p('Lacquer','42332a',.35,.12)
facet=p('Recessed enamel','926741',.41,.24)
stud=p('Latch','cfb782',.25,.54)
stone=p('Grout','484443',.7,.02)
steps=[p('Step tile '+str(i),c,.46,.07)for i,c in enumerate(['82786d','827567','837364','917e69'])]
lamp=p('Opal lamp','ffe7b8',.24,.13,2.47)
red=p('Post box','8b3e2d',.4,.27,.08)
red['dye']=True
paper=p('Mail','ddd4ba',.63,.02,.09)
# Cover the old .18 m riser without changing where the stoop meets the pavement.
for i in range(9):
    x=(i-4)*.178
    b(rng.choice(steps),x,.61,.098,.175,.017,.172,.004)
    for j in range(3):
        b(rng.choice(steps),x,.525-j*.176,.19,.175,.174,.019,.006)
b(stone,0,.601,.182,1.59,.032,.009)
b(dark,0,.066,.202,1.39,.141,.009)
for y in (.032,.076,.119):b(chrome,0,y,.213,1.389,.009,.019)
b(soot,0,.031,1.315,1.492,.053,2.21)
b(wood,0,.072,2.307,1.41,.049,.21)
for z in (.245,2.201,2.4):
    b(alu,0,.088,z,1.411,.084,.069)
    b(edge,0,.132,z+.014,1.411,.006,.006)
for s in (-1,1):
    b(alu,s*.696,.08,1.325,.079,.096,2.218,.009)
    b(edge,s*.697,.133,1.326,.012,.015,2.165)
    x=s*.333
    y=.102 if s>0 else .134
    b(glass,x,y,1.351,.618,.014,1.61)
    for j in range(24):
        b(reed,x+.025*(j-11.5),y+.01,1.351,.008,.011,1.61)
    for j in range(7):
        b(alu,x+(j-3)*.097,y+.025,1.351,.023,.033,1.64)
        b(edge,x+(j-3)*.097+.008,y+.043,1.351,.003,.004,1.638)
    for z in (.53,1.025,1.973,2.158):b(alu,x,y+.029,z,.636,.039,.036)
    for u in (x-.311,x+.311):b(alu,u,y+.024,1.214,.053,.056,1.979)
    b(alu,x,y+.014,.385,.613,.048,.245)
    b(facet,x,y+.039,.385,.5,.014,.174)
    b(soot,x,y+.049,.385,.473,.012,.146)
    b(alu,x,y+.06,.385,.452,.012,.118)
b(alu,0,.185,1.046,.065,.018,.22)
r(stud,(0,.19,1.045),(0,.207,1.045),.024,10)
b(dark,0,.21,1.044,.005,.001,.019)
for z in (.927,1.259):r(stud,(-.57,.17,z),(-.57,.25,z),.012,7)
r(alu,(-.57,.249,.906),(-.57,.249,1.28),.015,9)
w.finish('01 • Tiled entry and staggered leaves')
# Wall lantern with its own fitted back and weather cap.
b(alu,0,.134,2.352,.277,.052,.211,.018)
b(lamp,0,.205,2.344,.203,.122,.163,.028,3)
for z in (2.253,2.43):b(alu,0,.204,z,.243,.159,.025,.012)
for x in (-.083,.083):b(dark,x,.264,2.34,.012,.016,.16)
# Post slot, doorbell, ceramic plate.
b(red,.91,.081,1.109,.294,.152,.351,.015,2)
b(soot,.91,.166,1.201,.254,.016,.086)
b(chrome,.91,.175,1.222,.236,.028,.037)
for k in range(2):
    w.bar(paper,(.82,.197+k*.007,1.126+k*.034),(1.01,.19,1.17+k*.018),.008,.088)
for z in (1.032,1.075):b(paper,.91,.161,z,.088,.006,.013)
b(paper,.91,.161,1.003,.014,.006,.064)
b(chrome,.912,.025,1.484,.107,.052,.198,.008)
for i in range(6):b(dark,.912,.053,1.502+i*.009,.072,.008,.004)
r(dark,(.91,.052,1.436),(.91,.061,1.436),.025,10)
r(paper,(.91,.063,1.436),(.91,.074,1.436),.017,10)
b(dark,.91,.018,1.808,.148,.031,.279)
b(paper,.91,.039,1.808,.132,.015,.254)
# The kanji for the name 山田, viewed from +Y.
for x in (-.034,.034,0):b(soot,.91+x,.048,1.758,.007,.004,.08)
for z in (1.718,1.758,1.798):b(soot,.91,.048,z,.076,.004,.007)
for x in (-.038,.038,0):b(soot,.91+x,.048,1.866 if not x else 1.851,.008,.004,.081 if not x else .05)
b(soot,.91,.048,1.827,.082,.004,.008)
w.finish('02 • Doorbell, lamp, ceramic nameplate and post')
pot=p('Unglazed clay','9d5f44',.75,.015)
leaves=[p('Aspidistra '+str(i),c,.51,.02,.085)for i,c in enumerate(['31523d','547040','667e42','1f4239'])]
x,y=-.937,.278
def rim(radius,z):return [(x+radius*cos(i*pi/8),y+radius*sin(i*pi/8),z)for i in range(16)]
w.loft(pot,[rim(r,z) for r,z in ((.104,.008),(.143,.21),(.155,.211),(.158,.261),(.135,.265),(.134,.238))])
r(dark,(x,y,.236),(x,y,.246),.136,16)
for i in range(17):
    a=i*2.39996
    h=rng.uniform(.37,.82)
    l=.28-(h-.37)*.31
    def at(t,u):
        rad=.024+t*l
        return (x+cos(a)*rad+sin(a)*u,y+sin(a)*rad*.78-cos(a)*u,.22+h*(1.18*t-.45*t**3)-abs(u)*.47)
    r(leaves[0],at(0,0),at(.34,0),.004,4)
    m=rng.choice(leaves)
    for j in range(1,5):
        for s in (-1,1):
            t=j*.2; q=t+.2
            def span(u):return s*.044*sin((u-.2)*pi/.8)
            w.sheet(m,[at(t,0),at(q,0),at(q,span(q)),at(t,span(t))] if j not in (1,4) else ([at(t,0),at(q,0),at(q,span(q))] if j==1 else [at(t,0),at(q,0),at(t,span(t))]),(0,0,1))
w.finish('03 • Clay pot and folded leaves')
