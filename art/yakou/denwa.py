"""A folded aluminium call box with an illuminated crown and a coin/card public phone.
Z up. The folding door faces -Y. All dimensions in metres.
"""
from math import sin, pi
from pathlib import Path
import runpy

h = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']('電話')
box, rod, bar, art, paint = h.box, h.rod, h.bar, h.sheet, h.paint
alu = paint('Extruded aluminium', 'a7b2b6', .25, .52, .21)
shine = paint('Cut edge', 'dee1d6', .23, .61, .38)
seal = paint('Gasket', '1d282d', .77, .05)
skirt = paint('Painted kick plate', '435359', .39, .51)
mint = paint('Baked enamel', '237366', .32, .26, .32)
edge = paint('Lintel trim', '14493f', .28, .37)
opal = paint('Opaline lens', 'fff7e7', .32, .06, 2.18)
lamp = paint('Twin tubes', 'e4fffe', .29, .06, 3.74)
red = paint('Fire red', 'd42c20', .32, .11, .84)
black = paint('Type', '11252a', .65, .07)
clear = paint('Plate glass', '7195a3', .11, .31)
clear['tint'] = clear['dye'] = 1
clear.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .135
stone = paint('Granite', '8a8b83', .75, .05)
jade = paint('Handset', '33bf70', .27, .1, .58)
pea = paint('Instrument', '6cdea1', .32, .11, .65)
paper = paint('Directories', 'ddae4d', .76, .02, .31)
cream = paint('Print stock', 'f1e2c1', .88, .02, .36)
light = paint('Anodised trim', 'c9d6c9', .3, .37, .45)
amber = paint('Coin return', 'ffb31f', .24, .14, 1.2)
box(stone,0,0,.031,1.16,1.157,.062,.048)
box(skirt,0,0,.087,1.008,1.008,.056,.035)
box(alu,0,0,.117,1.018,1.018,.027,.031)
box(seal,0,0,.135,.956,.956,.014)
for i in range(12):
    box(skirt,(i-5.5)*.072,0,.143,.055,.834,.011)
for s in (-1,1):
    for t in (-1,1):
        box(alu,s*.465,t*.465,1.127,.059,.059,2.032,.006)
        box(shine,s*.487,t*.488,1.141,.019,.019,2.01)
        box(skirt,s*.465,t*.465,.185,.067,.067,.147,.005)
    for z,d,m in ((.241,.21,skirt),(.35,.024,shine),(1,.043,alu),(2.074,.079,alu)):
        box(m,s*.463,0,z,.046,.878,d)
        if s>0:
            box(m,0,s*.463,z,.878,.046,d)
    # Tint only the plate. The white collision stripe on it is enamel.
    for a,b in ((.36,.98),(1.02,2.04)):
        box(clear,s*.465,0,(a+b)*.5,.005,.869,b-a)
        box(clear,s*.221,-.465,(a+b)*.5,.391,.005,b-a)
        if s>0:
            box(clear,0,s*.465,(a+b)*.5,.869,.005,b-a)
    box(mint,s*.471,0,1.49,.012,.88,.061)
    box(shine,s*.474,0,1.542,.012,.88,.018)
    box(mint,0,s*.471,1.49,.88,.012,.061)
h.finish('Plates, window seals, toe plates and floor')

for s in (-1,1):
    for x in (.021,.418):
        box(alu,x*s,-.47,1.102,.035,.039,1.932)
    for z,d in ((.245,.192),(.342,.03),(1,.044),(2.028,.056)):
        box(alu,.222*s,-.469,z,.391,.037,d)
for z in (.28,1.011,1.903):
    rod(skirt,(0,-.488,z-.072),(0,-.488,z+.072),.021)
for z in (.901,1.243):
    rod(shine,(-.148,-.471,z),(-.148,-.57,z),.016)
rod(mint,(-.148,-.57,.889),(-.148,-.57,1.255),.023)
box(cream,.339,-.481,1.768,.128,.012,.172)
bar(red,(.293,-.491,1.82),(.385,-.491,1.82),.009,.026)
for i in range(4):
    box(black,.333,-.493,1.773-i*.018,.062+i*.008,.004,.006)
h.finish('Bifold door, pivot pins and push plate')

box(edge,0,0,2.112,1.076,1.076,.058,.039)
box(opal,0,0,2.246,1.04,1.04,.211,.041,3)
box(shine,0,0,2.362,1.075,1.075,.038,.052,3)
h.loft(mint, [[(x,y,z) for x,y in h.rect(0,0,w,w,.052,3)]
              for w,z in ((1.13,2.38),(1.125,2.444),(.91,2.521),(.78,2.53))])
for s in (-1,1):
    rod(lamp,(-.34,.19*s,2.07),(.34,.19*s,2.07),.021)
    # Vermilion handset silhouette, viewed from any approach to the booth.
    for axis in (0,1):
        def point(x,z):
            return (x,s*.526,z) if axis else (s*.526,x,z)
        h.tube(red,[point(x,z) for x,z in [(-.112,2.224),(-.095,2.26),
            (-.048,2.288),(0,2.29),(.048,2.288),(.095,2.26),(.112,2.224)]],.017)
        for t in (-1,1):
            rod(red,point(t*.084,2.25),point(t*.098,2.202),.039)
            bar(mint,point(t*.176,2.242),point(t*.426,2.242),.012,.022)
h.finish('Lit opal header and handset emblems')

# Shelf, chained books and local map behind the machine.
box(skirt,0,.225,.923,.88,.382,.068,.029,2)
box(light,0,.215,.967,.889,.397,.024,.027)
for j in range(3):
    box(cream,-.282,.231,1.011+.056*j,.232,.259,.047,.012)
    box(paper,-.282,.229,1.037+.056*j,.24,.27,.007)
    box(paper,-.282,.098,1.011+.056*j,.239,.012,.044)
box(cream,-.05,.446,1.668,.679,.009,.466)
for j in range(5):
    a,b = (-.33+j*.127,1.54),(-.294+j*.117,1.826)
    bar(mint,(a[0],.433,a[1]),(b[0],.433,b[1]),.004,.008)
for j in range(6):
    box(light,-.05,.435,1.55+j*.053,.619,.006,.011)
h.finish('Directory shelf and route board')

# A pale shell around a sloped keypad. The handset hangs on two forks.
box(pea,.121,.24,1.197,.324,.285,.438,.036,3)
box(jade,.121,.233,1.048,.341,.305,.106,.034,2)
box(pea,.121,.182,1.168,.321,.263,.186,.036,2)
box(black,.16,.091,1.344,.18,.029,.059,.009)
box(edge,.166,.071,1.343,.124,.017,.031)
box(black,.22,.049,1.154,.069,.021,.069)
box(amber,.22,.032,1.156,.042,.022,.036)
box(light,.092,.04,1.187,.137,.017,.146)
for j in range(3):
    for i in range(4):
        box(seal,.052+j*.038,.026,1.137+.033*i,.031,.016,.025,.005)
box(black,.102,.073,1.289,.105,.012,.014)
for x in (.017,.073):
    box(light,x,.238,1.42,.041,.096,.026,.011)
    box(black,x,.238,1.435,.008,.071,.006)
for z in (1.123,1.349):
    rod(skirt,(-.026,.174,z),(-.084,.112,z),.022)
    rod(jade,(-.097,.062,z),(-.097,.138,z),.041,12)
    rod(black,(-.097,.13,z),(-.097,.142,z),.032)
h.tube(jade,[(-.097,y,z) for y,z in ((.091,1.118),(.052,1.131),(.047,1.169),
                                    (.047,1.308),(.054,1.338),(.092,1.356))],.023,10)
h.tube(seal,[(-.097+.167*t,.075-.113*sin(pi*t),1.093-.39*sin(pi*t)-.021*t)
             for t in (i/32 for i in range(33))],.006)
for i in range(4):
    box(light,.104,.061,1.265-i*.006,.059+.006*i,.006,.002)
# Edge binding around the coin tray and red emergency-call key.
box(skirt,.038,.072,1.05,.081,.012,.059)
rod(red,(.036,.053,1.05),(.036,.072,1.05),.019)
h.finish('Public phone, coin slots, card reader, keys and cord')
