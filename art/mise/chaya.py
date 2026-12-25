"""峠の茶屋  •  A cedar tea room at the pass. The front accepts the separate tea shop.
Metres, origin on the deck under the ridge. X points left and +Y faces the road.
"""
from math import pi, sin, cos, tau, sqrt
from pathlib import Path
from random import Random
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads'/'coachworks.py'))['Workshop']
h = Workshop('峠の茶屋')
paint, box, rod, bar = h.paint, h.box, h.rod, h.bar
rng = Random(4867)
beam = paint('Smoke-dark chestnut','462620',.56,.04)
shadow = paint('Deep eaves','21191c',.69,.03)
endgrain = paint('Cut beam ends','a5653c',.62,.01)
elm = paint('Varnished elm','935329',.43,.02)
grain = [paint('Cedar '+str(i),c,.69,.02) for i,c in
         enumerate(('784431','633524','865032','92583b','684139','764532'))]
plaster = paint('Pale clay','e3bb83',.86,.01)
shoe = paint('Andesite pad','6d6862',.8,.03)
patina = paint('Hand-forged iron','332e32',.42,.53)
copper = paint('Patinated copper','476763',.39,.46)
flash = paint('Rain edge','678c81',.41,.5)
gold = paint('Gold leaf','ecac55',.24,.52,.15)
glow = paint('Washi in evening light','ffcb82',.68,.01,.62)
shade = paint('Smoked paper','ce8849',.71,.01,.35)
lacquer = paint('Seal red','b12e21',.36,.11,.24)
mark = paint('Ivory lettering','fff2ce',.61,.01,.41)
cloth = paint('Cotton valance','a8a8a8',.79,.01,.14)
cloth['dye'] = True
roof = [paint('Weathered galvanized sheet '+str(i),c,.4,.44) for i,c in
        enumerate(('404950','3c464c','454f54','464b4e','404849'))]
seam = paint('Raised seam','687178',.41,.47)
flue = paint('Heat-blued iron','35353a',.49,.43)
steel = paint('Flue collar','888c91',.34,.7)

# Jamb, sill, and ceiling positions leave the whole 4.48 × 2.55 m opening free.
box(beam,0,-1.438,1.475,4.8,.124,2.95)
box(shadow,0,0,2.736,4.8,2.996,.368)
for s in (-1,1):
    box(shadow,s*2.321,0,1.475,.158,2.997,2.95)
    for y in (-1.458,1.482):
        box(beam,s*2.344,y,1.46,.201,.197,2.92)
        box(grain[3],s*2.422,y+.096,1.443,.021,.014,2.788)
        box(shoe,s*2.35,y,.118,.211,.212,.236,.017)
        box(patina,s*2.352,y,.272,.213,.214,.096)
        for z in (.309,2.417,2.734):
            rod(gold,(s*2.365,y+.094,z),(s*2.365,y+.121,z),.017,7)
    for z,d in ((.098,.135),(.664,.071),(2.415,.09),(2.785,.154)):
        box(beam,2.419*s,0,z,.143,3.109,d)
    for i in range(16):
        y=(i-7.5)*.172
        box(rng.choice(grain),2.404*s,y,1.377,.041,.168,2.688)
        # The raised lap interrupts each panel at the edge of its neighbour.
        box(grain[1],2.431*s,y-.078,1.386,.036,.021,2.676)
        for k in range(2):
            z=.45+1.67*k
            box(rng.choice(grain),2.427*s,y+rng.uniform(-.057,.052),z,.006,.007,rng.uniform(.31,.69))
for i in range(24):
    x=(i-11.5)*.19
    box(rng.choice(grain),x,-1.505,1.395,.186,.042,2.777)
    box(beam,x+.084,-1.532,1.395,.029,.031,2.782)
for z in (.091,1.031,2.739):
    box(beam,0,-1.55,z,4.826,.112,.12)
box(beam,0,1.553,2.72,4.952,.167,.337)
box(elm,0,1.596,2.584,4.84,.136,.043)
box(grain[3],0,1.489,2.877,4.911,.164,.115)
h.finish('01  •  Raised cedar boarding and frame')

# Side windows. A fine outer grille stands forward of the inset paper.
for s in (-1,1):
    y=.079 if s<0 else -.018
    box(beam,2.463*s,y,1.552,.042,1.794,1.658)
    for j in (-1,1):
        v=y+.414*j
        for i in range(4):
            box(shade if i==0 else glow,2.491*s,v,.99+.361*i,.035,.784,.383-.026)
        for i in range(1,8):
            box(grain[1],2.512*s,v,.811+i*.18,.021,.793,.021)
        for i in (-1,0,1):
            box(elm,2.517*s,v+i*.198,1.526,.031,.017,1.431)
    for j in (-1,0,1):
        box(beam,2.518*s,y+j*.841,1.56,.111,.072,1.586)
    for j in range(-9,10):
        if j:
            box(grain[1+j%2],2.557*s,y+j*.086,1.54,.061,.022,1.525)
    for z in (.787,1.165,1.954,2.321):
        box(beam,2.538*s,y,z,.106,1.812,.048)
    box(elm,2.513*s,y,.748,.223,1.937,.068)
    box(flash,2.539*s,y,2.376,.25,1.922,.045)
    for j in (-1,1):
        bar(beam,(2.421*s,y+j*.72,.498),(2.575*s,y+j*.72,.734),.067,.056)
# The vertical 茶屋 board in the road renderer hangs here, at X = −2.58.
for z in (.824,2.412):
    box(beam,-2.491,-1.185,z,.169,.422,.085)
box(shadow,-2.538,-1.19,1.588,.058,.598,1.791)
for y in (-1.488,-.892):
    box(elm,-2.551,y,1.587,.055,.049,1.797)
for z in (.71,2.459):
    box(elm,-2.552,-1.19,z,.067,.606,.043)
# Brackets for the separately lit paper lantern over the counter.
box(beam,-2.554,1.414,2.598,.46,.135,.076)
rod(patina,(-2.616,1.414,2.378),(-2.616,1.414,2.591),.013,6)
box(patina,-2.615,1.414,2.452,.329,.321,.048)
box(patina,-2.615,1.414,1.689,.329,.321,.048)
h.finish('02  •  Grilles, lantern bracket and sign returns')

# Half-timbered gable cheeks. The rake boards and their projecting
# brackets are seen from both approaches to the tea house.
for s in (-1,1):
    x=2.405*s
    h.sheet(plaster,[(x,-1.5,2.842),(x,1.5,2.842),(x,0,3.723)],(s,0,0))
    for i in range(-4,5):
        y=i*.282
        top=3.704-abs(y)*.549
        box(beam if i%2==0 else grain[2],x,y,(2.854+top)/2,.085,.067 if i else .133,top-2.854)
    box(beam,2.464*s,0,2.918,.185,3.178,.153)
    for side in (-1,1):
        bar(grain[1],(x,0,3.681),(x,side*1.571,2.824),.111,.092)
        bar(beam,(x,.081*side,2.962),(x,.799*side,3.253),.11,.083)
    for y in (-1.411,-.705,0,.705,1.411):
        z=3.607-.531*abs(y)
        box(beam,2.578*s,y,z,.391,.144,.147)
        box(endgrain,2.776*s,y,z,.022,.099,.103)
        box(patina,2.788*s,y,z,.008,.035,.039)
    # Dark attic vent with a copper eyebrow.
    box(shadow,2.465*s,0,3.271,.057,.526,.337)
    for j in range(7):
        box(grain[2],2.52*s,0,3.135+.046*j,.079,.537,.02)
    for side in (-1,1):
        box(beam,2.509*s,.277*side,3.269,.129,.043,.359)
    box(copper,2.526*s,0,3.461,.169,.661,.044)
h.finish('03  •  King posts and louvred vents')

# Lightweight folded-seam roofing spans the eaves. Render stepped
# overlaps and individually clipped snow guards along both slopes.
slope=.522
peak=3.771
def height(v):
    return peak-slope*abs(v)
for s in (1,-1):
    v=1.914*s
    bar(shadow,(0,0,peak-.073),(0,v,height(v)-.073),5.496,.13)
    for i in range(-10,11):
        x=.259*i
        bar(grain[1],(x,0,peak-.144),(x,v,height(v)-.144),.065,.079)
        box(endgrain,x,v,height(v)-.141,.068,.036,.066)
    for j in range(17):
        x=(j-8)*.32
        bar(roof[rng.randrange(5)],(x,0,peak),(x,v,height(v)),.321,.032)
    for i in range(-8,10):
        x=(i-.5)*.32
        bar(seam,(x,0,peak+.029),(x,v,height(v)+.029),.021,.04)
        for j in range(2):
            y=(.617+1.069*j)*s
            bar(roof[1],(x,y-.053*s,height(y)+.084),(x,y+.053*s,height(y)+.029),.044,.024)
        if i%2:
            y=1.346*s
            bar(patina,(x,y-.075*s,height(y)+.09),(x,y+.066*s,height(y)+.017),.079,.026)
            box(copper,x,y,height(y)+.094,.038,.032,.117)
    box(patina,0,1.346*s,height(1.346)+.148,5.196,.043,.054)
    box(grain[1],0,v-s*.024,height(v)-.085,5.549,.089,.103)
    box(copper,0,v+s*.022,height(v)-.015,5.555,.055,.064)
    for t in (-1,1):
        x=t*2.756
        bar(beam,(x,0,peak-.085),(x,v,height(v)-.085),.099,.157)
        bar(copper,(x,0,peak+.001),(x,v,height(v)+.001),.106,.046)
        bar(elm,(x+t*.049,0,peak-.121),(x+t*.049,v,height(v)-.121),.014,.02)
box(roof[0],0,0,3.754,5.585,.237,.107)
box(seam,0,0,3.814,5.606,.142,.032)
for i in range(-8,9):
    box(roof[3],i*.325,0,3.808,.023,.232,.037)
h.finish('04  •  Tinsmith’s roof, standing seams and snow stops')

# Rainwater is carried back to the corners, away from the threshold.
for s in (-1,1):
    v=1.938*s
    rod(copper,(-2.704,v,2.651),(2.704,v,2.651),.044,10)
    rod(flash,(-2.714,v+s*.04,2.677),(2.714,v+s*.04,2.677),.011,6)
    for i in range(-5,6):
        x=i*.497
        rod(patina,(x-.014,v,2.651),(x+.014,v,2.651),.051,8)
        bar(patina,(x,1.785*s,2.677),(x,v,2.609),.018,.022)
    x=2.459 if s>0 else -2.451
    rod(flash,(x,1.891*s,2.568),(x,1.891*s,2.682),.084,10)
    h.tube(copper,[(x,1.891*s,2.582),(x,1.891*s,2.498),(x,1.821*s,2.427),
                   (x,1.679*s,2.339),(x,1.657*s,2.285),(x,1.657*s,.134),
                   (x,1.686*s,.086),(x,1.773*s,.086)],.043,9)
    for z in (.276,1.194,2.232):
        rod(flash,(x,1.657*s,z),(x,1.657*s,z+.059),.05,9)
        box(patina,x-.034*s,1.602*s,z+.026,.128,.112,.026)
h.finish('05  •  Copper gutter and rainwater pipes')

# Stove collar, flashed base, double-wall stack, spark cowl and rain cap.
x,y=-1.483,-1.197
def ring(r,z,n=14):
    return [(x+r*cos(i*tau/n),y+r*sin(i*tau/n),z) for i in range(n)]
bar(copper,(x,y-.276,height(y-.276)+.023),(x,y+.276,height(y+.276)+.023),.446,.037)
h.loft(flue,[ring(.169,3.031),ring(.169,3.311),ring(.114,3.366),ring(.114,3.694)])
for z in (3.317,3.394,3.579,3.662):
    rod(steel,(x,y,z),(x,y,z+.021),.125,14)
for i in range(5):
    a=i*tau/5
    box(steel,x+.116*cos(a),y+.116*sin(a),3.711,.016,.02,.117)
h.loft(flue,[ring(.2,3.756),ring(.196,3.78),ring(.053,3.828)])
rod(steel,(x,y,3.742),(x,y,3.756),.199,14)
h.finish('06  •  Stove flue')

# A shallow painted lintel under the gutter. Coordinates read left to
# right on the street, with the brush paths measured from the top.
box(beam,0,1.666,2.716,1.664,.109,.283,.027)
box(elm,0,1.727,2.713,1.578,.029,.254)
box(grain[1],0,1.741,2.715,1.513,.018,.212)
for s in (-1,1):
    box(gold,0,1.751,2.715+s*.117,1.542,.012,.011)
    for k in range(2):
        rod(gold,(s*.775,1.744,2.649+.137*k),(s*.775,1.762,2.649+.137*k),.014,8)
glyphs=(
    '2,4 2,16 8,16 8,4 / 5,1 5,16 / 10,7 19,7 / 14,1 14,7 / 14,4 18,4 / 10,10 19,10 / 14,10 14,19 / 14,12 18,15',
    '10,5 9,10 7,15 5,16 3,15 2,12 3,8 6,5 10,4 14,5 17,8 17,12 15,15 11,17',
    '1,4 19,4 / 6,1 6,6 / 14,1 14,6 / 1,11 6,9 10,6 15,9 19,10 / 4,13 16,13 / 10,10 10,19 / 7,15 3,18 / 13,15 17,18',
    '2,19 4,12 4,1 18,1 18,5 4,5 / 5,8 19,8 / 10,8 7,12 17,11 15,9 / 7,15 18,15 / 12,12 12,18 / 4,18 19,18')
for k,glyph in enumerate(glyphs):
    for path in glyph.split(' / '):
        pts=[]
        for p in path.split():
            u,v=map(float,p.split(','))
            pts.append(((1.5-k)*.294+(10-u)*.0111,1.757,2.716+(10-v)*.0104))
        for a,b in zip(pts,pts[1:]):
            bar(mark,a,b,.009,.014)
box(lacquer,-.694,1.757,2.665,.047,.012,.058)
box(mark,-.694,1.765,2.664,.024,.006,.007)

# Short tasseled flaps flank the board. Their folded lower edge stays
# above the heads of the door stiles in the inserted tea shop.
for side in (-1,1):
    for i in range(4):
        x=side*(1.012+.334*i)
        for j in range(6):
            def p(k,t):
                return (x+(k-3)*.053,1.699+.018*sin(2.09*k)+t*.021,2.8-.174*t+.004*sin(k))
            for s in (-1,1):
                h.sheet(cloth,[p(j,0),p(j+1,0),p(j+1,1),p(j,1)],(0,s,0))
        for j in range(-2,3):
            u=x+j*.058
            rod(gold,(u,1.72,2.58),(u,1.72,2.639),.006,5)
        rod(mark,(x,1.75,2.71),(x,1.756,2.71),.045,10)
        rod(cloth,(x,1.756,2.71),(x,1.761,2.71),.034,10)
        box(mark,x,1.764,2.708,.036,.006,.011)
    rod(beam,(side*.814,1.697,2.802),(side*2.299,1.697,2.802),.021,7)
h.finish('07  •  峠の茶屋 and split curtains')
