"""重ね • Lake visitors. Run in an empty Blender scene. All dimensions in mm.
Share the commuters' editable pattern pieces, fabric encoding and cavity bake.
"""
from pathlib import Path
from math import sin, cos, asin, exp, tau, pi, sqrt
from mathutils import Vector
import bpy, runpy

HERE = Path(__file__).resolve().parent
STUDIO = HERE.parent/'komichi'
tools = runpy.run_path(str(STUDIO/'tailor.py'))
bake = runpy.run_path(str(STUDIO/'build.py'))
Cut, P, section = tools['Cut'], tools['point'], tools['section']
X,H,F = tools['X'], tools['H'], tools['F']

# The white base carries the cavity bake. In game it is multiplied by
# each visitor's own colour, or the dye lot of their printed cotton.
def piece(group, key, kind, arm=0):
    cut = Cut(group, key, kind, arm)
    layer = 25 if 'yukata' in key else 8 if kind.startswith('Sleeve') else 2 if 'sailor' in key else 0
    main = cut.cloth('Ground', 0xffffff, .87, layer, -1 if layer == 8 and 'sailor' in key else 0)
    return cut,main

# A sewn-in zip behaves more like a flexible strip than folded denim.
# Fit one smooth line through the waist, ribs and collar, then let
# the fabric take over at either edge of the tape.
ZIP = ((772,132),(810,136),(855,147),(962,132),(1058,123),(1125,130),
       (1186,141),(1224,145),(1274,136),(1350,97),(1424,65))


def zip_depth(y):
    for i,((a,p),(b,q)) in enumerate(zip(ZIP,ZIP[1:])):
        if y<=b:
            h,z=ZIP[max(0,i-1)]
            k,w=ZIP[min(len(ZIP)-1,i+2)]
            t=(y-a)/(b-a)
            left=(q-z)/(b-h)
            right=(w-p)/(k-a)
            return (p+(q-p)*t*t*(3-2*t)
                    +t*(1-t)*(b-a)*((1-t)*left-t*right))
    return ZIP[-1][1]


def drape(a, y, w, d, z, robe, blouson=False):
    # Long folds hang from the sash. Above the waist, two sets of
    # diagonals run from the armpit to the tucked cloth below the ribs.
    u = sin(a)
    v = cos(a)
    yoke = exp(-((y-1254)/117)**2)
    t = (y-1210)*.055 - abs(u)*6 + v
    r = yoke*(4.7*sin(t)+2.9*cos(1.72*t+.8))*abs(u)**.55
    r += yoke*2.6*sin(16*a+.024*y)*abs(u*v)
    r += (3.9*sin(11*a+.005*y)+2*sin(17*a-.002*y))*exp(-((y-1084)/124)**2)
    if robe:
        r += min(1,max(0,(940-y)/220))*(6*sin(11*a+.002*y)+4*sin(7*a-.002*y))
    r += 2.1*sin(7*a+.013*y)
    # Pull the bias towards each armscye. One side takes slightly more
    # strain than its neighbour, particularly above the obi.
    t = (y-1172-133*abs(u)+8*u)/22
    r += 11*t*exp(-t*t)*abs(u*v)
    t = (y-1250-81*abs(u)+12*u)/19
    r += 15*t*exp(-t*t)*abs(u*v)
    if robe:
        # Diagonal drag under the folded lapel. Pull the crossing
        # towards the sash, then release excess cloth at either arm.
        shift=y-1201-117*u+20*u*u
        t=shift/24
        lower=(y-1178-69*abs(u)-24*u)/18
        lift=max(0,v)*exp(-((y-1235)/125)**2)
        r+=lift*(23*t*exp(-t*t)+17*lower*exp(-lower*lower))
        r+=exp(-((y-1168)/43)**2)*(3*sin(15*a-.019*y)+2*cos(10*a+.02*y))
        # The obi holds the top of each hanging pleat. Open gradually
        # into a long, weighted drape below it.
        slack=max(0,min(1,(915-y)/216))
        crease=(abs(w*u)-89-.023*(900-y)+15*u)/24
        r+=slack*18*crease*exp(-crease*crease)
    # Fill the upper back over each shoulder blade, allowing the cloth
    # below it to drop. Leave gentle tension above each armhole.
    t=(y-1283-82*abs(u)+9*u)/22
    r+=11*t*exp(-t*t)*abs(u)
    r+=10*exp(-((y-1307)/84)**2)*max(0,-v)*sin(2*a)**2
    # Release the blouse over the waistband and flatten the material
    # approaching the side seam. Creases deepen just inside the arm.
    pull=(y-1086-121*abs(u)+19*u)/19
    r+=(15*pull*exp(-pull*pull)+2.7*sin(16*a-y*.014)*exp(-((y-1094)/96)**2))*abs(sin(2*a))
    if not robe:
        # Slack between the stiff centre opening and the side seam.
        # Pinch it into the hip welt and draw the blouse up and away
        # from the high waistband, leaving the tucked edge untouched.
        low=(y-874-61*abs(u)-16*u)/25
        high=(y-1036-65*abs(u)+13*u)/17
        r+=(22*low*exp(-low*low)-20*high*exp(-high*high))*sin(2*a)**2
        if blouson:
            # At the zip the tape resists stretch. Pull a long crease
            # from under each pocket and gather below the slanted welt.
            pull=(y-1018-103*abs(u)+33*u)/27
            press=(y-987+64*abs(u)-17*u)/21
            r+=(22*pull*exp(-pull*pull)-17*press*exp(-press*press))*abs(sin(2*a))
            r+=exp(-((y-862)/59)**2)*(5.4*sin(11*a+y*.017)+3.4*sin(17*a-y*.011))
            # Two compressed folds buckle under the rigid pocket flaps.
            # A lighter ripple rises up each side of the zipper tape.
            t=(y-997-160*abs(u)+31*u)/23
            b=(y-928-76*abs(u)+21*u)/21
            r+=(22*t*exp(-t*t)-17*b*exp(-b*b))*sin(2*a)**2
            x=abs(w*u)-31+7*sin(.025*y)
            r+=max(0,v)*exp(-((y-1100)/222)**2)*(5.5*exp(-(x/12)**2)-4*exp(-((x-13)/17)**2))
            r*=max(.13,min(1,(y-806)/27))
        else:
            # Fold the gathered poplin inward at the skirt, leaving
            # more loose cloth under the pocket than under the tie.
            draw=(y-1040-35*abs(u)+12*u)/16
            r+=20*draw*exp(-draw*draw)*abs(sin(2*a))*max(0,min(1,(y-1021)/14))
            # The wide blouse releases in fans from the skirt. Spread
            # the ironed pleats as they approach the armholes, then
            # ease them out before the rigid upper collar.
            fall=exp(-((y-1078)/62)**2)*max(0,min(1,(y-1024)/23))
            for origin,slope in ((-77,-.44),(-34,-.21),(41,.23),(91,.38)):
                t=(w*u-origin-slope*(y-1048))/18
                r+=fall*13*t*exp(-t*t)
            # The pocket takes the pull on the left. Across from it
            # a longer fold lifts towards the corner of the sailor bib.
            slack=max(0,v)*max(0,min(1,(y-1073)/37))
            t=(y-1151-118*u-62*u*u)/24
            r+=slack*15*t*exp(-t*t)*max(0,sin(2*a))
            # Turn the surplus poplin down onto the waistband in two
            # broad rolls, with a shallow return under each lower edge.
            slack=sin(2*a)**2*max(0,min(1,(y-1022)/14))
            t=(y-1064+21*u-33*u*u)/16
            r+=slack*(9*exp(-t*t)-6*exp(-((t+1.1)/.68)**2))
            t=(y-1114-92*abs(u)-16*u)/23
            r+=slack*14*t*exp(-t*t)
    r *= min(1,max(.08,(1390-y)/60))
    if blouson and v>0 and abs(w*u)<84:
        # Keep only the narrow central stand flat. The rolled outer
        # ply and the stitched darts rest on a little extra fullness.
        edge=exp(-((abs(w*u)-45)/14)**2)
        r=r*(1-.64*edge)+1.7*edge
        tape=exp(-(w*u/30)**2)
        r+=(zip_depth(y)-z-d-r)*tape
    return P((w+r)*u,y,z+(d+r)*v)

def body(group,key):
    robe, sailor = 'yukata' in key, 'sailor' in key
    cut,cloth = piece(group,key,'Bodice',3 if robe else 0)
    profile = ([(116,188,173,0),(122,190,175,0),(205,190,176,0),
              (370,199,176,0),(610,203,168,0),(805,193,154,0),(910,183,142,0),
              (972,182,144,0),(994,178,136,0)] if robe else
              # The pleated skirt moves independently. Tuck the inner
              # edge below its waistband, then ease a little length out
              # over it so the white lining never breaks the blue skirt.
              [(980,139,108,1),(998,141,110,1),(1016,148,117,1),
               (1025,152,122,1),(1031,163,128,1),(1039,171,134,1),
               (1052,169,130,1),(1068,160,122,1)] if sailor else
              [(772,177,131,0),(776,181,133,0),(781,182,134,0),(809,182,135,0),
               (815,181,134,0),(821,186,138,0),(829,199,145,0),(849,204,148,0),
               (891,195,144,0),(962,177,134,0),(1037,166,123,0)])
    profile += [(1082,161 if sailor or robe else 174,121,1),(1112,164,125,2),
                (1146,168,128,4),(1156,172,134,5),(1177,170,132,7),
                (1204,171,137,7),(1237,174,138,7),(1276,176,134,2),
                (1306,178,125,-3),(1328,181,115,-7),(1353,179,103,-9),
                (1367,176,96,-8),(1381,167,88,-7),(1392,149,83,-5),
                (1402,129,78,-4),(1412,104,71,0),(1419,85,66,1),
                (1423,70,62,4),(1424,60,59,6)]
    # Sample the diagonal ridges more densely at the shoulder. Keep the
    # skirt economical where the folds run almost parallel to the warp.
    mids=[]
    for row,nextrow in zip(profile,profile[1:]):
        gap=nextrow[0]-row[0]
        if gap>=14 and (nextrow[0]>1082 or not robe):
            steps=max(2,1+int(gap/(11 if 820<row[0]<1180 and not robe else 15)))
            mids.extend(row[0]+gap*j/steps for j in range(1,steps))
    if robe:
        mids.extend(range(162,950,58))
    profile=sorted(profile+[(mid,*section(profile,mid)) for mid in mids])
    def vertex(a,y,w,d,z):
        p = drape(a,y,w,d,z,robe,not robe and not sailor)
        if sailor and y<1082:
            ease=exp(-((y-1037)/25)**2)
            p.y+=ease*(2.5*sin(a*6)+3*sin(3*a+.8))
            p.z+=ease*3.5*cos(13*a-.022*y)*cos(a)
        uv = (.169*asin(sin(a)),y*.001,cos(a)) if robe else (
            .5+.5*sin(a),(1423-y)/(1423-profile[0][0]),cos(a))
        return p,uv
    # Follow the bias across each dart. A long diagonal in a wide
    # quad would cut straight through the fold of the white blouse.
    n=76 if sailor else 56 if robe else 68
    cut.sweep(cloth,[[vertex(tau*j/n,*row) for j in range(n)] for row in profile],True)
    def front(x,y,lift=0):
        # Above the clavicle the facing stands free of the narrowing
        # shoulder. Project the roll back gently towards the neck.
        h=min(y,1407)
        w,d,z = section(profile,h)
        a = asin(max(-1,min(1,x/w)))
        p=drape(a,h,w,d,z,robe,not robe and not sailor)
        if abs(x)<.91*w:
            # The displacement also moves the seam sideways. Reproject
            # to keep topstitching on the crest of the same fold.
            a+=(x-p.x)/(w*cos(a))
            p=drape(a,h,w,d,z,robe,not robe and not sailor)
        return P(x,y,p.z+lift-.38*(y-h))
    lining = cut.cloth('Facing',0xece4d3,.82)
    trim = cut.cloth('Piping',0xf5e6cc,.72)
    ink = cut.cloth('Indigo',0x242b42,.84)
    leather = cut.cloth('Tape',0x302829,.71)
    brass = cut.cloth('Brass',0xae8856,.38)
    if robe:
        # The overlap runs down the wearer's right leg. Return the
        # folded edge inside the print, progressively letting one
        # corner go slack below the knee. Retain the same walking joint
        # as the skirt and measure print coordinates across the turn.
        prev=None
        for h,w,d,z in profile:
            if h>972: break
            x=-121+53*max(0,(700-h)/584)+4*cos(h*.012)
            row=[]
            for off,lift in [(-7,-2),(-9,4),(-8,7),(-2,9),(8,8),
                             (25,5),(43,5.1),(66,2),(85,-2)]:
                a=asin((x+off)/w)
                p=drape(a,h,w,d,z,robe)
                # Turn the last few centimetres back into the fold.
                # The men's narrow obi and women's long one sit at
                # different heights above this part of the skirt.
                p.z+=lift-14*max(0,min(1,(h-877)/50))
                p.y+=7*abs(off-85)/94*max(0,(430-h)/314)
                row.append(cut.v(p,(.169*a,h*.001,cos(a))))
            if prev: cut.join(cloth,prev,row,False)
            prev=row
        # Leave a small space behind the nape under the folded cotton.
        rings=[]
        for y,w,d in [(1390,111,97),(1399,110,95),(1410,104,91),(1419,95,85),
                      (1427,90,83),(1435,84,80),(1440,81,78),(1442,79,75),
                      (1444,76,72),(1442,71,67),(1413,65,61)]:
            rings.append([P(w*sin(a),y-58*max(0,cos(a))**3+3*sin(a),5+d*cos(a))
                          for a in (tau*j/48 for j in range(48))])
        cut.sweep(lining,rings,cap=False)
    else:
        # Ribbed undershirt. The neck is centred forward of the body.
        # Roll the binding into it at the throat and over both clavicles.
        band = ink if sailor else cut.cloth('Rib',0xeee5d5,.91)
        rings=[]
        for y,w,d,z in [(1397,107,85,-1),(1409,103,80,1),(1418,92,74,4),
                        (1423,82,70,6),(1428,74,66,8),(1429,72,64,8),
                        (1432,72,64,8),(1440,65,59,10),(1442,63,58,10),
                        (1442,59,55,10),(1439,55,52,10),(1432,51,48,10)]:
            row=[]
            for j in range(48):
                a=tau*j/48
                u,v=sin(a),cos(a)
                f=max(0,v)**2
                h=y-14*f+3*u-1.4*sin(3*a)
                row.append(P(w*u,h,z+d*v+5*f))
            rings.append(row)
        cut.sweep(band,rings,cap=False)
        if sailor:
            cut.tube(band,rings[5]+[rings[5][0]],1.25)
    if robe:
        # Underlap disappears under the left-over-right lapel. Leave a
        # narrow white inner collar and a rolled dark edge above the obi.
        throat = cut.cloth('Throat',0xb07d69,.79,19)
        # Carry the skin over the upper edge of the cloth and turn it
        # into the neck. Follow the angle and texture of the existing
        # neck rings, with the last section buried just inside the jaw.
        prev=None
        for y,w,blend in [(1319,4,0),(1343,18,0),(1365,33,0),(1385,44,0),
                          (1403,51,0),(1419,55,0),(1426,55,.18),(1434,54,.56),
                          (1443,53,.89),(1451,51,1)]:
            row=[]
            for k in range(-8,9):
                a=1.38*k/8
                x=w*sin(a)
                h=y+5*blend*abs(sin(a))
                z=front(x,h,8).z
                target=11+51*cos(a)
                p=P(x,h,z+blend*(target-z))
                row.append(cut.v(p,(.5+.5*sin(a),(1515-h)/135,cos(a))))
            if prev: cut.join(throat,prev,row,False)
            prev=row
        edge = cut.cloth('Persimmon',0x823c35,.87)
        for side in (-1,1):
            route = [(1124,-134),(1141,-122),(1167,-105),(1199,-82),(1238,-51),(1273,-24),
                     (1307,3),(1331,23),(1352,40),(1373,52),(1390,61),(1406,68),
                     (1418,72),(1430,74),(1439,77)]
            if side<0: route=[(1295,-8)]+route[6:]
            route=sorted(route+[((a+c)*.5,(b+d)*.5) for (a,b),(c,d) in zip(route,route[1:])])
            rows = []
            for y,x in route:
                row = []
                for off,z in [(-21,0),(-18,4),(-12,6),(-8,5),(0,8),(9,6),(19,4),(22,0)]:
                    if side<0 and y==1295: off*=.24
                    xx = side*(x+off)
                    h = y-off*max(0,min(.62,(1388-y)/170))
                    p = front(xx,h,7+z+(5 if side>0 else 0)+1.7*sin(.043*y+off*.06))
                    # The collar is drawn into the sash before the
                    # tails meet, leaving no bright tip over the obi.
                    tuck=max(0,min(1,(1177-h)/29))
                    sash=144*sqrt(max(0,1-(p.x/180)**2))
                    p.z += (sash-3-p.z)*tuck*tuck*(3-2*tuck)-max(0,1148-h)
                    p.x*=1-.15*max(0,min(1,(1157-h)/21))
                    row.append(p)
                rows.append(row)
            cut.panel(lining,rows,thickness=5)
            cut.tube(edge,[r[3]+F*1.8 for r in rows],1.9,6)
            cut.tube(trim,[r[1]+F for r in rows],1.4)
    elif sailor:
        # Square sailor yoke and paired ivory braids rolled over both
        # shoulders. Reverse facing is visible beneath the bob.
        necktie = cut.cloth('Satin',0xa72d3c,.54)
        reverse = cut.cloth('Folded silk',0x672337,.68)
        # The modesty panel disappears under the braid and knot.
        bib=[]
        for h,w in [(1256,10),(1283,26),(1312,41),(1348,61),(1377,72),
                    (1391,76),(1404,76),(1411,71)]:
            bib.append([front(w*i/9,h,6+1.6*sin(i*.8+h*.035)) for i in range(-9,10)])
        cut.panel(ink,bib,thickness=2)
        cut.tube(trim,[p+1.6*F for p in bib[-4]],1.35)
        # Small breast pocket. The bag is cut on the same grain as
        # the blouse, with a folded mouth and reinforced lower corners.
        pocket=[]
        for y,w,rise,lift in [(1170,26,2,2),(1174,32,3,3),(1182,36,3,3),
                              (1196,36,2,3),(1211,36,1,4),(1230,36,0,4),
                              (1234,36,0,5),(1238,36,0,6),(1242,36,0,6),
                              (1243,36,0,3),(1238,36,0,1)]:
            row=[]
            for i in range(-7,8):
                u=i/7
                x=-95+.92*w*u
                h=y+13+rise*u*u-3*u
                # Sew to the actual grain line. The bag follows the
                # gather beneath it even where the cloth doubles back.
                a=asin(x/174)
                p=drape(a,h,*section(profile,h),False)
                row.append(p+P(sin(a),0,cos(a))*(lift+.8*(1-u*u)))
            pocket.append(row)
        cotton=cut.cloth('Pocket bag',0xffffff,.88,8,-1)
        first=len(cut.verts)
        cut.panel(cotton,pocket,thickness=2)
        for j in range(first,len(cut.verts)):
            x,_,h=cut.verts[j]
            cut.patterns[j]=(.5+x*2.8,(1.423-h)/.443,1.)
        cut.tube(trim,[p+F*.48 for p in pocket[6]],.7)
        for j in (1,-2):
            cut.tube(trim,[r[j]+F*.45 for r in pocket[:7]],.63)
        for side in (-1,1):
            rows = []
            for y,l,r in [(1253,5,20),(1263,6,30),(1273,7,43),(1290,13,62),
                          (1308,21,80),(1325,27,99),(1343,35,116),
                          (1352,39,125),(1361,43,134),(1376,49,144)]:
                row=[]
                for i in range(13):
                    u=i/12
                    x=side*(l+(r-l)*u)
                    ease=max(0,(y-1328)/48)*17*u*u
                    row.append(front(x,y,14+5*sin(u*4)+2*cos(u*7+y*.04)+ease))
                rows.append(row)
            # Turn the outer stripe over the moving sleeve head, leaving
            # enough ease for the cloth to clear it throughout the swing.
            for inner,outer in [
                    ((57,1396,88),(151,1379,62)), ((64,1413,78),(156,1383,48)),
                    ((72,1428,55),(159,1387,26)), ((78,1435,23),(161,1389,0)),
                    ((79,1436,-8),(162,1388,-26)), ((77,1431,-42),(161,1386,-51)),
                    ((69,1419,-69),(160,1381,-69)), ((58,1400,-93),(158,1372,-85)),
                    ((53,1382,-107),(154,1363,-98))]:
                row=[]
                for i in range(13):
                    u=i/12
                    x,h,z=P(*inner).lerp(P(*outer),u)
                    # The facing wraps down against the cap. Its woven
                    # outer edge follows the shoulder around the back.
                    ease=(6+1.5*cos(z*.05))*sin(pi*u)
                    # Tension at the neck relaxes over the sleeve. The
                    # outer braid folds down onto the back as one piece.
                    fall=u*u*(2.5+1.4*sin(z*.044+side*.5))
                    row.append(P(side*x,h+ease-fall,z+2*sin(u*5.4)))
                rows.append(row)
            # Carry the folded edge around the shoulder. A fixed
            # extrusion in front would turn inside-out behind the neck.
            normals=[]
            for j,row in enumerate(rows):
                tangent=rows[min(j+1,len(rows)-1)][-1]-rows[max(j-1,0)][-1]
                normals.append((row[-1]-row[-2]).cross(tangent).normalized()*side)
            for row,n in zip(rows,normals):
                out=(row[-1]-row[-2]).normalized()
                end=row[-1]
                row.extend(end+out*x-n*drop for x,drop in ((2,1),(2,4),(-1,7),(-8,9)))
            cut.panel(ink,rows,thickness=0)
            for i in (9,11):
                cord=[]
                for j,row in enumerate(rows):
                    tangent=rows[min(j+1,len(rows)-1)][i]-rows[max(j-1,0)][i]
                    normal=(row[12]-row[0]).cross(tangent).normalized()*side
                    cord.append(row[i]+1.6*normal)
                cut.tube(trim,cord,1.9)
            # Two hollow returns at the knot. The upper ply rolls
            # back under the collar without covering the white braid.
            knot=[]
            for reach,hh,height,depth in ((8,1258,8,6),(17,1261,11,9),
                                           (28,1269,15,11),(39,1274,17,12),
                                           (44,1276,17,12),(46,1276,16,11)):
                row=[]
                for i in range(14):
                    a=side*tau*i/14
                    h=hh+height*cos(a)+side*2
                    x=side*(reach+4*cos(a))
                    row.append(front(x,h,26+depth*sin(a)+3*cos(2*a)))
                knot.append(row)
            cut.sweep(necktie,knot,cap=False)
            cut.tube(reverse,knot[-1]+[knot[-1][0]],1.75,5)
            folds = []
            for y,x,w in [(1158,56,3),(1162,53,9),(1167,51,15),(1176,46,20),
                          (1185,40,21),(1195,32,21),(1205,26,22),(1216,20,20),
                          (1228,16,17),(1237,12,15),(1246,10,14),(1267,8,12)]:
                fall=(1267-y)/109
                row=[]
                for i in range(-7,8):
                    u=i/7
                    # The longer tail slips over the other at the knot.
                    h=y+side*fall*13+fall*u*min(13,w*.62)
                    puff=8*sin(u*4+fall)+3.7*cos(u*6.4-fall*4)+16*fall*fall
                    drift=7*sin(4*fall)+4*side*fall*fall
                    row.append(front(side*(x+1.19*w*u)+drift,h,25+puff))
                folds.append(row)
            cut.panel(necktie,folds,thickness=3,edge=reverse)
            cut.tube(reverse,[row[-1] for row in folds],1.24)
        back=[]
        for h,w,z in [(1235,145,152),(1244,146,151),(1254,147,149),
                      (1276,150,146),(1309,151,142),(1330,156,131),
                      (1356,159,122),(1383,152,107),(1402,126,96),(1421,88,83)]:
            row=[]
            for i in range(-14,15):
                t=i/14
                slack=max(0,(1397-h)/162)
                hang=slack*(6*t+4*cos(4*t)+2*sin(7*t))
                roll=slack*(6*sin(8*t+.014*h)+4*sin(13*t))
                row.append(P(t*w,h+hang,-z+31*t*t+roll))
            back.append(row)
        cut.panel(ink,back,-F,5)
        for row in back[1:3]: cut.tube(trim,[p-2*F for p in row],2)
        cut.sweep(necktie,[[front(w*sin(a),y+2.2*sin(2*a),22+15*cos(a)+1.4*sin(5*a+y*.1))
                            for a in (tau*j/24 for j in range(24))]
                           for y,w in [(1236,15),(1239,18),(1244,22),(1248,24),(1257,26),
                                       (1264,25),(1269,22),(1272,18)]])
    else:
        # Short turn-down collar, saddle stitching and zip pull.
        lapel = cut.cloth('Turn down',0xf1eee8,.8,8)
        welt = cut.cloth('Top stitch',0xb89a70,.76)
        yoke = cut.cloth('Crossgrain',0xd7dbe1,.87,8)
        fold = cut.cloth('Turned edge',0xb2b5be,.88,8)
        def facing(rows,material=lapel):
            first=len(cut.verts)
            cut.panel(material,rows,thickness=3,edge=fold)
            for j in range(first,len(cut.verts)):
                x,z,y=cut.verts[j]
                cut.patterns[j]=(.19+abs(x)*3,.23+(1.45-y)*2,1.)
        # Undo the blouson in dry weather. The stiff facings spring
        # apart, exposing the soft cotton crew neck and its rib binding.
        # Keep the same chest and shoulder joints in the umbrella pose.
        wet=key.endswith('-rain')
        slider=1280 if wet else 1148
        def opening(y):
            t=max(0,min(1,(y-slider)/(1406-slider)))
            return (29 if wet else 63)*t**1.24

        rows=[]
        for i in range(31):
            t=i/30
            h=slider+3+(1410-slider)*t
            width=opening(h)+5
            row=[]
            for j in range(-8,9):
                u=j/8
                x=width*u
                # Ease the jersey diagonally under the binding. The
                # centre stays lifted clear of the lining as it turns.
                roll=(h-1343+37*u-16*u*u)/23
                relief=t*(1-u*u)*(3.4*sin(u*7+t*4)+7*roll*exp(-roll*roll))
                row.append(front(x,h,6+relief-2*u**6))
            rows.append(row)
        cut.panel(band,rows,thickness=2,edge=leather)
        # The front rib of the crew neck slopes forward at the throat.
        # Return both ends inside the shoulders under the denim points.
        neckline=[]
        for lift,z in ((-4,1),(0,4),(2,7),(7,7),(12,6),(15,2)):
            row=[]
            for j in range(-16,17):
                u=j/16
                x=(34 if wet else 62)*u
                row.append(front(x,1398+u*u*14+lift,4+z-10*u**8))
            neckline.append(row)
        cut.panel(band,neckline,thickness=2)
        cut.tube(lining,[p+F for p in neckline[2]],1.25)
        tools['turn_down'](cut,lapel,welt,front,'denim')
        # A doubled hem meets the front bindings. Follow the same
        # grain and sections as the shell, including the back.
        for h in (781,809):
            seam=[]
            for j in range(1,n):
                a=tau*j/n
                p=drape(a,h,*section(profile,h),False,True)
                seam.append(p+.65*P(sin(a),0,cos(a)))
            cut.tube(welt,seam,.82,4)
        for side in (-1,1):
            # Drape a second piece across the shoulder. Its lower edge
            # curls underneath the two rows of ochre topstitching and
            # the upper edge sinks into the shoulder seam and collar.
            rows=[]
            for rise,lift in [(-2,0),(0,5),(3,7),(8,6),(13,6),(21,6),(33,6),
                              (45,7),(57,7),(69,6),(81,5),(94,4),(106,0),(115,-5)]:
                row=[]
                for j in range(19):
                    u=j/18
                    h=1253+rise+u*(20+4*side)-6*sin(pi*u)
                    end=153-14*max(0,(rise-83)/32)
                    x=(9+opening(h))*(1-u)+end*u
                    t=(rise-91+61*u)/17
                    roll=sin(pi*u)*(1.5*sin(11*u+rise*.012)+7*t*exp(-t*t))
                    row.append(front(side*x,h,lift+roll-8*u**16-5*(1-u)**16))
                rows.append(row)
            facing(rows,yoke)
            for row in rows[2:4]:
                cut.tube(welt,[p+.75*F for p in row],.78)
            # Double-needle seams and a snapped flap over each patch
            # pocket. Project onto the folded chest instead of a plane.
            def flap(h,span,dip,lift):
                return [front(side*(86+span*k/8),h+dip*abs(k/8)+3*k/8,lift+3+2.2*cos(k*.44))
                        for k in range(-8,9)]
            pocket=[flap(*r) for r in [(1148,40,7,3),(1154,46,7,5),(1172,46,5,5),
                    (1189,46,4,4),(1202,46,1,4),(1216,46,0,4),(1222,46,0,3)]]
            facing(pocket)
            cover=[flap(*r) for r in [(1190,47,16,11),(1194,49,15,14),(1205,49,11,15),
                   (1218,49,7,13),(1230,49,2,9),(1236,49,0,7),(1241,49,0,3)]]
            facing(cover,yoke)
            for edge in [cover[1],cover[-2],pocket[1]]:
                cut.tube(welt,[p+.7*F for p in edge],.8)
            for i in (1,-2):
                cut.tube(welt,[row[i]+F*.83 for row in pocket[1:]],.76)
            cut.button(brass,cover[2][8]+F*1.4,7.6,P(.43*side,0,1))
            # Topstitched sloping welt at the hip and two tapering
            # princess seams, rolled around the curve of the ribs.
            welt_rows=[]
            for i in range(17):
                u=i/16
                row=[]
                for off,lift in [(-10,0),(-9,6),(-7,7),(0,6),(7,5),(9,1)]:
                    x=side*(54+67*u+off)
                    row.append(front(x,891+123*u-.54*off,lift+1.8*sin(pi*u)))
                welt_rows.append(row)
            facing(welt_rows)
            cut.tube(welt,[row[2]+.55*F for row in welt_rows],.7)
            cut.tube(leather,[row[0]+.45*F for row in welt_rows],1.1)
            # The princess seam is a real lapped fold. Double-needle
            # stitching follows its raised ridge down to the band.
            dart=[]
            for h in range(817,1160,8):
                ease=min(1,(h-817)/27,(1160-h)/26)
                x=41+5*sin((h-918)*.013)
                dart.append([front(side*(x+off),h,(lift+2)*ease-2)
                             for off,lift in ((-6,-1),(-4,2),(-3,4),(0,4),(3,4),(5,1),(6,-1))])
            facing(dart)
            for j in (2,4):
                cut.tube(welt,[row[j]+.7*F for row in dart],.65)
            # The teeth are partly concealed by the turned fronts. The
            # plies roll back from the slider, trapping the two tapes.
            # Above it the tapes follow the opening into the collar.
            rows=[]
            tape=[]
            for h in range(778,1411,8):
                spread=opening(h)
                t=max(0,min(1,(h-slider)/75))
                # Carry the rolled plies above the crossgrain yoke.
                # Push the sewn edge back into the shell under the collar.
                roll=(7+2*side)*t-17*max(0,min(1,(h-1349)/38))
                tape.append(front(side*(5+spread),h,5+roll))
                row=[front(side*(x+spread),h,z+roll*min(1,(23-x)/12))
                     for x,z in ((3,6),(4,10),(7,11),(11,9),(16,8),(20,1),(22,-1))]
                rows.append(row)
            cut.tube(leather,tape,3.6,6)
            facing(rows)
            for j in (3,4):
                cut.tube(welt,[row[j]+.75*F for row in rows],.64)
        cut.tube(leather,[front(0,y,8) for y in range(778,slider,9)],2.6,6)
        # Follow the two tapes on alternate teeth once they separate.
        for j,y in enumerate(range(781,1352,6)):
            side=1 if j%2 else -1
            spread=opening(y)
            lift=(7+2*side)*max(0,min(1,(y-slider)/75))
            dx=side*(.7+spread+min(spread,2))
            rows=[[front(x+dx,y+h,z+rise+lift) for x,z in
                   ((-2.7,8),(-1.6,10),(1.4,10),(2.7,8))]
                  for h,rise in ((-2,-1),(0,1.8),(2,0))]
            cut.panel(brass,rows,thickness=0)
        cut.sweep(brass,[[front(w*sin(a),slider+dh,13+4*cos(a)) for a in (tau*j/12 for j in range(12))]
                         for dh,w in ((-10,5),(-7,7.5),(3,8),(6,6))])
        pull=[(-4,0,16),(-6,-5,19),(-9,-27,24),(-8,-31,25),
              (3,-33,25),(5,-29,24),(6,-4,18),(4,0,16),(-4,0,16)]
        cut.tube(brass,[front(x,slider+dh,z) for x,dh,z in pull],1.76,7)
        cut.tube(brass,[front(-8,slider-25,23),front(5,slider-27,23)],1.45,6)
    cut.finish()


def sleeve(group,key,side):
    held = 'rain' in key and side>0
    robe, sailor = 'yukata' in key, 'sailor' in key
    cut,cloth = piece(group,key,'Sleeve R' if side>0 else 'Sleeve L',0 if held else 2*side)
    width = 172 if sailor or robe else 194
    if held:
        # Bend through a circular elbow. Sections are normal to the arm
        # instead of horizontal, leaving the grip free at the wrist.
        frames = [(136,1146,165,47,55,.29,-.7,-.76),(138,1142,160,49,56,.28,-.7,-.76),
                  (146,1121,138,54,59,.26,-.7,-.76)]
        for i in range(14):
            t=i/13
            a=2.5+2.21*t
            x=149+(width-149)*sin(t*1.57)
            frames.append((x,1138+90*cos(a),74+90*sin(a),58+5*t,58+10*t,
                           .25*(1-t),-sin(a),cos(a)))
    else:
        frames = [(width,h,z,w,d,0,1,tilt) for h,z,w,d,tilt in [
            (846,68,45,51,-.18),(850,67,46,52,-.18),(880,62,48,54,-.2),
            (888,60,49,54,-.2),(894,58,55,62,-.2),(911,54,58,65,-.2),
            (935,48,57,64,-.22),(968,37,59,67,-.26),(1000,25,61,71,-.26),
            (1021,17,63,73,-.25),(1038,11,62,72,-.24),(1048,9,63,74,-.22),
            (1060,6,63,74,-.2),(1071,1,61,73,-.19),(1080,-1,62,74,-.16),
            (1095,-5,64,76,-.15),(1112,-9,63,75,-.11),(1136,-13,63,75,-.09)]]
    frames += [(width-x,h,z,w,d,0,1,0) for h,z,x,w,d in [
        (1164,-15,0,64,77),(1191,-14,0,65,78),(1227,-13,2,66,81),
        (1258,-12,4,67,83),(1283,-10,6,69,84),(1302,-9,8,70,84),
        (1322,-8,11,69,83),(1335,-7,14,67,81),(1347,-7,17,64,78),
        (1360,-6,21,61,73),(1371,-5,26,56,66),(1380,-4,32,50,58),
        (1387,-4,39,43,49),(1392,-4,47,36,41),(1396,-4,55,27,31),
        (1399,-4,61,17,21),(1400,-4,64,8,12)]]
    # Extra sections catch the short folds at the elbow and shoulder.
    # Retain both cuff rings, the pose at the grip and the swinging pivot.
    cuts=[]
    for i,(a,b) in enumerate(zip(frames,frames[1:])):
        cuts.append(a)
        if i>=2 and (abs(b[1]-a[1])>11 or abs(b[2]-a[2])>11):
            cuts.append(tuple((x+y)*.5 for x,y in zip(a,b)))
    frames=cuts+[frames[-1]]
    def sample(i,a,pad=0):
        x,y,z,w,d,dx,dy,dz=frames[i]
        axis=P(dx,dy,dz).normalized()
        front=X.cross(axis).normalized()
        across=axis.cross(front)
        u,v=sin(a),cos(a)
        elbow=exp(-((y-1073)/82)**2)
        fullness=min(1,max(0,(1392-y)/66))*min(1,i*.4)
        if robe:
            loose=max(0,min(1,(1300-y)/343))
            d+=loose*(27 if held else 44)
            w+=loose*(9 if held else 13)
            z-=loose*31
        # The crown is set into the shoulder. Lay the outer edge down
        # from the clavicle and taper through the biceps to the underarm.
        shoulder=min(1,max(0,(y-1125)/228))
        shoulder*=shoulder*(3-2*shoulder)
        cap=max(0,min(1,(y-1282)/118))
        # Pitch the sleeve forward from the shoulder seam. The high
        # point lies below the clavicle, forward of the hanging elbow.
        roll=exp(-((y-1357)/76)**2)
        x-=shoulder*(4 if robe else 9)+roll*(5 if robe or sailor else 9)
        z+=roll*(9 if sailor else 13)
        if held and not robe:
            # The bent umbrella arm takes the cap forward and outward.
            # Leave room in front for the ribbing of the armhole instead
            # of pulling the join through the crossgrain yoke.
            pitch=exp(-((y-1283)/76)**2)
            x+=7*pitch
            z+=5*pitch
        w*=1-(.08 if robe else .14)*shoulder
        d*=1-(.08 if robe else .13)*shoulder
        if robe:
            # The square sleeve of a cotton robe hangs away from the
            # wrist in a soft, weighted fold opposite the thumb.
            drop=loose*max(0,-v)**1.15
            z-=drop*(62 if held else 43)
            y-=drop*(72 if held else 144)
            # Gravity draws the square end of the sleeve below the
            # wrist. A long returning fold hangs from its bottom seam.
            # Flatten the panels beside the palm, then gather the
            # bottom seam into two long folds. Keep the seam under
            # tension from the cuff so the outer edge hangs straight.
            depth=loose*(.55-.45*v)
            w-=depth*19
            if not held:
                # Give the palm room alongside the broad sash. The
                # sleeve seam then falls plumb beyond the wrist.
                x+=loose*(13+6*max(0,-v))
                w+=loose*(2+4*max(0,-v))
            groove=(v+.39+.0007*(y-910)+.07*side)/.26
            w+=loose*(16*groove*exp(-groove*groove)+3*cos(4*a+.004*y))
            d+=loose*(6*sin(5*a-.006*y)+8*max(0,-v))
            if not held:
                pucker=(y-1158-113*v+25*side*u)/38
                w+=18*pucker*exp(-pucker*pucker)*max(0,side*u)
            if not held:
                y-=loose*max(0,-v)**.55*(26+7*side*u)
        drop=7 if robe else 5
        p=P(side*x,y-cap**2*(drop+4*side*u),z)
        # Bias each diagonal fold towards the inside of the elbow and
        # taper the raised cloth into the crown of the sleeve head.
        ridge=sin(5*a+.018*y)+.6*cos(7*a-.013*y)
        ripple=1.8*ridge+1.3*sin(3*a+.021*y)
        if held:
            ripple+=elbow*(4*sin(.133*y+1.71*sin(a*side))*(v-.4))
        elif not robe:
            # Fan the gathers out from the buttoned end of the cuff.
            t=(y-904)/51
            ripple+=exp(-t*t)*(4*sin(8*a+side*.8*t)+2*cos(11*a-1.2*t))
        delta=pad+fullness*ripple*(1-.24*shoulder)
        shift=fullness*(elbow*(8*v+6*u*side)+1.5*ridge)
        return p+across*((w+delta)*u)+front*((d+delta)*v)+axis*shift
    def vertex(i,a):
        p=sample(i,a)
        uv=(.086*asin(sin(a)),.001*p.y,cos(a)) if robe else (
            .5+.5*sin(a-.19*side),1-i/(len(frames)-1),cos(a))
        return p,uv
    count=36
    rings=[[vertex(i,j*tau/count) for j in range(count)] for i in range(len(frames))]
    tools['ease_sleeve'](rings,3,side,held,'yukata' if robe else 'poplin' if sailor else 'denim')
    cut.sweep(cloth,rings,True,cap=not robe)
    stitch=cut.cloth('Thread',0xf0e7dc if sailor else 0x986e57,.83)
    if robe:
        # Roll the printed selvage into a dark cotton facing. Close
        # inside the sleeve, leaving the lower edge hollow at the wrist.
        lining=cut.cloth('Sleeve lining',0x302334,.94)
        hem=cut.cloth('Selvage',0xe2d4b8,.85)
        outer=[p for p,_ in rings[0]]
        direction=(P(12,-17,-23) if held else P(0,33,-5))
        centre=P(side*(136 if held else width),1146 if held else 846,165 if held else 68)
        returned=[[p.lerp(centre,f)+direction*t for p in outer]
                  for f,t in ((.49,1),(.19,.64),(.09,.17),(.065,.035),(.025,0))]
        cut.sweep(lining,returned,cap=False)
        cut.face(lining,[cut.v(p) for p in reversed(returned[0])],False)
        cut.sweep(cloth,[[(p,(u,v-.003,f)) for p,(_,(u,v,f)) in zip(returned[-1],rings[0])],rings[0]],
                  textured=True,cap=False)
        cut.tube(hem,returned[-2]+[returned[-2][0]],1.8)
        # The rolled selvage returns into the long opening. A fine
        # running seam follows the free edge down from the armpit.
        idx=(count//2-2*side)%count
        edge=[row[idx][0]+P(.6*side,0,-1.2) for row in rings if row[idx][0].y<1210]
        cut.tube(lining,edge,1.7,5)
    elif sailor:
        cuff=cut.cloth('Cuff',0x262b45,.86)
        # Roll the navy cuff over the cotton at both edges. A small
        # matching shank button fastens the split behind the ulnar bone.
        def binding(a,t,h):
            return sample(1,a,h).lerp(sample(2,a,h),t)
        band=[[sample(0,j*tau/count,0) for j in range(count)]]
        for t,h in ((-.085,2.5),(0,3),(.32,3.5),(.77,3.5),(.98,3.9),(1,2),(.98,-1)):
            band.append([binding(j*tau/count,t,h) for j in range(count)])
        cut.sweep(cuff,band,cap=False)
        for f in (.49,.73):
            cut.tube(stitch,[binding(j*tau/count,f,4.45) for j in range(count+1)],1.75)
        horn=cut.cloth('Cuff button',0x1b1a26,.4)
        top=binding(2*side,.23,5)
        cut.button(horn,top,5.8,top-binding(2*side,.23,0))
    elif not robe:
        # Turned denim cuff with a narrow edge, seam and nickel snap.
        # Retain the hand clearance of the original sleeve opening.
        end=2 if held else 3
        cuff=cut.cloth('Turned denim',0xece3d9,.82,8)
        snap=cut.cloth('Cuff snap',0xb6976c,.34)
        def band(a,t,h):
            return sample(0,a,h).lerp(sample(end,a,h),t)
        cut.sweep(cuff,[[(band(a,t,h),(.5+.5*sin(a),.78+.2*t,cos(a)))
                         for a in (tau*j/count for j in range(count))]
                        for t,h in [(0,-1),(.015,2),(.08,3),(.84,3),(.96,4),(1,-1)]],True,False)
        for t in (.14,.87):
            cut.tube(stitch,[band(j*tau/count,t,3.5) for j in range(count+1)],.7)
        at=side*1.12
        cut.button(snap,band(at,.55,4),5.7,band(at,.55,4)-band(at,.55,0))
    if not robe:
        seam=cut.cloth('Seam',0x4d3932 if not sailor else 0xd6c9bc,.9)
        tools['sleeve_seam'](cut,rings,side,cloth,seam,3)
        tools['set_in'](cut,rings,side,cloth,stitch,felled=not sailor)
    cut.finish()


MODELS = {model+rain: ((x-1)*.66,y*1.06,0)
          for x,model in enumerate(('yukata','sailor','blouson'))
          for y,rain in enumerate(('', '-rain'))}


def export(key):
    """Bake just one collection, preserving edits in the source scene."""
    bake['MODELS'][key]=('tailor','重ね • '+key,MODELS[key])
    bake['export'](key)


def build():
    scene=bpy.context.scene
    if scene.objects and not scene.get('kasane'):
        raise RuntimeError('Start in an empty Blender scene')
    scene['kasane']=True
    for key,offset in MODELS.items():
        group=bake['collection']('重ね • '+key)
        body(group,key)
        if key.startswith('yukata'):
            runpy.run_path(str(STUDIO.parent/'kasane'/'obi.py'))['build'](Cut(group,key,'帯 • Obi'))
        for side in (-1,1):
            sleeve(group,key,side)
        for obj in group.objects:
            obj.location+=Vector(offset)
        export(key)
    scene.name='重ね • Kasane'
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Kasane.blend'),compress=True)

if __name__ == '__main__':
    build()
