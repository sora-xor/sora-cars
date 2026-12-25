"""Entry house. A split indigo curtain opens onto the step up from stone to tatami."""
from pathlib import Path
from math import sin, cos, tau, pi
import runpy

h = runpy.run_path(str(Path(__file__).with_name('craft.py')))['Craft']('格子戸')
h.stocks(1978)
b, p, bar, rod = h.box, h.paint, h.bar, h.rod
mat = p('Woven rush','bc9559',.83,.01,.19)
light = p('Shaded washi','ffc677',.78,.02,.94)
dim = p('Quiet room','da9860',.75,.03,.43)
linen = p('Tea stained linen','ceac7e',.8,.02,.23)
suede = p('Green slippers','466858',.72,.01,.13)
glaze = p('Blue iron glaze','2e6067',.24,.23,.23)
laurel = p('Garden green','4c603b',.54,.01,.13)
bloom = p('Crimson azalea','b13a45',.48,.03,.34)
mist = p('Pale grey wash','a79b86',.86,.03,.22)
pine = p('Ink wash','4c5252',.79,.01,.15)

# The outer grille is well in front of the paper panels. The screen on the
# viewer's left is slightly open, showing a sliver of the lamp on the shelf.
h.shell([-.98,.98],lintel=2.126)
for side in (-1,1):
    x = side*1.797
    b(h.wood,x,-.497,1.088,1.634,.099,2.102)
    for j in (-1,1):
        h.slider(x+j*.376,-.38+j*.029,.752,2.111,5,
                 light if side+j==0 else dim,rail=.436)
    b(h.rail,x,-.247,.307,1.489,.412,.426)
    b(h.wood,x,-.191,.554,1.53,.462,.065)
    # Battens run alternately to the full height and to the mid-rail.
    for j in range(23):
        bottom, top = .205,(2.10 if j%3==0 else 1.77)
        b(h.rail if j%3 else h.wood,x+(j-11)*.064,-.065,(top+bottom)/2,
          .022 if j%3 else .036,.069,top-bottom)
    for k in (.20,.58,1.34,1.77):
        b(h.wood,x,-.022,k,1.547,.072,.048)
    b(h.wood,x,-.055,.138,1.556,.174,.133)
    b(h.pine,x,-.024,.613,1.55,.028,.009)
    for i in range(15):
        b(h.rng.choice(h.palin),x+(i-7)*.092,-.038,.371,.084,.036,.31)
    for i in (-1,1):
        b(h.sumi,x+i*.777,-.28,1.296,.049,.43,1.527)
h.finish('02 • Triple battens and four sliding paper screens')

# Central stone-floored recess. Glowing paper behind the ajar right door.
for y in (-.162,-.276):
    b(h.brass,0,y,.087,1.956,.019,.039)
h.slider(-.613,-.207,.606,2.074,9,light,.425)
h.slider(.774,-.32,.305,2.074,3,None,.449)
b(h.wood,0,-1.871,.176,5.216,1.054,.242)
b(h.pine,0,-1.37,.301,5.224,.156,.071)
b(h.rail,0,-1.319,.246,5.21,.045,.044)
b(h.wood,0,-1.126,.115,1.869,.324,.114)
for j in range(3):
    x = (j-1)*1.696
    b(mat,x,-1.868,.323,1.684,.918,.042)
    for side in (-1,1):
        b(suede,x+side*.815,-1.868,.348,.05,.917,.009)
    for i in range(7):
        b(linen,x,-1.482-i*.127,.344,1.579,.006,.002)
for side in (-1,1):
    b(h.rail,side*1.354,-1.118,.511,.795,.398,.892)
    for k in range(2):
        b(h.wood,side*1.354+(k-.5)*.368,-.897,.521,.342,.041,.811)
        b(h.brass,side*1.354+(k-.5)*.112,-.866,.521,.041,.024,.109)
    b(h.pine,side*1.354,-1.118,.983,.862,.461,.054)
# Hand-sewn slippers. Each vamp is a separate curved shell, open at the heel.
for j in range(3):
    for side in (-1,1):
        x = -.339+j*.309+.066*side
        y = -.763+h.rng.uniform(-.031,.031)
        b(h.sumi,x,y,.079,.111,.264,.026,.047,2)
        b(suede if j!=1 else h.red,x,y,.098,.106,.255,.017,.043,2)
        for k,(a,c,m) in enumerate(((-.056,-.045,linen),(-.045,.047,suede if j!=1 else h.red),(.047,.061,linen))):
            for i in range(6):
                h.sheet(m,[(x+.055*cos(t),y+.048+dy,.104+.057*sin(t))
                           for dy,t in ((a,i*pi/6),(c,i*pi/6),(c,(i+1)*pi/6),(a,(i+1)*pi/6))],
                        (cos((i+.5)*pi/6),0,sin((i+.5)*pi/6)))
h.finish('03 • Agari-kamachi step and three pairs of slippers')

# Tokonoma. Individually drawn washes, a cinnabar sun, a seal and a silk border.
for x in (-1.14,.971):
    b(h.rail,x,-2.336,1.4,.114,.156,2.112)
b(h.wood,-.076,-2.042,.416,2.055,.674,.119)
b(h.pine,-.076,-1.714,.473,2.062,.043,.028)
x = -.22
b(suede,x,-2.379,1.491,.738,.019,1.52)
b(h.paper,x,-2.367,1.477,.642,.011,1.164)
for z in (2.24,.731):
    rod(h.wood,(x-.427,-2.361,z),(x+.427,-2.361,z),.023,9)
    for s in (-1,1):
        rod(h.brass,(x+s*.416,-2.361,z),(x+s*.448,-2.361,z),.016,8)
for s in (-1,1):
    rod(h.wood,(x+s*.271,-2.378,2.242),(x,-2.397,2.404),.005,5)
rod(h.red,(x+.057,-2.36,1.804),(x+.057,-2.352,1.804),.118,24)
for j,(tone,z) in enumerate(((mist,1.475),(pine,1.29),(h.sumi,1.103))):
    contour = [z+.134*sin(i*.42+j*3.151)+h.rng.uniform(-.041,.041) for i in range(19)]
    y = -2.345+j*.004
    for i in range(18):
        h.sheet(tone,[(x+(k-9)*.035,y,zz) for k,zz in ((i,z-.208),(i,contour[i]),(i+1,contour[i+1]),(i+1,z-.208))],(0,1,0))
b(h.red,x-.256,-2.314,.966,.061,.006,.073)
# Asymmetrical flower arrangement against the lit plaster.
h.turn(.411,-1.995,.476,[(glaze,.074,0),(glaze,.137,.111),(glaze,.105,.187),(glaze,.054,.219),(h.brass,.058,.242)],15)
for i,(dx,dz) in enumerate(((-.273,.627),(.33,.321),(.167,.788),(.002,.409))):
    a = (.411,-1.99,.698)
    c = (.411+dx,-1.986+.073*sin(i),.698+dz)
    h.tube(h.wood,[a,(a[0]+dx*.378,-1.988,a[2]+dz*.72),c],.007,5)
    for j in range(4):
        u = c[0] + (-1)**j*h.rng.uniform(.028,.093)
        z = c[2]-j*.048
        rod(laurel,(c[0],c[1],z-.025),(u,c[1],z),.006,5)
        h.sheet(laurel,[(u,c[1],z),(u+.031,c[1],z+.07),(u+.13,c[1],z+.085),(u+.041,c[1],z+.017)],(0,1,0))
        h.mark(bloom,u,c[1]+.02,z,.045,5)
h.finish('04 • Lacquered alcove, brocade hanging scroll and flowers')

# Lit floor andon with paulownia frame, low feet and an inset crest.
for x,y,z,r in ((-.704,-.611,.065,.157),(.82,-1.83,.348,.117)):
    for i in (-1,1):
        for j in (-1,1):
            b(h.wood,x+i*r*.88,y+j*r*.88,z+.339,.029,.029,.678)
    b(h.bulb,x,y,z+.374,1.76*r,1.76*r,.492)
    for level in (.106,.639):
        b(h.rail,x,y,z+level,2.06*r,2.06*r,.052,.014)
    for level in (.149,.192,.555,.599):
        b(h.pine,x,y,z+level,1.81*r,1.81*r,.013)
    h.mark(h.wood,x,y+r*.904,z+.377,r*.631)
h.pendant(.219,-1.178,2.05,.158)
h.finish('05 • Standing and hanging lanterns')

# The indigo noren hangs on sewn tabs. Three folded panels, each with a wheel
# mon and strips of undyed cotton, leave the recess open to eye level.
rod(h.wood,(-1.085,-.045,2.094),(1.085,-.045,2.094),.019,9)
for j,x in enumerate((-.59,0,.59)):
    def edge(t,z):
        y = -.054+.015*sin(1.47*t+j)+.008*cos(t*.74+z)
        return (x+(t-7)*.04,y,z)
    for i in range(14):
        hem = 1.68+j*.013
        for lo,hi,tone in ((hem,hem+.025,h.dye),(hem+.025,hem+.036,h.paper),
                           (hem+.036,hem+.062,h.dye),(hem+.062,hem+.067,h.paper),(hem+.067,2.074,h.dye)):
            h.sheet(tone,[edge(i,lo),edge(i,hi),edge(i+1,hi),edge(i+1,lo)],(0,1,0))
    for s in (-1,0,1):
        b(h.dye,x+s*.214,-.045,2.078,.075,.049,.082)
    h.mark(h.paper,x,-.022,1.92,.124)
h.finish('06 • Indigo shop curtain and house crest')
