"""Townhouse display window and the open timber screen above the inn parapet.
Coordinates in metres. Stand on +Y to see the street elevation, Z is height.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads/coachworks.py'))['Workshop']


def shop():
    w = Workshop('出格子')
    box, rod = w.box, w.rod
    post, rail, frame, aged, cap, lip, nail = palette(w)
    paper = w.paint('Rice paper', 'ffc484', .81, 0, 1.83)
    shade = w.paint('Reed backing', 'd98c4e', .78, 0, .96)
    plaster = w.paint('Clay wall', 'bd8d62', .92, 0, .42)
    lacquer = w.paint('Lacquer', '341f20', .21, .08)
    stoneware = w.paint('Tenmoku glaze', '34404a', .12, .25)
    leaf = w.paint('Pine needles', '456346', .65, .03)
    willow = w.paint('Autumn gold', 'ab7d34', .51, .11)
    silk = w.paint('Pendant diffuser', 'ffdf9e', .58, .01, 4.1)
    # Back of the opening, three separate planes for the shutters and
    # screen. Outside light grazes the copper drip edge above the head.
    box(plaster, 0,.016,.838,2.164,.028,1.617)
    box(aged, 0,.174,.035,2.20,.38,.07)
    box(rail, 0,.364,.072,2.19,.041,.052,.007)
    box(lip, 0,.386,.091,2.17,.011,.013)
    for i in range(10):
        box([frame,post,rail][i%3], (i-4.5)*.209,.346,.237,.205,.026,.279)
    box(rail, 0,.348,.383,2.16,.061,.052)
    for side in (-1,1):
        x = side*1.035
        box(aged, x,.168,.856,.059,.312,1.525)
        box(shade, side*1.078,.170,.892,.018,.24,1.15)
        for y in (.031,.178,.316):
            box(post,side*1.078,y,.851,.044,.034,1.565)
        for j in range(6):
            box(rail,side*1.076,.168,.364+.223*j,.046,.291,.022)
    box(aged,0,.164,1.595,2.20,.365,.088)
    box(cap,0,.192,1.661,2.22,.417,.044)
    box(lip,0,.399,1.635,2.215,.026,.041,.008)
    box(rail,0,.349,1.544,2.198,.06,.04)
    w.finish('01 • Copper hood, weatherboards and glazed returns')

    # Two matching sliding screens flank a low display ledge. Recess the
    # paper from the kumiko strips and leave a narrow slot for the pull.
    for side in (-1,1):
        x=.73*side
        box(paper,x,.274,.886,.611,.012,1.024)
        for j in range(5):
            u=x+(j-2)*.123
            box(frame if j%2 else rail,u,.312,.89,.018,.035,1.027)
        for j in range(1,6):
            box(post,x,.302,.39+j*.164,.631,.028,.017)
        for u in (.408,1.054):
            box(post,u*side,.327,.967,.066,.085,1.15,.009)
            box(rail,(u-.015)*side,.371,.967,.012,.007,1.114)
        box(aged,.408*side,.371,.783,.036,.012,.117,.004)
        box(lip,.408*side,.379,.778,.019,.004,.071)
    # Fanlight of alternating half diamonds. The tenons sit on the
    # lintel rather than cutting through the moving frames.
    box(rail,0,.33,1.37,2.154,.071,.046)
    box(shade,0,.234,1.457,2.137,.014,.155)
    for j in range(12):
        x=(j-5.5)*.17
        for s in (-1,1):
            w.bar(frame,(x-s*.084,.319,1.388),(x+s*.084,.319,1.527),.016,.018)
    w.finish('02 • Sliding lattices, pulls and diamond fanlight')

    # A turned vase and two asymmetric sprays in an open alcove.
    def lathe(m, x, y, z, profile, n=10):
        w.loft(m,[[(x+r*cos(i*tau/n),y+r*sin(i*tau/n),z+h) for i in range(n)] for h,r in profile])
    box(lacquer,0,.20,.55,.79,.343,.052,.01)
    box(rail,0,.357,.467,.775,.033,.112)
    box(aged,0,.035,.971,.754,.017,.716)
    box(plaster,0,.050,.979,.703,.012,.651)
    lathe(stoneware,.114,.211,.575,[(0,.063),(.02,.065),(.057,.102),(.145,.109),(.184,.06),(.221,.042),(.226,.048),(.237,.048)])
    lathe(lip,.114,.211,.575,[(.223,.049),(.233,.049)])
    rng = Random(231)
    for j,points in enumerate([
        [(.111,.21,.803),(.127,.21,.886),(.244,.18,1.056),(.255,.18,1.212)],
        [(.102,.21,.805),(.094,.21,.857),(-.108,.203,.998),(-.295,.169,1.077)],
        [(.115,.21,.805),(.135,.21,.854),(.27,.224,.887),(.35,.232,.946)]
    ]):
        w.tube(rail,points,.008,5)
        for k in range(8):
            a,b=points[1+k//4:3+k//4]
            u=(k%4+.6)/4
            x,y,z=(m+(n-m)*u for m,n in zip(a,b))
            r = (-1)**k*rng.uniform(.05,.096)
            t = rng.uniform(.049,.092)
            pts=[(x,y,z),(x+.31*r,y-.014,z+t*.67),(x+r,y+.001,z+t),(x+r*.66,y+.015,z+t*.2)]
            for side in (1,-1):
                w.sheet(willow if (j+k)%5==0 else leaf,pts,(0,side,0))
    rod(aged,(-.146,.18,1.194),(-.146,.18,1.367),.006,6)
    lathe(silk,-.146,.18,1.1,[(0,.129),(.036,.122),(.125,.066)],12)
    for z,r in ((1.105,.13),(1.217,.074)):
        lathe(lacquer,-.146,.18,z,[(0,r),(.012,r)])
    w.finish('03 • Alcove, tenmoku vase, willow and pendant')


def palette(w):
    # Negative roughness in the baked file tags just the rubbed timber.
    # Metal and paper retain their independent finishes when the inn changes.
    colour = w.paint('Oiled post', 'aa8c70', .45, .01)
    colour['dye'] = True
    return (colour, w.paint('Cypress', '985334', .46, .02),
            w.paint('Chestnut', '603629', .56, .01), w.paint('Heartwood', '352325', .61, .01),
            w.paint('Patinated bronze', '4e5a53', .46, .63),
            w.paint('Worn copper', 'bd8250', .32, .64),
            w.paint('Stud', 'e7bf71', .29, .72))


def gallery():
    """A through-carved open lintel. Keep the sightline into the rooms clear."""
    w=Workshop('欄間')
    box=w.box
    post,rail,frame,aged,cap,lip,nail=palette(w)
    # A scarf joint above each rail cap. A pair of half posts on adjoining
    # bays makes a single column with a fine seam on the street face.
    for side in (-1,1):
        x=side*1.257
        box(post,x,0,.617,.084,.107,1.232,.009)
        box(rail,x-.024*side,.053,.578,.014,.008,1.112)
        for z in (.043,.905):
            box(cap,x,.002,z,.086,.129,.083)
            box(lip,x,.069,z-.022,.082,.014,.011)
            w.rod(nail,(x,.064,z+.011),(x,.081,z+.011),.013,6)
        box(aged,side*1.212,.009,.962,.17,.16,.055)
        box(rail,side*1.171,0,1.003,.25,.19,.044)
        # Stepped shoulders and a concave lower edge on each elbow.
        path=[(0,.61),(.069,.65),(.08,.718),(.139,.792),(.211,.841),(.336,.872),(.377,.923),(.377,.983),(0,.983)]
        if side==1: path.reverse()
        w.loft(frame,[[(side*(1.214-u),v,z) for u,z in path] for v in (.06,-.048)])
        w.rod(lip,(side*1.093,.059,.866),(side*1.093,.075,.866),.023,8)
    box(frame,0,0,.958,2.458,.092,.069)
    box(rail,0,.025,.918,2.197,.061,.022)
    box(aged,0,0,1.233,2.487,.153,.091)
    box(lip,0,.081,1.194,2.431,.019,.012)
    w.finish('01 • Tenons, carved shoulders and copper shoes')

    # Open rhombi across the transom. Square, not textured, members
    # produce a changing silhouette as the car moves past a lit room.
    for j in range(10):
        x=(j-4.5)*.239
        for s in (-1,1):
            w.bar(post, (x-s*.118,.012*s,.987), (x+s*.118,.012*s,1.197), .026, .021)
        if j in (2,7):
            w.rod(cap,(x,.011,1.092),(x,.037,1.092),.056,10)
            w.rod(nail,(x,.037,1.092),(x,.046,1.092),.034,8)
    w.finish('02 • Open diamond ranma and brass studs')
