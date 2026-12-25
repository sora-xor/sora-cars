"""Hand-cut soba. A warm tatami room and the sample cabinet beside the door."""
from pathlib import Path
from math import sin, cos, tau, pi, hypot
import runpy

h = runpy.run_path(str(Path(__file__).with_name('craft.py')))['Craft']('手打そば')
h.stocks(6105)
b, rod, turn, p = h.box, h.rod, h.turn, h.paint
indigo = p('Indigo cotton', '1d3254', .82, .01, .28)
selvedge = p('Indigo linen threads', '30455f', .8, .01, .29)
cream = p('Unbleached cotton', 'fff0c8', .67, .01, .56)
gold = p('Gilt trim', 'e2ad50', .32, .48, .46)
tray = p('Urushi lacquer', '29191e', .24, .14, .16)
cinnabar = p('Aged vermilion lacquer', 'b8301b', .25, .09, .41)
blue = p('Cobalt glaze', '174b72', .24, .14, .39)
porcelain = p('White porcelain', 'fff3d6', .22, .08, .54)
celadon = p('Celadon glaze', '87b59b', .24, .11, .42)
amber = p('Amber glass', '63412b', .23, .24, .19)
reed = p('Woven rush', 'bd9a54', .78, .02, .28)
moss = p('Green brocade', '39584b', .72, .02, .29)
washi = p('Paper screen', 'ffd697', .69, .01, .80)
cushion = p('Cotton zabuton', '9a3834', .77, .02, .27)
kaeshi = p('Dark soy and mirin', '863e14', .21, .04, .36)
soba = p('Buckwheat noodles', 'b7996b', .54, .02, .53)
batter = p('Tempura crumbs', 'ffbd49', .66, .01, .65)
crust = p('Fried batter', 'e7912a', .54, .01, .59)
prawn = p('Prawn tail', 'ee5431', .42, .05, .61)
negi = p('Chopped leek', '8bbc3e', .53, .02, .59)
nori = p('Toasted nori', '283123', .51, .02, .18)
yolk = p('Egg yolk', 'ff9d13', .31, .01, .66)
h.shell([-.665, .665], panes=1)

# The cabinet sits to the left as seen from the street. Aim each pair of
# little lamps towards the front of the sample below it.
h.case(1.64,tray,[])
b(h.wood,1.64,-.797,1.26,1.796,.08,1.77)
for i in range(19):
    b(h.rng.choice(h.palin),1.64+(i-9)*.093,-.749,1.26,.091,.023,1.71)
for u in (.795,2.48):
    b(h.rail,u,-.407,1.27,.04,.68,1.697)
    b(h.brass,u,-.066,1.259,.012,.02,1.691)
for z in (.68,1.15,1.62):
    b(tray,1.64,-.424,z-.024,1.695,.61,.048,.016)
    b(cinnabar,1.64,-.118,z-.016,1.689,.007,.012)
    b(gold,1.64,-.119,z-.033,1.675,.005,.004)
    rod(h.tube_light,(.867,-.209,z-.073),(2.421,-.209,z-.073),.015,7)
    for side in (-1,1):
        b(porcelain,1.64+side*.78,-.209,z-.061,.038,.046,.057)
    b(h.wood,1.64,-.129,z-.068,1.69,.034,.065)
for j in range(15):
    b(h.rng.choice(h.palin),1.64+(j-7)*.109,-.157,.498,.106,.038,.165)
for j in range(3):
    u=1.64+(j-1)*.49
    h.mark(gold,u,-.133,.497,.063,5)
    for side in (-1,1):
        b(h.brass,u+side*.16,-.136,.497,.127,.006,.008)
# The dining window has a panelled dado, a narrow ledge and a few lattice
# bars at either end. The printed menu hangs in front of its right side.
b(h.wood,-1.64,-.107,.23,1.808,.175,.343)
for j in range(14):
    b(h.rng.choice(h.palin),-1.64+(j-6.5)*.127,-.024,.234,.118,.041,.24)
b(h.rail,-1.64,-.078,.39,1.834,.225,.061,.014)
b(h.pine,-1.64,.034,.40,1.819,.008,.009)
for u in (-2.499,-2.434,-2.37,-2.306,-1.024,-.96,-.896,-.832,-.773):
    b(h.wood,u,-.018,1.267,.024,.068,1.7)
for z in (.637,.712,1.992,2.082):
    b(h.rail,-1.64,.015,z,1.79,.031,.028)
for y in (-.102,-.167):
    b(h.brass,0,y,.084,1.34,.018,.032)
# A sliding door half tucked behind the display.
h.slider(.591,-.277,.602,2.123,6,None,.432)
h.finish('02 • Cypress muntins, black lacquer shelving and strip lights')


def bowl(x,y,z,k):
    # Turned profile with a raised foot, contrasting rim and liquid meniscus.
    turn(x,y,z,[(blue,.072,.0),(blue,.072,.027),(porcelain,.117,.057),
         (porcelain,.151,.113),(blue,.155,.131),(porcelain,.154,.141),
         (porcelain,.145,.141),(kaeshi,.14,.127)],16)
    for i in range(6):
        t=pi+(i+.5)*pi/6
        h.sheet(blue,[(x+r*cos(t+a),y-r*sin(t+a),z+d) for r,d,a in
                      ((.15,.103,0),(.138,.086,.09),(.128,.071,0),(.138,.086,-.09))],
                (cos(t),-sin(t),0))
    for i in range(4):
        u=x+.061-i*.031
        rod(negi,(u,y+.07,z+.13),(u,y+.07,z+.142),.014,6)
    if k:
        turn(x-.003,y-.018,z+.126,[(porcelain,.059,0),(porcelain,.054,.01),
            (yolk,.033,.016),(yolk,.026,.032),(yolk,.012,.041)],10)
    else:
        for i in (-1,1):
            tempura(x+.036*i,y-.045,z+.136,i)


def tempura(x,y,z,side):
    # A curved prawn with a split tail rising above the bowl.
    h.tube(crust,[(x,y,z),(x+.013*side,y+.021,z+.035),
                 (x+.04*side,y+.078,z+.107),(x+.046*side,y+.102,z+.135)],.022,7)
    for i in range(8):
        j=i/8
        u=x+side*.043*j+.017*cos(i*3.55)
        v=y+.104*j+.015*sin(i*3.55)
        rod(batter,(u,v,z+.129*j),(u+.003,v+.006,z+.129*j+.021),.014,5)
    for d in (-1,1):
        u=x+.046*side
        h.sheet(prawn,[(u,y+.1,z+.122),(u+.023*d,y+.121,z+.155),
            (u+.022*d,y+.132,z+.166),(u+.003*d,y+.13,z+.166)],(0,1,0))


def buckwheat(x,y,z,k):
    # Black-lacquer seiro with a slatted mat, separate coils and cut nori.
    b(tray,x,y,z+.025,.314,.298,.05,.015)
    for side in (-1,1):
        b(cinnabar,x+side*.15,y,z+.052,.015,.299,.009)
        b(cinnabar,x,y+side*.143,z+.052,.288,.014,.009)
    for i in range(17):
        b(h.bamboo,x+.016*(i-8),y,z+.054,.014,.269,.004)
    for i in range(8):
        t=.84*i
        points=[]
        for j in range(12):
            a=t+j*tau/12
            u=.089*cos(a)+.018*sin(2*a+t)
            v=.081*sin(a)+.023*cos(t)
            points.append((x+u,y+v,z+.065+i*.008+.011*sin(3*a+t)))
        h.tube(soba,points,.0058,4,True)
    # Swept strands also cross the crown of the pile.
    b(soba,x,y,z+.086,.138,.135,.056,.061,3)
    for j in range(8):
        v=(j-3.5)*.013
        r=.081-.008*abs(j-3.5)
        h.tube(soba,[(x+r*cos(a),y+v+.005*sin(3*a+j),
                     z+.093+.035*sin(a)+.004*cos(4*a+j)) for a in
                     (i*pi/8 for i in range(9))],.0065,4)
    for i in range(9):
        u=x+.035*sin(i*2.4)
        v=y+.035*cos(i*2.4)
        t=i*1.2
        h.bar(nori if not k else negi,(u-.028*cos(t),v-.032*sin(t),z+.132+i*.001),
              (u+.028*cos(t),v+.032*sin(t),z+.136+i*.001),.008,.003)


def cup(x,y,z,glaze):
    turn(x,y,z,[(glaze,.032,0),(glaze,.034,.016),(porcelain,.044,.052),
         (glaze,.046,.067),(porcelain,.046,.077),(tray,.04,.073)],9)


def tag(x,z,price):
    # Inked price stands in front of each specimen. Horizontal dial strokes
    # run along X in the reverse direction when read from the pavement.
    b(tray,x,-.133,z+.045,.213,.036,.091,.01)
    b(h.paper,x,-.111,z+.048,.191,.007,.069)
    glyphs={'0':'abcdef','3':'abcdg','4':'bcfg','5':'acdfg','6':'acdefg','8':'abcdefg'}
    strokes=dict(zip('abcdefg',((0,0,1,0),(1,0,1,1),(1,1,1,2),(1,2,0,2),
                                 (0,2,0,1),(0,1,0,0),(0,1,1,1))))
    for i,digit in enumerate(str(price)):
        for letter in glyphs[digit]:
            a,c,d,f=strokes[letter]
            u=x+.032-.031*i-.021*max(a,d)
            v=z+.069-.021*max(c,f)
            b(tray,u+.0105*abs(a-d),-.105,v+.0105*abs(c-f),
              .004+.021*abs(a-d),.002,.004+.021*abs(c-f))
    b(h.red,x+.073,-.106,z+.048,.026,.003,.029)
    h.mark(cream,x+.073,-.102,z+.048,.011,5)


for row,(z,prices) in enumerate(((.68,(650,450)),(1.15,(400,350)),(1.62,(850,600)))):
    for k,x in enumerate((2.045,1.235)):
        # Tilt the samples toward a standing customer. Feet raise the rear
        # of each tray, while the price cards stand level on the shelf.
        for dx in (-.263,.263):
            b(h.wood,x+dx,-.596,z+.032,.076,.062,.066)
        start=len(h.verts)
        b(tray,x,-.423,z+.018,.711,.455,.036,.024,2)
        b(cinnabar,x,-.423,z+.037,.699,.448,.009,.023)
        b(tray,x,-.423,z+.043,.675,.423,.006,.018)
        if row==1 or (row==2 and not k):
            buckwheat(x+.079,-.412,z+.046,k)
        else:
            bowl(x+.079,-.419,z+.046,k)
        cup(x-.217,-.312,z+.046,blue if k else celadon)
        turn(x-.184,-.505,z+.046,[(celadon,.067,0),(porcelain,.082,.022),
             (celadon,.079,.026),(porcelain,.067,.022)],9)
        if row==2:
            tempura(x-.188,-.53,z+.076,-1 if k else 1)
        else:
            for t in range(3):
                turn(x-.184+.03*cos(t*2.1),-.505+.03*sin(t*2.1),z+.067,
                     [(negi if t!=1 else porcelain,.024,.0),(negi,.016,.025)],6)
        for side in (-1,1):
            rod(h.bamboo,(x-.009,-.245+side*.005,z+.053),
                (x+.241,-.26+side*.006,z+.053),.004,5)
        theta=.158
        for i in range(start,len(h.verts)):
            u,v,w=h.verts[i]
            h.verts[i]=(u,-.194+(v+.194)*cos(theta)+(w-z)*sin(theta),
                        z-(v+.194)*sin(theta)+(w-z)*cos(theta))
        tag(x,z,prices[k])
h.finish('03 • Six wax sample sets, lacquer trays and price stands')

# The dining room rises one step above the stone entrance. Two rush mats,
# cushions and a low table sit beneath a warm paper pendant.
b(h.wood,-1.634,-1.32,.214,1.868,2.105,.296)
b(h.rail,-.658,-1.29,.346,.098,2.16,.086)
b(h.pine,-.526,-1.324,.146,.221,.91,.077,.016)
b(h.wood,-.531,-1.324,.101,.162,.784,.075)
for j in range(2):
    t=-.786-1.044*j
    b(reed,-1.638,t,.378,1.834,1.031,.032)
    for side in (-1,1):
        b(moss,-1.638,t+.491*side,.397,1.827,.046,.008)
    for i in range(18):
        b(h.bamboo,-1.636,t+.051*(i-8.5),.395,1.779,.004,.002)
for j in (-1,1):
    x=-1.636+.637*j
    b(cushion,x,-1.194,.433,.467,.51,.074,.073,2)
    b(gold,x,-1.194,.435,.47,.513,.004,.075,2)
    for t in (-1,1):
        b(h.wood,-1.636+j*.329,-1.194+t*.468,.565,.074,.066,.34)
b(h.rail,-1.636,-1.194,.731,.837,1.139,.057,.039,2)
b(h.pine,-1.636,-1.194,.76,.821,1.125,.008,.034,2)
for j in (-1,1):
    x=-1.636+.203*j
    b(indigo,x,-1.222,.769,.314,.574,.006)
    cup(x,-1.264,.773,celadon)
    for k in (-1,1):
        rod(tray,(x-.118,-.985+.007*k,.78),(x+.118,-.985+.007*k,.78),.004,5)
turn(-1.628,-1.549,.764,[(tray,.044,0),(cinnabar,.067,.063),
     (cinnabar,.031,.121),(tray,.032,.146),(gold,.016,.168)],10)
h.pendant(-1.636,-1.33,1.947,.213)
for side in (-1,1):
    h.slider(-1.633+side*.449,-2.349,.893,2.30,6,washi,.601)
    for i in range(5):
        b(h.wood,-1.633+side*.449,-2.316,.751+i*.317,.845,.031,.014)
for u in (-.68,.623):
    b(h.wood,u,-2.356,1.25,.11,.11,2.43)
# Bottle dresser beyond the raised threshold, lacquer and stoneware.
for i in range(2):
    x=-.347+i*.554
    b(h.rail,x,-2.121,.44,.536,.536,.768)
    for j in range(3):
        b(h.pine,x,-1.846,.196+j*.234,.497,.029,.213)
        b(tray,x,-1.822,.196+j*.234,.087,.032,.038)
        rod(h.brass,(x-.054,-1.792,.196+j*.234),(x+.054,-1.792,.196+j*.234),.009,5)
for i in range(2):
    z=.849+.535*i
    b(h.wood,-.062,-2.116,z,1.161,.58,.062)
    b(h.brass,-.062,-1.822,z+.013,1.136,.012,.007)
    for j in range(6):
        x=-.534+j*.188
        body=[amber,celadon,moss,indigo][(i+j)%4]
        label=[h.paper,cream,h.red][j%3]
        turn(x,-2.021,z+.031,[(body,.067,0),(body,.067,.061),(label,.067,.206),
            (body,.067,.258),(body,.025,.31),(body,.025,.393),(gold,.029,.412)],8)
        h.mark(tray,x,-1.952,z+.163,.034,5)
h.pendant(.218,-1.154,2.09,.128)
h.finish('04 • Tatami room, shoji, tea service and bottle dresser')

# Each hand-drawn stroke is a tapered ribbon in the same folds as the cloth.
# Co-ordinates on the lettering grid are measured from the upper left.
kana = [
    [[(1.8,1,.39),(2.5,1.28,.93),(7.28,.74,.87),(6.85,1.55,1.06),
      (4.44,3.34,.87),(1.11,5.24,.91),(3.31,4.91,.84),(7.06,4.32,.97),
      (9.01,4.12,.41)],[(6.34,4.51,.28),(5.03,5.29,.79),(4.07,6.51,1.1),
      (4.19,7.77,1.02),(5.24,8.62,.96),(7.52,9.01,.51)]],
    [[(1.34,.92,.21),(1.61,1.97,.99),(.94,5.38,1.05),(1.27,8.05,1.03),
      (1.65,8.82,.63),(2.43,6.67,.16)],[(3.2,3.07,.21),(4.26,3.51,.83),
      (6.22,3.26,.93),(8.47,2.82,.61)],[(5.77,1.11,.31),(6.52,1.43,.99),
      (6.58,4.4,.87),(6.91,7.25,.91),(6.62,8.51,.81),(5.64,8.97,1.07),
      (4.14,8.54,.87),(3.95,7.74,.72),(4.76,7.13,.63),(6.37,7.14,.84),
      (8.14,7.77,.83),(9.03,8.67,.34)],[(7.32,.81,.23),(8.04,1.42,.76),
      (8.28,2.04,.48)],[(8.67,.2,.23),(9.35,.71,.73),(9.65,1.27,.42)]]
]


def paint_stroke(stroke, point):
    rows=[]
    for i in range(len(stroke)-1):
        a,c,d,f=stroke[max(i-1,0)],stroke[i],stroke[i+1],stroke[min(i+2,len(stroke)-1)]
        for k in range(6 if i==len(stroke)-2 else 5):
            t=k/5
            rows.append(tuple(y+.5*t*((z-x)+t*((2*x-5*y+4*z-w)+t*(3*(y-z)+w-x)))
                              for x,y,z,w in zip(a,c,d,f)))
    prev=None
    for i,(u,v,r) in enumerate(rows):
        f=rows[min(len(rows)-1,i+1)]
        a=rows[max(0,i-1)]
        du,dv=f[0]-a[0],f[1]-a[1]
        scale=.0245*r/hypot(du,dv)
        edge=[point((u-5)*.048+j*dv*scale,(v-5)*.048-j*du*scale,.006) for j in (-1,1)]
        if prev:
            h.sheet(cream,prev+edge[::-1],(0,1,0))
        prev=edge


rod(h.rail,(-.764,-.035,2.099),(.764,-.035,2.099),.018,10)
for j,x in enumerate((.33,-.33)):
    def fold(u,v,dy=0):
        y=-.034+(.015*sin(33*u+j+v)+.01*sin(55*u+1.79*j-v))*(1+v)
        return (x-u,y+dy,1.777-v+.009*cos(11*u+j)*(v+.33))
    for i in range(30):
        u=(i-15)*.021
        for top,bottom,m in ((-.317,-.268,indigo),(-.268,-.262,selvedge),(-.262,0,indigo),
                              (0,.266,indigo),(.266,.271,cream),(.271,.286,indigo),
                              (.286,.297,cream),(.297,.327,indigo)):
            h.sheet(m,[fold(a,c) for a,c in ((u,top),(u+.021,top),(u+.021,bottom),(u,bottom))],(0,1,0))
    for t in (-1,0,1):
        b(indigo,x+t*.236,-.033,2.088,.085,.047,.073)
    for path in kana[j]:
        paint_stroke(path,fold)
h.finish('05 • Hand-brushed そば on split indigo noren')
