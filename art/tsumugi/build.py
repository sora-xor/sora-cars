"""紬 • Wool over a buttoned shirt. Rest dimensions are in millimetres.
The game supplies the skirt or slacks, neck, hands, shoes, bag and umbrella.
"""
from pathlib import Path
from math import asin, cos, exp, pi, sin, tau
import runpy
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
KIT = HERE.parent / 'komichi'
tools = runpy.run_path(str(KIT / 'tailor.py'))
bake = runpy.run_path(str(KIT / 'build.py'))
Cut, P, section = tools['Cut'], tools['point'], tools['section']
X, H, F = tools['X'], tools['H'], tools['F']
MODELS = {style+weather: (x*.74-.37,y*1.06,0)
          for x,style in enumerate(('cardigan','jumper'))
          for y,weather in enumerate(('', '-rain'))}


def bell(x, width):
    return exp(-(x/width)**2)


def body(group, key, mens):
    cut = Cut(group, key, 'Knit')
    # Ground, binding and sleeves take the wearer's own colour in game.
    ground = cut.cloth('Lambswool',0xffffff,.91,0)
    rib = cut.cloth('Ribbing',0xddd9d0,.87,8,-1)
    piping = cut.cloth('Bound seam',0xb9b0aa,.91,8,-1)
    edge = cut.cloth('Edge in shadow',0x584645,.89,8,-1)
    pearl = cut.cloth('Horn' if mens else 'Pearl',0x634130 if mens else 0xf1d2a7,.32)
    yarn = cut.cloth('Thread',0xc8ad8e if mens else 0x663837,.8)
    # Relax the upper chest under the arm. The waistband sits outside
    # the skirt, so swinging its hem never exposes an empty middle.
    profile = [
        (785,188,143,2),(790,191,144,2),(824,191,143,2),(830,192,144,2),
        (838,197,148,3),(855,201,151,4),(879,201,150,4),(920,196,145,2),
        (972,187,140,3),(1017,182,135,4),(1070,175,126,3),
        (1115,176,127,4),(1146,178,130,4),(1180,181,134,4),(1219,183,136,5),
        (1257,185,134,3),(1293,185,129,-1),(1320,184,117,-4),
        (1353,183,103,-7),(1371,175,95,-7),(1386,157,89,-4),
        (1399,136,81,-1),(1410,107,76,2),(1420,76,69,6)] if mens else [
        (943,180,148,1),(948,182,149,2),(982,181,147,2),(986,183,148,2),
        (995,185,149,2),(1006,181,146,2),(1031,169,135,2),
        (1061,159,126,2),(1086,156,124,3),(1123,157,125,3),
        (1151,160,131,5),(1182,162,137,6),(1217,165,140,7),
        (1244,167,139,6),(1270,168,132,3),(1300,169,123,-2),
        (1325,170,114,-5),(1350,169,104,-8),(1366,160,98,-8),
        (1382,147,89,-6),(1394,130,82,-3),(1406,107,75,1),(1420,76,68,6)]
    hem = profile[0][0]
    apex=1181 if mens else 1212
    heights = [y for y,*_ in profile]
    heights += [(a+b)/2 for a,b in zip(heights, heights[1:]) if b-a>12]
    heights.sort()

    def fabric(a,h):
        w,d,z = section(profile,h)
        u,v = sin(a),cos(a)
        # Sleeve tension pulls creases diagonally up from both side seams.
        # Under the chest the cloth hangs free until it gathers into the rib.
        side = abs(u)
        # A broad diagonal runs out from each shoulder under its own
        # weight. The upper fold flattens as it meets the shirt front.
        pull=(h-1133-179*side+21*u)/33
        drape=(h-1236-71*side-14*u)/24
        r=side**.85*(22*pull*exp(-pull*pull)-15*drape*exp(-drape*drape))
        r+=bell(h-hem-90,62)*(4*sin(a*13+.021*h)+3.3*sin(7*a-.018*h))
        r+=2.6*sin(a*8+.016*h)*bell(h-1110,183)
        # The back stretches across both shoulder blades. Loose stitches
        # fan out from the armhole, tapering over the breast and the yoke.
        r += bell(h-1333,54)*side*(2.1*sin(13*a-.011*h)+1.3*cos(21*a))
        t=(h-1301-70*side+12*u)/16
        r+=10*t*exp(-t*t)*side
        # A loose V of cloth hangs between the pocket and the bottom
        # of the button stand. Keep the binding itself flat.
        t=(h-1079-122*side+14*u)/21
        r+=21*t*exp(-t*t)*abs(sin(2*a))**2
        r+=bell(h-hem-73,29)*(4.2*sin(18*a+.042*h)+4.4*cos(12*a-.019*h))
        # Relax the knit across the back and draw it into the waist
        # ribbing. The vertical cable columns follow the same surface.
        t=(h-hem-49-48*side-17*u)/21
        r+=24*t*exp(-t*t)*side
        t=(h-hem-127+54*side-13*u)/24
        r-=14*t*exp(-t*t)*sin(2*a)**2
        # The weight of each pocket pulls a curved channel from
        # its outer bar tack into the armhole. The longer inside leg
        # eases into a broader fold under the button stand.
        rise=h-hem-118
        channel=(w*side-126-.11*rise+4*sin(rise*.023+u))/18
        r+=max(0,v)*bell(rise-65,92)*(6*bell(channel+1,1.3)-7*bell(channel,1))
        crease=(h-1136+152*side**2-14*u)/28
        r+=14*max(0,v)*sin(2*a)**2*crease*exp(-crease*crease)
        # A row of small bias creases falls away from the buttons.
        # Each button tugs a little more on the outer, lapped side.
        if h<apex+45 and v>0:
            for button in range(apex-8,hem+15,-72):
                t=(button-h+53*side)/17
                r+=(14+6*u)*t*exp(-t*t)*bell(side-.21,.18)
        band = max(0,min(1,(hem+56-h)/12))
        r = (1-band)*r + band*.85*cos(30*a)
        # The front bindings are doubled. The buttons pull the two
        # plies back to the shirt, leaving eased spans in between.
        if v>0 and h<apex:
            stretch=bell(w*u,32)*min(1,(apex-h)/26,(h-hem)/19)
            r+=4.8*stretch*sin(pi*(h-apex+8)/72)**2
        # Lower the end of the clavicle outside the shirt. Round the
        # slope towards the upper arm so light can turn across it.
        fall=max(0,min(1,(abs(w*u)-88)/76))
        slope=fall*fall*(3-2*fall)*bell(h-1384,60)
        return P(w*u,h+3.9*sin(a*4+.8)*band-(6 if mens else 10)*slope,z+(d+r)*v)
    prev = None
    for h in heights:
        row=[]
        for j in range(56):
            a=tau*j/56
            # Keep the photographic centre buttons beneath the placket.
            uv=(.5+.5*sin(a), (1420-h)/(1420-hem),cos(a))
            row.append(cut.v(fabric(a,h),uv))
        if prev:
            cut.join(rib if h<=hem+42 else ground,prev,row)
        else:
            cut.face(edge,row[::-1],False)
        prev=row
    cut.face(edge,prev,False)

    def front(x,h,offset=0):
        at=min(1420,h)
        w=section(profile,at)[0]
        p=fabric(asin(max(-.99,min(.99,x/w))),at)
        return P(x,h,p.z+offset-.095*(h-at))

    def cable(sign):
        # Two groups of stitches cross over and under each other. Carry
        # the same yarn and grain through each exchange. Tuck both ends
        # into the pocket welt and the shoulder seam.
        bottom, top = hem+111,1369
        count=round((top-bottom)/5)
        for strand in (-1,1):
            prev=None
            for j in range(count+1):
                t=j/count
                h=bottom+t*(top-bottom)
                phase=tau*(h-bottom)/(86 if mens else 74)
                centre=82+13*t*t+strand*6.4*sin(phase)
                loft=strand*3.1*cos(phase)
                fade=min(1,20*t,12*(1-t))
                row=[]
                for s,relief in ((-1,-1.8),(-.79,1.7),(0,3.9),(.79,1.7),(1,-1.8)):
                    x=sign*centre+6.7*s
                    z=fade*(2.5+loft+relief)-1.8*(1-fade)
                    p=front(x,h,z)
                    row.append(cut.v(p,(.5+x/358,(1420-h)/(1420-hem),1.)))
                if prev: cut.join(rib,prev,row,False)
                prev=row
            # A raised column of plain knit frames the twist on each
            # side. End both under the turned lip rather than pulling
            # a strand across the opening of the pocket.
            prev=None
            for j in range(1,count,2):
                t=j/count
                h=bottom+t*(top-bottom)
                x=sign*(82+13*t*t+strand*17.5)
                fade=min(1,16*t,10*(1-t))
                row=[cut.v(front(x+dx,h,z*fade-1),(.5+(x+dx)/358,(1420-h)/(1420-hem),1.))
                     for dx,z in ((-3.6,0),(-1.7,4),(1.7,4),(3.6,0))]
                if prev: cut.join(ground,prev,row,False)
                prev=row

    # A small enamel flower at the shoulder holds the edge of the
    # women's cardigan. Place it on the actual cable, catching the
    # knit beneath a shallow setting and a rounded pearl.
    if not mens:
        brass=cut.cloth('Brooch • burnished brass',0xd4a160,.36)
        glaze=cut.cloth('Brooch • enamel',0x8b4341,.38)
        centre=front(-101,1286,13)
        for k in range(5):
            a=k*tau/5+.28
            v=X*cos(a)+H*sin(a)
            u=H*cos(a)-X*sin(a)
            foot=centre+v*10
            loop=[]
            for j in range(12):
                t=tau*j/12
                shell=foot+v*(9*cos(t))+u*(6*sin(t))
                shell+=F*(.41*(shell.x-centre.x)-.38*(shell.y-centre.y))
                loop.append(shell)
            cut.tube(brass,loop+[loop[0]],1.32,5)
            core=cut.v(foot+F*(2+.41*(foot.x-centre.x)-.38*(foot.y-centre.y)))
            ring=[cut.v(p) for p in loop]
            for j,index in enumerate(ring):
                cut.face(glaze,(core,index,ring[(j+1)%len(ring)]))
        cut.button(brass,centre,7.8)
        cut.button(pearl,centre+F*3,5.4)
    # A deep opening exposes the curved shirt front. Both bindings run
    # continuously from the button stand around the shoulder line.
    for sign in (-1,1):
        cable(sign)
        rows=[]
        for h in sorted(set(heights+[apex,apex+14,apex+29])):
            f=max(0,(h-apex)/(1420-apex))
            inside=(0 if sign>0 else 2)+59*f**1.12
            width=(18 if sign>0 else 14)+f*9
            sink=18*max(0,min(1,(h-1391)/23))
            bow=2*sin((h-hem)*.016)*max(0,1-f)
            # Roll the free edge of the binding over the shirt, then
            # pull the top end under the collar. Keep the inner half
            # wider where the two sides cross at the top button.
            roll=f*(1-f)
            rows.append([front(bow+sign*(inside+u*width),h,
                               5+4*sin(pi*u)+4*f-sink+34*roll*(1-u)**2)
                         for u in (0,.09,.25,.48,.75,.94,1)])
        cut.panel(rib,rows,thickness=4,edge=edge)
        cut.tube(piping,[row[1] for row in rows],1.15)
        cut.tube(piping,[row[-2] for row in rows],1.25)
        # Raised columns of ribbed wool follow the roll above the top
        # fastening. The underside of the binding hides their ends.
        for i in (2,4):
            cut.tube(ground,[row[i]+F*.57 for row in rows if row[i].y>apex-6],1.33,4)
        if mens:
            # Diamond stitch between rolled binding and cable seam.
            # Keep the rhythm in the grain even where the knit sags.
            contrast=cut.cloth('Honey yarn',0xa98764,.91)
            for h in range(hem+122,1260,74):
                shape=[]
                for x,y in ((41,0),(57,17),(64,37),(57,54),(41,73),
                            (27,54),(20,37),(27,17),(41,0)):
                    shape.append(front(sign*x,h+y,3.2))
                cut.tube(contrast,shape,1.68,4)
        # Knit-in pocket bag at each hip. The lip stands away from the
        # body at the centre, then folds back under at both bar tacks.
        # Stitch the rounded lower corners into the waist rib. The
        # bag bellies away from the body and tucks back under the lip.
        # Map it in the same grain as the facing so the knit continues.
        bag=[]
        prev=None
        for t in (0,.04,.1,.18,.34,.5,.67,.82,.93,1):
            row=[]
            pts=[]
            for i in range(-9,10):
                u=i/9
                x=sign*83+(46-8*(1-t)**16)*u
                h=hem+43+59*t+9*u*sign*t+4*u*u+5*u**8*(1-t)**4
                lift=(1-u**8)*min(1,t*8)*(5+6*sin(pi*t))-.9
                pt=front(x,h,lift)
                pts.append(pt)
                row.append(cut.v(pt,(.5+x/358,(1420-h)/(1420-hem),1.)))
            if prev: cut.join(ground,prev,row,False)
            prev=row
            bag.append(pts)
        seam=[r[1] for r in bag[:1:-1]]+bag[1][1:-1]+[r[-2] for r in bag[2:]]
        cut.tube(piping,[p+F*.8 for p in seam],1.1,5)
        lip=[]
        for y,lift in [(0,3),(3,5),(8,7),(15,10),(19,11),(22,9),(23,6),(20,1)]:
            row=[]
            for i in range(-9,10):
                u=i/9
                x=sign*(83+46*u)
                h=hem+99+9*u+4*u*u+y
                row.append(front(x,h,lift+(3+.04*y)*(1-u*u)-3*u**8))
            lip.append(row)
        cut.panel(rib,lip,thickness=2,edge=edge)
        cut.tube(piping,[p+F*.5 for p in lip[1]],.86)
        cut.tube(edge,lip[-1],1.2)
        for j in (1,-2):
            cut.tube(piping,[r[j]+F for r in lip[:7]],1.55,5)
    for h in range(apex-8,hem+15,-72):
        # The horizontal slit has one rounded end. A small amount of
        # tension pulls it out from beneath the sewn-on button.
        slit=[front(x,h+y,10.4) for x,y in
              [(-8,-1),(-2,-1.3),(9,-1.2),(11,-.5),(11,.6),(9,1.5),(-8,1.1)]]
        cut.tube(edge,slit,.94,4)
        cut.button(pearl,front(1,h,11.5),8.4,thread=yarn)
    cut.finish()

    # Raised collar stand with a turned-under lip around the nape. The
    # points curve forward above the cardigan and cast onto its binding.
    cut=Cut(group,key,'Shirt')
    cotton=cut.cloth('Cotton',0xc2cfcc if mens else 0xf5e4cb,.86)
    seam=cut.cloth('Hem stitch',0x7d8981 if mens else 0xbaa38a,.83)
    turned=cut.cloth('Fold shadow',0x696663 if mens else 0x927467,.83)
    rows=[]
    for i in range(22):
        f=i/21
        h=apex+f*(1423-apex)
        w=1.3+62*f**1.12
        row=[]
        for j in range(-8,9):
            u=j/8
            # The shirt pulls out from under the collar then gathers
            # under the folded ribbing on the opposite side of the V.
            crease=(h-1339+44*u-16*u*u)/18
            drag=9*crease*exp(-crease*crease)*(1-u*u)
            lift=5+f*(2*sin(f*9+u*4)+2.35*cos(9*u)+drag)
            row.append(front(w*u,h,lift))
        rows.append(row)
    cut.panel(cotton,rows,thickness=1.6,edge=turned)
    placket=[]
    for h in range(apex+22,1418,9):
        lean=2.7*sin((h-apex)/47)
        placket.append([front(x+lean,h,lift) for x,lift in
                         ((-10,3),(-9,9),(-7,11),(0,12),(8,11),(10,8),(11,4))])
    cut.panel(cotton,placket,thickness=2,edge=turned)
    cut.tube(seam,[r[4]+.55*F for r in placket],.88)
    for h in (apex+62,apex+123,apex+182):
        cut.button(seam,front(2.7*sin((h-apex)/47),h,13),5.4,thread=cotton)

    # The lower stand tucks inside the shirt panel, leaving no exposed
    # straight rim across the throat. Roll only the upper 12 mm outward.
    stand=[]
    for h,w,d in [(1394,85,63),(1407,83,70),(1417,78,69),(1425,70,66),
                  (1437,66,65),(1443,64,63),(1446,62,61),(1447,60,59),
                  (1446,57,56),(1442,55,53),(1430,51,48)]:
        row=[]
        for j in range(48):
            a=tau*j/48
            u,v=sin(a),cos(a)
            dip=max(v,0)**2
            row.append(P(w*u,h-15*dip+2.5*u-1.4*sin(3*a),10+d*v+4*dip))
        stand.append(row)
    cut.sweep(cotton,stand,cap=False)
    cut.tube(cotton,stand[6]+[stand[6][0]],.86)
    tools['turn_down'](cut,cotton,seam,front,'pointed' if mens else 'round')
    if not mens and not key.endswith('-rain'):
        scarf(cut,front)
    cut.finish()


def scarf(cut,front):
    """A narrow silk scarf in the daytime blouse, tucked under the collar."""
    silk=cut.cloth('Wine silk',0x753340,.52)
    shade=cut.cloth('Silk return',0x451f30,.62)
    gold=cut.cloth('Woven border',0xe5b57f,.58)
    # Take two bias-cut ends from the knot. The short end swings out
    # beside the longer one, turning the underside towards the light.
    for side in (-1,1):
        rows=[]
        length=113 if side<0 else 81
        for k in range(19):
            t=k/18
            x=-5+side*(12+21*t+5*sin(4*t))+9*t*t
            y=1382-length*t
            width=9+13*sin(t*1.9)
            row=[]
            for j in range(-6,7):
                u=j/6
                sag=7*sin(4*u+4*t)+3*cos(7*u-2*t)
                lift=23+8*sin(t*pi)+sag+side*u*(15*t-4)
                h=y+side*u*(7-21*t*t)+5*t*t*u*u
                row.append(front(x+width*u,h,lift))
            rows.append(row)
        cut.panel(silk,rows,thickness=2,edge=shade)
        cut.tube(shade,[r[0] for r in rows],1.3)
        for idx in (-4,-2):
            cut.tube(gold,[p+F for p in rows[idx]],.92,4)
    # The outer wrap around the knot catches a narrow highlight. Turn
    # both ends back into the blouse beneath the folded shirt points.
    rings=[]
    for y,w,d in ((1356,8,8),(1360,14,14),(1366,17,17),(1376,19,15),
                  (1384,21,15),(1391,19,13),(1395,14,11),(1397,9,7)):
        rings.append([front(-6+w*sin(a),y-4*sin(a),26+d*cos(a)+1.9*cos(3*a))
                      for a in (tau*j/24 for j in range(24))])
    cut.sweep(silk,rings)


def sleeve(group,key,mens,side):
    held=key.endswith('-rain') and side==1
    wrist=194 if mens else 172
    cut=Cut(group,key,'Right sleeve' if side>0 else 'Left sleeve',0 if held else side*2)
    wool=cut.cloth('Stockinette',0xffffff,.91,8,-1)
    rib=cut.cloth('Rib knit',0xefe9dd,.87,8,-1)
    seam=cut.cloth('Folded seam',0xaea3a1,.91,8,-1)
    bright=cut.cloth('Binding',0xf9f4ea,.86,8,-1)
    # Work from the existing swinging hand or the umbrella grip up to
    # the armhole. In the carrying pose sweep the knit around the bent
    # elbow, continuously turning the tangent from the wrist to the bicep.
    if held:
        path=[(132,1143,165,43,51),(134,1140,161,44,52),
              (138,1130,148,45,53),(144,1120,134,46,54),
              (146,1117,130,46,54),(149,1114,127,53,58)]
        for i in range(14):
            t=i/13
            a=2.64+t*(1.5*pi-2.64)
            path.append((152+(wrist-152)*sin(t*pi/2),1140+90*cos(a),
                         79+90*sin(a),54+5*t,59+9*t))
    else:
        path=[(wrist,h,z,w,d) for h,z,w,d in [
            (846,68,42,50),(850,67,43,51),(872,64,44,52),
            (889,59,45,53),(894,58,45,54),(899,57,51,59),
            (908,55,56,64),(921,51,59,67),(939,46,58,64),
            (962,38,57,64),(989,29,56,65),(1014,19,60,69),
            (1027,14,60,70),(1040,10,58,69),(1051,6,60,68),
            (1063,3,58,67),(1072,1,55,65),(1084,-2,57,68),
            (1096,-4,61,72),(1111,-8,59,71),(1128,-10,60,71)]]
    # Ease in the gathered sleeve head with a continuous tangent. Its
    # inside turns down into the armhole a few mm below the shoulder.
    path += [(wrist-x,h,z,w,d) for h,z,x,w,d in [
        (1152,-12,0,59,70),(1177,-13,0,59,70),(1200,-12,1,60,71),
        (1225,-11,1,61,73),(1248,-10,3,62,75),(1266,-10,4,62,76),
        (1286,-9,5,63,78),(1304,-8,6,63,79),(1322,-7,8,63,77),
        (1337,-7,10,61,73),(1350,-7,13,59,69),(1362,-7,17,54,64),
        (1371,-7,22,49,57),(1379,-7,28,42,51),(1386,-6,34,35,44),
        (1391,-6,38,27,35),(1394,-6,42,16,21),(1396,-6,44,7,10)]]
    # Keep hand and grip frames fixed. Ease extra length into the
    # elbow in shorter cuts, then draw the cap into a natural slope.
    rows=[]
    for i,(a,b) in enumerate(zip(path,path[1:])):
        rows.append(a)
        if i>=5 and max(abs(b[1]-a[1]),abs(b[2]-a[2]))>13:
            rows.append(tuple((x+y)/2 for x,y in zip(a,b)))
    path=rows+[path[-1]]
    points=[P(side*x,h,z) for x,h,z,w,d in path]
    n=36
    def at(i,a,lift=0):
        _,h,_,w,d=path[i]
        u,v=sin(a),cos(a)
        nextp=points[min(i+1,len(path)-1)]
        tangent=nextp-points[max(0,i-1)]
        if h>1152:
            tangent=H
        axis=tangent.normalized()
        forward=X.cross(axis).normalized()
        across=axis.cross(forward)
        # Long shallow valleys above the elbow turn into compressed
        # folds on its inside. Narrow tucks release out from the cuff.
        bend=bell(h-1068,72)
        ridge=2.4*sin(5*a+.018*h)+1.72*cos(8*a-.016*h+side)
        pinch=bend*(3.7*sin(.137*h+2.1*u*side)+1.5*cos(3*a-.121*h))*(.74-v) if held else 0
        tuck=bell(i-7,4.4)*sin(10*a+.26*i)*3.3
        rise=min(1,max(0,(i-4)*.5))*min(1,max(0,(1393-h)/78))
        pad=lift+rise*(.64*ridge+pinch+tuck)
        if i<5:
            pad+=.6*cos(a*16)
        w+=pad+(3 if mens else 0)
        d+=pad+(2 if mens else 0)
        slip=rise*(bend*(5*u*side+6*v)+.53*ridge+.47*tuck)
        shoulder=max(0,min(1,(h-1146)/210))
        shoulder*=shoulder*(3-2*shoulder)
        width=1-.11*shoulder
        p=points[i]+across*(w*u*width)+forward*(d*v*(1-.06*shoulder))+axis*slip
        # Roll the sleeve head towards the front of the armhole.
        cap=bell(h-1351,71)
        p.x-=side*(shoulder*(6 if mens else 8)+cap*(9 if mens else 7))
        # Allow the outer knit to ride over the shoulder pad before
        # the fabric turns into the narrow head of the sleeve.
        p.x+=side*(3 if mens else 6)*bell(h-1307,39)*max(0,side*u)
        p.z+=cap*12
        p.y-=max(0,min(1,(h-1272)/124))**2*((7 if mens else 10)+6*side*u)
        return p
    rings=[[(at(i,a),(.5+.5*sin(a-.19*side),1-i/(len(path)-1),cos(a)))
            for a in (j*tau/n for j in range(n))] for i in range(len(path))]
    tools['ease_sleeve'](rings,4,side,held,'wool')
    prev=None
    for i,ring in enumerate(rings):
        row=[cut.v(p,uv) for p,uv in ring]
        if prev:
            cut.join(rib if i<=4 else wool,prev,row)
        else:
            cut.face(seam,row[::-1],False)
        prev=row
    cut.face(wool,prev,False)
    # A rolled cuff, paired piping on the seam and a buried sleeve cap.
    for i,material in ((1,bright),(4,seam)):
        cut.tube(material,[at(i,tau*j/n,.7) for j in range(n+1)],1.13)
    # Roll the wrist edge twice. These narrow columns stand up above
    # the body of the cuff and tuck in at the edge of the bell.
    for j in range(18):
        a=tau*j/18
        prev=None
        for i in range(5):
            fall=min(i,4-i,1)
            row=[cut.v(at(i,a+b,(lift+1)*fall-1)) for b,lift in
                 ((-.116,-.7),(-.064,1.65),(.064,1.65),(.116,-.7))]
            if prev:
                cut.join(rib,prev,row,False)
            prev=row
    tools['sleeve_seam'](cut,rings,side,wool,seam,4)
    tools['set_in'](cut,rings,side,wool,rib)
    # Continue a smaller version of the chest cable down the outside
    # of the sleeve. Follow the pressed folds, turning slightly forward
    # below the shoulder. The two strands alternate over and under.
    # Space stitches by length up the arm. Vertical height reverses
    # through the crook of a folded arm in the umbrella pose.
    run=0
    last={}
    previous=rings[3][side*6][0]
    for i,ring in enumerate(rings[4:-1],4):
        station=ring[side*6][0]
        run+=(station-previous).length
        previous=station
        crown=1357-sum(p.y for p,_ in ring)/n
        if crown<=0:
            break
        fade=min(1,(i-4)/3,max(0,crown-7)/22)
        phase=tau*run/(86 if mens else 74)
        for strand in (-1,1):
            angle=1.07+.27*bell(crown,52)+.19*bell(crown-281,78)
            k=(side*angle+.099*strand*sin(phase))*n/tau % n
            j=int(k)
            a,uv=ring[j]
            b,st=ring[(j+1)%n]
            centre=a.lerp(b,k-j)
            warp=(b-a).normalized()
            along=rings[i+1][j][0]-rings[i-1][j][0]
            outward=warp.cross(along).normalized()
            u,v,z=(x+(y-x)*(k-j) for x,y in zip(uv,st))
            loft=2.3*strand*cos(phase)
            row=[cut.v(centre+warp*x+outward*((rise+loft)*fade-1.8),
                       (u+.008*x*z,v,z)) for x,rise in (
                        (-6,0),(-2.7,5.6),(2.7,5.6),(6,0))]
            if i>4:
                cut.join(rib,last[strand],row,False)
            last[strand]=row
    cut.finish()


def export(key):
    bake['MODELS'][key]=('tailor','紬 • '+key,MODELS[key])
    bake['export'](key)


def build(stage=None):
    scene=bpy.context.scene
    if scene.objects and not scene.get('tsumugi'):
        raise RuntimeError('Open an empty scene before generating the wardrobe')
    scene['tsumugi']=True
    if stage:
        bake['export'].__globals__['DEST']=stage
    for key,offset in MODELS.items():
        mens=key.startswith('jumper')
        group=bake['collection']('紬 • '+key)
        body(group,key,mens)
        for side in (-1,1):
            sleeve(group,key,mens,side)
        for ob in group.objects:
            ob.location+=Vector(offset)
        export(key)
    scene.name='紬 • Tsumugi'
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str((stage or HERE)/'Tsumugi.blend'),compress=True)


if __name__=='__main__':
    build()
