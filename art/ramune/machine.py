"""Two illuminated sample shelves, mechanical selections and a recessed delivery door.
The front faces Blender +Y (game -Z), leaving the back against the wall at Y=.02.
"""
from math import cos, sin, tau
from pathlib import Path
import runpy

w = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads/coachworks.py'))['Workshop']('清涼飲料')
box, rod, bar, paint = w.box, w.rod, w.bar, w.paint
case = paint('Baked paint', 'f6f5f0', .29, .19)
case['dye'] = 1
case.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.56,.028,.018,1)
alu = paint('Brush finish', '8c9094', .26, .52)
polish = paint('Polished lip', 'd4d8d7', .24, .53, .21)
slate = paint('Vent vanes', '464449', .41, .12)
well = paint('Recess', '11131b', .6, .05)
seal = paint('Door gasket', '1e1c20', .56, .04)
ink = paint('Printed blue', '182958', .37, .11)
white = paint('White stripe', 'f5ebd7', .31, .26, .36)
milk = paint('Display diffuser', 'fff4de', .51, .02, 1.66)
blue = paint('Cooling light', '7fd1ed', .2, .15, 1.96)
lamp = paint('Tube', 'fff9e3', .31, .19, 3.24)
paper = paint('Price ticket', 'efdaab', .66, .03, .6)
peel = paint('Orange peel', 'ec7527', .45, .15, .66)
ruby = paint('Strawberry soda', 'd61a18', .32, .12, .51)
jade = paint('Bottle green', '22916e', .2, .26, .63)
navy = paint('Coffee', '492526', .3, .11, .32)
cobalt = paint('Lemon squash', '1d5299', .33, .27, .57)
ice = paint('Glass edge', 'abcfc6', .16, .32, .56)
scarlet = paint('Sold out', 'fb3416', .39, .04, 1.73)
concrete = paint('Cast stone', '827c6f', .93, .03)

# The rear steel box, gasket and front door have different radii. Leave a
# real opening at the sample shelves to see the glassware from either side.
for x in (-.347,.347):
    box(concrete,x,.398,.034,.176,.745,.068,.014)
    for y in (.127,.663):
        rod(slate,(x,y,.066),(x,y,.135),.039)
        rod(alu,(x,y,.071),(x,y,.088),.059,6)
box(slate,0,.397,.147,.927,.652,.071,.016)
box(case,0,.308,.976,.983,.568,1.619,.026,3)
box(seal,0,.595,.975,.97,.025,1.609,.009)
box(case,0,.681,.541,.992,.149,.746,.024,2)
for s in (-1,1):
    x=s*.468
    box(case,x,.68,1.338,.055,.151,.882,.013,2)
    box(alu,x-s*.029,.675,1.291,.012,.129,.75)
    box(polish,x-s*.035,.748,1.291,.01,.016,.75)
    for z in (.329,.908,1.623):
        box(alu,s*.493,.597,z,.012,.058,.108)
        rod(slate,(s*.488,.601,z-.058),(s*.488,.601,z+.058),.011)
    for z,h,m in ((.758,.022,white),(.789,.012,white),(.978,.034,white)):
        box(m,s*.492,.297,z,.006,.529,h)
box(case,0,.683,1.727,.989,.15,.132,.018)
box(seal,0,.399,1.794,.988,.734,.018,.014)
box(case,0,.404,1.82,1.004,.756,.039,.024,2)
box(polish,0,.777,1.817,.952,.009,.008)
w.finish('Steel cabinet, hinges, runners and sill')

# Turned profiles share rings across changes in label colour. Half of the
# sample bottles have pinched necks and crown caps, the rest are squat tins.
def sample(x, z, colour, bottle, alt):
    if bottle:
        profile = [(0,.027,jade),(.012,.032,jade),(.029,.031,jade),(.046,.032,ice),
                   (.049,.033,white),(.108,.033,colour),(.115,.031,white),
                   (.147,.031,jade),(.156,.022,ice),(.18,.012,jade),(.195,.012,ice),
                   (.196,.017,polish),(.209,.017,ruby if alt else white)]
    else:
        profile = [(0,.028,alu),(.004,.031,polish),(.011,.034,alu),(.023,.034,colour),
                   (.03,.034,white),(.105,.034,colour),(.119,.034,white if alt else peel),
                   (.129,.034,colour),(.133,.031,alu),(.139,.032,polish)]
    prev = None
    for dz,r,m in profile:
        ring = w.ring((x+r*cos(a),.68+r*sin(a),z+dz) for a in (i*tau/8 for i in range(8)))
        if prev:
            w.bridge(m,prev,ring)
        prev=ring
    w.face(polish,prev)
    # Thin paper label on the forward face, with an offset citrus medallion.
    for s in (-1,1):
        bar(white,(x+.019*s,.711,z+.069-.009*s),(x,.716,z+.069),.003,.013)
    rod(peel if alt else ice,(x,.715,z+.071),(x,.719,z+.071),.012,6)


for i, colours in enumerate(((cobalt,cobalt,jade,jade,jade,ruby,ruby,peel),
                              (navy,navy,ruby,ruby,peel,peel,jade,cobalt))):
    base = .997+i*.361
    box(milk,0,.612,base+.113,.875,.011,.27)
    box(alu,0,.676,base+.266,.874,.15,.026)
    rod(lamp,(-.411,.726,base+.238),(.411,.726,base+.238),.014)
    box(polish,0,.683,base-.013,.871,.14,.026)
    box(ink,0,.681,base-.045,.876,.151,.06)
    box(blue,0,.757,base-.072,.876,.006,.008)
    for j,m in enumerate(colours):
        x=(3.5-j)*.105
        sample(x,base,m,i==1 and j<6,j%3==0)
        box(paper,x,.747,base+.012,.067,.009,.021)
        box(ink,x,.753,base+.012,.036,.004,.009)
        rod(seal,(x,.752,base-.042),(x,.766,base-.042),.025,10)
        rod(polish,(x,.766,base-.042),(x,.776,base-.042),.019,10)
        rod(blue if (j+5*i)!=6 else scarlet,(x,.776,base-.042),(x,.781,base-.042),.012,8)
    w.finish('Crown caps and upper selectors' if i else 'Canned coffee and soft drinks')

# Coin slide, return lever and lock barrel on a stainless plate.
box(seal,-.301,.755,.7,.288,.023,.398,.011)
box(alu,-.301,.768,.699,.27,.015,.382,.006)
box(well,-.254,.779,.83,.133,.018,.065)
for i in range(3):
    x=-.286+i*.031
    box(scarlet,x,.79,.832,.017,.009,.029)
    if i<2:
        box(well,x,.795,.832,.007,.004,.016)
rod(polish,(-.382,.778,.806),(-.382,.79,.806),.041,12)
box(well,-.382,.792,.806,.008,.005,.056)
rod(seal,(-.377,.777,.699),(-.377,.796,.699),.029)
bar(peel,(-.377,.793,.699),(-.235,.793,.719),.021,.028)
box(ink,-.29,.776,.591,.192,.015,.099)
box(polish,-.29,.785,.609,.156,.021,.023)
box(well,-.29,.789,.566,.126,.023,.041)
for z in (.532,.876):
    for x in (-.42,-.182):
        rod(polish,(x,.776,z),(x,.781,z),.007,6)
rod(alu,(-.464,.752,.81),(-.464,.768,.81),.018)
box(well,-.464,.77,.81,.004,.004,.019)
w.finish('Coin slot and return lever')

box(well,.151,.758,.444,.56,.012,.204)
box(slate,.15,.767,.472,.533,.013,.117)
box(alu,.15,.775,.532,.547,.026,.021)
box(ink,.15,.774,.499,.25,.008,.028)
for i in range(5):
    box(white,.061+i*.044,.78,.5,.021,.003,.011)
box(polish,.15,.779,.342,.577,.03,.016)
box(well,-.312,.758,.392,.225,.012,.115)
for i in range(6):
    box(slate,-.312,.769,.35+i*.017,.208,.016,.006)
box(seal,0,.755,.226,.946,.015,.09)
for i in range(4):
    box(slate,0,.766,.196+i*.019,.914,.016,.009)
w.finish('Retrieval flap, gutter and louvres')

# The door reads in decreasing local X so the characters read correctly from the street.
box(milk,0,.759,1.72,.83,.018,.101)
box(white,.152,.759,.745,.535,.012,.269)
box(ink,.152,.767,.745,.513,.011,.245)
letters=(
    [[(-3,4),(3,4)],[(-4,1.5),(4,1.5),(3,-1),(1,-3),(-2,-4)]],
    [[(-.5,4),(-4,-3),(3,-2)],[(1,1),(4,-4)]],
    [[(-.6,5),(.7,3.7)],[(-4,2.5),(4,2.5),(1,-.6),(-4,-3)],[(0,0),(0,-5)],[(1,-.6),(4,-3)]])
for i,paths in enumerate(letters):
    for path in paths:
        for (a,b),(c,d) in zip(path,path[1:]):
            def point(x,z):
                return (.152+(1-i)*.15-x*.013,.778,.745+z*.016)
            bar(white,point(a,b),point(c,d),.007,.022)
for s in (-1,1):
    for z in (1.698,1.719,1.74):
        box(ruby,s*.274,.77,z,.218,.006,.011)
    for j in range(3):
        rod(cobalt,(s*(.041+j*.032),.769,1.718),(s*(.041+j*.032),.774,1.718),.022-j*.004,10)
w.finish('Ramune enamel lettering and ribbon')
