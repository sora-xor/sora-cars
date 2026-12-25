"""出格子  •  The room over the shop. Metres, centred in the bay, street to +Y."""
from math import sin, cos, pi, tau, ceil
from pathlib import Path
from random import Random
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads'/'coachworks.py'))['Workshop']
h = Workshop('出格子')
paint, box, rod, bar = h.paint, h.box, h.rod, h.bar
rng = Random(6103)
stucco = paint('Shell lime plaster', 'd4c098', .88, 0)
age = paint('Smoke blackened beams', '38241e', .59, 0)
oil = paint('Polished handrail', '743d25', .35, .02)
cedar = [paint(f'Vertical grain {i+1}', col, .63, 0) for i, col in
         enumerate(('573321', '6c432c', '765036', '494033', '65402b'))]
mullion = paint('Blackened cedar grille', '4d2a20', .46, .02)
honey = paint('Sugi rubbed edge', 'a5683e', .54, 0)
night = paint('Dark slit', '1c1716', .89, .01)
bamboo = [paint(f'Reed {i+1}', col, .71, 0) for i, col in
          enumerate(('c4a361', 'b68a4c', 'a57543', '96663b'))]
weft = paint('Woven edge', '433322', .9, 0)
paper = [paint(f'Washi {i+1}', col, .73, 0, emission) for i, (col, emission) in
         enumerate((('ffe2a5', .63), ('ffc06d', .53), ('ffd48c', .59),
                    ('ffc780', .46), ('956443', .18), ('504844', .05)))]
roof = [paint(f'Smoked tile {i+1}', col, .41, .23)
        for i, col in enumerate(('4c535b','4c5154','454650','545861','53555a'))]
rim = paint('Kiln patina', '686f75', .34, .31)
copper = paint('Copper rainwater head', '527261', .51, .51)
verdigris = paint('Copper standing seam', '83a28c', .44, .36)
iron = paint('Hand-forged iron', '302d2d', .49, .61)
bronze = paint('Cast bell', '366561', .29, .56)
gold = paint('Brass hardware', 'c19648', .32, .66)
cloth = paint('Hand dyed streamer', 'b1b7b8', .68, .01, .14)
cloth['dye'] = True
ink = paint('Streamer print', '3b4245', .78, 0)
white = paint('Paper face', 'f6f0d5', .78, 0)

# A shallow bay along two traditional post intervals. The wall behind it
# remains solid, including the strips above and below the tiled eyebrows.
box(stucco, 0, .004, 1.225, 5.40, .058, 2.45)
for z, thickness in ((.067,.134),(.431,.12),(2.093,.122),(2.389,.111)):
    box(age, 0,.119,z,5.398,.20,thickness)
for x in (-2.621,-.80,.80,2.621):
    box(cedar[0], x,.123,1.196,.151,.21,2.35)
for x in (-2.43,2.43):
    for i in range(3):
        u = x + (i-1)*.068
        box(cedar[i],u,.07,1.235,.065,.067,1.65)
        box(oil,u+.024,.106,1.23,.005,.011,1.59)
box(age,0,.108,1.243,4.667,.126,1.753)
# Projecting returns enclose the upper room on both sides.
for x in (-2.32,2.32):
    for j in range(4):
        box(cedar[j],x,.094+.071*j,1.25,.043,.067,1.62)
for x in (-2.296, -.765, .765, 2.296):
    box(mullion,x,.23,1.254,.098,.24,1.637)
    box(oil,x,.344,1.254,.115,.039,1.647)
    box(age,x,.367,1.254,.069,.009,1.598)
    for z in (.56,1.917):
        box(cedar[1],x,.371,z,.047,.012,.034)
for z in (.491,2.004):
    box(oil,0,.201,z,4.763,.385,.088)
    box(age,0,.402,z+.013,4.791,.037,.044)
for i in range(33):
    x = (i-16)*.145
    box(cedar[rng.randrange(5)], x,.145,.247,.143,.098,.244)
    box(cedar[rng.randrange(3)], x+rng.uniform(-.056,.056),.197,.237,.008,.012,.145)
h.finish('01  •  Plaster and weatherboard returns')

for bay, cx in enumerate((1.53,0,-1.53)):
    # Stagger alternate sliding sashes by the thickness of a single runner.
    for s, off in enumerate((.35,-.35)):
        x, y = cx+off,.18+.023*s
        for k in range(3):
            bias = ((1,0,2),(2,0,3),(3,4,5))[bay][k]
            if s and bay == 2:
                bias = 5
            box(paper[bias],x,y,.768+.475*k,.704,.026,.474)
        for u in (-.342,.342):
            box(mullion,x+u,y+.018,1.24,.038,.058,1.44)
        for u in (-.165,.165):
            box(honey,x+u,y+.03,1.24,.013,.017,1.422)
        for k in range(1,9):
            box(cedar[1],x,y+.035,.53+k*.1584,.679,.015,.019 if k%3 else .028)
        box(age,x,y+.052,1.137,.66,.017,.051)
        box(iron,x-.266,y+.063,1.137,.041,.012,.028)
        box(gold,x-.262,y+.073,1.137,.021,.009,.009)
    # Narrow slats sit forward of the paper. Shorter intermediate slats
    # open up a patch of the upper sash to the light from outside.
    for j in range(19):
        x = cx+(j-9)*.073
        short = j%3 == 1
        box(cedar[j%3] if short else mullion,x,.294,1.097 if short else 1.244,
            .016 if short else .023,.059,1.158 if short else 1.46)
    for z in (.76,1.152,1.568,1.696):
        box(cedar[0],cx,.264,z,1.459,.043,.035)
h.finish('02  •  Sliding shoji and fine cedar lattice')


def blind(x, bottom):
    # Raised and half-lowered sudare, with a rolled edge and lifting cords.
    width, top = 1.408,1.945
    count = ceil((top-bottom)/.019)
    for i in range(count):
        f = (i+.5)/count
        box(bamboo[rng.randrange(4)],x,.399+.022*f*f,top-(top-bottom)*f,
            width+rng.uniform(-.008,.008),.014,.0156)
    for i in range(7):
        u = x+(i-3)*.224
        bar(weft,(u,.412,top),(u,.433,bottom),.009,.011)
    rod(cedar[0],(x-.736,.403,top),(x+.736,.403,top),.019)
    r = .048 if bottom>1.4 else .039
    rod(bamboo[2],(x-.712,.421,bottom),(x+.712,.421,bottom),r,10)
    for side in (-1,1):
        u=x+.513*side
        rod(weft,(u-.011,.421,bottom),(u+.011,.421,bottom),r+.004,9)
        bar(weft,(u,.431+r,bottom),(u,.432,top),.008,.008)
        rod(iron,(u,.23,top),(u,.426,top),.013,6)
        for i in range(2):
            rod(cedar[i],(x+side*(.714+.012*i),.421,bottom),
                (x+side*(.726+.012*i),.421,bottom),r*(1-.32*i),8)
    u=x-.631
    rod(weft,(u,.435,top),(u,.46,bottom-.146),.004,5)
    rod(bamboo[0],(u,.46,bottom-.171),(u,.46,bottom-.13),.011,7)


blind(1.53,1.259)
blind(-1.53,1.718)
h.finish('03  •  Reed blinds and lift cords')

for i in range(4):
    x = (i-1.5)*1.53
    box(cedar[0],x,.496,.417,.094,.412,.117)
    bar(age,(x,.186,.163),(x,.553,.408),.062,.073)
    box(mullion,x,.609,.755,.071,.069,.64)
    box(iron,x,.613,.504,.078,.076,.097)
    box(oil,x,.61,1.064,.086,.086,.052)
    box(gold,x,.65,.506,.022,.01,.022)
for x in (-2.296,2.296):
    for z in (.628,1.017):
        box(cedar[0],x,.49,z,.053,.268,.042)
for z in (.563,.675,.908):
    box(cedar[2],0,.582,z,4.615,.035,.039)
box(oil,0,.609,1.026,4.705,.087,.061)
box(honey,0,.613,1.059,4.699,.069,.007)
for k in range(3):
    for j in range(9):
        x = (k-1)*1.53+(j-4)*.148
        box(mullion,x,.604,.78,.027,.036,.424)
h.finish('04  •  Projecting handrail and braces')


def eaves(y0, y1, z0, z1, count, rows):
    width = 5.32
    pitch = width/count
    def height(y):
        return z0+(z1-z0)*(y-y0)/(y1-y0)

    for i in range(17):
        x = (i-8)*.322
        bar(cedar[i%3],(x,y0,z0-.086),(x,y1-.012,z1-.086),.065,.079)
        box(honey,x,y1-.006,z1-.088,.057,.014,.061)
    bar(age,(0,y0,z0-.04),(0,y1,z1-.04),width,.042)
    box(cedar[0],0,y1-.022,z1-.045,width,.043,.082)
    box(copper,0,y1+.004,z1-.019,width,.018,.026)
    # Pan tiles with a concave trough and a convex roll on one edge.
    # Slight shifts at the laps catch the grazing evening light.
    profile = [(-.50,.028),(-.33,.008),(-.09,.001),(.13,.006),
               (.29,.019),(.355,.046),(.43,.053),(.50,.036)]
    for i in range(count):
        x = (i+.5)*pitch-width/2
        for k in range(rows):
            a = y0+(y1-y0)*k/rows
            b = y0+(y1-y0)*(k+1)/rows
            endpoints = [(a,height(a)-(.01 if k else 0)), (b,height(b)+.008)]
            rings = [[(x+u*pitch,y,z+v) for u,v in profile]+
                     [(x+.5*pitch,y,z-.017),(x-.5*pitch,y,z-.017)] for y,z in endpoints]
            h.loft(roof[rng.randrange(5)],rings)
        # Round end tiles and inlaid bosses shelter the exposed battens.
        head = x+pitch*.387
        rod(roof[i%5],(head,y1-.008,z1+.006),(head,y1+.043,z1+.006),.05,10)
        rod(rim,(head,y1+.043,z1+.006),(head,y1+.049,z1+.006),.037,8)
        rod(roof[1],(head,y1+.049,z1+.006),(head,y1+.056,z1+.006),.023,7)
    for side in (-1,1):
        x=side*2.651
        bar(rim,(x,y0,z0+.004),(x,y1,z1+.004),.067,.067)


eaves(.013,.733,2.392,2.117,21,2)
h.finish('05  •  Smoked roof tiles and exposed rafters')
eaves(.205,.71,.377,.212,21,1)
h.finish('06  •  Tiled ledge and pierced end caps')

# Standing-seam half-round rain gutter and the elbow pipe on the right jamb.
rod(copper,(-2.672,.787,2.032),(2.67,.787,2.032),.043,10)
rod(verdigris,(-2.671,.825,2.045),(2.67,.825,2.045),.009,6)
for i in range(9):
    x=(i-4)*.62
    rod(iron,(x-.012,.787,2.032),(x+.012,.787,2.032),.047,9)
    bar(iron,(x,.596,2.071),(x,.787,2.006),.024,.017)
x=-2.553
rod(verdigris,(x,.76,1.97),(x,.76,2.064),.081,10)
rod(copper,(x,.76,1.913),(x,.76,1.991),.061,10)
h.tube(copper,[(x,.76,1.937),(x,.76,1.879),(x,.741,1.851),(x,.376,1.674),
               (x,.326,1.633),(x,.326,0)],.039,9)
for z in (.144,.79,1.54):
    rod(verdigris,(x,.326,z),(x,.326,z+.074),.046,9)
    box(iron,x,.247,z+.033,.088,.143,.029)
h.finish('07  •  Aged copper gutter and lead-off')

# Cast summer wind bell and the folded strip of printed paper below it.
x,y=-.567,.665
rod(weft,(x,y,2.089),(x,y,1.947),.004,5)
def circle(z,r):
    return [(x+r*cos(i*tau/10),y+r*sin(i*tau/10),z) for i in range(10)]
h.loft(bronze,[circle(1.828,.071),circle(1.853,.057),circle(1.912,.052),
               circle(1.939,.034),circle(1.955,.012)])
rod(gold,(x,y,1.824),(x,y,1.834),.073,10)
rod(weft,(x,y,1.83),(x,y,1.711),.003,6)
rod(gold,(x,y,1.782),(x,y,1.808),.017,7)
for i,(p,q) in enumerate(zip([(x,y,1.723),(x-.013,y+.02,1.595)],
                              [(x-.013,y+.02,1.595),(x+.025,y-.012,1.47)])):
    bar(white if i==0 else cloth,p,q,.049,.006)
h.finish('08  •  Fūrin')
